/**
 * GET /api/admin/tasks/[taskId]/evaluation-progress
 *
 * Returns live queue progress counts for a task's evaluation run.
 * Polled every 12 seconds by the admin frontend.
 *
 * Response: { progress: { total, done, processing, failed, pending } }
 */

import { NextResponse } from "next/server";
import { requireRole }  from "@/lib/auth/session";
import { db }           from "@/lib/db/prisma";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ taskId: string }> },
): Promise<Response> {
  try {
    await requireRole("ADMIN");
    const { taskId } = await params;

    const rows = await db.evaluationQueue.groupBy({
      by:    ["status"],
      where: { task_id: taskId },
      _count: { status: true },
    });

    const progress = { total: 0, done: 0, processing: 0, failed: 0, pending: 0 };
    for (const r of rows) {
      const n = r._count.status;
      progress.total += n;
      if (r.status === "DONE")       progress.done       += n;
      if (r.status === "PROCESSING") progress.processing += n;
      if (r.status === "FAILED")     progress.failed     += n;
      if (r.status === "PENDING")    progress.pending    += n;
    }

    return NextResponse.json({ progress });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") {
        return NextResponse.json({ error: error.message }, { status: 401 });
      }
      if (error.name === "ForbiddenError") {
        return NextResponse.json({ error: error.message }, { status: 403 });
      }
    }
    console.error("[admin/tasks/evaluation-progress GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
