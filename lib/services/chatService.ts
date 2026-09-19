/**
 * lib/services/chatService.ts
 *
 * Live chat between a student and the instructor of their current term.
 *
 * A thread belongs to a ClassOffering, not to a student, so a promoted student
 * starts a fresh one. That is deliberate: the incoming instructor must not be
 * able to read what was said to the previous one, and the previous instructor
 * keeps their own thread read-only. Admin sees every thread.
 *
 * Postgres is the source of truth. After a message is persisted we:
 *   1. broadcast it on the per-conversation Realtime channel (instant render),
 *   2. signal the owning instructor's inbox channel when a student writes,
 *   3. email the recipient IF they are offline (debounced, see lib/presence).
 *
 * Direction is inferred from the sender's role. "admin" as a recipient scope
 * means the staff side of the thread — the owning instructor, or the admin pool
 * for a legacy admin-owned term.
 */

import { after } from "next/server";
import type { Role } from "@prisma/client";
import { db } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/db/audit";
import { broadcastNewMessage, signalStaffInbox } from "@/lib/realtime/broadcast";
import { anyStaffOnline, isOnline, shouldSendOfflineEmail } from "@/lib/presence";
import { sendChatNotificationEmail } from "@/lib/email/brevo";
import { activeOfferingForStudent, offeringWhere, canReachOffering, type OfferingScope } from "@/lib/auth/scope";

/** Thrown when a student has no running class, so there is nobody to write to. */
export class NoThreadAvailableError extends Error {
  readonly httpStatus = 409;
  constructor() {
    super("You are not enrolled in a running class, so messaging is unavailable.");
    this.name = "NoThreadAvailableError";
  }
}

/**
 * Defers work until after the response is flushed, when there is a response to
 * flush.
 *
 * `after()` throws outside a request scope, which would make sendMessage unusable
 * from a script, a job or a test even though the message itself persists fine.
 * Falling back to running inline keeps the side-effects happening in those
 * contexts, just without the latency benefit.
 */
function afterResponse(fn: () => Promise<void>): void {
  try {
    after(fn);
  } catch {
    void fn().catch((err) => console.warn("[chat] deferred work failed:", err));
  }
}

// ── Shared selects / types ──────────────────────────────────────────────────────

const messageSelect = {
  id: true,
  conversation_id: true,
  sender_id: true,
  sender_role: true,
  body: true,
  read_at: true,
  created_at: true,
} as const;

export interface ChatMessageDTO {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender_role: Role;
  body: string;
  read_at: Date | null;
  created_at: Date;
}

export interface ConversationSummary {
  id: string;
  student: { id: string; name: string; roll_number: string | null; section: string | null };
  last_message_at: Date;
  last_message_preview: string | null;
  admin_unread: number;
}

function preview(body: string): string {
  const trimmed = body.trim().replace(/\s+/g, " ");
  return trimmed.length > 140 ? `${trimmed.slice(0, 137)}…` : trimmed;
}

// ── Conversation helpers ────────────────────────────────────────────────────────

/**
 * The student's thread for their CURRENT term, created on first use.
 *
 * Keyed on (student, offering): a student who has been promoted gets a new
 * thread rather than continuing the one their previous instructor can read.
 */
export async function getOrCreateConversation(ownerUserId: string): Promise<string> {
  const offering = await activeOfferingForStudent(ownerUserId);
  if (!offering) throw new NoThreadAvailableError();

  const existing = await db.conversation.findUnique({
    where: { student_id_offering_id: { student_id: ownerUserId, offering_id: offering.id } },
    select: { id: true },
  });
  if (existing) return existing.id;

  const created = await db.conversation.create({
    data: { student_id: ownerUserId, offering_id: offering.id },
    select: { id: true },
  });
  return created.id;
}

/**
 * Who staffs a thread: the instructor of its term, or the admin pool when the
 * term is admin-owned (as every backfilled one is).
 */
async function threadStaff(conversationId: string): Promise<{
  recipients: { id: string; email: string; name: string }[];
  isAdminPool: boolean;
}> {
  const conv = await db.conversation.findUnique({
    where: { id: conversationId },
    select: { offering: { select: { instructor: { select: { id: true, email: true, name: true, role: true } } } } },
  });

  const instructor = conv?.offering?.instructor;
  // An admin-owned term keeps the old shared-pool behaviour, so legacy threads
  // continue to reach whoever was already watching them.
  if (!instructor || instructor.role === "ADMIN") {
    const admins = await db.user.findMany({
      where: { role: "ADMIN" },
      select: { id: true, email: true, name: true },
    });
    return { recipients: admins, isAdminPool: true };
  }

  return {
    recipients: [{ id: instructor.id, email: instructor.email, name: instructor.name }],
    isAdminPool: false,
  };
}

