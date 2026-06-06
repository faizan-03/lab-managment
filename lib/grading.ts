/**
 * lib/grading.ts
 *
 * Pure grade-calculation utilities shared across API routes and services.
 * No database access — all inputs are plain data.
 *
 * Fixed-weight model (out of 100):
 *   Attendance  20   Tasks  40   Quiz  40
 *
 *   attFrac  = (PRESENT×max + LATE×max×0.6) / (totalSessions × max)   // 0..1
 *   taskFrac = sum(score ?? 0) / (totalTasks × 5)                      // 0..1
 *   quizFrac = correct / quizTotal                                     // 0..1
 *
 *   Only "available" components count (a component whose denominator is 0 — no
 *   sessions, no tasks — or the quiz before it's taken — is dropped and the
 *   remaining weights are rescaled to 100). This makes attendance a fixed weight
 *   regardless of how many sessions a section held, and lets a student's grade be
 *   computed on tasks+attendance until the quiz folds in.
 *
 *   overall  = Σ(weight × frac) / Σ(weight) × 100
 *
 * Letter thresholds: A ≥ 90 · B ≥ 80 · C ≥ 70 · D ≥ 60 · F < 60
 */

export type LetterGrade = "A" | "B" | "C" | "D" | "F";

/** Fixed component weights (out of 100). Quiz == Tasks by design. */
export const ATTENDANCE_WEIGHT = 20;
export const TASK_WEIGHT = 40;
export const QUIZ_WEIGHT = 40;

export interface GradeResult {
  taskPct:           number;   // 0–100
  attendancePct:     number;   // 0–100
  quizPct:           number;   // 0–100 (0 when not taken)
  quizTaken:         boolean;
  overallPct:        number;   // 0–100 (weighted, rescaled over available components)
  letter:            LetterGrade;
  totalTasks:        number;
  scoredTasks:       number;   // tasks with a non-null score
  totalSessions:     number;
  attendanceMaxPts:  number;   // max points per session (admin-configurable)
}

// ── Letter grade thresholds ────────────────────────────────────────────────────

export function calcLetterGrade(pct: number): LetterGrade {
  if (pct >= 90) return "A";
  if (pct >= 80) return "B";
  if (pct >= 70) return "C";
  if (pct >= 60) return "D";
  return "F";
}

const toPct1 = (frac: number): number => Math.round(frac * 1000) / 10; // fraction → % (1 dp)

// ── Main grade calculator ──────────────────────────────────────────────────────

/**
 * Calculates a student's full lab grade from raw evaluation, attendance, and quiz data.
 *
 * @param evaluations        Task evaluation records (score null for unscored). Length = totalTasks.
 * @param attendanceStatuses Attendance status strings for the student.
 * @param totalSessions      Total lab sessions held for the section.
 * @param attendanceMaxPts   Max points per session (admin-configurable, default 5).
 * @param quiz               OOP quiz result, or null when the student hasn't taken it yet.
 */
export function calcGrade(
  evaluations:        { score: number | null }[],
  attendanceStatuses: string[],
  totalSessions:      number,
  attendanceMaxPts:   number = 5,
  quiz:               { correct: number; total: number } | null = null,
): GradeResult {
  const totalTasks  = evaluations.length;
  const scoredTasks = evaluations.filter((e) => e.score !== null).length;

  // ── Task fraction (null when the section has no tasks) ────────────────────────
  const taskPointsEarned = evaluations.reduce((sum, e) => sum + (e.score ?? 0), 0);
  const taskFrac = totalTasks > 0 ? taskPointsEarned / (totalTasks * 5) : null;

  // ── Attendance fraction (null when no sessions) ──────────────────────────────
  const presentPts = attendanceMaxPts;
  const latePts    = attendanceMaxPts * 0.6;
  const attPointsEarned = attendanceStatuses.reduce((sum, s) => {
    if (s === "PRESENT") return sum + presentPts;
    if (s === "LATE")    return sum + latePts;
    return sum;
  }, 0);
  const attFrac = totalSessions > 0 ? attPointsEarned / (totalSessions * attendanceMaxPts) : null;

  // ── Quiz fraction (null until taken) ─────────────────────────────────────────
  const quizTaken = Boolean(quiz && quiz.total > 0);
  const quizFrac = quizTaken ? Math.min(1, quiz!.correct / quiz!.total) : null;

  // ── Weighted overall over available components (rescaled to 100) ─────────────
  const comps: { w: number; f: number }[] = [];
  if (attFrac  !== null) comps.push({ w: ATTENDANCE_WEIGHT, f: attFrac });
  if (taskFrac !== null) comps.push({ w: TASK_WEIGHT,       f: taskFrac });
  if (quizFrac !== null) comps.push({ w: QUIZ_WEIGHT,       f: quizFrac });
  const weightSum = comps.reduce((s, c) => s + c.w, 0);
  const overallPct = weightSum > 0
    ? Math.round((comps.reduce((s, c) => s + c.w * c.f, 0) / weightSum) * 1000) / 10
    : 0;

  return {
    taskPct:          taskFrac !== null ? toPct1(taskFrac) : 0,
    attendancePct:    attFrac  !== null ? toPct1(attFrac)  : 0,
    quizPct:          quizFrac !== null ? toPct1(quizFrac) : 0,
    quizTaken,
    overallPct,
    letter:           calcLetterGrade(overallPct),
    totalTasks,
    scoredTasks,
    totalSessions,
    attendanceMaxPts,
  };
}
