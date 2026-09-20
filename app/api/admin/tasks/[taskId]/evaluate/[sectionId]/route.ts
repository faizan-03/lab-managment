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
import { requireScopedStaff, assertTaskAccess, assertSectionAccess } from "@/lib/auth/scope";
import { db }                from "@/lib/db/prisma";

// ── Route params type (Next.js 15+ async params) ─────────────────────────────

type RouteParams = { params: Promise<{ taskId: string; sectionId: string }> };

// ── GET — list evaluations ────────────────────────────────────────────────────

export async function GET(
  _request: Request,
  { params }: RouteParams,
): Promise<Response> {
  try {
    const { session } = await requireScopedStaff();

    const { taskId, sectionId } = await params;
    // Ownership: both the task and the class being graded must be the caller's.
    await assertTaskAccess(session, taskId);
    await assertSectionAccess(session, sectionId);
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
    const { session } = await requireScopedStaff();
    const ip      = getIpAddress(request);

    const { taskId, sectionId } = await params;
    // Ownership: both the task and the class being graded must be the caller's.
    await assertTaskAccess(session, taskId);
    await assertSectionAccess(session, sectionId);

    // Parse + validate body
    const { data, error: validationError } = await parseBody(request, gradeStudentsSchema);
    if (!data) {
      return NextResponse.json({ error: validationError }, { status: 400 });
    }

    // Scores are bounded by the task's own denominator, which the shared Zod
    // schema cannot know. Checking here keeps a 10-mark score off a 5-mark task.
    const gradedTask = await db.task.findUnique({
      where:  { id: taskId },
      select: { total_marks: true },
    });
    if (!gradedTask) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }
    const overscored = data.evaluations.filter(
      (e) => e.score !== undefined && e.score > gradedTask.total_marks,
    );
    if (overscored.length > 0) {
      return NextResponse.json(
        { error: `This task is marked out of ${gradedTask.total_marks}; ${overscored.length} score(s) exceed that.` },
        { status: 400 },
      );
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

    const graded = await gradeStudents({
      taskId,
      sectionId,
      gradedBy:  session.userId,
      entries:   filteredEntries,
      ipAddress: ip,
    });

    return NextResponse.json({ success: true, graded });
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
    const { session }           = await requireScopedStaff();
    const ip                    = getIpAddress(request);
    const { taskId, sectionId } = await params;
    // Ownership: both the task and the class being graded must be the caller's.
    await assertTaskAccess(session, taskId);
    await assertSectionAccess(session, sectionId);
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
