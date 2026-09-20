/**
 * lib/services/wrapUpService.ts
 *
 * Shared gate for the semester wrap-up / see-off module.
 *
 * Two conditions, both required:
 *   1. the global WrapUpSettings singleton is open, and
 *   2. the student's CURRENT term has the module enabled.
 *
 * The second is what retires the module per class. Only the original cohort's
 * backfilled offerings carry wrapup_enabled=true; every term created since has
 * it off, so the farewell tab simply disappears once a student is promoted
 * rather than offering a quiz and a certificate for a course they are no longer
 * taking. The feature is parked, not deleted — re-enabling it is one flag.
 */

import { db } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/db/audit";
import { activeOfferingForStudent } from "@/lib/auth/scope";

/** Thrown by submit services when the wrap-up window is closed → mapped to 409. */
export class WrapUpClosedError extends Error {
  readonly httpStatus = 409;
  constructor() {
    super("The wrap-up window is not open yet.");
    this.name = "WrapUpClosedError";
  }
}

/** Thrown when a once-only submission already exists → mapped to 409. */
export class AlreadySubmittedError extends Error {
  readonly httpStatus = 409;
  constructor(what = "This") {
    super(`${what} has already been submitted and cannot be changed.`);
    this.name = "AlreadySubmittedError";
  }
}

export async function getWrapUpSettings() {
  return db.wrapUpSettings.upsert({
    where: { id: "singleton" },
    update: {},
    create: { id: "singleton" },
  });
}

/** The global window, ignoring which class the student is in. */
export async function isWrapUpWindowOpen(): Promise<boolean> {
  return (await getWrapUpSettings()).is_open;
}

/** Whether this student's current term runs the wrap-up module at all. */
export async function isWrapUpEnabledFor(userId: string): Promise<boolean> {
  const offering = await activeOfferingForStudent(userId);
  return offering?.wrapup_enabled ?? false;
}

/**
 * Whether this student can use the wrap-up module right now — the global window
 * is open AND their term runs it.
 */
export async function isWrapUpOpen(userId: string): Promise<boolean> {
  const [open, enabled] = await Promise.all([
    isWrapUpWindowOpen(),
    isWrapUpEnabledFor(userId),
  ]);
  return open && enabled;
}

/** Throws WrapUpClosedError unless the window is open. Call at the top of submits. */
export async function assertWrapUpOpen(userId: string): Promise<void> {
  if (!(await isWrapUpOpen(userId))) throw new WrapUpClosedError();
}

export interface StudentWrapUpStatus {
  /** False when this student's term does not run the module — hides the tab. */
  enabled: boolean;
  open: boolean;
  survey: boolean;
  feedback: boolean;
  quiz: boolean;
  /** All required steps done (survey + feedback + quiz). */
  allDone: boolean;
}

/** Per-student completion of each wrap-up step — drives sequential unlock + checklist. */
export async function getStudentWrapUpStatus(userId: string): Promise<StudentWrapUpStatus> {
  const [windowOpen, enabled, feedback, survey, quiz, exemption] = await Promise.all([
    isWrapUpWindowOpen(),
    isWrapUpEnabledFor(userId),
    db.feedback.findUnique({ where: { author_id: userId }, select: { id: true } }),
    db.surveyResponse.findUnique({ where: { author_id: userId }, select: { id: true } }),
    db.quizResponse.findFirst({ where: { author_id: userId, status: "SUBMITTED" }, select: { id: true } }),
    db.quizExemption.findUnique({ where: { author_id: userId }, select: { status: true } }),
  ]);

  // The quiz step is satisfied by submitting the quiz OR an approved skip request.
  const quizDone = Boolean(quiz) || exemption?.status === "APPROVED";

  return {
    enabled,
    open: windowOpen && enabled,
    survey: Boolean(survey),
    feedback: Boolean(feedback),
    quiz: quizDone,
    allDone: Boolean(survey) && Boolean(feedback) && quizDone,
  };
}

export async function setWrapUpOpen(open: boolean, adminId: string, ipAddress: string) {
  const settings = await db.wrapUpSettings.upsert({
    where: { id: "singleton" },
    update: { is_open: open, ...(open ? { opened_at: new Date() } : {}) },
    create: { id: "singleton", is_open: open, opened_at: open ? new Date() : null },
  });

  await writeAuditLog({
    actorId: adminId,
    action: "WRAPUP_SETTINGS_UPDATED",
    entityType: "wrapup_settings",
    entityId: "singleton",
    metadata: { is_open: open },
    ipAddress,
  });

  return settings;
}
