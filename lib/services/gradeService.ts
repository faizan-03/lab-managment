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

/** The per-term grading configuration a grade is computed against. */
export interface OfferingGradeConfig {
  id: string;
  attendance_max_pts: number;
  attendance_weight: number;
  task_weight: number;
  quiz_weight: number;
}

/**
 * Computes a student's grade. Pass `quiz` to include the quiz component;
 * omit/null for the "present grade" (tasks + attendance, rescaled). Returns null
 * if the student has no section.
 */
/**
 * Computes a student's grade for ONE specific term.
 *
 * Works for a finished term as readily as the current one, which is what makes
 * the history view possible: each past term is graded against its own tasks,
 * its own sessions and its own weights, exactly as it was when it was running.
 */
export async function computeGradeForOffering(
  userId: string,
  offering: OfferingGradeConfig,
  quiz: { correct: number; total: number } | null = null,
): Promise<GradeResult> {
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

/**
 * The student's grade for their CURRENT term.
 *
 * This is why a promoted student starts from zero: the new offering has no tasks
 * and no sessions yet, so there is nothing to grade — no reset logic required.
 * Their earlier terms still exist and are still readable; they are simply not
 * part of this number.
 */
export async function computeStudentGrade(
  userId: string,
  quiz: { correct: number; total: number } | null = null,
): Promise<GradeResult | null> {
  const offering = await activeOfferingForStudent(userId);
  if (!offering) return null;
  return computeGradeForOffering(userId, offering, quiz);
}
