/**
 * lib/db/tasks.ts
 *
 * Typed data-access queries for Task and TaskAssignment models.
 */

import { db } from "@/lib/db/prisma";
import { offeringWhere, type OfferingScope } from "@/lib/auth/scope";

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

/**
 * Tasks on the caller's working list: those set for a class that is currently
 * running, and which they teach.
 *
 * Finished terms are excluded deliberately. Their tasks are not gone — the
 * class report and the student's own record still show them — but a promoted
 * class starts clean, so last semester's work does not belong in the list of
 * things to grade now. Without this filter an instructor keeps seeing tasks
 * from a term they no longer teach.
 *
 * An unassigned task belongs to nobody yet, so it stays visible to its creator;
 * otherwise a draft would vanish the moment it was saved.
 */
export async function getAllTasks(
  scope: OfferingScope,
  creatorId?: string,
): Promise<TaskRecord[]> {
  const runningAndInScope = {
    some: { offering: { is_active: true }, ...offeringWhere(scope) },
  };

  return db.task.findMany({
    where: {
      OR: [
        { assignments: runningAndInScope },
        ...(creatorId ? [{ created_by: creatorId, assignments: { none: {} } }] : []),
      ],
    },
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
