/**
 * lib/services/quizService.ts
 *
 * Server-authoritative OOP quiz. Up to MAX_ATTEMPTS attempts per student; each
 * attempt rotates to a different question pool, and the BEST score counts toward
 * the grade. The 7-minute window is timed from the server `started_at`; answers
 * are graded server-side against the server-only bank. The client never sees
 * correct answers or the raw timer.
 */

import { Prisma } from "@prisma/client";
import { db } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/db/audit";
import { assertWrapUpOpen } from "@/lib/services/wrapUpService";
import { getExemptionStatus, hasActiveExemption, type ExemptionStatus } from "@/lib/services/quizExemptionService";
import { QUIZ_DURATION_MS, QUIZ_TOTAL, MAX_VIOLATIONS, MAX_ATTEMPTS, QUIZ_DEADLINE_ISO, isQuizOpen } from "@/lib/quiz/config";
import {
  generateQuizOrder,
  projectForClient,
  gradeAnswers,
  poolForAttempt,
  type ClientQuizQuestion,
  type QuizOrder,
} from "@/lib/quiz/questions";

export interface QuizSummary {
  bestScore: number | null;
  attemptsUsed: number;
  maxAttempts: number;
  total: number;
  canRetake: boolean;
}

export type StartQuizResult =
  | { state: "in_progress"; questions: ClientQuizQuestion[]; remainingMs: number; total: number; violations: number; attemptNumber: number; maxAttempts: number }
  | ({ state: "submitted"; score: number } & QuizSummary)
  | ({ state: "exhausted" } & QuizSummary);

export type SubmitReason = "manual" | "timeup" | "violation";

type AttemptRow = { id: string; status: string; score: number | null; started_at: Date; attempt_number: number; violations: number; total: number };

function remainingMsFrom(startedAt: Date): number {
  return Math.max(0, QUIZ_DURATION_MS - (Date.now() - startedAt.getTime()));
}

async function loadAttempts(userId: string): Promise<AttemptRow[]> {
  return db.quizResponse.findMany({
    where: { author_id: userId },
    orderBy: { attempt_number: "asc" },
    select: { id: true, status: true, score: true, started_at: true, attempt_number: true, violations: true, total: true },
  });
}

function summarize(attempts: AttemptRow[]): QuizSummary {
  const submitted = attempts.filter((a) => a.status === "SUBMITTED");
  const bestScore = submitted.length ? Math.max(...submitted.map((a) => a.score ?? 0)) : null;
  return {
    bestScore,
    attemptsUsed: submitted.length,
    maxAttempts: MAX_ATTEMPTS,
    total: QUIZ_TOTAL,
    canRetake: submitted.length < MAX_ATTEMPTS,
  };
}

/** Grades + persists an IN_PROGRESS attempt against the questions it actually served. */
async function finalize(
  attemptId: string,
  authorId: string,
  answers: Record<string, unknown>,
  reason: SubmitReason,
  ipAddress?: string,
): Promise<number> {
  const row = await db.quizResponse.findUnique({ where: { id: attemptId }, select: { order: true } });
  const order = (row?.order as unknown as QuizOrder) ?? [];
  const { score, total } = gradeAnswers(answers, order);

  await db.quizResponse.update({
    where: { id: attemptId },
    data: { status: "SUBMITTED", answers: answers as Prisma.InputJsonValue, score, total, submitted_at: new Date() },
  });

  await writeAuditLog({
    actorId: authorId,
    action: "QUIZ_SUBMITTED",
    entityType: "quiz_response",
    entityId: attemptId,
    metadata: { score, total, reason },
    ipAddress: ipAddress ?? "",
  });

  return score;
}

/**
 * Starts a new attempt, resumes an in-progress one, or reports that attempts are
 * exhausted. Each new attempt rotates to the next question pool.
 */
