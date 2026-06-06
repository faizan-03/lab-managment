/**
 * GET  /api/admin/quiz/exemptions  — pending quiz-skip requests (with present grade)
 * POST /api/admin/quiz/exemptions  — approve/reject a request  { id, action: "approve"|"reject" }
 *
 * ADMIN only (also enforced by proxy.ts RBAC).
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { getIpAddress } from "@/lib/db/audit";
import { listPendingExemptions, reviewExemption } from "@/lib/services/quizExemptionService";
import { apiError } from "@/lib/api/errors";

export async function GET(): Promise<Response> {
  try {
    await requireRole("ADMIN");
    const requests = await listPendingExemptions();
    return NextResponse.json({ requests });
  } catch (error) {
    return apiError(error, "[admin/quiz/exemptions GET]");
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireRole("ADMIN");
    const body = (await request.json()) as { id?: unknown; action?: unknown };
    const id = typeof body?.id === "string" ? body.id : "";
    const action = body?.action;
    if (!id || (action !== "approve" && action !== "reject")) {
      return NextResponse.json({ error: "id and action ('approve'|'reject') are required" }, { status: 400 });
    }
    await reviewExemption(id, session.userId, action === "approve", getIpAddress(request));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error, "[admin/quiz/exemptions POST]");
  }
}
