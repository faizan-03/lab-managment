/**
 * GET /api/student/wrapped — the caller's personal Lab Wrapped recap + open state.
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { getStudentWrapped } from "@/lib/services/wrappedService";
import { isWrapUpOpen } from "@/lib/services/wrapUpService";
import { apiError } from "@/lib/api/errors";

export async function GET(): Promise<Response> {
  try {
    const session = await requireRole("STUDENT", "CLASSADMIN");
    const [wrapped, open] = await Promise.all([getStudentWrapped(session.userId), isWrapUpOpen(session.userId)]);
    return NextResponse.json({ wrapped, open });
  } catch (error) {
    return apiError(error, "[student/wrapped GET]");
  }
}
