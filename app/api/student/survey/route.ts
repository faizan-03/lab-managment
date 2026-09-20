/**
 * /api/student/survey
 *
 * GET  — the caller's own answers (or null) + the question set + open state.
 * POST — submit the one-and-only survey response.
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { getIpAddress } from "@/lib/db/audit";
import { parseBody } from "@/lib/validations/auth";
import { surveySchema } from "@/lib/validations/wrapup";
import { getOwnSurvey, submitSurvey } from "@/lib/services/surveyService";
import { isWrapUpOpen } from "@/lib/services/wrapUpService";
import { SURVEY_QUESTIONS } from "@/lib/survey/questions";
import { apiError } from "@/lib/api/errors";

export async function GET(): Promise<Response> {
  try {
    const session = await requireRole("STUDENT", "CLASSADMIN");
    const [answers, open] = await Promise.all([getOwnSurvey(session.userId), isWrapUpOpen(session.userId)]);
    return NextResponse.json({ questions: SURVEY_QUESTIONS, answers, open });
  } catch (error) {
    return apiError(error, "[student/survey GET]");
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireRole("STUDENT", "CLASSADMIN");
    const { data, error } = await parseBody(request, surveySchema);
    if (!data) return NextResponse.json({ error }, { status: 400 });

    await submitSurvey({
      authorId: session.userId,
      answers: data.answers,
      ipAddress: getIpAddress(request),
    });

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    return apiError(error, "[student/survey POST]");
  }
}
