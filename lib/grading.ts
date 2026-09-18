/**
 * lib/grading.ts
 *
 * Pure grade-calculation utilities shared across API routes and services.
 * No database access — all inputs are plain data.
 *
 * Weighted model. Weights default to Attendance 20 / Tasks 40 / Quiz 40 but are
 * configured per offering, so two courses can value the same components
 * differently.
 *
 *   attFrac  = (PRESENT×max + LATE×max×0.6) / (totalSessions × max)   // 0..1
 *   taskFrac = sum(score ?? 0) / sum(total_marks)                      // 0..1
 *   quizFrac = correct / quizTotal                                     // 0..1
 *
 * The task denominator is the sum of each task's own total_marks, not a fixed
 * 5 per task — a 10-mark lab is worth twice a 5-mark one, which is the point of
 * making marks configurable.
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

/** Default component weights. An offering may override any of them. */
export const ATTENDANCE_WEIGHT = 20;
export const TASK_WEIGHT = 40;
export const QUIZ_WEIGHT = 40;

/**
 * Relative component weights. They need not sum to 100 — components with no
 * data are dropped and the rest are rescaled, so only their ratio matters.
 */
export interface GradeWeights {
  attendance: number;
  task: number;
  quiz: number;
}

export const DEFAULT_WEIGHTS: GradeWeights = {
  attendance: ATTENDANCE_WEIGHT,
  task: TASK_WEIGHT,
  quiz: QUIZ_WEIGHT,
};

/** One task's contribution: what was scored, out of what it was worth. */
export interface GradedTask {
  score: number | null;
  total_marks: number;
}

export interface GradeResult {
  taskPct:           number;   // 0–100
  attendancePct:     number;   // 0–100
  quizPct:           number;   // 0–100 (0 when not taken)
  quizTaken:         boolean;
  overallPct:        number;   // 0–100 (weighted, rescaled over available components)
  letter:            LetterGrade;
  totalTasks:        number;
  scoredTasks:       number;   // tasks with a non-null score
  taskPointsEarned:  number;   // sum of scores awarded
  taskPointsPossible:number;   // sum of every assigned task's total_marks
  totalSessions:     number;
  attendanceMaxPts:  number;   // max points per session (admin-configurable)
  weights:           GradeWeights;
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
 * @param evaluations        Assigned tasks with their score (null = unscored) and worth.
 * @param attendanceStatuses Attendance status strings for the student.
 * @param totalSessions      Total lab sessions held for the offering.
 * @param attendanceMaxPts   Max points per session (configurable, default 5).
 * @param quiz               Quiz result, or null when the student hasn't taken it.
 * @param weights            Per-offering component weights.
 */
export function calcGrade(
  evaluations:        GradedTask[],
  attendanceStatuses: string[],
  totalSessions:      number,
  attendanceMaxPts:   number = 5,
  quiz:               { correct: number; total: number } | null = null,
  weights:            GradeWeights = DEFAULT_WEIGHTS,
): GradeResult {
  const totalTasks  = evaluations.length;
  const scoredTasks = evaluations.filter((e) => e.score !== null).length;

  // ── Task fraction (null when nothing has been assigned) ──────────────────────
  // Denominator is each task's own worth, so a 10-mark lab counts double a
  // 5-mark one. An unscored task still occupies its share of the denominator.
  const taskPointsEarned   = evaluations.reduce((sum, e) => sum + (e.score ?? 0), 0);
  const taskPointsPossible = evaluations.reduce((sum, e) => sum + e.total_marks, 0);
  const taskFrac = taskPointsPossible > 0 ? taskPointsEarned / taskPointsPossible : null;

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
  // A zero weight drops its component entirely rather than contributing 0,
  // which would otherwise drag the rescaled total down instead of removing it.
  const comps: { w: number; f: number }[] = [];
  if (attFrac  !== null && weights.attendance > 0) comps.push({ w: weights.attendance, f: attFrac });
  if (taskFrac !== null && weights.task       > 0) comps.push({ w: weights.task,       f: taskFrac });
  if (quizFrac !== null && weights.quiz       > 0) comps.push({ w: weights.quiz,       f: quizFrac });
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
    taskPointsEarned,
    taskPointsPossible,
    totalSessions,
    attendanceMaxPts,
    weights,
  };
}
