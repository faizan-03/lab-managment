/**
 * POST /api/student/quiz/violation
 *
 * Records an anti-cheat violation (tab switch / fullscreen exit / blur) for the
 * caller's in-progress attempt. Returns the running count and whether the client
 * should now force-submit (warn once → 2nd violation auto-submits).
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { recordViolation } from "@/lib/services/quizService";
import { apiError } from "@/lib/api/errors";

export async function POST(): Promise<Response> {
  try {
    const session = await requireRole("STUDENT", "CLASSADMIN");
    const result = await recordViolation(session.userId);
    return NextResponse.json(result);
  } catch (error) {
    return apiError(error, "[student/quiz/violation POST]");
  }
}
