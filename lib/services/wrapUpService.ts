/**
 * lib/services/wrapUpService.ts
 *
 * Shared gate for the semester wrap-up / see-off module. A single
 * WrapUpSettings row (id="singleton", mirrors GradeSettings) controls whether
 * students can submit feedback/survey/farewell and see Lab Wrapped.
 */

import { db } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/db/audit";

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

export async function isWrapUpOpen(): Promise<boolean> {
  return (await getWrapUpSettings()).is_open;
}

/** Throws WrapUpClosedError unless the window is open. Call at the top of submits. */
export async function assertWrapUpOpen(): Promise<void> {
  if (!(await isWrapUpOpen())) throw new WrapUpClosedError();
}

export interface StudentWrapUpStatus {
  open: boolean;
  survey: boolean;
  feedback: boolean;
  quiz: boolean;
  /** All required steps done (survey + feedback + quiz). */
  allDone: boolean;
}

/** Per-student completion of each wrap-up step — drives sequential unlock + checklist. */
export async function getStudentWrapUpStatus(userId: string): Promise<StudentWrapUpStatus> {
  const [open, feedback, survey, quiz, exemption] = await Promise.all([
    isWrapUpOpen(),
    db.feedback.findUnique({ where: { author_id: userId }, select: { id: true } }),
    db.surveyResponse.findUnique({ where: { author_id: userId }, select: { id: true } }),
    db.quizResponse.findFirst({ where: { author_id: userId, status: "SUBMITTED" }, select: { id: true } }),
    db.quizExemption.findUnique({ where: { author_id: userId }, select: { status: true } }),
  ]);

  // The quiz step is satisfied by submitting the quiz OR an approved skip request.
  const quizDone = Boolean(quiz) || exemption?.status === "APPROVED";

  return {
    open,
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
