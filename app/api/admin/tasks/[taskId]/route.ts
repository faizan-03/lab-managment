/**
 * DELETE /api/admin/tasks/[taskId]
 *
 * Hard-deletes a task. Cascade deletes all assignments and student evaluations.
 * Admin only.
 */

import { NextResponse } from "next/server";
import { requireRole }  from "@/lib/auth/session";
import { db }           from "@/lib/db/prisma";

type RouteParams = { params: Promise<{ taskId: string }> };

export async function DELETE(
  _request: Request,
  { params }: RouteParams,
): Promise<Response> {
  try {
    await requireRole("ADMIN");

    const { taskId } = await params;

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
