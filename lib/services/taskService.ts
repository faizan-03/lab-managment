/**
 * lib/services/taskService.ts
 *
 * Admin task management: create tasks, assign to sections, auto-create evaluations.
 */

import { Prisma }      from "@prisma/client";
import { db }          from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/db/audit";
import type { TaskRecord } from "@/lib/db/tasks";

// ── Create task ───────────────────────────────────────────────────────────────

export interface CreateTaskParams {
  title:            string;
  description:      string;
  deadline:         Date;
  guidelines?:      string;
  pdfStoragePath?:  string;
  createdBy:        string;
  ipAddress:        string;
}

export async function createTask(params: CreateTaskParams): Promise<TaskRecord> {
  const task = await db.task.create({
    data: {
      title:            params.title,
      description:      params.description,
      deadline:         params.deadline,
      guidelines:       params.guidelines,
      pdf_storage_path: params.pdfStoragePath,
      created_by:       params.createdBy,
    },
  });

  void writeAuditLog({
    actorId:    params.createdBy,
    action:     "TASK_CREATED",
    entityType: "task",
    entityId:   task.id,
    metadata:   { title: params.title },
    ipAddress:  params.ipAddress,
  });

  return task;
}

// ── Assign task to sections ───────────────────────────────────────────────────

export interface AssignTaskParams {
  taskId:    string;
  sectionIds: string[];
  assignedBy: string;
  ipAddress:  string;
}

export interface AssignTaskResult {
  assigned:        number;
  evaluationsCreated: number;
}

export async function assignTaskToSections(
  params: AssignTaskParams,
): Promise<AssignTaskResult> {
  let assigned            = 0;
  let evaluationsCreated  = 0;

  for (const sectionId of params.sectionIds) {
    // Atomic create — handle unique-constraint race by catching P2002
    try {
      await db.taskAssignment.create({
        data: { task_id: params.taskId, section_id: sectionId },
      });
      assigned++;

      // Auto-create evaluation rows for every active student in the section
      const students = await db.user.findMany({
        where:  { section_id: sectionId, role: "STUDENT" },
        select: { id: true },
      });

      if (students.length > 0) {
        const { count } = await db.studentTaskEvaluation.createMany({
          data: students.map((s) => ({
            task_id:    params.taskId,
            student_id: s.id,
            section_id: sectionId,
          })),
          skipDuplicates: true,
        });
        evaluationsCreated += count;
      }
    } catch (err) {
      // Unique constraint violation — assignment already exists, skip
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        continue;
      }
      throw err;
    }
  }

  void writeAuditLog({
    actorId:   params.assignedBy,
    action:    "TASK_ASSIGNED",
    entityType: "task",
    entityId:  params.taskId,
    metadata:  { sectionIds: params.sectionIds, evaluationsCreated },
    ipAddress: params.ipAddress,
  });

  return { assigned, evaluationsCreated };
}
