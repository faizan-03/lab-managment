/**
 * POST /api/admin/tasks/[taskId]/run-evaluation
 *
 * Admin triggers AI evaluation for a task.
 *
 * Guard order (all must pass):
 *   1. Reset PROCESSING entries older than 5 min back to PENDING (stuck-state recovery)
 *   2. Reject if any PROCESSING entries still exist (evaluation is running)
 *   3. Reject if any PENDING queue entries exist (double-trigger prevention)
 *
 * Then:
 *   - Auto-mark PENDING (never submitted) students as INCOMPLETE, score = 0
 *   - Delete DONE/FAILED queue entries for this task (cleanup before new run)
 *   - Insert EvaluationQueue rows for all REVIEW1 students
 *   - Write AI_EVALUATION_TRIGGERED audit log
 *
 * Re-run scope: REVIEW1 students only.
 * REVIEW2 students (already AI-evaluated) are intentionally preserved.
 */

import { NextResponse }   from "next/server";
import { requireRole }    from "@/lib/auth/session";
import { db }             from "@/lib/db/prisma";
import { writeAuditLog, getIpAddress } from "@/lib/db/audit";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ taskId: string }> },
): Promise<Response> {
  try {
    const session     = await requireRole("ADMIN");
    const { taskId }  = await params;
    const ip          = getIpAddress(request);
    const fiveMinAgo  = new Date(Date.now() - 5 * 60 * 1000);

    // ── Verify task exists ────────────────────────────────────────────────────
    const task = await db.task.findUnique({
      where:  { id: taskId },
      select: { id: true, title: true, description: true, guidelines: true, deadline: true },
    });
    if (!task) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    // ── Guard 1: Recover stuck PROCESSING entries (> 5 min old) ──────────────
    await db.evaluationQueue.updateMany({
      where: {
        task_id:              taskId,
        status:               "PROCESSING",
        evaluation_started_at: { lt: fiveMinAgo },
      },
      data: { status: "PENDING" },
    });

    // ── Guard 2: Active PROCESSING entries? ───────────────────────────────────
    const activeProcessing = await db.evaluationQueue.count({
      where: { task_id: taskId, status: "PROCESSING" },
    });
    if (activeProcessing > 0) {
      return NextResponse.json(
        { error: "Evaluation is already running for this task. Wait for it to complete or reload." },
        { status: 409 },
      );
    }

    // ── Guard 3: Existing PENDING queue entries?
    // If PENDING entries exist but nothing is PROCESSING, the previous run was
    // interrupted (e.g. server restart, 401 loop). Resume polling instead of blocking.
    const existingPending = await db.evaluationQueue.count({
      where: { task_id: taskId, status: "PENDING" },
    });
    if (existingPending > 0) {
      return NextResponse.json({
        success:  true,
        resumed:  true,
        queued:   existingPending,
        message:  `Resuming — ${existingPending} student(s) still in queue from previous run.`,
      });
    }

    // ── Auto-mark never-submitted (PENDING) students as INCOMPLETE ────────────
    await db.studentTaskEvaluation.updateMany({
      where: {
        task_id:                 taskId,
        status:                  "PENDING",
        submission_storage_path: null,
      },
      data: {
        status: "INCOMPLETE",
        score:  0,
      },
    });

    // ── Cleanup: remove DONE/FAILED queue entries from previous run ───────────
    await db.evaluationQueue.deleteMany({
      where: {
        task_id: taskId,
        status:  { in: ["DONE", "FAILED"] },
      },
    });

    // ── Fetch all REVIEW1 students for this task ──────────────────────────────
    const review1Students = await db.studentTaskEvaluation.findMany({
      where:  { task_id: taskId, status: "REVIEW1" },
      select: { student_id: true },
    });

    if (review1Students.length === 0) {
      return NextResponse.json({
        success: true,
        queued:  0,
        message: "No students with REVIEW1 status found to evaluate.",
      });
    }

    // ── Insert EvaluationQueue rows ───────────────────────────────────────────
    await db.evaluationQueue.createMany({
      data: review1Students.map((s) => ({
        task_id:    taskId,
        student_id: s.student_id,
        status:     "PENDING",
      })),
      skipDuplicates: true,
    });

    // ── Audit log ─────────────────────────────────────────────────────────────
    await writeAuditLog({
      actorId:    session.userId,
      action:     "AI_EVALUATION_TRIGGERED",
      entityType: "task",
      entityId:   taskId,
      metadata:   { queued: review1Students.length, taskTitle: task.title },
      ipAddress:  ip,
    });

    return NextResponse.json({
      success: true,
      queued:  review1Students.length,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") {
        return NextResponse.json({ error: error.message }, { status: 401 });
      }
      if (error.name === "ForbiddenError") {
        return NextResponse.json({ error: error.message }, { status: 403 });
      }
    }
    console.error("[admin/tasks/run-evaluation POST]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
