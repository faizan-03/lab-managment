/**
 * GET /api/student/quiz
 *
 * Quiz overview for the caller — attempts used, best score, and whether a new
 * attempt (or resume) is allowed. Drives the intro screen.
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { getQuizOverview } from "@/lib/services/quizService";
import { apiError } from "@/lib/api/errors";

export async function GET(): Promise<Response> {
  try {
    const session = await requireRole("STUDENT", "CLASSADMIN");
    const overview = await getQuizOverview(session.userId);
    return NextResponse.json(overview);
  } catch (error) {
    return apiError(error, "[student/quiz GET]");
  }
}
