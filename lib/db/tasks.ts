/**
 * lib/db/tasks.ts
 *
 * Typed data-access queries for Task and TaskAssignment models.
 */

import { db } from "@/lib/db/prisma";

export type TaskRecord = {
  id:                    string;
  title:                 string;
  description:           string;
  pdf_storage_path:      string | null;
  deadline:              Date;
  guidelines:            string | null;
  allow_late_submission: boolean;
  created_by:            string;
  created_at:            Date;
  updated_at:            Date;
};

export type TaskWithAssignments = TaskRecord & {
  assignments: Array<{
    section_id:  string;
    assigned_at: Date;
    section: { name: string; batch: string };
  }>;
};

export async function getAllTasks(): Promise<TaskRecord[]> {
  return db.task.findMany({
    orderBy: { created_at: "desc" },
  });
}

export async function getTaskById(id: string): Promise<TaskWithAssignments | null> {
  return db.task.findUnique({
    where:   { id },
    include: {
      assignments: {
        include: { section: { select: { name: true, batch: true } } },
      },
    },
  }) as Promise<TaskWithAssignments | null>;
}

export async function getTasksForSection(sectionId: string): Promise<TaskRecord[]> {
  const assignments = await db.taskAssignment.findMany({
    where:   { section_id: sectionId },
    include: { task: true },
    orderBy: { task: { deadline: "asc" } },
  });
  return assignments.map((a) => a.task);
}

export async function createTask(
  data: {
    title:             string;
    description:       string;
    deadline:          Date;
    guidelines?:       string;
    pdf_storage_path?: string;
    created_by:        string;
  },
): Promise<TaskRecord> {
  return db.task.create({ data });
}
