/**
 * POST /api/student/quiz/start
 *
 * Starts (or resumes) the caller's single OOP quiz attempt. Returns the
 * answer-stripped, per-user-shuffled questions + remaining time, or the result
 * if the window already elapsed. 409 if already submitted.
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { startQuiz } from "@/lib/services/quizService";
import { apiError } from "@/lib/api/errors";

export async function POST(): Promise<Response> {
  try {
    const session = await requireRole("STUDENT", "CLASSADMIN");
    const result = await startQuiz(session.userId);
    return NextResponse.json(result);
  } catch (error) {
    return apiError(error, "[student/quiz/start POST]");
  }
}
