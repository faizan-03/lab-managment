/**
 * GET /api/admin/feedback
 *
 * Admin-only. Returns named + anonymous feedback separated, plus rating stats.
 * Anonymous entries never carry author identity.
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { listFeedbackForAdmin } from "@/lib/services/feedbackService";
import { apiError } from "@/lib/api/errors";

export async function GET(): Promise<Response> {
  try {
    await requireRole("ADMIN");
    const result = await listFeedbackForAdmin();
    return NextResponse.json(result);
  } catch (error) {
    return apiError(error, "[admin/feedback GET]");
  }
}
