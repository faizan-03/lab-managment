import { NextResponse }                     from "next/server";
import { db }                               from "@/lib/db/prisma";
import { requireRole }                      from "@/lib/auth/session";
import { getStorageClient, BUCKETS }        from "@/lib/storage/supabase";
import { selectApiKey, DailyLimitError }    from "@/lib/ai/keyRotation";
import { uploadPdfToGemini, evaluateSubmission } from "@/lib/ai/gemini";
import { writeAuditLog }                    from "@/lib/db/audit";
import { getRubric }                        from "@/lib/services/courseService";

// ── Progress helper ───────────────────────────────────────────────────────────

async function getProgress(taskId: string) {
  const rows = await db.evaluationQueue.groupBy({
    by:    ["status"],
    where: { task_id: taskId },
    _count: { status: true },
  });

  const counts = { total: 0, done: 0, processing: 0, failed: 0, pending: 0 };
  for (const r of rows) {
    const n = r._count.status;
    counts.total += n;
    if (r.status === "DONE")       counts.done       += n;
    if (r.status === "PROCESSING") counts.processing += n;
    if (r.status === "FAILED")     counts.failed     += n;
    if (r.status === "PENDING")    counts.pending    += n;
  }
  return counts;
}

// ── Route handler ─────────────────────────────────────────────────────────────

