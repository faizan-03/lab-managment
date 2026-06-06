/**
 * POST /api/student/quiz/exemption
 *
 * Student requests to SKIP the quiz and unlock their certificate on present
 * grade (pending admin approval). Excludes them from the Hall of Fame. Blocked
 * if they've already started the quiz.
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { getIpAddress } from "@/lib/db/audit";
import { requestQuizExemption } from "@/lib/services/quizExemptionService";
import { apiError } from "@/lib/api/errors";

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireRole("STUDENT", "CLASSADMIN");
    let reason: string | undefined;
    try {
      const body = (await request.json()) as { reason?: unknown };
      if (typeof body?.reason === "string") reason = body.reason.trim().slice(0, 500);
    } catch {
      /* body is optional */
    }
    await requestQuizExemption(session.userId, reason, getIpAddress(request));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error, "[student/quiz/exemption POST]");
  }
}
