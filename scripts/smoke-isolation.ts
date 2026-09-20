/**
 * scripts/smoke-isolation.ts
 *
 * End-to-end tenant-isolation test: two lab attendants, each with a class, and
 * a promotion handing one class from the first to the second.
 *
 * This is the test that actually proves the feature. The unit tests assert the
 * shape of a `where` clause; this one asserts that attendant B, after taking
 * over a class, genuinely cannot read what attendant A recorded in it.
 *
 * SAFETY: every entity it creates carries the ZZTEST prefix, nothing
 * pre-existing is read-modify-written, and cleanup runs in `finally`. Global row
 * counts are compared before and after to prove nothing else moved. Cleanup also
 * runs on entry, so a crashed previous run cannot leave residue behind.
 */

import "dotenv/config";
import { db } from "../lib/db/prisma";
import {
  resolveScope, resolveWriteScope, canReachOffering, assertOfferingAccess,
  offeringWhere, rosterWhere, activeOfferingForSection,
} from "../lib/auth/scope";
import {
  createAttendant, createClassWithOffering, createOffering, promoteClass,
  listOfferings, SectionAlreadyTeachingError, setInstructorCourses} from "../lib/services/offeringService";
import { bulkCreateStudents, promoteToClassAdmin } from "../lib/services/userService";
import { upsertCoursePrompt, createCourse } from "../lib/services/courseService";
import { createTask, assignTaskToSections } from "../lib/services/taskService";
import { getAllTasks } from "../lib/db/tasks";
import { getAllSections } from "../lib/db/sections";
import { getAllUsers } from "../lib/db/users";
import {
  assertTaskAccess, assertStudentWritable, assertLabSessionAccess,
  resolveTargetSection, sectionWhere,
} from "../lib/auth/scope";
import { markAttendance } from "../lib/services/attendanceService";
import { submitStudentRequest } from "../lib/services/requestService";