export async function startQuiz(userId: string): Promise<StartQuizResult> {
  await assertWrapUpOpen(userId);

  if (await hasActiveExemption(userId)) {
    const e = new Error("You chose to skip the quiz, so it's locked.") as Error & { httpStatus?: number };
    e.httpStatus = 409;
    throw e;
  }

  const attempts = await loadAttempts(userId);
  const inProgress = attempts.find((a) => a.status === "IN_PROGRESS");
  const submittedCount = attempts.filter((a) => a.status === "SUBMITTED").length;

  // Resume an in-progress attempt (or auto-finalize if its window elapsed).
  if (inProgress) {
    if (remainingMsFrom(inProgress.started_at) <= 0) {
      const stored = await db.quizResponse.findUnique({ where: { id: inProgress.id }, select: { answers: true } });
      const answers = (stored?.answers as Record<string, unknown> | null) ?? {};
      const score = await finalize(inProgress.id, userId, answers, "timeup");
      const after = await loadAttempts(userId);
      return { state: "submitted", score, ...summarize(after) };
    }
    const full = await db.quizResponse.findUnique({ where: { id: inProgress.id }, select: { order: true } });
    const order = (full?.order as unknown as QuizOrder) ?? [];
    return {
      state: "in_progress",
      questions: projectForClient(order),
      remainingMs: remainingMsFrom(inProgress.started_at),
      total: inProgress.total,
      violations: inProgress.violations,
      attemptNumber: inProgress.attempt_number,
      maxAttempts: MAX_ATTEMPTS,
    };
  }

  // No attempts left.
  if (submittedCount >= MAX_ATTEMPTS) {
    return { state: "exhausted", ...summarize(attempts) };
  }

  // Quiz window closed → no new attempts (skip path only).
  if (!isQuizOpen()) {
    const e = new Error("The quiz period has ended. You can request to unlock your certificate on your present grade.") as Error & { httpStatus?: number };
    e.httpStatus = 409;
    throw e;
  }

  // Fresh attempt on the next pool.
  const attemptNumber = submittedCount + 1;
  const poolIndex = poolForAttempt(attemptNumber);
  const order = generateQuizOrder(poolIndex);
  const created = await db.quizResponse.create({
    data: {
      author_id: userId,
      attempt_number: attemptNumber,
      pool: poolIndex,
      status: "IN_PROGRESS",
      order: order as unknown as Prisma.InputJsonValue,
      total: QUIZ_TOTAL,
    },
    select: { started_at: true, total: true },
  });

  return {
    state: "in_progress",
    questions: projectForClient(order),
    remainingMs: remainingMsFrom(created.started_at),
    total: created.total,
    violations: 0,
    attemptNumber,
    maxAttempts: MAX_ATTEMPTS,
  };
}

/** Submits the current in-progress attempt; returns this score + the running summary. */
export async function submitQuiz(
  userId: string,
  answers: Record<string, unknown>,
  reason: SubmitReason,
  ipAddress?: string,
): Promise<{ score: number } & QuizSummary> {
  const inProgress = await db.quizResponse.findFirst({
    where: { author_id: userId, status: "IN_PROGRESS" },
    select: { id: true },
  });

  if (!inProgress) {
    // Nothing in progress — return the latest standing (idempotent re-submit).
    const attempts = await loadAttempts(userId);
    const summary = summarize(attempts);
    return { score: summary.bestScore ?? 0, ...summary };
  }

  const score = await finalize(inProgress.id, userId, answers, reason, ipAddress);
  const after = await loadAttempts(userId);
  return { score, ...summarize(after) };
}

/** Increments the violation counter on the current attempt; signals force-submit. */
export async function recordViolation(userId: string): Promise<{ violations: number; max: number; forceSubmit: boolean }> {
  const inProgress = await db.quizResponse.findFirst({
    where: { author_id: userId, status: "IN_PROGRESS" },
    select: { id: true, violations: true },
  });
  if (!inProgress) return { violations: 0, max: MAX_VIOLATIONS, forceSubmit: false };

  const updated = await db.quizResponse.update({
    where: { id: inProgress.id },
    data: { violations: { increment: 1 } },
    select: { violations: true },
  });
  return {
    violations: updated.violations,
    max: MAX_VIOLATIONS,
    forceSubmit: updated.violations >= MAX_VIOLATIONS,
  };
}

export interface QuizOverview extends QuizSummary {
  hasInProgress: boolean;
  canStart: boolean;
  quizStarted: boolean;
  exemptionStatus: ExemptionStatus;
  canRequestSkip: boolean;
  quizOpen: boolean;
  quizDeadline: string;
}

/** Drives the intro/choice screen: attempts, best score, deadline, and quiz-vs-skip availability. */
export async function getQuizOverview(userId: string): Promise<QuizOverview> {
  const attempts = await loadAttempts(userId);
  const summary = summarize(attempts);
  const hasInProgress = attempts.some((a) => a.status === "IN_PROGRESS");
  const quizStarted = attempts.length > 0;
  const exemptionStatus = await getExemptionStatus(userId);
  const activeExemption = exemptionStatus === "pending" || exemptionStatus === "approved";
  const quizOpen = isQuizOpen();
  return {
    ...summary,
    hasInProgress,
    // New attempts need the window open; an in-progress attempt may always resume.
    canStart: !activeExemption && (hasInProgress || (summary.attemptsUsed < MAX_ATTEMPTS && quizOpen)),
    quizStarted,
    exemptionStatus,
    canRequestSkip: !quizStarted && !activeExemption,
    quizOpen,
    quizDeadline: QUIZ_DEADLINE_ISO,
  };
}

