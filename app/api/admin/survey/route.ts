/**
 * GET /api/admin/survey — admin-only aggregated exit-survey results.
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { aggregateSurveyForAdmin } from "@/lib/services/surveyService";
import { apiError } from "@/lib/api/errors";

export async function GET(): Promise<Response> {
  try {
    await requireRole("ADMIN");
    const result = await aggregateSurveyForAdmin();
    return NextResponse.json(result);
  } catch (error) {
    return apiError(error, "[admin/survey GET]");
  }
}
