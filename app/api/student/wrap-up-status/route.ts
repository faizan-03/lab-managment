/**
 * GET /api/student/wrap-up-status
 *
 * Per-student completion of each wrap-up step. Drives the checklist + the
 * sequential unlock (survey first, then everything else).
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { getStudentWrapUpStatus } from "@/lib/services/wrapUpService";
import { apiError } from "@/lib/api/errors";

export async function GET(): Promise<Response> {
  try {
    const session = await requireRole("STUDENT", "CLASSADMIN");
    const status = await getStudentWrapUpStatus(session.userId);
    return NextResponse.json(status);
  } catch (error) {
    return apiError(error, "[student/wrap-up-status GET]");
  }
}