export async function POST(request: Request): Promise<Response> {
  // ── Auth — must be a logged-in ADMIN ─────────────────────────────────────
  let session: Awaited<ReturnType<typeof requireRole>>;
  try {
    session = await requireRole("ADMIN");
  } catch (err) {
    if (err instanceof Error) {
      if (err.name === "UnauthenticatedError") return NextResponse.json({ error: err.message }, { status: 401 });
      if (err.name === "ForbiddenError")       return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { taskId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { taskId } = body;
  const adminId = session.userId;
  if (!taskId) {
    return NextResponse.json({ error: "taskId is required" }, { status: 400 });
  }

  // ── Fetch task details (needed for Gemini prompt) ─────────────────────────
  const task = await db.task.findUnique({
    where:  { id: taskId },
    select: {
      id: true, title: true, description: true, guidelines: true,
      course_id: true, total_marks: true,
    },
  });
  if (!task) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }
  if (!task.course_id) {
    return NextResponse.json(
      { error: "This task has no course, so no rubric can be selected. Set its course before running AI evaluation." },
      { status: 409 },
    );
  }

  // Resolve the rubric once, before picking anything off the queue. A missing
  // rubric is a property of the task, not of one student — failing here leaves
  // the queue untouched instead of burning an API key and marking a student
  // FAILED for a problem no re-run would fix.
  let rubric: string;
  try {
    rubric = await getRubric(task.course_id, task.total_marks);
  } catch (err) {
    const status = (err as { httpStatus?: number }).httpStatus ?? 500;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Rubric lookup failed" },
      { status },
    );
  }

  try {
    // ── Step 1: Recover stuck PROCESSING entries > 5 min ─────────────────────
    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);
    await db.evaluationQueue.updateMany({
      where: {
        task_id:               taskId,
        status:                "PROCESSING",
        evaluation_started_at: { lt: fiveMinAgo },
      },
      data: { status: "PENDING" },
    });

    // ── Step 2: Atomically pick one PENDING entry ─────────────────────────────
    // FOR UPDATE SKIP LOCKED prevents two parallel admin tabs from picking
    // the same student simultaneously.
    const picked = await db.$queryRaw<Array<{ id: string; student_id: string }>>`
      UPDATE evaluation_queue
      SET    status = 'PROCESSING',
             evaluation_started_at = NOW()
      WHERE  id = (
        SELECT id FROM evaluation_queue
        WHERE  task_id = ${taskId}
          AND  status  = 'PENDING'
        ORDER BY created_at ASC
        LIMIT  1
        FOR UPDATE SKIP LOCKED
      )
      RETURNING id, student_id
    `;

    if (picked.length === 0) {
      // No more PENDING entries — queue is empty or all PROCESSING
      const progress = await getProgress(taskId);
      return NextResponse.json({ done: true, progress });
    }

    const queueEntry = picked[0];

    // ── Step 3: Fetch student evaluation row ──────────────────────────────────
    const evaluation = await db.studentTaskEvaluation.findUnique({
      where:  { task_id_student_id: { task_id: taskId, student_id: queueEntry.student_id } },
      select: {
        id:                      true,
        status:                  true,
        submission_storage_path: true,
        ai_evaluated_at:         true,
      },
    });

    if (!evaluation) {
      // Ghost queue entry — no matching evaluation row; mark FAILED
      await db.evaluationQueue.update({
        where: { id: queueEntry.id },
        data:  { status: "FAILED", error_message: "No matching StudentTaskEvaluation row found" },
      });
      const progress = await getProgress(taskId);
      return NextResponse.json({ progress });
    }

    // ── Idempotency: already evaluated? Mark DONE and return ─────────────────
    if (evaluation.ai_evaluated_at) {
      await db.evaluationQueue.update({
        where: { id: queueEntry.id },
        data:  { status: "DONE", processed_at: new Date() },
      });
      const progress = await getProgress(taskId);
      return NextResponse.json({ progress });
    }

    // ── Step 4: Select API key ────────────────────────────────────────────────
    console.log(`[process-next] Step 4: selecting API key for student ${queueEntry.student_id}`);
    let selectedKey: Awaited<ReturnType<typeof selectApiKey>>;
    try {
      selectedKey = await selectApiKey();
      console.log(`[process-next] Using key index ${selectedKey.keyIndex}`);
    } catch (err) {
      if (err instanceof DailyLimitError) {
        // Reset queue entry back to PENDING so it is retried tomorrow
        await db.evaluationQueue.update({
          where: { id: queueEntry.id },
          data:  { status: "PENDING", evaluation_started_at: null },
        });
        return NextResponse.json({ limitReached: true });
      }
      throw err;
    }

    // ── Steps 5–8: Download PDF → Gemini → Save ───────────────────────────────
    // Any error here is caught below and marks the queue entry FAILED.
    try {
      // Step 5: Download PDF buffer from Supabase
      if (!evaluation.submission_storage_path) {
        throw new Error("Student evaluation row has no submission_storage_path");
      }

      console.log(`[process-next] Step 5: downloading PDF from Supabase path: ${evaluation.submission_storage_path}`);
      const supabase = getStorageClient();
      const { data: downloadData, error: downloadError } = await supabase.storage
        .from(BUCKETS.TASK_PDFS)
        .download(evaluation.submission_storage_path);

      if (downloadError || !downloadData) {
        throw new Error(`Supabase download failed: ${downloadError?.message ?? "no data"}`);
      }

      const buffer = Buffer.from(await downloadData.arrayBuffer());
      console.log(`[process-next] PDF downloaded — size: ${(buffer.length / 1024).toFixed(1)} KB`);

      // Guard: server-side size check (defence in depth)
      if (buffer.length > 10 * 1024 * 1024) {
        throw new Error("Downloaded PDF exceeds 10 MB server-side size limit");
      }

      // Step 6: Upload to Gemini File API
      console.log(`[process-next] Step 6: uploading PDF to Gemini File API...`);
      const fileUri = await uploadPdfToGemini(buffer, selectedKey.apiKey);
      console.log(`[process-next] Gemini File API upload done — fileUri: ${fileUri}`);

      // Step 7: Call Gemini evaluation
      console.log(`[process-next] Step 7: calling Gemini evaluate (task: "${task.title}", out of ${task.total_marks})...`);
      const result = await evaluateSubmission({
        fileUri,
        taskTitle:   task.title,
        description: task.description,
        guidelines:  task.guidelines,
        rubric,
        totalMarks:  task.total_marks,
        apiKey:      selectedKey.apiKey,
      });
      console.log(`[process-next] Gemini response — status: ${result.status}, score: ${result.score}`);

      // Step 8: Save AI fields; keep student status at REVIEW2
      console.log(`[process-next] Step 8: saving result to DB for student ${queueEntry.student_id}`);
      await db.$transaction([
        db.studentTaskEvaluation.update({
          where: { task_id_student_id: { task_id: taskId, student_id: queueEntry.student_id } },
          data: {
            status:              "REVIEW2",
            ai_suggested_status: result.status,
            ai_suggested_score:  result.score,
            ai_feedback:         result.feedback,
            ai_report:           result.report,
            ai_evaluated_at:     new Date(),
          },
        }),
        db.evaluationQueue.update({
          where: { id: queueEntry.id },
          data:  { status: "DONE", processed_at: new Date() },
        }),
      ]);

      // Audit log (non-blocking — fire-and-forget; failures should not block response)
      if (adminId) {
        writeAuditLog({
          actorId:    adminId,
          action:     "AI_EVALUATION_COMPLETE",
          entityType: "student_task_evaluation",
          entityId:   evaluation.id,
          metadata: {
            taskId,
            studentId:  queueEntry.student_id,
            score:      result.score,
            status:     result.status,
            keyIndex:   selectedKey.keyIndex,
          },
          ipAddress: "server",
        }).catch(console.error);
      }
    } catch (evalError: unknown) {
      // Mark queue FAILED — student stays REVIEW2, admin grades manually
      const errMsg =
        evalError instanceof Error ? evalError.message : String(evalError);

      await db.evaluationQueue.update({
        where: { id: queueEntry.id },
        data:  { status: "FAILED", error_message: errMsg.slice(0, 1000) },
      });

      console.error(`[process-next] ❌ Evaluation FAILED for queue entry ${queueEntry.id} (student: ${queueEntry.student_id}):`, evalError);
    }

    const progress = await getProgress(taskId);
    return NextResponse.json({ progress });
  } catch (error) {
    console.error("[process-next POST]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
