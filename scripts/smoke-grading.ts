/**
 * scripts/smoke-grading.ts
 *
 * Verifies the variable-marks grade model against live data.
 *
 * The first section is the one that matters: every existing student's grade must
 * come out exactly as it did under the old fixed-5 formula. The legacy cohort's
 * tasks are all worth 5, so sum(total_marks) == totalTasks × 5 and the two
 * calculations must agree to the digit. A mismatch means the migration silently
 * moved real grades.
 *
 * The rest builds a throwaway class with mixed 5- and 10-mark tasks to prove the
 * denominator and the per-offering weights actually work. All ZZGRADE-prefixed
 * fixtures are removed afterwards and global row counts are compared.
 */

import "dotenv/config";
import { db } from "../lib/db/prisma";
import { calcGrade } from "../lib/grading";
import { computeStudentGrade } from "../lib/services/gradeService";
import { createCourse, upsertCoursePrompt } from "../lib/services/courseService";
import { createAttendant, createClassWithOffering, promoteClass, updateOfferingSettings, setInstructorCourses} from "../lib/services/offeringService";
import { bulkCreateStudents } from "../lib/services/userService";
import { createTask, assignTaskToSections } from "../lib/services/taskService";
import { markAttendance } from "../lib/services/attendanceService";

const P = "ZZGRADE";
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
  const [users, sections, offerings, courses, tasks] = await Promise.all([
    db.user.count({ where: { is_active: undefined } }),
    db.section.count(),
    db.classOffering.count(),
    db.course.count(),
    db.task.count(),
  ]);
  return { users, sections, offerings, courses, tasks };
}

