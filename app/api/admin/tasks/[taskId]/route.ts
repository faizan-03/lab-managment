/**
 * DELETE /api/admin/tasks/[taskId]
 * Hard-deletes a task. Cascade deletes all assignments and student evaluations.
 *
 * PATCH /api/admin/tasks/[taskId]
 * Toggles the allow_late_submission flag for a task.
 *
 * Admin only.
 */

import { NextResponse } from "next/server";
import { requireRole }  from "@/lib/auth/session";
import { requireScopedStaff, assertTaskAccess } from "@/lib/auth/scope";
import { db }           from "@/lib/db/prisma";
import { z }            from "zod";

type RouteParams = { params: Promise<{ taskId: string }> };

export async function DELETE(
  _request: Request,
  { params }: RouteParams,
): Promise<Response> {
  try {
    const { session } = await requireScopedStaff();

    const { taskId } = await params;
    // Ownership: the task must belong to a class the caller teaches.
    await assertTaskAccess(session, taskId);

    const task = await db.task.findUnique({
      where:  { id: taskId },
      select: { id: true },
    });

    if (!task) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    // Cascade deletes task_assignments and student_task_evaluations automatically
    await db.task.delete({ where: { id: taskId } });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[admin/tasks/[taskId] DELETE]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// ── PATCH — toggle allow_late_submission ─────────────────────────────────────

const patchSchema = z.object({
  allow_late_submission: z.boolean(),
});

export async function PATCH(
  request: Request,
  { params }: RouteParams,
): Promise<Response> {
  try {
    const { session } = await requireScopedStaff();
    const { taskId } = await params;
    // Ownership: the task must belong to a class the caller teaches.
    await assertTaskAccess(session, taskId);

    let body: unknown;
    try { body = await request.json(); } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 },
      );
    }

    const task = await db.task.findUnique({
      where:  { id: taskId },
      select: { id: true },
    });
    if (!task) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    await db.task.update({
      where: { id: taskId },
      data:  { allow_late_submission: parsed.data.allow_late_submission },
    });

    return NextResponse.json({
      success: true,
      allow_late_submission: parsed.data.allow_late_submission,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[admin/tasks/[taskId] PATCH]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
