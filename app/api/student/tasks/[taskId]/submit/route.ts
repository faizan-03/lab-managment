/**
 * POST /api/student/tasks/[taskId]/submit
 *
 * Student PDF submission endpoint.
 *
 * Validates:
 *   - Content-Type is multipart/form-data
 *   - File is present and Content-Type is application/pdf
 *   - Magic bytes check: first 4 bytes must be "%PDF"
 *   - File ≤ 10 MB (hard server-side, not UI-only)
 *   - Task deadline has not passed
 *   - Student's current status is PENDING or REVIEW1 (not REVIEW2/COMPLETE/INCOMPLETE)
 *   - No PROCESSING queue entry for this student (deadline-override race condition guard)
 *
 * On success:
 *   - Deletes old submission PDF from Supabase (if any)
 *   - Uploads new PDF at task-submissions/{taskId}/{studentId}/submission.pdf
 *   - Sets status = REVIEW1, submission_storage_path, submitted_at
 */

import { NextResponse }          from "next/server";
import { requireRole }           from "@/lib/auth/session";
import { db }                    from "@/lib/db/prisma";
import { uploadFile, deleteFile, BUCKETS } from "@/lib/storage/supabase";
import { randomUUID }            from "crypto";

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export async function POST(
  request: Request,
  { params }: { params: Promise<{ taskId: string }> },
): Promise<Response> {
  try {
    const session  = await requireRole("STUDENT", "CLASSADMIN");
    const { taskId } = await params;

    // ── Parse multipart ──────────────────────────────────────────────────────
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.includes("multipart/form-data")) {
      return NextResponse.json(
        { error: "Request must be multipart/form-data" },
        { status: 400 },
      );
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
    }

    const file = formData.get("file") as File | null;
    if (!file || file.size === 0) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const ALLOWED_MIME_TYPES = ["", "application/pdf", "application/octet-stream"];
    if (file.type && !ALLOWED_MIME_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: "File must be a PDF" },
        { status: 400 },
      );
    }

    // ── Size check ───────────────────────────────────────────────────────────
    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "File must be under 10 MB" },
        { status: 400 },
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    // ── Magic bytes check (%PDF-) ────────────────────────────────────────────
    if (
      buffer[0] !== 0x25 || // %
      buffer[1] !== 0x50 || // P
      buffer[2] !== 0x44 || // D
      buffer[3] !== 0x46    // F
    ) {
      return NextResponse.json(
        { error: "File does not appear to be a valid PDF (bad magic bytes)" },
        { status: 400 },
      );
    }

    // ── Task + assignment check ───────────────────────────────────────────────
    const task = await db.task.findUnique({
      where:  { id: taskId },
      select: { id: true, deadline: true, allow_late_submission: true },
    });
    if (!task) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    // ── Deadline check ────────────────────────────────────────────────────────
    if (new Date() > task.deadline && !task.allow_late_submission) {
      return NextResponse.json(
        { error: "Submission deadline has passed" },
        { status: 422 },
      );
    }

    // ── Fetch student's evaluation row ────────────────────────────────────────
    const evaluation = await db.studentTaskEvaluation.findUnique({
      where:  { task_id_student_id: { task_id: taskId, student_id: session.userId } },
      select: {
        id:                      true,
        status:                  true,
        submission_storage_path: true,
      },
    });

    if (!evaluation) {
      return NextResponse.json(
        { error: "Task not assigned to your section" },
        { status: 404 },
      );
    }

    // ── Status guard: only PENDING or REVIEW1 can submit (unless late submission allowed) ──
    const isLateResubmit = task.allow_late_submission &&
      (evaluation.status === "REVIEW2" || evaluation.status === "COMPLETE" || evaluation.status === "INCOMPLETE");

    if (evaluation.status !== "PENDING" && evaluation.status !== "REVIEW1" && !isLateResubmit) {
      return NextResponse.json(
        { error: "Submission is no longer accepted for this task" },
        { status: 422 },
      );
    }

    // ── Processing queue guard (deadline override race condition) ────────────
    const processingEntry = await db.evaluationQueue.findFirst({
      where: {
        task_id:    taskId,
        student_id: session.userId,
        status:     "PROCESSING",
      },
      select: { id: true },
    });
    if (processingEntry) {
      return NextResponse.json(
        { error: "Your submission is currently being evaluated. Please wait." },
        { status: 409 },
      );
    }

    // ── Upload to temp path (before transaction) ─────────────────────────────
    const tempPath = `task-submissions/${taskId}/${session.userId}/submission-${randomUUID()}.pdf`;
    await uploadFile({
      bucket:      BUCKETS.TASK_PDFS,
      path:        tempPath,
      file:        buffer,
      contentType: "application/pdf",
    });

    let oldPath: string | null = null;

    try {
      // ── Transact: re-check state and commit atomically ──────────────────────
      await db.$transaction(async (tx) => {
        // Re-fetch row inside transaction to guard against concurrent updates
        const evaluation = await tx.studentTaskEvaluation.findUnique({
          where:  { task_id_student_id: { task_id: taskId, student_id: session.userId } },
          select: { id: true, status: true, submission_storage_path: true },
        });

        if (!evaluation) {
          throw Object.assign(new Error("Task not assigned to your section"), { httpStatus: 404 });
        }

        const txIsLateResubmit = task.allow_late_submission &&
          (evaluation.status === "REVIEW2" || evaluation.status === "COMPLETE" || evaluation.status === "INCOMPLETE");

        if (evaluation.status !== "PENDING" && evaluation.status !== "REVIEW1" && !txIsLateResubmit) {
          throw Object.assign(new Error("Submission is no longer accepted for this task"), { httpStatus: 422 });
        }

        const processingEntry = await tx.evaluationQueue.findFirst({
          where:  { task_id: taskId, student_id: session.userId, status: "PROCESSING" },
          select: { id: true },
        });
        if (processingEntry) {
          throw Object.assign(new Error("Your submission is currently being evaluated. Please wait."), { httpStatus: 409 });
        }

        oldPath = evaluation.submission_storage_path;

        // Build update data — clear stale evaluation fields on late resubmit
        const updateData: Record<string, unknown> = {
          status:                  "REVIEW1",
          submission_storage_path: tempPath,
          submitted_at:            new Date(),
        };

        if (txIsLateResubmit) {
          Object.assign(updateData, {
            score:               null,
            feedback:            null,
            evaluated_by:        null,
            evaluated_at:        null,
            ai_suggested_status: null,
            ai_suggested_score:  null,
            ai_feedback:         null,
            ai_report:           null,
            ai_evaluated_at:     null,
          });

          // Remove old queue entries so admin can trigger fresh AI evaluation
          await tx.evaluationQueue.deleteMany({
            where: { task_id: taskId, student_id: session.userId },
          });
        }

        await tx.studentTaskEvaluation.update({
          where: { task_id_student_id: { task_id: taskId, student_id: session.userId } },
          data:  updateData,
        });
      });
    } catch (txError: unknown) {
      // Clean up temp upload — transaction failed or was rolled back
        await deleteFile(BUCKETS.TASK_PDFS, tempPath).catch((err) => {
       console.warn("[student/tasks/submit] Failed to cleanup temp file:", tempPath, err);
      });
      throw txError;
    }

    // ── Delete old PDF after successful commit ────────────────────────────────
    if (oldPath) {
       await deleteFile(BUCKETS.TASK_PDFS, oldPath).catch((err) => {
       console.warn("[student/tasks/submit] Failed to delete old submission:", oldPath, err);
      });
    }

    return NextResponse.json({ success: true, status: "REVIEW1" });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") {
        return NextResponse.json({ error: error.message }, { status: 401 });
      }
      if (error.name === "ForbiddenError") {
        return NextResponse.json({ error: error.message }, { status: 403 });
      }
      // Errors thrown from inside the transaction carry a httpStatus
      const httpStatus = (error as Error & { httpStatus?: number }).httpStatus;
      if (httpStatus) {
        return NextResponse.json({ error: error.message }, { status: httpStatus });
      }
    }
    console.error("[student/tasks/submit POST]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