async function main() {
  console.log("\n── Grading model ──────────────────────────────────\n");
  await cleanup();
  const before = await counts();

  const admin = await db.user.findFirst({ where: { role: "ADMIN" }, select: { id: true } });
  if (!admin) throw new Error("no admin");
  const actor = { createdBy: admin.id, actorId: admin.id, ipAddress: IP };

  // ── 1. Regression: real students' grades must not have moved ──────────────
  console.log("── Regression against the live cohort ──");
  const realStudents = await db.user.findMany({
    where: { role: { in: ["STUDENT", "CLASSADMIN"] }, section_id: { not: null } },
    select: { id: true, roll_number: true, section_id: true },
    take: 25,
  });

  let compared = 0;
  let drifted = 0;
  for (const s of realStudents) {
    const offering = await db.classOffering.findUnique({
      where: { active_key: s.section_id! },
      select: { id: true, attendance_max_pts: true, attendance_weight: true, task_weight: true, quiz_weight: true },
    });
    if (!offering) continue;

    const [assignments, evalRows, attRows, totalSessions] = await Promise.all([
      db.taskAssignment.findMany({ where: { offering_id: offering.id }, select: { task: { select: { id: true, total_marks: true } } } }),
      db.studentTaskEvaluation.findMany({ where: { student_id: s.id, offering_id: offering.id }, select: { task_id: true, score: true } }),
      db.attendance.findMany({ where: { student_id: s.id, lab_session: { offering_id: offering.id } }, select: { status: true } }),
      db.labSession.count({ where: { offering_id: offering.id } }),
    ]);

    const scoreByTask = new Map(evalRows.map((e) => [e.task_id, e.score]));
    const statuses = attRows.map((r) => r.status);

    // OLD formula: every task worth exactly 5, fixed 20/40/40 weights.
    const oldEvals = assignments.map((a) => ({ score: scoreByTask.get(a.task.id) ?? null, total_marks: 5 }));
    const oldGrade = calcGrade(oldEvals, statuses, totalSessions, 5, null, { attendance: 20, task: 40, quiz: 40 });

    // NEW path: each task's own worth and the offering's configured weights.
    const newGrade = await computeStudentGrade(s.id);
    if (!newGrade) continue;

    compared++;
    if (Math.abs(oldGrade.overallPct - newGrade.overallPct) > 0.001) {
      drifted++;
      if (drifted <= 3) {
        console.log(`      ${s.roll_number}: old ${oldGrade.overallPct}% vs new ${newGrade.overallPct}%`);
      }
    }
  }
  check("live grades identical under the new model", drifted === 0, `${compared} students compared, ${drifted} drifted`);

  const allFive = await db.task.count({ where: { total_marks: { not: 5 } } });
  check("legacy tasks are all still worth 5", allFive === 0, `${allFive} tasks differ`);

  // ── 2. Mixed marks ────────────────────────────────────────────────────────
  console.log("\n── Mixed 5- and 10-mark tasks ──");
  const course = await createCourse({ code: `${P}-101`, name: `${P} Course`, createdBy: admin.id, ipAddress: IP });
  for (const m of [5, 10]) {
    await upsertCoursePrompt({
      courseId: course.id, totalMarks: m,
      systemPrompt: `Rubric out of ${m}. Zero is nothing, ${m} is everything, mark fairly and consistently.`,
      actorId: admin.id, ipAddress: IP,
    });
  }

  const inst = await createAttendant({ name: `${P} Inst`, email: `${P}-i@uog.edu.pk`, notify: false, ...actor });
  // Instructors may only be given classes in courses assigned to them.
  await setInstructorCourses({ instructorId: inst.id, courseIds: [course.id], actorId: admin.id, ipAddress: IP });

  const cls = await createClassWithOffering({
    name: `${P} Class`, batch: "2026", courseId: course.id,
    instructorId: inst.id, semester: 3, ...actor,
  });
  await bulkCreateStudents({
    sectionId: cls.sectionId, rows: [{ name: `${P} Sam`, roll_number: `${P}-1` }], ...actor,
  });
  const sam = (await db.user.findFirst({ where: { roll_number: `${P}-1` }, select: { id: true } }))!;

  const deadline = new Date(Date.now() + 864e5);
  const t5 = await createTask({ title: `${P} T5`, description: "d", deadline, courseId: course.id, totalMarks: 5, createdBy: inst.id, ipAddress: IP });
  const t10 = await createTask({ title: `${P} T10`, description: "d", deadline, courseId: course.id, totalMarks: 10, createdBy: inst.id, ipAddress: IP });
  for (const t of [t5, t10]) {
    await assignTaskToSections({ taskId: t.id, sectionIds: [cls.sectionId], assignedBy: inst.id, ipAddress: IP });
  }

  // Full marks on the 10, zero on the 5 → 10/15 = 66.7% of the task component.
  await db.studentTaskEvaluation.updateMany({ where: { task_id: t10.id, student_id: sam.id }, data: { score: 10, status: "COMPLETE" } });
  await db.studentTaskEvaluation.updateMany({ where: { task_id: t5.id, student_id: sam.id }, data: { score: 0, status: "INCOMPLETE" } });

  let g = await computeStudentGrade(sam.id);
  check("task denominator sums each task's worth", g?.taskPointsPossible === 15, `possible=${g?.taskPointsPossible}`);
  check("earned points are summed across scales", g?.taskPointsEarned === 10, `earned=${g?.taskPointsEarned}`);
  check("task percentage uses the combined scale", Math.abs((g?.taskPct ?? 0) - 66.7) < 0.05, `${g?.taskPct}%`);

  // With no sessions and no quiz, tasks alone carry the grade.
  check("tasks alone carry the grade when nothing else exists", Math.abs((g?.overallPct ?? 0) - 66.7) < 0.05, `${g?.overallPct}%`);

  // ── 3. Attendance folds in ────────────────────────────────────────────────
  await markAttendance({
    sectionId: cls.sectionId, classAdminId: inst.id, sessionDate: "2026-03-02",
    sessionNumber: 1, records: [{ studentId: sam.id, status: "PRESENT" }], ipAddress: IP,
  });
  g = await computeStudentGrade(sam.id);
  // 20×1.0 + 40×0.667 = 20 + 26.7 = 46.7 out of 60 → 77.8%
  check("attendance folds in at its weight", Math.abs((g?.overallPct ?? 0) - 77.8) < 0.2, `${g?.overallPct}%`);

  // ── 4. Per-offering weights ───────────────────────────────────────────────
  console.log("\n── Per-offering weights ──");
  await updateOfferingSettings({
    offeringId: cls.offeringId,
    data: { attendance_weight: 80, task_weight: 20, quiz_weight: 0 },
    actorId: admin.id, ipAddress: IP,
  });
  g = await computeStudentGrade(sam.id);
  // 80×1.0 + 20×0.667 = 93.3 out of 100
  check("reweighting shifts the grade", Math.abs((g?.overallPct ?? 0) - 93.3) < 0.2, `${g?.overallPct}%`);
  check("weights are reported back", g?.weights.attendance === 80 && g?.weights.task === 20);

  await updateOfferingSettings({
    offeringId: cls.offeringId,
    data: { attendance_weight: 0, task_weight: 100, quiz_weight: 0 },
    actorId: admin.id, ipAddress: IP,
  });
  g = await computeStudentGrade(sam.id);
  check("a zero weight removes its component", Math.abs((g?.overallPct ?? 0) - 66.7) < 0.05, `${g?.overallPct}%`);

  // ── 5. Promotion resets the grade without deleting anything ───────────────
  console.log("\n── Promotion resets the grade ──");
  const beforePromote = (await computeStudentGrade(sam.id))!;
  const promoted = await promoteClass({
    sectionId: cls.sectionId, courseId: course.id, instructorId: inst.id,
    semester: 4, ...actor,
  });
  const afterPromote = await computeStudentGrade(sam.id);

  check("grade was non-zero before promotion", beforePromote.overallPct > 0, `${beforePromote.overallPct}%`);
  check("grade restarts at zero in the new term", afterPromote?.overallPct === 0, `${afterPromote?.overallPct}%`);
  check("new term has no tasks to grade", afterPromote?.taskPointsPossible === 0);

  // Nothing was deleted — the old term still holds the record.
  const oldEvalCount = await db.studentTaskEvaluation.count({
    where: { student_id: sam.id, offering_id: cls.offeringId },
  });
  check("previous term's marks are still on record", oldEvalCount === 2, `${oldEvalCount} rows`);
  check("previous term is closed, not erased", Boolean(promoted.closedOfferingId));

  // ── Cleanup ───────────────────────────────────────────────────────────────
  await cleanup();
  const after = await counts();
  console.log("\n── Cleanup ──");
  const clean = JSON.stringify(before) === JSON.stringify(after);
  check("fixtures removed, global counts unchanged", clean,
    clean ? JSON.stringify(after) : `before=${JSON.stringify(before)} after=${JSON.stringify(after)}`);

  console.log(`\n${failed === 0 ? "✅ Grading model verified." : `❌ ${failed} check(s) failed.`}\n`);
  if (failed) process.exitCode = 1;
}

main()
  .catch(async (e) => {
    console.error("\n❌ Threw:", e);
    await cleanup().catch(() => {});
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
