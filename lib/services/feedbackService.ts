/**
 * lib/services/feedbackService.ts
 *
 * One locked feedback per user (anonymous or named). ADMIN-ONLY reading.
 * "Anonymous" hides the author from OTHER students, but the admin can reveal it
 * (the admin view returns the author on anonymous rows too, flagged isAnonymous).
 * Anonymity still holds against everyone except the admin.
 */

import { db } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/db/audit";
import { AlreadySubmittedError, assertWrapUpOpen } from "@/lib/services/wrapUpService";

export interface SubmitFeedbackParams {
  authorId: string;
  rating: number;
  comment: string;
  isAnonymous: boolean;
  ipAddress: string;
}

export interface OwnFeedback {
  id: string;
  rating: number;
  comment: string;
  is_anonymous: boolean;
  created_at: Date;
}

/** The student's own feedback (so the UI can render the locked state), or null. */
export async function getOwnFeedback(authorId: string): Promise<OwnFeedback | null> {
  return db.feedback.findUnique({
    where: { author_id: authorId },
    select: { id: true, rating: true, comment: true, is_anonymous: true, created_at: true },
  });
}

export async function submitFeedback(params: SubmitFeedbackParams): Promise<OwnFeedback> {
  await assertWrapUpOpen(params.authorId);

  const existing = await db.feedback.findUnique({
    where: { author_id: params.authorId },
    select: { id: true },
  });
  if (existing) throw new AlreadySubmittedError("Feedback");

  const created = await db.feedback.create({
    data: {
      author_id: params.authorId,
      rating: params.rating,
      comment: params.comment,
      is_anonymous: params.isAnonymous,
    },
    select: { id: true, rating: true, comment: true, is_anonymous: true, created_at: true },
  });

  await writeAuditLog({
    actorId: params.authorId,
    action: "FEEDBACK_SUBMITTED",
    entityType: "feedback",
    entityId: created.id,
    metadata: { is_anonymous: params.isAnonymous },
    ipAddress: params.ipAddress,
  });

  return created;
}

export interface AdminFeedbackItem {
  id: string;
  rating: number;
  comment: string;
  created_at: Date;
  // True when the student chose "anonymous" — hidden from peers, revealed to admin.
  isAnonymous: boolean;
  // Always present in the admin view (identity is revealed to the admin).
  author: { name: string; roll_number: string | null; section: string | null } | null;
}

export interface AdminFeedbackResult {
  named: AdminFeedbackItem[];
  anonymous: AdminFeedbackItem[];
  stats: {
    total: number;
    averageRating: number; // 0 if none
    distribution: Record<1 | 2 | 3 | 4 | 5, number>;
  };
}

/** Admin view — named entries carry identity, anonymous entries never do. */
export async function listFeedbackForAdmin(): Promise<AdminFeedbackResult> {
  const rows = await db.feedback.findMany({
    select: {
      id: true,
      rating: true,
      comment: true,
      is_anonymous: true,
      created_at: true,
      author: {
        select: { name: true, roll_number: true, section: { select: { name: true } } },
      },
    },
    orderBy: { created_at: "desc" },
  });

  const named: AdminFeedbackItem[] = [];
  const anonymous: AdminFeedbackItem[] = [];
  const distribution: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let ratingSum = 0;

  for (const r of rows) {
    ratingSum += r.rating;
    if (r.rating >= 1 && r.rating <= 5) distribution[r.rating as 1 | 2 | 3 | 4 | 5] += 1;

    const item: AdminFeedbackItem = {
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      created_at: r.created_at,
      isAnonymous: r.is_anonymous,
      author: {
        name: r.author.name,
        roll_number: r.author.roll_number,
        section: r.author.section?.name ?? null,
      },
    };
    (r.is_anonymous ? anonymous : named).push(item);
  }

  return {
    named,
    anonymous,
    stats: {
      total: rows.length,
      averageRating: rows.length ? Math.round((ratingSum / rows.length) * 10) / 10 : 0,
      distribution,
    },
  };
}
