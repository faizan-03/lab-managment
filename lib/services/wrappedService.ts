/**
 * lib/services/wrappedService.ts
 *
 * Builds a student's personal "Lab Wrapped" recap. Reuses calcGrade + the
 * leaderboard standing. Respects GradeSettings visibility — grade fields are
 * omitted when the admin has grades hidden.
 */

import { calcGrade, type GradeResult } from "@/lib/grading";
import { db } from "@/lib/db/prisma";
import { getStudentStanding, type StudentStanding } from "@/lib/services/leaderboardService";
import { getQuizStatusFor } from "@/lib/services/quizService";

export interface WrappedData {
  student: { name: string; rollNumber: string | null; section: string | null };
  attendance: { present: number; late: number; absent: number; total: number; pct: number };
  tasks: { complete: number; incomplete: number; pending: number; total: number; scored: number; bestScore: number | null };
  // Present only when grades are visible.
  grade: { overallPct: number; taskPct: number; attendancePct: number; quizPct: number; quizTaken: boolean; letter: string } | null;
  standing: StudentStanding | null;
  badges: string[];
}

export async function getStudentWrapped(userId: string): Promise<WrappedData | null> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, roll_number: true, section_id: true, section: { select: { name: true } } },
  });
  if (!user) return null;

  const settings = await db.gradeSettings.upsert({
    where: { id: "singleton" },
    update: {},
    create: { id: "singleton" },
  });

  const sectionId = user.section_id;
  const [sessions, taskAssignments, attRows, evalRows, quizMap] = await Promise.all([
    sectionId ? db.labSession.count({ where: { section_id: sectionId } }) : Promise.resolve(0),
    sectionId
      ? db.taskAssignment.findMany({
          where:  { section_id: sectionId },
          select: { task: { select: { id: true, total_marks: true } } },
        })
      : Promise.resolve([] as { task: { id: string; total_marks: number } }[]),
    db.attendance.findMany({ where: { student_id: userId }, select: { status: true } }),
    db.studentTaskEvaluation.findMany({ where: { student_id: userId }, select: { task_id: true, status: true, score: true } }),
    getQuizStatusFor([userId]),
  ]);
  const quiz = quizMap.get(userId) ?? null;

  const totalSessions = sessions;
  const totalTasks = taskAssignments.length;

  // Attendance counts.
  let present = 0, late = 0, absent = 0;
  for (const r of attRows) {
    if (r.status === "PRESENT") present++;
    else if (r.status === "LATE") late++;
    else absent++;
  }

  // Task counts + best score.
  let complete = 0, incomplete = 0, pending = 0, scored = 0;
  let bestScore: number | null = null;
  for (const r of evalRows) {
    if (r.status === "COMPLETE") complete++;
    else if (r.status === "INCOMPLETE") incomplete++;
    else pending++;
    if (r.score !== null) {
      scored++;
      bestScore = bestScore === null ? r.score : Math.max(bestScore, r.score);
    }
  }

  // Grade: one entry per assigned task, carrying that task's own worth. No
  // padding needed now that the assignment list is the source of truth.
  const scoreByTask = new Map(evalRows.map((r) => [r.task_id, r.score]));
  const evals = taskAssignments.map((a) => ({
    score:       scoreByTask.get(a.task.id) ?? null,
    total_marks: a.task.total_marks,
  }));
  const g: GradeResult = calcGrade(evals, attRows.map((r) => r.status), totalSessions, settings.attendance_max_pts, quiz);

  const gradesVisible = settings.is_visible;
  const standing = await getStudentStanding(userId);

  const badges: string[] = [];
  if (gradesVisible && g.letter === "A") badges.push("⭐ A Grade");
  if (totalSessions > 0 && g.attendancePct >= 100) badges.push("📅 Perfect Attendance");
  if (totalTasks > 0 && g.taskPct >= 100) badges.push("🎯 Task Champion");
  if (standing && standing.rank === 1) badges.unshift("🏆 Top of Class");

  return {
    student: { name: user.name, rollNumber: user.roll_number, section: user.section?.name ?? null },
    attendance: {
      present,
      late,
      absent,
      total: totalSessions,
      pct: totalSessions > 0 ? Math.round(((present + late) / totalSessions) * 100) : 0,
    },
    tasks: { complete, incomplete, pending, total: totalTasks, scored, bestScore },
    grade: gradesVisible
      ? { overallPct: g.overallPct, taskPct: g.taskPct, attendancePct: g.attendancePct, quizPct: g.quizPct, quizTaken: g.quizTaken, letter: g.letter }
      : null,
    standing,
    badges,
  };
}
