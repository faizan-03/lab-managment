/**
 * scripts/smoke-history.ts
 *
 * Verifies the two halves of the student-facing requirement:
 *
 *   "student can see their previous performance but it will not calculate the
 *    present"
 *
 * — the history lists every term with its own grade intact, while the dashboard
 * grade comes only from the current one. Also checks that the wrap-up module
 * retires per class: the original cohort keeps it, terms created since do not.
 *
 * ZZHIST-prefixed fixtures, removed afterwards, global counts compared.
 */

import "dotenv/config";
import { db } from "../lib/db/prisma";
import { getStudentHistory } from "../lib/services/historyService";
import { computeStudentGrade } from "../lib/services/gradeService";
import { isWrapUpEnabledFor, assertWrapUpOpen, getStudentWrapUpStatus } from "../lib/services/wrapUpService";
import { createCourse, upsertCoursePrompt } from "../lib/services/courseService";
import { createAttendant, createClassWithOffering, promoteClass, setInstructorCourses} from "../lib/services/offeringService";
import { bulkCreateStudents } from "../lib/services/userService";
import { createTask, assignTaskToSections } from "../lib/services/taskService";

const P = "ZZHIST";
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
  await db.task.deleteMany({ where: { title: { startsWith: P } } });
  if (ids.length > 0) {
    await db.auditLog.deleteMany({ where: { actor_id: { in: ids } } });
    await db.user.deleteMany({ where: { id: { in: ids } } });
  }
  await db.course.deleteMany({ where: { code: { startsWith: P } } });
}

async function counts() {
  const [users, sections, offerings, courses, tasks, members] = await Promise.all([
    db.user.count({ where: { is_active: undefined } }),
    db.section.count(),
    db.classOffering.count(),
    db.course.count(),
    db.task.count(),
    db.offeringMember.count(),
  ]);
  return { users, sections, offerings, courses, tasks, members };
}

