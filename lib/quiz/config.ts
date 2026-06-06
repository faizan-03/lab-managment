/**
 * lib/quiz/config.ts
 *
 * Shared OOP-quiz constants. Safe to import from both server and client (no
 * answers live here — those are in the server-only questions.ts).
 */

/** Number of questions served per attempt. */
export const QUIZ_TOTAL = 20;

/** Attempts allowed per student; the BEST score counts toward the grade. */
export const MAX_ATTEMPTS = 3;

/** Number of distinct question pools — each attempt rotates to the next pool. */
export const QUIZ_POOL_COUNT = 3;

/** Single shared countdown for the whole quiz (6 minutes). */
export const QUIZ_DURATION_MS = 6 * 60 * 1000;

/**
 * Anti-cheat: number of tab-switch / fullscreen-exit / blur violations tolerated
 * before the attempt is force-submitted. The first violation warns; the
 * MAX_VIOLATIONS-th one auto-submits.
 */
export const MAX_VIOLATIONS = 2;

/**
 * Hard deadline to TAKE the quiz — 8 June 2026, 11:59 PM Pakistan time (UTC+5).
 * After this, no new quiz attempts are allowed; students can only request to
 * unlock the certificate on their present grade (the skip path).
 */
export const QUIZ_DEADLINE_ISO = "2026-06-08T18:59:00.000Z";

/** True while the quiz can still be taken. */
export function isQuizOpen(now: Date = new Date()): boolean {
  return now.getTime() < new Date(QUIZ_DEADLINE_ISO).getTime();
}

/** When the final Hall of Fame is locked (informational, after all quizzes close). */
export const LEADERBOARD_FINAL_LABEL = "Tuesday, 9 June";
