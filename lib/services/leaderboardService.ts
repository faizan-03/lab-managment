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
import { getQuizStatusFor } from "@/lib/services/quizService";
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

  // Per-section totals.
  const [sessionGroups, taskGroups, attRows, evalRows, quizByStudent] = await Promise.all([
    db.labSession.groupBy({ by: ["section_id"], where: { section_id: { in: sectionIds } }, _count: { _all: true } }),
    db.taskAssignment.groupBy({ by: ["section_id"], where: { section_id: { in: sectionIds } }, _count: { _all: true } }),
    db.attendance.findMany({ where: { student_id: { in: memberIds } }, select: { student_id: true, status: true } }),
    db.studentTaskEvaluation.findMany({ where: { student_id: { in: memberIds } }, select: { student_id: true, score: true, submitted_at: true } }),
    getQuizStatusFor(memberIds),
  ]);

  const sessionsBySection: Record<string, number> = {};
  for (const g of sessionGroups) sessionsBySection[g.section_id] = g._count._all;
  const tasksBySection: Record<string, number> = {};
  for (const g of taskGroups) tasksBySection[g.section_id] = g._count._all;

  const attByStudent: Record<string, string[]> = {};
  for (const r of attRows) (attByStudent[r.student_id] ??= []).push(r.status);
  const evalByStudent: Record<string, { score: number | null }[]> = {};
  // Earliest task submission per student — the primary tie-breaker.
  const firstSubmitByStudent: Record<string, number> = {};
  for (const r of evalRows) {
    (evalByStudent[r.student_id] ??= []).push({ score: r.score });
    if (r.submitted_at) {
      const t = r.submitted_at.getTime();
      if (firstSubmitByStudent[r.student_id] === undefined || t < firstSubmitByStudent[r.student_id]) {
        firstSubmitByStudent[r.student_id] = t;
      }
    }
  }

  const graded = members.map((m) => {
    const sId = m.section_id!;
    const totalTasks = tasksBySection[sId] ?? 0;
    const totalSessions = sessionsBySection[sId] ?? 0;

    let evals = evalByStudent[m.id] ?? [];
    if (evals.length < totalTasks) {
      evals = [...evals, ...Array(totalTasks - evals.length).fill({ score: null })];
    }

    const grade = calcGrade(evals, attByStudent[m.id] ?? [], totalSessions, maxPts, quizByStudent.get(m.id) ?? null);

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
      // Tie-break fields (not part of RankedStudent — stripped below).
      firstSubmit: firstSubmitByStudent[m.id] ?? Number.POSITIVE_INFINITY,
      sectionTasks: totalTasks,
    };
  });

  // Sort: overall % (desc) → earliest task submission (asc) → section with more tasks (desc).
  graded.sort((a, b) => {
    if (b.overallPct !== a.overallPct) return b.overallPct - a.overallPct;
    if (a.firstSubmit !== b.firstSubmit) return a.firstSubmit - b.firstSubmit;
    return b.sectionTasks - a.sectionTasks;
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
