/**
 * GET /api/admin/quiz
 *
 * Admin oversight of the OOP quiz: per-student status, score, violation count,
 * and submission time. ADMIN only (enforced here + by proxy.ts RBAC).
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { getQuizResultsForAdmin } from "@/lib/services/quizService";
import { apiError } from "@/lib/api/errors";

export async function GET(): Promise<Response> {
  try {
    await requireRole("ADMIN");
    const students = await getQuizResultsForAdmin();
    return NextResponse.json({ students });
  } catch (error) {
    return apiError(error, "[admin/quiz GET]");
  }
}
