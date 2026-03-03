/**
 * lib/services/evaluationService.ts
 *
 * Admin-only task evaluation service.
 *
 * Responsibilities:
 *   - Fetch all student evaluations for a task+section (Admin view)
 *     Includes AI suggestion fields and live queue status
 *   - Grade individual students (manual) or bulk-approve AI suggestions
 *   - Enforce valid transition: only REVIEW2 → COMPLETE | INCOMPLETE
 *
 * RBAC: enforced at route layer (requireRole("ADMIN")).
 *
 * Privacy:
 *   - ai_report is Admin-only; never returned to students
 *   - student-facing feedback only visible after admin saves (status ≥ COMPLETE)
 */

import type { TaskStatus } from "@prisma/client";
import { db }              from "@/lib/db/prisma";
import { writeAuditLog }   from "@/lib/db/audit";
import type { AiEvaluationRecord, EvaluationProgress } from "@/types/entities";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface GradeEntry {
  studentId: string;
  status:    "COMPLETE" | "INCOMPLETE";
  score?:    number;
  feedback?: string;
}

export interface GradeStudentsParams {
  taskId:     string;
  sectionId:  string;
  gradedBy:   string;
  entries:    GradeEntry[];
  ipAddress:  string;
}

// ── Queries ───────────────────────────────────────────────────────────────────

/**
 * Returns all student evaluation records for a task+section.
 * Includes AI suggestion fields and the latest queue status per student.
 */
export async function getTaskSectionEvaluations(
  taskId:    string,
  sectionId: string,
): Promise<AiEvaluationRecord[]> {
  const assignment = await db.taskAssignment.findUnique({
    where:  { task_id_section_id: { task_id: taskId, section_id: sectionId } },
    select: { id: true },
  });
  if (!assignment) throw new Error("Task is not assigned to this section");

  const students = await db.user.findMany({
    where:  { section_id: sectionId, role: { in: ["STUDENT", "CLASSADMIN"] } },
    select: { id: true, name: true, email: true, roll_number: true },
  });
  if (students.length === 0) return [];

  // Backfill missing evaluation rows
  await db.studentTaskEvaluation.createMany({
    data: students.map((s) => ({
      task_id:    taskId,
      student_id: s.id,
      section_id: sectionId,
    })),
    skipDuplicates: true,
  });

  // Fetch evaluations with all fields
  const evals = await db.studentTaskEvaluation.findMany({
    where:  { task_id: taskId, section_id: sectionId },
    select: {
      id:                      true,
      student_id:              true,
      status:                  true,
      score:                   true,
      feedback:                true,
      evaluated_at:            true,
      evaluated_by:            true,
      submission_storage_path: true,
      submitted_at:            true,
      ai_suggested_status:     true,
      ai_suggested_score:      true,
      ai_feedback:             true,
      ai_report:               true,
      ai_evaluated_at:         true,
    },
  });

  // Fetch queue entries for this task — order by created_at desc so the
  // latest entry wins during dedup (safety net; unique constraint normally
  // ensures only one entry per task+student).
  const queueEntries = await db.evaluationQueue.findMany({
    where:   { task_id: taskId },
    select:  { student_id: true, status: true, error_message: true },
    orderBy: { created_at: "desc" },
  });
  const queueMap = new Map<string, (typeof queueEntries)[number]>();
  for (const q of queueEntries) {
    if (!queueMap.has(q.student_id)) queueMap.set(q.student_id, q);
  }

  const evalMap = new Map(evals.map((e) => [e.student_id, e]));

  return students.flatMap((s) => {
    const ev = evalMap.get(s.id);
    if (!ev) return [];

    const q = queueMap.get(s.id);

    return [{
      id: ev.id,
      student: {
        id:         s.id,
        name:       s.name,
        email:      s.email,
        rollNumber: s.roll_number,
      },
      status:                  ev.status as unknown as AiEvaluationRecord["status"],
      score:                   ev.score,
      feedback:                ev.feedback,
      evaluated_at:            ev.evaluated_at?.toISOString() ?? null,
      evaluated_by:            ev.evaluated_by,
      submission_storage_path: ev.submission_storage_path,
      submitted_at:            ev.submitted_at?.toISOString() ?? null,
      ai_suggested_status:     ev.ai_suggested_status as unknown as AiEvaluationRecord["ai_suggested_status"],
      ai_suggested_score:      ev.ai_suggested_score,
      ai_feedback:             ev.ai_feedback,
      ai_report:               ev.ai_report,
      ai_evaluated_at:         ev.ai_evaluated_at?.toISOString() ?? null,
      queue_status:            (q?.status as AiEvaluationRecord["queue_status"]) ?? null,
      queue_error:             q?.error_message ?? null,
    }];
  });
}

// ── Commands ──────────────────────────────────────────────────────────────────

/**
 * Saves an admin's manual grade for a single student.
 * Valid source states: REVIEW1, REVIEW2 (not COMPLETE/INCOMPLETE — use re-open pattern if needed).
 */
