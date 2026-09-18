/**
 * lib/services/gradeService.ts
 *
 * Computes a single student's lab grade for their CURRENT term (its tasks,
 * attendance, weights, and optionally the quiz). Used where a one-off grade is needed —
 * e.g. showing the admin a requester's "present grade" before approving a quiz
 * exemption. Mirrors the grade route's data shape via the shared calcGrade.
 */

import { db } from "@/lib/db/prisma";
import { calcGrade, type GradeResult } from "@/lib/grading";
import { activeOfferingForStudent } from "@/lib/auth/scope";

/**
 * Computes a student's grade. Pass `quiz` to include the quiz component;
 * omit/null for the "present grade" (tasks + attendance, rescaled). Returns null
 * if the student has no section.
 */
export async function computeStudentGrade(
  userId: string,
  quiz: { correct: number; total: number } | null = null,
): Promise<GradeResult | null> {
  // Everything is read from the student's CURRENT term. This is what makes a
  // promoted student start from zero: the new offering has no tasks and no
  // sessions yet, so there is nothing to grade — no reset logic required.
  const offering = await activeOfferingForStudent(userId);
  if (!offering) return null;

  const [assignments, attendanceRows, totalSessions, evalRows] = await Promise.all([
    db.taskAssignment.findMany({
      where:  { offering_id: offering.id },
      select: { task: { select: { id: true, total_marks: true } } },
    }),
    db.attendance.findMany({
      where:  { student_id: userId, lab_session: { offering_id: offering.id } },
      select: { status: true },
    }),
    db.labSession.count({ where: { offering_id: offering.id } }),
    db.studentTaskEvaluation.findMany({
      where:  { student_id: userId, offering_id: offering.id },
      select: { task_id: true, score: true },
    }),
  ]);

  // Every assigned task counts toward the denominator, scored or not.
  const scoreByTask = new Map(evalRows.map((e) => [e.task_id, e.score]));
  const evaluations = assignments.map((a) => ({
    score:       scoreByTask.get(a.task.id) ?? null,
    total_marks: a.task.total_marks,
  }));

  return calcGrade(
    evaluations,
    attendanceRows.map((r) => r.status),
    totalSessions,
    offering.attendance_max_pts,
    quiz,
    {
      attendance: offering.attendance_weight,
      task:       offering.task_weight,
      quiz:       offering.quiz_weight,
    },
  );
}
