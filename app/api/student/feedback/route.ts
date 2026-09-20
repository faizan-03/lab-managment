/**
 * /api/student/feedback
 *
 * GET  — the caller's own feedback (or null) so the UI can show the locked state.
 * POST — submit the one-and-only feedback (rejected if one already exists).
 *
 * Available to STUDENT and CLASSADMIN.
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { getIpAddress } from "@/lib/db/audit";
import { parseBody } from "@/lib/validations/auth";
import { feedbackSchema } from "@/lib/validations/wrapup";
import { getOwnFeedback, submitFeedback } from "@/lib/services/feedbackService";
import { isWrapUpOpen } from "@/lib/services/wrapUpService";
import { apiError } from "@/lib/api/errors";

export async function GET(): Promise<Response> {
  try {
    const session = await requireRole("STUDENT", "CLASSADMIN");
    const [feedback, open] = await Promise.all([getOwnFeedback(session.userId), isWrapUpOpen(session.userId)]);
    return NextResponse.json({ feedback, open });
  } catch (error) {
    return apiError(error, "[student/feedback GET]");
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireRole("STUDENT", "CLASSADMIN");
    const { data, error } = await parseBody(request, feedbackSchema);
    if (!data) return NextResponse.json({ error }, { status: 400 });

    const feedback = await submitFeedback({
      authorId: session.userId,
      rating: data.rating,
      comment: data.comment,
      isAnonymous: data.is_anonymous,
      ipAddress: getIpAddress(request),
    });

    return NextResponse.json({ feedback }, { status: 201 });
  } catch (error) {
    return apiError(error, "[student/feedback POST]");
  }
}