// ── Reads ───────────────────────────────────────────────────────────────────────

/** Student/classadmin view of their own thread. Marks admin→student messages read. */
export async function getStudentThread(
  ownerUserId: string,
): Promise<{ conversationId: string; messages: ChatMessageDTO[] }> {
  const conversationId = await getOrCreateConversation(ownerUserId);

  const messages = await db.chatMessage.findMany({
    where: { conversation_id: conversationId },
    select: messageSelect,
    orderBy: { created_at: "asc" },
  });

  await markRead(conversationId, "student");

  return { conversationId, messages };
}

/**
 * Staff inbox — threads ordered by most recent activity.
 *
 * An attendant sees only threads belonging to terms they teach, including
 * finished ones (their own record); admin sees every thread.
 */
export async function listConversations(scope: OfferingScope): Promise<ConversationSummary[]> {
  const rows = await db.conversation.findMany({
    where: offeringWhere(scope),
    select: {
      id: true,
      last_message_at: true,
      last_message_preview: true,
      admin_unread: true,
      student: {
        select: {
          id: true,
          name: true,
          roll_number: true,
          section: { select: { name: true } },
        },
      },
    },
    orderBy: { last_message_at: "desc" },
  });

  return rows.map((r) => ({
    id: r.id,
    last_message_at: r.last_message_at,
    last_message_preview: r.last_message_preview,
    admin_unread: r.admin_unread,
    student: {
      id: r.student.id,
      name: r.student.name,
      roll_number: r.student.roll_number,
      section: r.student.section?.name ?? null,
    },
  }));
}

/**
 * Staff view of a single thread. Marks student→staff messages read.
 *
 * Returns null when the thread is outside the caller's scope, so an attendant
 * probing ids cannot tell an inaccessible thread from a non-existent one.
 */
export async function getAdminThread(conversationId: string, scope: OfferingScope): Promise<{
  conversationId: string;
  student: { id: string; name: string; roll_number: string | null; section: string | null };
  messages: ChatMessageDTO[];
} | null> {
  const conversation = await db.conversation.findUnique({
    where: { id: conversationId },
    select: {
      id: true,
      offering_id: true,
      student: {
        select: {
          id: true,
          name: true,
          roll_number: true,
          section: { select: { name: true } },
        },
      },
    },
  });
  if (!conversation) return null;
  // Out of scope reads as "not found" rather than "forbidden", so probing ids
  // cannot be used to discover another instructor's threads.
  if (!canReachOffering(scope, conversation.offering_id ?? "")) return null;

  const messages = await db.chatMessage.findMany({
    where: { conversation_id: conversationId },
    select: messageSelect,
    orderBy: { created_at: "asc" },
  });

  await markRead(conversationId, "admin");

  return {
    conversationId,
    student: {
      id: conversation.student.id,
      name: conversation.student.name,
      roll_number: conversation.student.roll_number,
      section: conversation.student.section?.name ?? null,
    },
    messages,
  };
}

/**
 * Resets the unread counter for one side and stamps read_at on the messages it
 * just consumed (the ones sent by the OTHER side).
 */
export async function markRead(
  conversationId: string,
  scope: "admin" | "student",
): Promise<void> {
  const now = new Date();
  // Staff read → messages from students/classadmins become read.
  // Student reads → messages from either staff role become read; a thread can
  // hold replies from both an admin and the instructor.
  const senderRoleFilter =
    scope === "admin"
      ? { in: ["STUDENT", "CLASSADMIN"] as Role[] }
      : { in: ["ADMIN", "LAB_ATTENDANT"] as Role[] };

  await db.$transaction([
    db.conversation.update({
      where: { id: conversationId },
      data: scope === "admin" ? { admin_unread: 0 } : { student_unread: 0 },
    }),
    db.chatMessage.updateMany({
      where: { conversation_id: conversationId, read_at: null, sender_role: senderRoleFilter },
      data: { read_at: now },
    }),
  ]);
}

// ── Send ──────────────────────────────────────────────────────────────────────

export interface SendMessageParams {
  /** Admin-reply path — target an existing conversation by id. */
  conversationId?: string;
  /** Student path — the conversation owner's user id (created on first send). */
  ownerUserId?: string;
  senderId: string;
  senderRole: Role;
  body: string;
  ipAddress: string;
}