const P = "ZZTEST";
const IP = "127.0.0.1";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  console.log(`  ${ok ? "✓" : "✗"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failed++;
};

/** Removes every ZZTEST-prefixed entity. Safe to run at any point. */
async function cleanup() {
  // Resolve the test users first: their ids are needed to clear the audit rows
  // they authored, which would otherwise hold the user rows hostage.
  const testUsers = await db.user.findMany({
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
  const ids = testUsers.map((u) => u.id);

  // Order matters. Sections cascade to offerings, which cascade to members,
  // assignments and evaluations. Tasks reference their creator, and audit logs
  // reference their actor, so both go before the users themselves.
  await db.section.deleteMany({ where: { name: { startsWith: P } } });
  await db.task.deleteMany({ where: { title: { startsWith: P } } });
  if (ids.length > 0) {
    await db.auditLog.deleteMany({ where: { actor_id: { in: ids } } });
    await db.user.deleteMany({ where: { id: { in: ids } } });
  }
  await db.course.deleteMany({ where: { code: { startsWith: P } } });
}

async function globalCounts() {
  const [users, sections, offerings, courses, members] = await Promise.all([
    db.user.count({ where: { is_active: undefined } }),
    db.section.count(),
    db.classOffering.count(),
    db.course.count(),
    db.offeringMember.count(),
  ]);
  return { users, sections, offerings, courses, members };
}

async function main() {
  console.log("\n── Tenant isolation (creates and removes ZZTEST data) ──\n");

  await cleanup();
  const before = await globalCounts();

  const admin = await db.user.findFirst({ where: { role: "ADMIN" }, select: { id: true } });
  if (!admin) throw new Error("no admin");
  const actor = { createdBy: admin.id, actorId: admin.id, ipAddress: IP };

  // ── Fixtures ──────────────────────────────────────────────────────────────
  const course = await createCourse({
    code: `${P}-101`, name: `${P} Course`, createdBy: admin.id, ipAddress: IP,
  });
  await upsertCoursePrompt({
    courseId: course.id, totalMarks: 5,
    systemPrompt: "Scoring rubric for the isolation test. 0 is nothing, 5 is everything, be fair.",
    actorId: admin.id, ipAddress: IP,
  });

  const A = await createAttendant({ name: `${P} Attendant A`, email: `${P}-a@uog.edu.pk`, notify: false, ...actor });
  const B = await createAttendant({ name: `${P} Attendant B`, email: `${P}-b@uog.edu.pk`, notify: false, ...actor });
  // Instructors may only be given classes in courses assigned to them.
  await setInstructorCourses({ instructorId: A.id, courseIds: [course.id], actorId: admin.id, ipAddress: IP });
  await setInstructorCourses({ instructorId: B.id, courseIds: [course.id], actorId: admin.id, ipAddress: IP });

  const actorA = { userId: A.id, role: "LAB_ATTENDANT" as const };
  const actorB = { userId: B.id, role: "LAB_ATTENDANT" as const };

  const classA = await createClassWithOffering({
    name: `${P} Class A`, batch: "2026", courseId: course.id,
    instructorId: A.id, semester: 3, ...actor,
  });
  const classB = await createClassWithOffering({
    name: `${P} Class B`, batch: "2026", courseId: course.id,
    instructorId: B.id, semester: 3, ...actor,
  });

  await bulkCreateStudents({
    sectionId: classA.sectionId,
    rows: [{ name: `${P} Ann`, roll_number: `${P}-A1` }, { name: `${P} Ben`, roll_number: `${P}-A2` }],
    ...actor,
  });
  await bulkCreateStudents({
    sectionId: classB.sectionId,
    rows: [{ name: `${P} Cia`, roll_number: `${P}-B1` }],
    ...actor,
  });

  console.log("── Roster sync ──");
  const membersA = await db.offeringMember.count({ where: { offering_id: classA.offeringId } });
  check("students joining a taught section enter its roster", membersA === 2, `${membersA} members`);

  // ── Isolation while both are teaching ─────────────────────────────────────
  console.log("\n── Isolation between two attendants ──");
  const scopeA = await resolveScope(actorA);
  const scopeB = await resolveScope(actorB);

  check("A's scope holds exactly his own class",
    scopeA.kind === "offerings" && scopeA.ids.length === 1 && scopeA.ids[0] === classA.offeringId);
  check("B's scope holds exactly his own class",
    scopeB.kind === "offerings" && scopeB.ids.length === 1 && scopeB.ids[0] === classB.offeringId);
  check("A cannot reach B's class", !canReachOffering(scopeA, classB.offeringId));
  check("B cannot reach A's class", !canReachOffering(scopeB, classA.offeringId));

  let denied = false;
  try { await assertOfferingAccess(actorA, classB.offeringId); } catch { denied = true; }
  check("assertOfferingAccess refuses A on B's class", denied);

  const listedA = await listOfferings(scopeA);
  check("A's class list shows only his own", listedA.length === 1 && listedA[0].id === classA.offeringId,
    listedA.map((o) => o.section.name).join(", "));

  // The roster filter is what the students tab will use.
  const rosterA = await db.user.findMany({ where: rosterWhere(scopeA), select: { roll_number: true } });
  check("A's roster excludes B's students", rosterA.length === 2 && !rosterA.some((s) => s.roll_number?.includes("-B")),
    rosterA.map((s) => s.roll_number).join(", "));

  // ── Scoped reads: sections, students, tasks ───────────────────────────────
  console.log("\n── Scoped reads ──");
  const sectionsA = await getAllSections(scopeA);
  check("A's section list holds only his own",
    sectionsA.length === 1 && sectionsA[0].id === classA.sectionId,
    sectionsA.map((x) => x.name).join(", "));

  const usersA = await getAllUsers(scopeA);
  check("A's student list excludes B's students",
    usersA.length === 2 && usersA.every((u) => u.roll_number?.startsWith(`${P}-A`)),
    usersA.map((u) => u.roll_number).join(", "));

  // A sets a task for his own class.
  const taskA = await createTask({
    title: `${P} Task A`, description: "Build something.", deadline: new Date(Date.now() + 864e5),
    courseId: course.id, totalMarks: 5, createdBy: A.id, ipAddress: IP,
  });
  const assigned = await assignTaskToSections({
    taskId: taskA.id, sectionIds: [classA.sectionId], assignedBy: A.id, ipAddress: IP,
  });
  check("assignment attaches to the section's current term", assigned.assigned === 1);
  check("evaluations seeded from the frozen roster", assigned.evaluationsCreated === 2,
    `${assigned.evaluationsCreated} rows`);

  const evalOffering = await db.studentTaskEvaluation.findFirst({
    where: { task_id: taskA.id }, select: { offering_id: true },
  });
  check("evaluations carry the owning offering", evalOffering?.offering_id === classA.offeringId);

  const tasksA = await getAllTasks(scopeA, A.id);
  const tasksB = await getAllTasks(scopeB, B.id);
  check("A sees his own task", tasksA.some((t) => t.id === taskA.id));
  check("B does NOT see A's task", !tasksB.some((t) => t.id === taskA.id),
    `B sees ${tasksB.length} task(s)`);

  let taskDenied = false;
  try { await assertTaskAccess(actorB, taskA.id); } catch { taskDenied = true; }
  check("assertTaskAccess refuses B on A's task", taskDenied);

  // Acting on another instructor's student must be refused.
  const bStudent = await db.user.findFirst({ where: { roll_number: `${P}-B1` }, select: { id: true } });
  let studentDenied = false;
  try { await assertStudentWritable(actorA, bStudent!.id); } catch { studentDenied = true; }
  check("A cannot act on B's student", studentDenied);

  // ── Attendance ────────────────────────────────────────────────────────────
  console.log("\n── Attendance ──");

  // Ann is a CLASSADMIN by this point in a later step, so mark her here while
  // still a student to keep this section focused on isolation.
  const rosterIds = await db.offeringMember.findMany({
    where: { offering_id: classA.offeringId }, select: { student_id: true },
  });
  const marked = await markAttendance({
    sectionId: classA.sectionId,
    classAdminId: A.id,
    sessionDate: "2026-03-02",
    sessionNumber: 1,
    records: rosterIds.map((m) => ({ studentId: m.student_id, status: "PRESENT" as const })),
    ipAddress: IP,
  });
  check("attendance marked against the term", marked.markedCount === 2, `${marked.markedCount} records`);

  const sessionRow = await db.labSession.findFirst({
    where: { section_id: classA.sectionId }, select: { id: true, offering_id: true },
  });
  check("session carries its owning offering", sessionRow?.offering_id === classA.offeringId);

  let sessDenied = false;
  try { await assertLabSessionAccess(actorB, sessionRow!.id); } catch { sessDenied = true; }
  check("B cannot reach a session in A's class", sessDenied);
  await assertLabSessionAccess(actorA, sessionRow!.id);
  check("A can reach his own session", true);

  // resolveTargetSection is what stops an instructor naming someone else's class.
  let targetDenied = false;
  try { await resolveTargetSection(actorA, classB.sectionId); } catch { targetDenied = true; }
  check("A cannot target B's section", targetDenied);
  const resolved = await resolveTargetSection(actorA, classA.sectionId);
  check("A can target his own section", resolved === classA.sectionId);

  // ── Requests ──────────────────────────────────────────────────────────────
  console.log("\n── Requests ──");
  const benId = rosterIds.map((m) => m.student_id)[1];
  await submitStudentRequest({
    type: "DELETE", sectionId: classA.sectionId, requestedBy: A.id,
    payload: { student_id: benId }, ipAddress: IP,
  });

  const aPending = await db.studentRequest.count({
    where: { status: "PENDING", ...offeringWhere(scopeA) },
  });
  const bPending = await db.studentRequest.count({
    where: { status: "PENDING", ...offeringWhere(scopeB) },
  });
  check("the request lands in A's queue", aPending === 1, `${aPending}`);
  check("it does NOT appear in B's queue", bPending === 0, `${bPending}`);

  const aSections = await db.section.findMany({ where: sectionWhere(scopeA), select: { id: true } });
  check("sectionWhere limits A to his own class",
    aSections.length === 1 && aSections[0].id === classA.sectionId);

  // ── One active offering per section ───────────────────────────────────────
  console.log("\n── Database invariant ──");
  let rejected = false;
  try {
    await createOffering({
      sectionId: classA.sectionId, courseId: course.id,
      instructorId: B.id, semester: 5, ...actor,
    });
  } catch (e) { rejected = e instanceof SectionAlreadyTeachingError; }
  check("a second active offering on one section is refused", rejected);

  // ── Promotion: A's class moves to B ───────────────────────────────────────
  console.log("\n── Promotion (A's class → B, new term) ──");
  const ann = await db.user.findFirst({ where: { roll_number: `${P}-A1` }, select: { id: true } });
  await promoteToClassAdmin({ studentId: ann!.id, promotedBy: admin.id, ipAddress: IP });

  const promoted = await promoteClass({
    sectionId: classA.sectionId,
    name: `${P} Class A Yr2`,
    courseId: course.id,
    instructorId: B.id,
    semester: 4,
    ...actor,
  });

  check("roster carried to the new term", promoted.studentsCarried === 2, `${promoted.studentsCarried} students`);
  check("class admin reset to student", promoted.classAdminsReset === 1);
  const annAfter = await db.user.findUnique({ where: { id: ann!.id }, select: { role: true } });
  check("the former class admin is now a STUDENT", annAfter?.role === "STUDENT");

  const closed = await db.classOffering.findUnique({
    where: { id: promoted.closedOfferingId },
    select: { is_active: true, active_key: true, ended_at: true, section_label_snapshot: true },
  });
  check("previous term is closed", closed?.is_active === false && closed?.ended_at !== null);
  check("active_key cleared in lockstep", closed?.active_key === null);
  check("closed term keeps its original class name", closed?.section_label_snapshot === `${P} Class A`,
    closed?.section_label_snapshot);

  const nowActive = await activeOfferingForSection(classA.sectionId);
  check("the new term is the section's active one", nowActive?.id === promoted.newOfferingId);

  // ── The requirement this whole feature exists for ─────────────────────────
  console.log("\n── Forward/backward privacy after handover ──");
  const scopeA2 = await resolveScope(actorA);
  const scopeAWrite = await resolveWriteScope(actorA);
  const scopeB2 = await resolveScope(actorB);

  check("A still READS the term he taught (his own records)",
    canReachOffering(scopeA2, promoted.closedOfferingId));
  check("A can no longer WRITE to that finished term",
    !canReachOffering(scopeAWrite, promoted.closedOfferingId));
  check("A cannot see the term that replaced his",
    !canReachOffering(scopeA2, promoted.newOfferingId));

  check("B owns the new term", canReachOffering(scopeB2, promoted.newOfferingId));
  check("B CANNOT see what A recorded before him", !canReachOffering(scopeB2, promoted.closedOfferingId));

  // Prove it through an actual data query, not just the predicate.
  const bSeesTasks = await getAllTasks(scopeB2, B.id);
  check("B's task list omits the task A set in the old term",
    !bSeesTasks.some((t) => t.id === taskA.id), `${bSeesTasks.length} task(s)`);

  // A finished term's tasks leave the working list for EVERYONE, including the
  // instructor who set them — they belong to a semester nobody is teaching now.
  const aSeesTasks = await getAllTasks(scopeA2, A.id);
  check("A's task list also drops it once the term ended",
    !aSeesTasks.some((t) => t.id === taskA.id), `${aSeesTasks.length} task(s)`);
  const adminSeesTasks = await getAllTasks({ kind: "all" }, admin.id);
  check("and it is off the admin's working list too",
    !adminSeesTasks.some((t) => t.id === taskA.id));

  // Gone from the list, not gone from the record.
  const stillOnRecord = await db.taskAssignment.count({ where: { task_id: taskA.id } });
  check("but the task is still on the closed term's record", stillOnRecord === 1);

  const bSeesEvaluations = await db.studentTaskEvaluation.count({ where: offeringWhere(scopeB2) });
  const bSeesOfferings = await listOfferings(scopeB2);
  check("B's class list omits A's finished term",
    !bSeesOfferings.some((o) => o.id === promoted.closedOfferingId),
    bSeesOfferings.map((o) => `${o.section_label_snapshot}/${o.term}`).join(", "));
  check("B's grade data starts empty", bSeesEvaluations === 0, `${bSeesEvaluations} rows`);

  // ── Cleanup + proof nothing else moved ────────────────────────────────────
  await cleanup();
  const after = await globalCounts();
  console.log("\n── Cleanup ──");
  const clean = JSON.stringify(before) === JSON.stringify(after);
  check("all test data removed, global counts unchanged", clean,
    clean ? JSON.stringify(after) : `before=${JSON.stringify(before)} after=${JSON.stringify(after)}`);

  console.log(`\n${failed === 0 ? "✅ Isolation verified end to end." : `❌ ${failed} check(s) failed.`}\n`);
  if (failed) process.exitCode = 1;
}

main()
  .catch(async (e) => {
    console.error("\n❌ Test threw:", e);
    await cleanup().catch(() => {});
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
