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

/** Single shared countdown for the whole quiz (7 minutes). */
export const QUIZ_DURATION_MS = 7 * 60 * 1000;

/**
 * Anti-cheat: number of tab-switch / fullscreen-exit / blur violations tolerated
 * before the attempt is force-submitted. The first violation warns; the
 * MAX_VIOLATIONS-th one auto-submits.
 */
export const MAX_VIOLATIONS = 2;
