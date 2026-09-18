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
import { requireScopedStaff, assertTaskAccess } from "@/lib/auth/scope";
import { db }             from "@/lib/db/prisma";
import { writeAuditLog, getIpAddress } from "@/lib/db/audit";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ taskId: string }> },
): Promise<Response> {
  try {
    const { session } = await requireScopedStaff();
    const { taskId }  = await params;
    // Ownership: the task must belong to a class the caller teaches.
    await assertTaskAccess(session, taskId);
    const ip          = getIpAddress(request);
    const fiveMinAgo  = new Date(Date.now() - 5 * 60 * 1000);

    // ── Verify task exists ────────────────────────────────────────────────────
    const task = await db.task.findUnique({
      where:  { id: taskId },
      select: { id: true, title: true, description: true, guidelines: true, deadline: true, allow_late_submission: true },
    });
    if (!task) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    // ── Guards + enqueue wrapped in interactive transaction ───────────────────
    const txResult = await db.$transaction(async (tx) => {
      // Guard 1: Recover stuck PROCESSING entries (> 5 min old)
      await tx.evaluationQueue.updateMany({
        where: {
          task_id:              taskId,
          status:               "PROCESSING",
          evaluation_started_at: { lt: fiveMinAgo },
        },
        data: { status: "PENDING" },
      });

      // Guard 2: Active PROCESSING entries?
      const activeProcessing = await tx.evaluationQueue.count({
        where: { task_id: taskId, status: "PROCESSING" },
      });
      if (activeProcessing > 0) {
        return { kind: "error" as const, error: "Evaluation is already running for this task. Wait for it to complete or reload.", httpStatus: 409 };
      }

      // Guard 3: Existing PENDING queue entries? Resume instead of blocking.
      const existingPending = await tx.evaluationQueue.count({
        where: { task_id: taskId, status: "PENDING" },
      });
      if (existingPending > 0) {
        return { kind: "resumed" as const, queued: existingPending };
      }

      // Auto-mark never-submitted (PENDING) students as INCOMPLETE
      // Skip if late submission is allowed — students may still submit
      if (!task.allow_late_submission) {
        await tx.studentTaskEvaluation.updateMany({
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
      }

      // Cleanup: remove DONE/FAILED queue entries from previous run
      await tx.evaluationQueue.deleteMany({
        where: {
          task_id: taskId,
          status:  { in: ["DONE", "FAILED"] },
        },
      });

      // Fetch all REVIEW1 students for this task
      const review1Students = await tx.studentTaskEvaluation.findMany({
        where:  { task_id: taskId, status: "REVIEW1" },
        select: { student_id: true },
      });

      if (review1Students.length === 0) {
        return { kind: "empty" as const };
      }

      // Insert EvaluationQueue rows
      await tx.evaluationQueue.createMany({
        data: review1Students.map((s) => ({
          task_id:    taskId,
          student_id: s.student_id,
          status:     "PENDING",
        })),
        skipDuplicates: true,
      });

      // Audit log — runs on the same tx so it rolls back with the transaction
      await writeAuditLog({
        actorId:    session.userId,
        action:     "AI_EVALUATION_TRIGGERED",
        entityType: "task",
        entityId:   taskId,
        metadata:   { queued: review1Students.length, taskTitle: task.title },
        ipAddress:  ip,
      }, tx);

      return { kind: "queued" as const, queued: review1Students.length };
    });

    // ── Map transaction result to HTTP response ──────────────────────────────
    if (txResult.kind === "error") {
      return NextResponse.json({ error: txResult.error }, { status: txResult.httpStatus });
    }
    if (txResult.kind === "resumed") {
      return NextResponse.json({
        success: true, resumed: true, queued: txResult.queued,
        message: `Resuming — ${txResult.queued} student(s) still in queue from previous run.`,
      });
    }
    if (txResult.kind === "empty") {
      return NextResponse.json({
        success: true, queued: 0,
        message: "No students with REVIEW1 status found to evaluate.",
      });
    }
    return NextResponse.json({ success: true, queued: txResult.queued });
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