export async function gradeStudents(params: GradeStudentsParams): Promise<void> {
  const assignment = await db.taskAssignment.findUnique({
    where:  { task_id_section_id: { task_id: params.taskId, section_id: params.sectionId } },
    select: { id: true },
  });
  if (!assignment) throw new Error("Task is not assigned to this section");

  const evalRows = await db.studentTaskEvaluation.findMany({
    where: {
      task_id:    params.taskId,
      section_id: params.sectionId,
      student_id: { in: params.entries.map((e) => e.studentId) },
    },
    select: { id: true, student_id: true },
  });
  const evalIdMap = new Map(evalRows.map((e) => [e.student_id, e.id]));

  const now = new Date();

  const updateResults = await db.$transaction(
    params.entries.map((entry) =>
      db.studentTaskEvaluation.updateMany({
        where: {
          task_id:    params.taskId,
          student_id: entry.studentId,
          section_id: params.sectionId,
          // Allow grading any non-finalized row (PENDING, REVIEW1, REVIEW2)
          // but never overwrite already-finalized (COMPLETE / INCOMPLETE) rows
          status:     { notIn: ["COMPLETE", "INCOMPLETE"] },
        },
        data: {
          status:       entry.status as TaskStatus,
          score:        entry.score !== undefined ? entry.score : undefined,
          feedback:     entry.feedback ?? null,
          evaluated_by: params.gradedBy,
          evaluated_at: now,
        },
      }),
    ),
  );

  await Promise.all(
    params.entries
      .filter((_, i) => updateResults[i].count > 0)
      .map((entry) =>
        writeAuditLog({
          actorId:    params.gradedBy,
          action:     "TASK_EVALUATED",
          entityType: "student_task_evaluation",
          entityId:   evalIdMap.get(entry.studentId) ?? entry.studentId,
          metadata: {
            taskId:    params.taskId,
            sectionId: params.sectionId,
            studentId: entry.studentId,
            status:    entry.status,
            manual:    true,
          },
          ipAddress: params.ipAddress,
        }),
      ),
  );
}

/**
 * Bulk-approves all AI-evaluated (REVIEW2 + ai_evaluated_at set) students.
 * Sets their status and score from ai_suggested_* fields.
 * Excludes FAILED queue entries (those remain REVIEW2 for manual grading).
 *
 * Returns the number of students approved.
 */
export async function bulkApproveEvaluations(params: {
  taskId:     string;
  sectionId:  string;
  approvedBy: string;
  ipAddress:  string;
}): Promise<{ approved: number }> {
  // Validate task is assigned to the section (same check as other functions)
  const assignment = await db.taskAssignment.findUnique({
    where:  { task_id_section_id: { task_id: params.taskId, section_id: params.sectionId } },
    select: { id: true },
  });
  if (!assignment) throw new Error("Task is not assigned to this section");

  // Fetch FAILED student IDs so we can exclude them
  const failedEntries = await db.evaluationQueue.findMany({
    where:  { task_id: params.taskId, status: "FAILED" },
    select: { student_id: true },
  });
  const failedStudentIds = failedEntries.map((e) => e.student_id);

  // Fetch REVIEW2 rows with AI suggestions (exclude queue-FAILED students)
  const eligible = await db.studentTaskEvaluation.findMany({
    where: {
      task_id:             params.taskId,
      section_id:          params.sectionId,
      status:              "REVIEW2",
      ai_evaluated_at:     { not: null },
      // Exclude rows where AI didn't produce a status — don't silently default to INCOMPLETE
      ai_suggested_status: { not: null },
      student_id:          failedStudentIds.length > 0
        ? { notIn: failedStudentIds }
        : undefined,
    },
    select: {
      id:                  true,
      student_id:          true,
      ai_suggested_status: true,
      ai_suggested_score:  true,
      ai_feedback:         true,
    },
  });

  if (eligible.length === 0) return { approved: 0 };

  const now = new Date();

  // Bulk update in a transaction
  await db.$transaction(
    eligible.map((ev) =>
      db.studentTaskEvaluation.update({
        where: { id: ev.id },
        data: {
          // ai_suggested_status is guaranteed non-null by the where filter above
          status:       ev.ai_suggested_status! as TaskStatus,
          score:        ev.ai_suggested_score,
          feedback:     ev.ai_feedback,
          evaluated_by: params.approvedBy,
          evaluated_at: now,
        },
      }),
    ),
  );

  // Audit log per student
  await Promise.all(
    eligible.map((ev) =>
      writeAuditLog({
        actorId:    params.approvedBy,
        action:     "TASK_EVALUATED",
        entityType: "student_task_evaluation",
        entityId:   ev.id,
        metadata: {
          taskId:    params.taskId,
          sectionId: params.sectionId,
          studentId: ev.student_id,
          status:    ev.ai_suggested_status,
          bulkAI:    true,
        },
        ipAddress: params.ipAddress,
      }),
    ),
  );

  return { approved: eligible.length };
}

/**
 * Returns queue progress counts for a task.
 * Exported so the progress route can reuse this without duplicating groupBy logic.
 */
export async function getEvaluationProgress(taskId: string): Promise<EvaluationProgress> {
  const rows = await db.evaluationQueue.groupBy({
    by:    ["status"],
    where: { task_id: taskId },
    _count: { status: true },
  });

  const progress: EvaluationProgress = { total: 0, done: 0, processing: 0, failed: 0, pending: 0 };
  for (const r of rows) {
    const n = r._count.status;
    progress.total += n;
    if (r.status === "DONE")       progress.done       += n;
    if (r.status === "PROCESSING") progress.processing += n;
    if (r.status === "FAILED")     progress.failed     += n;
    if (r.status === "PENDING")    progress.pending    += n;
  }
  return progress;
}
