/**
 * scripts/smoke-chat.ts
 *
 * Verifies that chat threads belong to a term rather than to a student:
 * messages reach the instructor who owns the class, another instructor cannot
 * read the thread, and a promotion starts a fresh one so the incoming
 * instructor cannot read what was said to the previous one.
 *
 * The final section depends on the composite unique on conversations
 * (student_id, offering_id) — without it the second thread cannot be created.
 *
 * ZZCHAT-prefixed fixtures, removed afterwards, global counts compared.
 */

import "dotenv/config";
import { db } from "../lib/db/prisma";
import { resolveScope } from "../lib/auth/scope";
import {
  getOrCreateConversation, getStudentThread, getAdminThread,
  listConversations, sendMessage, NoThreadAvailableError,
} from "../lib/services/chatService";
import { createCourse, upsertCoursePrompt } from "../lib/services/courseService";
import { createAttendant, createClassWithOffering, promoteClass, setInstructorCourses} from "../lib/services/offeringService";
import { bulkCreateStudents } from "../lib/services/userService";

const P = "ZZCHAT";
const IP = "127.0.0.1";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  console.log(`  ${ok ? "✓" : "✗"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failed++;
};

async function cleanup() {
  const users = await db.user.findMany({
    where: {
      is_active: undefined,
      OR: [
        { email: { contains: P, mode: "insensitive" } },
        { roll_number: { startsWith: P } },
        { name: { startsWith: P } },
      ],
    },
    select: { id: true },
  });
  const ids = users.map((u) => u.id);
  await db.section.deleteMany({ where: { name: { startsWith: P } } });
  if (ids.length > 0) {
    await db.auditLog.deleteMany({ where: { actor_id: { in: ids } } });
    await db.user.deleteMany({ where: { id: { in: ids } } });
  }
  await db.course.deleteMany({ where: { code: { startsWith: P } } });
}

async function counts() {
  const [users, sections, offerings, courses, convos, messages] = await Promise.all([
    db.user.count({ where: { is_active: undefined } }),
    db.section.count(),
    db.classOffering.count(),
    db.course.count(),
    db.conversation.count(),
    db.chatMessage.count(),
  ]);
  return { users, sections, offerings, courses, convos, messages };
}

async function main() {
  console.log("\n── Chat scoped to the term ────────────────────────\n");
  await cleanup();
  const before = await counts();

  const admin = await db.user.findFirst({ where: { role: "ADMIN" }, select: { id: true } });
  if (!admin) throw new Error("no admin");
  const actor = { createdBy: admin.id, actorId: admin.id, ipAddress: IP };

  const course = await createCourse({ code: `${P}-101`, name: `${P} Course`, createdBy: admin.id, ipAddress: IP });
  await upsertCoursePrompt({
    courseId: course.id, totalMarks: 5,
    systemPrompt: "Rubric out of 5 for the chat smoke test. Mark fairly across the scale.",
    actorId: admin.id, ipAddress: IP,
  });

  const A = await createAttendant({ name: `${P} InstA`, email: `${P}-a@uog.edu.pk`, notify: false, ...actor });
  const B = await createAttendant({ name: `${P} InstB`, email: `${P}-b@uog.edu.pk`, notify: false, ...actor });
  // Instructors may only be given classes in courses assigned to them.
  await setInstructorCourses({ instructorId: A.id, courseIds: [course.id], actorId: admin.id, ipAddress: IP });
  await setInstructorCourses({ instructorId: B.id, courseIds: [course.id], actorId: admin.id, ipAddress: IP });

  const actorA = { userId: A.id, role: "LAB_ATTENDANT" as const };
  const actorB = { userId: B.id, role: "LAB_ATTENDANT" as const };

  const clsA = await createClassWithOffering({
    name: `${P} ClassA`, batch: "2026", courseId: course.id,
    instructorId: A.id, semester: 3, ...actor,
  });
  await createClassWithOffering({
    name: `${P} ClassB`, batch: "2026", courseId: course.id,
    instructorId: B.id, semester: 3, ...actor,
  });
  await bulkCreateStudents({
    sectionId: clsA.sectionId, rows: [{ name: `${P} Nia`, roll_number: `${P}-1` }], ...actor,
  });
  const nia = (await db.user.findFirst({ where: { roll_number: `${P}-1` }, select: { id: true } }))!;

  // ── The thread belongs to the term ────────────────────────────────────────
  console.log("── Thread ownership ──");
  const convId = await getOrCreateConversation(nia.id);
  const conv = await db.conversation.findUnique({
    where: { id: convId }, select: { offering_id: true },
  });
  check("thread is attached to the student's current term",
    conv?.offering_id === clsA.offeringId);

  await sendMessage({
    ownerUserId: nia.id, senderId: nia.id, senderRole: "STUDENT",
    body: `${P} hello from the student`, ipAddress: IP,
  });

  // ── Isolation between instructors ─────────────────────────────────────────
  console.log("\n── Isolation ──");
  const scopeA = await resolveScope(actorA);
  const scopeB = await resolveScope(actorB);

  const inboxA = await listConversations(scopeA);
  const inboxB = await listConversations(scopeB);
  check("the owning instructor sees the thread",
    inboxA.some((c) => c.id === convId), `${inboxA.length} thread(s)`);
  check("the other instructor does NOT", !inboxB.some((c) => c.id === convId),
    `${inboxB.length} thread(s)`);

  check("the other instructor cannot open it",
    (await getAdminThread(convId, scopeB)) === null);
  check("the owning instructor can open it",
    (await getAdminThread(convId, scopeA)) !== null);

  // ── Replies are attributed to the person, not flattened to ADMIN ──────────
  console.log("\n── Reply attribution ──");
  await sendMessage({
    conversationId: convId, senderId: A.id, senderRole: "LAB_ATTENDANT",
    body: `${P} reply from the instructor`, ipAddress: IP,
  });
  const reply = await db.chatMessage.findFirst({
    where: { conversation_id: convId, sender_id: A.id },
    select: { sender_role: true },
  });
  check("the reply records the instructor's own role", reply?.sender_role === "LAB_ATTENDANT",
    String(reply?.sender_role));

  const studentView = await getStudentThread(nia.id);
  check("the student sees both messages", studentView.messages.length === 2,
    `${studentView.messages.length} messages`);

  // ── A student with no running class has nobody to write to ────────────────
  console.log("\n── No running class ──");
  const orphan = await db.user.findFirst({
    where: { role: "STUDENT", section_id: null }, select: { id: true },
  });
  if (orphan) {
    let refused = false;
    try { await getOrCreateConversation(orphan.id); }
    catch (e) { refused = e instanceof NoThreadAvailableError; }
    check("a student with no running class cannot open a thread", refused);
  } else {
    console.log("  – skipped (no section-less student in the data)");
  }

  // ── A promotion starts a fresh thread ─────────────────────────────────────
  console.log("\n── After promotion ──");
  const promoted = await promoteClass({
    sectionId: clsA.sectionId, courseId: course.id, instructorId: B.id,
    semester: 4, ...actor,
  });

  let newConvId: string | null = null;
  let createFailed: string | null = null;
  try {
    newConvId = await getOrCreateConversation(nia.id);
  } catch (e) {
    // Prisma messages begin with a newline, so take the first non-empty line.
    const raw = e instanceof Error ? e.message : String(e);
    createFailed = raw.split("\n").map((l) => l.trim()).filter(Boolean)[0] ?? raw;
  }

  check("a fresh thread opens for the new term",
    newConvId !== null && newConvId !== convId,
    createFailed ?? `old=${convId.slice(0, 8)} new=${newConvId?.slice(0, 8)}`);

  if (newConvId) {
    const scopeB2 = await resolveScope(actorB);
    const scopeA2 = await resolveScope(actorA);
    check("the incoming instructor gets the new thread",
      (await getAdminThread(newConvId, scopeB2)) !== null);
    check("the incoming instructor CANNOT read the previous one",
      (await getAdminThread(convId, scopeB2)) === null);
    check("the previous instructor keeps their own thread",
      (await getAdminThread(convId, scopeA2)) !== null);
    check("and cannot read the new one",
      (await getAdminThread(newConvId, scopeA2)) === null);
    void promoted;
  }

  // ── Cleanup ───────────────────────────────────────────────────────────────
  await cleanup();
  const after = await counts();
  console.log("\n── Cleanup ──");
  const clean = JSON.stringify(before) === JSON.stringify(after);
  check("fixtures removed, global counts unchanged", clean,
    clean ? JSON.stringify(after) : `before=${JSON.stringify(before)} after=${JSON.stringify(after)}`);

  console.log(`\n${failed === 0 ? "✅ Chat scoping verified." : `❌ ${failed} check(s) failed.`}\n`);
  if (failed) process.exitCode = 1;
}

main()
  .catch(async (e) => {
    console.error("\n❌ Threw:", e);
    await cleanup().catch(() => {});
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