async function main() {
  console.log("\n── Student history + wrap-up retirement ───────────\n");
  await cleanup();
  const before = await counts();

  const admin = await db.user.findFirst({ where: { role: "ADMIN" }, select: { id: true } });
  if (!admin) throw new Error("no admin");
  const actor = { createdBy: admin.id, actorId: admin.id, ipAddress: IP };

  // ── The existing cohort keeps the wrap-up module ──────────────────────────
  console.log("── Wrap-up retires per class ──");
  const realStudent = await db.user.findFirst({
    where: { role: "STUDENT", section_id: { not: null } },
    select: { id: true, roll_number: true },
  });
  if (realStudent) {
    check("original cohort still has the farewell module",
      await isWrapUpEnabledFor(realStudent.id), realStudent.roll_number ?? "");
  }

  // ── Fixtures: a class created now, which should NOT have it ───────────────
  const course = await createCourse({ code: `${P}-101`, name: `${P} Course`, createdBy: admin.id, ipAddress: IP });
  await upsertCoursePrompt({
    courseId: course.id, totalMarks: 5,
    systemPrompt: "Rubric out of 5 for the history smoke test. Mark fairly across the scale.",
    actorId: admin.id, ipAddress: IP,
  });
  const inst = await createAttendant({ name: `${P} Inst`, email: `${P}-i@uog.edu.pk`, notify: false, ...actor });
  // Instructors may only be given classes in courses assigned to them.
  await setInstructorCourses({ instructorId: inst.id, courseIds: [course.id], actorId: admin.id, ipAddress: IP });

  const cls = await createClassWithOffering({
    name: `${P} Year1`, batch: "2026", courseId: course.id,
    instructorId: inst.id, semester: 3, ...actor,
  });
  await bulkCreateStudents({
    sectionId: cls.sectionId, rows: [{ name: `${P} Rio`, roll_number: `${P}-1` }], ...actor,
  });
  const rio = (await db.user.findFirst({ where: { roll_number: `${P}-1` }, select: { id: true } }))!;

  check("a class created now does NOT run the farewell module",
    (await isWrapUpEnabledFor(rio.id)) === false);

  const status = await getStudentWrapUpStatus(rio.id);
  check("wrap-up status reports it disabled", status.enabled === false && status.open === false);

  let gated = false;
  try { await assertWrapUpOpen(rio.id); } catch { gated = true; }
  check("submitting to a retired module is refused", gated);

  // ── Build a graded first term ─────────────────────────────────────────────
  console.log("\n── First term ──");
  const t1 = await createTask({
    title: `${P} Task 1`, description: "d", deadline: new Date(Date.now() + 864e5),
    courseId: course.id, totalMarks: 5, createdBy: inst.id, ipAddress: IP,
  });
  await assignTaskToSections({ taskId: t1.id, sectionIds: [cls.sectionId], assignedBy: inst.id, ipAddress: IP });
  await db.studentTaskEvaluation.updateMany({
    where: { task_id: t1.id, student_id: rio.id }, data: { score: 4, status: "COMPLETE" },
  });

  const term1Grade = (await computeStudentGrade(rio.id))!;
  check("first term is graded", term1Grade.overallPct === 80, `${term1Grade.overallPct}%`);

  let hist = await getStudentHistory(rio.id);
  check("history shows the running term", hist.terms.length === 1 && hist.terms[0].isCurrent);
  check("current term is named", hist.currentTerm === "Semester 3", hist.currentTerm ?? "null");

  // ── Promote, renaming the class ───────────────────────────────────────────
  console.log("\n── After promotion ──");
  await promoteClass({
    sectionId: cls.sectionId, name: `${P} Year2`, courseId: course.id,
    instructorId: inst.id, semester: 4, ...actor,
  });

  const nowGrade = await computeStudentGrade(rio.id);
  check("dashboard grade restarts at zero", nowGrade?.overallPct === 0, `${nowGrade?.overallPct}%`);

  hist = await getStudentHistory(rio.id);
  check("history now lists both terms", hist.terms.length === 2, `${hist.terms.length} terms`);
  check("newest term is first", hist.terms[0].term === "Semester 4", hist.terms[0].term);
  check("dashboard term is the new one", hist.currentTerm === "Semester 4", hist.currentTerm ?? "null");

  const past = hist.terms.find((t) => !t.isCurrent)!;
  check("the finished term keeps its grade", past.grade?.overallPct === 80, `${past.grade?.overallPct}%`);
  check("its marks are still itemised",
    past.grade?.taskPointsEarned === 4 && past.grade?.taskPointsPossible === 5,
    `${past.grade?.taskPointsEarned}/${past.grade?.taskPointsPossible}`);

  // The section was renamed on promotion; the old term must not adopt the new name.
  check("the finished term shows the class name it had then",
    past.className === `${P} Year1`, past.className);
  check("the running term shows the new name",
    hist.terms[0].className === `${P} Year2`, hist.terms[0].className);
  check("the running term has nothing to grade yet",
    hist.terms[0].grade?.taskPointsPossible === 0);

  // ── A term with grades hidden is listed but withheld ──────────────────────
  console.log("\n── Hidden results ──");
  const closedId = past.offeringId;
  await db.classOffering.update({ where: { id: closedId }, data: { grades_visible: false } });
  hist = await getStudentHistory(rio.id);
  const hidden = hist.terms.find((t) => t.offeringId === closedId)!;
  check("a term with results unpublished is still listed", Boolean(hidden));
  check("but its numbers are withheld", hidden.grade === null);

  // ── Cleanup ───────────────────────────────────────────────────────────────
  await cleanup();
  const after = await counts();
  console.log("\n── Cleanup ──");
  const clean = JSON.stringify(before) === JSON.stringify(after);
  check("fixtures removed, global counts unchanged", clean,
    clean ? JSON.stringify(after) : `before=${JSON.stringify(before)} after=${JSON.stringify(after)}`);

  console.log(`\n${failed === 0 ? "✅ History and wrap-up gating verified." : `❌ ${failed} check(s) failed.`}\n`);
  if (failed) process.exitCode = 1;
}

main()
  .catch(async (e) => {
    console.error("\n❌ Threw:", e);
    await cleanup().catch(() => {});
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
