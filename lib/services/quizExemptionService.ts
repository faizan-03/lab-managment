/**
 * lib/services/quizExemptionService.ts
 *
 * The "skip the quiz" path: a student requests the admin to unlock their
 * certificate on their present grade (tasks + attendance, no quiz). While the
 * request is PENDING or APPROVED the student is excluded from the Hall of Fame
 * and cannot take the quiz; taking the quiz and requesting an exemption are
 * mutually exclusive. A REJECTED request reopens the choice.
 */

import { db } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/db/audit";
import { assertWrapUpOpen } from "@/lib/services/wrapUpService";
import { computeStudentGrade } from "@/lib/services/gradeService";

export type ExemptionStatus = "none" | "pending" | "approved" | "rejected";

function conflict(message: string): Error {
  const e = new Error(message) as Error & { httpStatus?: number };
  e.httpStatus = 409;
  return e;
}

export async function getExemptionStatus(userId: string): Promise<ExemptionStatus> {
  const row = await db.quizExemption.findUnique({ where: { author_id: userId }, select: { status: true } });
  if (!row) return "none";
  return row.status.toLowerCase() as ExemptionStatus;
}

/** PENDING or APPROVED → the student has committed to the skip path. */
export async function hasActiveExemption(userId: string): Promise<boolean> {
  const row = await db.quizExemption.findUnique({ where: { author_id: userId }, select: { status: true } });
  return row?.status === "PENDING" || row?.status === "APPROVED";
}

/** Author ids excluded from the leaderboard (PENDING or APPROVED skip). */
export async function excludedAuthorIds(): Promise<Set<string>> {
  const rows = await db.quizExemption.findMany({
    where: { status: { in: ["PENDING", "APPROVED"] } },
    select: { author_id: true },
  });
  return new Set(rows.map((r) => r.author_id));
}

/** Student requests to skip the quiz. Blocked if they've already started the quiz. */
export async function requestQuizExemption(userId: string, reason: string | undefined, ipAddress: string): Promise<void> {
  await assertWrapUpOpen(userId);

  const startedQuiz = await db.quizResponse.findFirst({ where: { author_id: userId }, select: { id: true } });
  if (startedQuiz) {
    throw conflict("You've already started the quiz, so the skip option is no longer available.");
  }

  const existing = await db.quizExemption.findUnique({ where: { author_id: userId }, select: { status: true } });
  if (existing && (existing.status === "PENDING" || existing.status === "APPROVED")) {
    throw conflict("You already have a skip request on file.");
  }

  // Create, or re-request after a rejection.
  await db.quizExemption.upsert({
    where: { author_id: userId },
    update: { status: "PENDING", reason: reason ?? null, requested_at: new Date(), reviewed_by: null, reviewed_at: null },
    create: { author_id: userId, status: "PENDING", reason: reason ?? null },
  });

  await writeAuditLog({
    actorId: userId,
    action: "QUIZ_EXEMPTION_REQUESTED",
    entityType: "quiz_exemption",
    entityId: userId,
    ipAddress,
  });
}

export interface PendingExemption {
  id: string;
  studentId: string;
  name: string;
  rollNumber: string | null;
  section: string | null;
  presentPct: number | null;
  presentLetter: string | null;
  reason: string | null;
  requestedAt: Date;
}

/** Pending skip requests for the admin queue, with each requester's present grade. */
export async function listPendingExemptions(): Promise<PendingExemption[]> {
  const rows = await db.quizExemption.findMany({
    where: { status: "PENDING" },
    orderBy: { requested_at: "asc" },
    select: {
      id: true,
      reason: true,
      requested_at: true,
      author: { select: { id: true, name: true, roll_number: true, section: { select: { name: true } } } },
    },
  });

  return Promise.all(
    rows.map(async (r) => {
      const grade = await computeStudentGrade(r.author.id, null);
      return {
        id: r.id,
        studentId: r.author.id,
        name: r.author.name,
        rollNumber: r.author.roll_number,
        section: r.author.section?.name ?? null,
        presentPct: grade?.overallPct ?? null,
        presentLetter: grade?.letter ?? null,
        reason: r.reason,
        requestedAt: r.requested_at,
      };
    }),
  );
}

/** Admin approves or rejects a pending exemption. */
export async function reviewExemption(id: string, adminId: string, approve: boolean, ipAddress: string): Promise<void> {
  const row = await db.quizExemption.findUnique({ where: { id }, select: { id: true, status: true, author_id: true } });
  if (!row) throw conflict("Request not found.");
  if (row.status !== "PENDING") throw conflict("This request has already been reviewed.");

  await db.quizExemption.update({
    where: { id },
    data: { status: approve ? "APPROVED" : "REJECTED", reviewed_by: adminId, reviewed_at: new Date() },
  });

  await writeAuditLog({
    actorId: adminId,
    action: approve ? "QUIZ_EXEMPTION_APPROVED" : "QUIZ_EXEMPTION_REJECTED",
    entityType: "quiz_exemption",
    entityId: row.author_id,
    ipAddress,
  });
}
