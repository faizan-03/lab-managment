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

    const filteredEntries = data.evaluations
      .filter((e): e is typeof e & { status: "COMPLETE" | "INCOMPLETE" } =>
        e.status === "COMPLETE" || e.status === "INCOMPLETE",
      )
      .map((e) => ({
        studentId: e.studentId,
        status:    e.status,
        score:     e.score,
        feedback:  e.feedback,
      }));

    if (filteredEntries.length === 0) {
      return NextResponse.json({ success: true, graded: 0 });
    }

    await gradeStudents({
      taskId,
      sectionId,
      gradedBy:  session.userId,
      entries:   filteredEntries,
      ipAddress: ip,
    });

    return NextResponse.json({ success: true, graded: filteredEntries.length });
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

// ── POST — bulk-approve AI evaluations ───────────────────────────────────────

/**
 * Bulk-approves all AI-evaluated (REVIEW2 + ai_evaluated_at) students.
 * Excludes students whose queue entry is FAILED (those need manual grading).
 */
export async function POST(
  request: Request,
  { params }: RouteParams,
): Promise<Response> {
  try {
    const session               = await requireRole("ADMIN");
    const ip                    = getIpAddress(request);
    const { taskId, sectionId } = await params;
    const { bulkApproveEvaluations } = await import("@/lib/services/evaluationService");

    const { approved } = await bulkApproveEvaluations({
      taskId,
      sectionId,
      approvedBy: session.userId,
      ipAddress:  ip,
    });

    return NextResponse.json({ success: true, approved });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[evaluate POST bulk-approve]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