export interface AdminQuizRow {
  studentId: string;
  name: string;
  rollNumber: string | null;
  section: string | null;
  status: "NOT_STARTED" | "IN_PROGRESS" | "SUBMITTED";
  bestScore: number | null;
  total: number;
  attemptsUsed: number;
  violations: number;
  lastSubmittedAt: Date | null;
}

/** Per-student quiz results for the admin oversight view (best score + attempts + violations). */
export async function getQuizResultsForAdmin(): Promise<AdminQuizRow[]> {
  const members = await db.user.findMany({
    where: { role: { in: ["STUDENT", "CLASSADMIN"] }, section_id: { not: null } },
    select: {
      id: true,
      name: true,
      roll_number: true,
      section: { select: { name: true } },
      quiz_responses: { select: { status: true, score: true, violations: true, submitted_at: true } },
    },
    orderBy: [{ section: { name: "asc" } }, { roll_number: "asc" }],
  });

  return members.map((m) => {
    const attempts = m.quiz_responses;
    const submitted = attempts.filter((a) => a.status === "SUBMITTED");
    const status: AdminQuizRow["status"] =
      submitted.length > 0 ? "SUBMITTED" : attempts.length > 0 ? "IN_PROGRESS" : "NOT_STARTED";
    const bestScore = submitted.length ? Math.max(...submitted.map((a) => a.score ?? 0)) : null;
    const violations = attempts.reduce((sum, a) => sum + a.violations, 0);
    const lastSubmittedAt = submitted.reduce<Date | null>(
      (latest, a) => (a.submitted_at && (!latest || a.submitted_at > latest) ? a.submitted_at : latest),
      null,
    );
    return {
      studentId: m.id,
      name: m.name,
      rollNumber: m.roll_number,
      section: m.section?.name ?? null,
      status,
      bestScore,
      total: QUIZ_TOTAL,
      attemptsUsed: submitted.length,
      violations,
      lastSubmittedAt,
    };
  });
}

export interface QuizRankStats {
  bestScore: number;
  total: number;
  attemptsUsed: number;
  violations: number;     // summed across attempts
  bestAttemptMs: number;  // duration of the best-scoring attempt (Infinity if unknown)
}

/**
 * Per-student quiz stats for Hall-of-Fame ranking & tie-breaks. Only students
 * with a SUBMITTED attempt appear (drives "quiz-attempters only" on the board).
 */
export async function getQuizRankStatsFor(userIds: string[]): Promise<Map<string, QuizRankStats>> {
  if (userIds.length === 0) return new Map();
  const rows = await db.quizResponse.findMany({
    where: { author_id: { in: userIds }, status: "SUBMITTED" },
    select: { author_id: true, score: true, total: true, violations: true, started_at: true, submitted_at: true },
  });

  type Row = (typeof rows)[number];
  const acc = new Map<string, { best: Row; attempts: number; violations: number }>();
  for (const r of rows) {
    const cur = acc.get(r.author_id);
    if (!cur) {
      acc.set(r.author_id, { best: r, attempts: 1, violations: r.violations });
    } else {
      cur.attempts += 1;
      cur.violations += r.violations;
      if ((r.score ?? 0) > (cur.best.score ?? 0)) cur.best = r;
    }
  }

  const map = new Map<string, QuizRankStats>();
  for (const [id, a] of acc) {
    const ms =
      a.best.submitted_at && a.best.started_at
        ? a.best.submitted_at.getTime() - a.best.started_at.getTime()
        : Number.POSITIVE_INFINITY;
    map.set(id, {
      bestScore: a.best.score ?? 0,
      total: a.best.total,
      attemptsUsed: a.attempts,
      violations: a.violations,
      bestAttemptMs: ms,
    });
  }
  return map;
}

/**
 * Batch map of BEST submitted score by author id, shaped for calcGrade
 * (`{ correct, total }`). Students with no submitted attempt are absent → the
 * grader treats them as "quiz not taken" and rescales tasks+attendance.
 */
export async function getQuizStatusFor(userIds: string[]): Promise<Map<string, { correct: number; total: number }>> {
  if (userIds.length === 0) return new Map();
  const rows = await db.quizResponse.findMany({
    where: { author_id: { in: userIds }, status: "SUBMITTED" },
    select: { author_id: true, score: true, total: true },
  });
  const map = new Map<string, { correct: number; total: number }>();
  for (const r of rows) {
    const prev = map.get(r.author_id);
    const correct = r.score ?? 0;
    if (!prev || correct > prev.correct) map.set(r.author_id, { correct, total: r.total });
  }
  return map;
}
