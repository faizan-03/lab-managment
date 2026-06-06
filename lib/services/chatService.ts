/**
 * lib/services/chatService.ts
 *
 * Live chat between a STUDENT/CLASSADMIN (one thread each) and the ADMIN pool.
 *
 * Postgres is the source of truth. After a message is persisted we:
 *   1. broadcast it on the per-conversation Realtime channel (instant render),
 *   2. signal the shared admin-inbox channel (signal-only) when a student writes,
 *   3. email the recipient IF they are offline (debounced, see lib/presence).
 *
 * Direction is inferred from the sender's role — admins are a shared pool, so
 * no per-admin recipient is stored.
 */

import { after } from "next/server";
import type { Role } from "@prisma/client";
import { db } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/db/audit";
import { broadcastNewMessage, signalAdminInbox } from "@/lib/realtime/broadcast";
import { anyAdminOnline, isOnline, shouldSendOfflineEmail } from "@/lib/presence";
import { sendChatNotificationEmail } from "@/lib/email/brevo";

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

/** Returns the conversation id for an owning student/classadmin, creating it if needed. */
export async function getOrCreateConversation(ownerUserId: string): Promise<string> {
  const existing = await db.conversation.findUnique({
    where: { student_id: ownerUserId },
    select: { id: true },
  });
  if (existing) return existing.id;

  const created = await db.conversation.create({
    data: { student_id: ownerUserId },
    select: { id: true },
  });
  return created.id;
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

/** Admin inbox — conversations ordered by most recent activity. */
export async function listConversations(): Promise<ConversationSummary[]> {
  const rows = await db.conversation.findMany({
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

/** Admin view of a single thread. Marks student→admin messages read. */
export async function getAdminThread(conversationId: string): Promise<{
  conversationId: string;
  student: { id: string; name: string; roll_number: string | null; section: string | null };
  messages: ChatMessageDTO[];
} | null> {
  const conversation = await db.conversation.findUnique({
    where: { id: conversationId },
    select: {
      id: true,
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
  // Admin reads → messages from students/classadmins become read.
  // Student reads → messages from admins become read.
  const senderRoleFilter =
    scope === "admin"
      ? { in: ["STUDENT", "CLASSADMIN"] as Role[] }
      : { equals: "ADMIN" as Role };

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

  const isFromAdmin = senderRole === "ADMIN";
  const recipientScope: "admin" | "student" = isFromAdmin ? "student" : "admin";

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
        ...(isFromAdmin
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
    sender_role: message.sender_role as "STUDENT" | "CLASSADMIN" | "ADMIN",
    body: message.body,
    created_at: message.created_at.toISOString(),
  };

  after(async () => {
    // 3. Realtime fan-out.
    try {
      await broadcastNewMessage(convId, dto);
      if (!isFromAdmin) await signalAdminInbox(convId);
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
    const admins = await db.user.findMany({
      where: { role: "ADMIN" },
      select: { id: true, email: true, name: true },
    });
    if (admins.length === 0) return;
    if (await anyAdminOnline(admins.map((a) => a.id))) return;
    if (!(await shouldSendOfflineEmail(conversationId, "admin"))) return;

    const sender = await db.user.findUnique({
      where: { id: senderId },
      select: { name: true, roll_number: true },
    });

    // Admin chat alerts go to ADMIN_NOTIFY_EMAIL (a dedicated inbox) when set,
    // otherwise to each ADMIN account's own email. Online-check still uses the
    // real admin accounts above.
    const override = process.env.ADMIN_NOTIFY_EMAIL?.trim();
    const recipients = override ? [override] : admins.map((a) => a.email);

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
