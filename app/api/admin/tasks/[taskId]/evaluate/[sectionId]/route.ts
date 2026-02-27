/**
 * GET  /api/admin/tasks/[taskId]/evaluate/[sectionId]
 * PATCH /api/admin/tasks/[taskId]/evaluate/[sectionId]
 *
 * Thin route handler wired to evaluationService.
 * ADMIN role is enforced by middleware (x-user-role header) and re-verified
 * here via requireRole() for defence-in-depth.
 *
 * GET  → list all student evaluations for the task+section (with feedback)
 * PATCH → bulk-grade one or more students (status + optional feedback)
 */

import { NextResponse }      from "next/server";
import { requireRole }       from "@/lib/auth/session";
import { getIpAddress }      from "@/lib/db/audit";
import {
  getTaskSectionEvaluations,
  gradeStudents,
}                            from "@/lib/services/evaluationService";
import { gradeStudentsSchema } from "@/lib/validations/task";
import { parseBody }         from "@/lib/validations/auth";

// ── Route params type (Next.js 15+ async params) ─────────────────────────────

type RouteParams = { params: Promise<{ taskId: string; sectionId: string }> };

// ── GET — list evaluations ────────────────────────────────────────────────────

export async function GET(
  _request: Request,
  { params }: RouteParams,
): Promise<Response> {
  try {
    await requireRole("ADMIN");

    const { taskId, sectionId } = await params;
    const evaluations = await getTaskSectionEvaluations(taskId, sectionId);

    return NextResponse.json({ evaluations });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
      if (error.message.includes("not assigned")) return NextResponse.json({ error: error.message }, { status: 404 });
    }
    console.error("[evaluate GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// ── PATCH — bulk grade students ───────────────────────────────────────────────

export async function PATCH(
  request: Request,
  { params }: RouteParams,
): Promise<Response> {
  try {
    const session = await requireRole("ADMIN");
    const ip      = getIpAddress(request);

    const { taskId, sectionId } = await params;

    // Parse + validate body
    const { data, error: validationError } = await parseBody(request, gradeStudentsSchema);
    if (!data) {
      return NextResponse.json({ error: validationError }, { status: 400 });
    }

    await gradeStudents({
      taskId,
      sectionId,
      gradedBy:  session.userId,
      entries:   data.evaluations.map((e) => ({
        studentId: e.studentId,
        status:    e.status,
        score:     e.score,
        feedback:  e.feedback,
      })),
      ipAddress: ip,
    });

    return NextResponse.json({ success: true, graded: data.evaluations.length });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
      if (error.message.includes("not assigned")) return NextResponse.json({ error: error.message }, { status: 404 });
    }
    console.error("[evaluate PATCH]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
