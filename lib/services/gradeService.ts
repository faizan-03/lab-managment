/**
 * lib/services/gradeService.ts
 *
 * Computes a single student's lab grade from live data (section tasks,
 * attendance, and optionally the quiz). Used where a one-off grade is needed —
 * e.g. showing the admin a requester's "present grade" before approving a quiz
 * exemption. Mirrors the grade route's data shape via the shared calcGrade.
 */

import { db } from "@/lib/db/prisma";
import { calcGrade, type GradeResult } from "@/lib/grading";

/**
 * Computes a student's grade. Pass `quiz` to include the quiz component;
 * omit/null for the "present grade" (tasks + attendance, rescaled). Returns null
 * if the student has no section.
 */
export async function computeStudentGrade(
  userId: string,
  quiz: { correct: number; total: number } | null = null,
): Promise<GradeResult | null> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { section_id: true } });
  if (!user?.section_id) return null;
  const sectionId = user.section_id;

  const [settings, taskAssignments, attendanceRows, totalSessions, evalRows] = await Promise.all([
    db.gradeSettings.upsert({ where: { id: "singleton" }, update: {}, create: { id: "singleton" } }),
    db.taskAssignment.findMany({ where: { section_id: sectionId }, select: { task_id: true } }),
    db.attendance.findMany({ where: { student_id: userId, lab_session: { section_id: sectionId } }, select: { status: true } }),
    db.labSession.count({ where: { section_id: sectionId } }),
    db.studentTaskEvaluation.findMany({ where: { student_id: userId }, select: { task_id: true, score: true } }),
  ]);

  const taskIds = taskAssignments.map((a) => a.task_id);
  const evalMap = new Map(evalRows.map((e) => [e.task_id, e.score ?? null]));
  const evaluations = taskIds.map((tid) => ({ score: evalMap.has(tid) ? evalMap.get(tid)! : null }));

  return calcGrade(evaluations, attendanceRows.map((r) => r.status), totalSessions, settings.attendance_max_pts, quiz);
}
