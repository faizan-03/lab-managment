/**
 * lib/services/evaluationService.ts
 *
 * Admin-only task evaluation service.
 *
 * Responsibilities:
 *   - Fetch all student evaluations for a task+section (Admin view)
 *   - Bulk-grade students with status + private feedback
 *   - Emit TASK_EVALUATED audit log per student actually graded
 *
 * RBAC is enforced at the route-handler layer (requireRole("ADMIN")).
 * This service trusts that the caller is already verified as Admin.
 *
 * Privacy rules:
 *   - feedback is returned in the Admin view (Admin has full access)
 *   - feedback must NEVER be returned to students via /api/student/* routes
 */

import type { TaskStatus } from "@prisma/client";
import { db }              from "@/lib/db/prisma";
import { writeAuditLog }   from "@/lib/db/audit";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface EvaluationRecord {
  id:          string;
  status:      TaskStatus;
  score:       number | null;
  feedback:    string | null;
  evaluatedAt: Date | null;
  evaluatedBy: string | null;
  student: {
    id:          string;
    name:        string;
    email:       string;
    rollNumber:  string | null;
  };
}

export interface GradeEntry {
  studentId: string;
  status:    "COMPLETE" | "INCOMPLETE" | "PENDING";
  score?:    number;
  feedback?: string;
}

export interface GradeStudentsParams {
  taskId:      string;
  sectionId:   string;
  gradedBy:    string;
  entries:     GradeEntry[];
  ipAddress:   string;
}

// ── Queries ───────────────────────────────────────────────────────────────────

/**
 * Returns all evaluations for the given task+section combination.
 * Includes private feedback — Admin eyes only.
 *
 * Queries from the STUDENT side so that any active section member always
 * appears — even students added after the task was assigned. Missing
 * StudentTaskEvaluation rows are backfilled automatically with PENDING status.
 *
 * Throws a descriptive error if the task is not assigned to the section.
 */
export async function getTaskSectionEvaluations(
  taskId:    string,
  sectionId: string,
): Promise<EvaluationRecord[]> {
  // Verify the assignment exists
  const assignment = await db.taskAssignment.findUnique({
    where: { task_id_section_id: { task_id: taskId, section_id: sectionId } },
    select: { id: true },
  });

  if (!assignment) {
    throw new Error("Task is not assigned to this section");
  }

  // All active students (and classadmins) currently in the section
  const students = await db.user.findMany({
    where:   { section_id: sectionId, role: { in: ["STUDENT", "CLASSADMIN"] } },
    select:  { id: true, name: true, email: true, roll_number: true },
  });

  if (students.length === 0) return [];

  // Backfill any missing evaluation rows (covers students added after task assignment)
  await db.studentTaskEvaluation.createMany({
    data: students.map((s) => ({
      task_id:    taskId,
      student_id: s.id,
      section_id: sectionId,
    })),
    skipDuplicates: true,
  });

  // Fetch the (now-complete) evaluation set for this task+section
  const evals = await db.studentTaskEvaluation.findMany({
    where:  { task_id: taskId, section_id: sectionId },
    select: {
      id:           true,
      student_id:   true,
      status:       true,
      score:        true,
      feedback:     true,
      evaluated_at: true,
      evaluated_by: true,
    },
  });

  const evalMap = new Map(evals.map((e) => [e.student_id, e]));

  return students.map((s) => {
    const ev = evalMap.get(s.id)!; // guaranteed present after createMany
    return {
      id:          ev.id,
      status:      ev.status,
      score:       ev.score,
      feedback:    ev.feedback,
      evaluatedAt: ev.evaluated_at,
      evaluatedBy: ev.evaluated_by,
      student: {
        id:         s.id,
        name:       s.name,
        email:      s.email,
        rollNumber: s.roll_number,
      },
    };
  });
}

// ── Commands ──────────────────────────────────────────────────────────────────

/**
 * Bulk-grades students on a task within a section.
 *
 * Each entry sets the student's status (COMPLETE | INCOMPLETE) and optional
 * private feedback. Only evaluations for students actually in the
 * StudentTaskEvaluation table for this task+section are updated.
 *
 * All updates run inside a single transaction.
 * Audit logs are written only for entries that actually updated a row.
 */
export async function gradeStudents(params: GradeStudentsParams): Promise<void> {
  // Verify task → section assignment
  const assignment = await db.taskAssignment.findUnique({
    where:  { task_id_section_id: { task_id: params.taskId, section_id: params.sectionId } },
    select: { id: true },
  });

  if (!assignment) {
    throw new Error("Task is not assigned to this section");
  }

  // Pre-fetch evaluation IDs so the audit log can reference them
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

  // Atomic bulk update inside a transaction — capture per-entry counts
  const updateResults = await db.$transaction(
    params.entries.map((entry) =>
      db.studentTaskEvaluation.updateMany({
        where: {
          task_id:    params.taskId,
          student_id: entry.studentId,
          section_id: params.sectionId,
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

  // Audit log per student that was actually updated (count > 0)
  // Awaited so failures surface to the caller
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
          },
          ipAddress: params.ipAddress,
        }),
      ),
  );
}
