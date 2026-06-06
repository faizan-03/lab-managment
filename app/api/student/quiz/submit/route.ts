/**
 * POST /api/student/quiz/submit
 *
 * Submits the caller's quiz. Graded server-side against the bank; idempotent
 * (re-submit returns the stored result). Body: { answers: {qid: optionId}, reason }.
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { getIpAddress } from "@/lib/db/audit";
import { parseBody } from "@/lib/validations/auth";
import { quizSubmitSchema } from "@/lib/validations/quiz";
import { submitQuiz } from "@/lib/services/quizService";
import { apiError } from "@/lib/api/errors";

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireRole("STUDENT", "CLASSADMIN");
    const { data, error } = await parseBody(request, quizSubmitSchema);
    if (!data) return NextResponse.json({ error }, { status: 400 });

    const result = await submitQuiz(session.userId, data.answers, data.reason, getIpAddress(request));
    return NextResponse.json(result);
  } catch (error) {
    return apiError(error, "[student/quiz/submit POST]");
  }
}