export async function sendMessage(params: SendMessageParams): Promise<ChatMessageDTO> {
  const { senderId, senderRole, body, ipAddress } = params;

  // 1. Resolve the conversation.
  let conversationId = params.conversationId;
  if (!conversationId) {
    if (!params.ownerUserId) throw new Error("conversationId or ownerUserId is required");
    conversationId = await getOrCreateConversation(params.ownerUserId);
  }

  // Direction is staff-vs-student, not admin-vs-student: an attendant replying
  // is on the same side of the thread as an admin replying.
  const isFromStaff = senderRole === "ADMIN" || senderRole === "LAB_ATTENDANT";
  const recipientScope: "admin" | "student" = isFromStaff ? "student" : "admin";

  // 2. Persist message + bump conversation atomically.
  const message = await db.$transaction(async (tx) => {
    const created = await tx.chatMessage.create({
      data: {
        conversation_id: conversationId!,
        sender_id: senderId,
        sender_role: senderRole,
        body,
      },
      select: messageSelect,
    });

    await tx.conversation.update({
      where: { id: conversationId! },
      data: {
        last_message_at: created.created_at,
        last_message_preview: preview(body),
        ...(isFromStaff
          ? { student_unread: { increment: 1 } }
          : { admin_unread: { increment: 1 } }),
      },
    });

    return created;
  });

  // Steps 3–5 run AFTER the response is flushed (next/server `after`), so the
  // sender never waits on realtime fan-out, SMTP email, or the audit write. The
  // message is already persisted, so these are pure best-effort side-effects.
  const convId = conversationId;
  const dto = {
    id: message.id,
    conversation_id: message.conversation_id,
    sender_id: message.sender_id,
    sender_role: message.sender_role as "STUDENT" | "CLASSADMIN" | "LAB_ATTENDANT" | "ADMIN",
    body: message.body,
    created_at: message.created_at.toISOString(),
  };

  afterResponse(async () => {
    // 3. Realtime fan-out.
    try {
      await broadcastNewMessage(convId, dto);
      if (!isFromStaff) {
        const { recipients, isAdminPool } = await threadStaff(convId);
        await signalStaffInbox(convId, isAdminPool ? [] : recipients.map((r) => r.id));
      }
    } catch (err) {
      console.warn("[chat] realtime fan-out error — ignoring:", err);
    }
    // 4. Offline email fallback (debounced; SMTP — the slow part).
    try {
      await sendOfflineEmailIfNeeded({ conversationId: convId, recipientScope, senderId, body });
    } catch (err) {
      console.warn("[chat] offline email error — ignoring:", err);
    }
    // 5. Audit.
    try {
      await writeAuditLog({
        actorId: senderId,
        action: "CHAT_MESSAGE_SENT",
        entityType: "conversation",
        entityId: convId,
        metadata: { senderRole, recipientScope },
        ipAddress,
      });
    } catch (err) {
      console.warn("[chat] audit error — ignoring:", err);
    }
  });

  return message;
}

// ── Email fallback ──────────────────────────────────────────────────────────────

async function sendOfflineEmailIfNeeded(args: {
  conversationId: string;
  recipientScope: "admin" | "student";
  senderId: string;
  body: string;
}): Promise<void> {
  const { conversationId, recipientScope, senderId, body } = args;

  if (recipientScope === "admin") {
    // Goes to the instructor who owns this term — or, for an admin-owned term,
    // to the admin pool as before.
    const { recipients: staff, isAdminPool } = await threadStaff(conversationId);
    if (staff.length === 0) return;
    if (await anyStaffOnline(staff.map((a) => a.id))) return;
    if (!(await shouldSendOfflineEmail(conversationId, "admin"))) return;

    const sender = await db.user.findUnique({
      where: { id: senderId },
      select: { name: true, roll_number: true },
    });

    // ADMIN_NOTIFY_EMAIL is a shared inbox for the admin pool only. An
    // instructor is a specific person and is always mailed directly, otherwise
    // their students' messages would land in someone else's inbox.
    const override = isAdminPool ? process.env.ADMIN_NOTIFY_EMAIL?.trim() : undefined;
    const recipients = override ? [override] : staff.map((a) => a.email);

    await Promise.all(
      recipients.map((to) =>
        sendChatNotificationEmail({
          to,
          recipientKind: "admin",
          senderName: sender?.name ?? "A student",
          rollNumber: sender?.roll_number ?? null,
          preview: preview(body),
        }),
      ),
    );
    return;
  }

  // recipientScope === "student" — the conversation owner.
  const conversation = await db.conversation.findUnique({
    where: { id: conversationId },
    select: { student: { select: { id: true, email: true, name: true } } },
  });
  const student = conversation?.student;
  if (!student) return;
  if (await isOnline(student.id)) return;
  if (!(await shouldSendOfflineEmail(conversationId, "student"))) return;

  await sendChatNotificationEmail({
    to: student.email,
    recipientKind: "student",
    senderName: "LabTrack Admin",
    preview: preview(body),
  });
}
