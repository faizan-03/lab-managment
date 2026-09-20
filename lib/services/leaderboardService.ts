/**
 * lib/services/leaderboardService.ts
 *
 * Rankings for Hall of Fame + each student's own standing in Lab Wrapped.
 * Reuses the pure grade math in lib/grading.ts and the same aggregation shape
 * as the section-report route. Each student is graded within their OWN section
 * (totals differ per section) and ranked globally by overall %.
 */

import { calcGrade, type LetterGrade } from "@/lib/grading";
import { db } from "@/lib/db/prisma";
import { getQuizRankStatsFor } from "@/lib/services/quizService";
import { excludedAuthorIds } from "@/lib/services/quizExemptionService";

export interface RankedStudent {
  rank: number;
  studentId: string;
  name: string;
  rollNumber: string | null;
  section: string | null;
  overallPct: number;
  letter: LetterGrade;
  badges: string[];
}

function letterAtLeastC(letter: LetterGrade): boolean {
  return letter === "A" || letter === "B" || letter === "C";
}

/** Full ranking of all active students, sorted by overall % (desc), rank assigned. */
export async function computeRankings(): Promise<RankedStudent[]> {
  const settings = await db.gradeSettings.upsert({
    where: { id: "singleton" },
    update: {},
    create: { id: "singleton" },
  });
  const maxPts = settings.attendance_max_pts;

  const allMembers = await db.user.findMany({
    where: { role: { in: ["STUDENT", "CLASSADMIN"] }, section_id: { not: null } },
    select: {
      id: true,
      name: true,
      roll_number: true,
      section_id: true,
      section: { select: { name: true } },
    },
  });
  if (allMembers.length === 0) return [];

  // Students who chose to skip the quiz (pending/approved) opt out of the leaderboard.
  const excluded = await excludedAuthorIds();
  const members = allMembers.filter((m) => !excluded.has(m.id));
  if (members.length === 0) return [];

  const sectionIds = [...new Set(members.map((m) => m.section_id!).filter(Boolean))];
  const memberIds = members.map((m) => m.id);

  // Per-section totals + per-student quiz rank stats.
  const [sessionGroups, taskGroups, attRows, evalRows, quizStats] = await Promise.all([
    db.labSession.groupBy({ by: ["section_id"], where: { section_id: { in: sectionIds } }, _count: { _all: true } }),
    // Each section's assigned tasks with their individual worth — the grade
    // denominator is the sum of those, not the task count.
    db.taskAssignment.findMany({
      where:  { section_id: { in: sectionIds } },
      select: { section_id: true, task: { select: { id: true, total_marks: true } } },
    }),
    db.attendance.findMany({ where: { student_id: { in: memberIds } }, select: { student_id: true, status: true } }),
    db.studentTaskEvaluation.findMany({ where: { student_id: { in: memberIds } }, select: { student_id: true, task_id: true, score: true } }),
    getQuizRankStatsFor(memberIds),
  ]);

  const sessionsBySection: Record<string, number> = {};
  for (const g of sessionGroups) sessionsBySection[g.section_id] = g._count._all;
  const tasksBySection: Record<string, { id: string; total_marks: number }[]> = {};
  for (const a of taskGroups) (tasksBySection[a.section_id] ??= []).push(a.task);

  const attByStudent: Record<string, string[]> = {};
  for (const r of attRows) (attByStudent[r.student_id] ??= []).push(r.status);
  // Scores keyed by task so each one can be matched to the task's own worth.
  const scoreByStudentTask = new Map<string, number | null>();
  for (const r of evalRows) scoreByStudentTask.set(`${r.student_id}:${r.task_id}`, r.score);

  // Only students who SUBMITTED a quiz are ranked (a no-quiz 100% student must
  // not sit on the leaderboard). Grades still use the present formula + best score.
  const graded = members
    .filter((m) => quizStats.has(m.id))
    .map((m) => {
      const sId = m.section_id!;
      const sectionTasks = tasksBySection[sId] ?? [];
      const totalSessions = sessionsBySection[sId] ?? 0;
      const qs = quizStats.get(m.id)!;

      // Every assigned task counts, unmarked ones included — no padding needed
      // now that the section's task list is the source of truth.
      const evals = sectionTasks.map((t) => ({
        score:       scoreByStudentTask.get(`${m.id}:${t.id}`) ?? null,
        total_marks: t.total_marks,
      }));

      const grade = calcGrade(evals, attByStudent[m.id] ?? [], totalSessions, maxPts, { correct: qs.bestScore, total: qs.total });

      const badges: string[] = [];
      if (grade.letter === "A") badges.push("⭐ A Grade");
      if (grade.totalSessions > 0 && grade.attendancePct >= 100) badges.push("📅 Perfect Attendance");
      if (grade.totalTasks > 0 && grade.taskPct >= 100) badges.push("🎯 Task Champion");

      return {
        studentId: m.id,
        name: m.name,
        rollNumber: m.roll_number,
        section: m.section?.name ?? null,
        overallPct: grade.overallPct,
        letter: grade.letter,
        badges,
        // Tie-break fields (quiz-merit; stripped below).
        attempts: qs.attemptsUsed,
        violations: qs.violations,
        bestAttemptMs: qs.bestAttemptMs,
      };
    });

  // Sort: overall % desc → fewer attempts → fewer violations → faster best attempt.
  graded.sort((a, b) => {
    if (b.overallPct !== a.overallPct) return b.overallPct - a.overallPct;
    if (a.attempts !== b.attempts) return a.attempts - b.attempts;
    if (a.violations !== b.violations) return a.violations - b.violations;
    return a.bestAttemptMs - b.bestAttemptMs;
  });

  return graded.map((g, i) => {
    const ranked: RankedStudent = {
      rank: i + 1,
      studentId: g.studentId,
      name: g.name,
      rollNumber: g.rollNumber,
      section: g.section,
      overallPct: g.overallPct,
      letter: g.letter,
      badges: g.badges,
    };
    if (i === 0) ranked.badges = ["🏆 Top of Class", ...ranked.badges];
    return ranked;
  });
}

/** Hall of Fame caps the board at the top N qualifying students. */
export const HALL_OF_FAME_LIMIT = 30;

/**
 * Hall of Fame — the top 30 students with grade C or above (below-C hidden),
 * with their name and final grade. Rank reflects true standing across the full
 * cohort; only the leading 30 of those who qualify are returned.
 */
export async function getHallOfFame(): Promise<RankedStudent[]> {
  const all = await computeRankings();
  return all.filter((s) => letterAtLeastC(s.letter)).slice(0, HALL_OF_FAME_LIMIT);
}

export interface StudentStanding {
  rank: number;
  total: number;
  percentile: number; // top X% (1 = best)
}

/** A single student's own standing — never exposes other students. */
export async function getStudentStanding(studentId: string): Promise<StudentStanding | null> {
  const all = await computeRankings();
  const total = all.length;
  const me = all.find((s) => s.studentId === studentId);
  if (!me || total === 0) return null;
  return {
    rank: me.rank,
    total,
    percentile: Math.max(1, Math.round((me.rank / total) * 100)),
  };
}
