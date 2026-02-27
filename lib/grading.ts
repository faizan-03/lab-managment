/**
 * lib/grading.ts
 *
 * Pure grade-calculation utilities shared across API routes.
 * No database access — all inputs are plain data.
 *
 * Formula:
 *   Attendance score = sum(attPoints) / (totalSessions × 5) × 100
 *     PRESENT → 4.5 pts, LATE → 3 pts, ABSENT → 0 pts
 *
 *   Task score = sum(score ?? 0) / (totalTasks × 5) × 100
 *     Unscored / pending tasks count as 0 (encourages timely evaluation).
 *
 *   Overall = (taskScore × 0.60) + (attendanceScore × 0.40)
 *
 * Letter thresholds: A ≥ 90 · B ≥ 80 · C ≥ 70 · D ≥ 60 · F < 60
 */

export type LetterGrade = "A" | "B" | "C" | "D" | "F";

export interface GradeResult {
  taskPct:        number;   // 0–100
  attendancePct:  number;   // 0–100
  overallPct:     number;   // 0–100
  letter:         LetterGrade;
  totalTasks:     number;
  scoredTasks:    number;   // tasks with a non-null score
  totalSessions:  number;
}

// ── Attendance point values ────────────────────────────────────────────────────

const ATTENDANCE_POINTS: Record<string, number> = {
  PRESENT: 4.5,
  LATE:    3.0,
  ABSENT:  0.0,
};

// ── Letter grade thresholds ────────────────────────────────────────────────────

export function calcLetterGrade(pct: number): LetterGrade {
  if (pct >= 90) return "A";
  if (pct >= 80) return "B";
  if (pct >= 70) return "C";
  if (pct >= 60) return "D";
  return "F";
}

// ── Main grade calculator ──────────────────────────────────────────────────────

/**
 * Calculates a student's full lab grade from raw evaluation and attendance data.
 *
 * @param evaluations   Array of task evaluation records for the student.
 *                      `score` should be null for unscored/pending tasks.
 * @param attendanceStatuses  Array of attendance status strings for the student.
 * @param totalSessions Total lab sessions held for the section (not just
 *                      sessions the student has a record for). If zero,
 *                      attendance component = 0%.
 */
export function calcGrade(
  evaluations:       { score: number | null }[],
  attendanceStatuses: string[],
  totalSessions:     number,
): GradeResult {
  const totalTasks  = evaluations.length;
  const scoredTasks = evaluations.filter((e) => e.score !== null).length;

  // ── Task score ─────────────────────────────────────────────────────────────
  const taskPointsEarned = evaluations.reduce(
    (sum, e) => sum + (e.score ?? 0),
    0,
  );
  const taskPct =
    totalTasks > 0
      ? Math.round((taskPointsEarned / (totalTasks * 5)) * 100 * 10) / 10
      : 0;

  // ── Attendance score ───────────────────────────────────────────────────────
  const attPointsEarned = attendanceStatuses.reduce(
    (sum, s) => sum + (ATTENDANCE_POINTS[s] ?? 0),
    0,
  );
  const attendancePct =
    totalSessions > 0
      ? Math.round((attPointsEarned / (totalSessions * 5)) * 100 * 10) / 10
      : 0;

  // ── Overall (weighted) ────────────────────────────────────────────────────
  const overallPct =
    Math.round((taskPct * 0.6 + attendancePct * 0.4) * 10) / 10;

  return {
    taskPct,
    attendancePct,
    overallPct,
    letter:        calcLetterGrade(overallPct),
    totalTasks,
    scoredTasks,
    totalSessions,
  };
}
