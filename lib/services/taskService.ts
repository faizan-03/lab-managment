/**
 * lib/services/taskService.ts
 *
 * Admin task management: create tasks, assign to sections, auto-create evaluations.
 */

import { Prisma }      from "@prisma/client";
import { db }          from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/db/audit";
import type { TaskRecord } from "@/lib/db/tasks";
import { getRubric }       from "@/lib/services/courseService";
import { activeOfferingForSection } from "@/lib/auth/scope";

// ── Create task ───────────────────────────────────────────────────────────────

export interface CreateTaskParams {
  title:            string;
  description:      string;
  deadline:         Date;
  guidelines?:      string;
  pdfStoragePath?:  string;
  courseId:         string;
  /** Denominator for this task. Must have a matching active CoursePrompt. */
  totalMarks:       number;
  createdBy:        string;
  ipAddress:        string;
}

export async function createTask(params: CreateTaskParams): Promise<TaskRecord> {
  // A task whose (course, marks) pair has no rubric is ungradeable by the AI,
  // and the failure would only surface later as a burnt API key and a student
  // stuck in REVIEW2. Refuse at creation instead.
  await getRubric(params.courseId, params.totalMarks);

  const task = await db.task.create({
    data: {
      title:            params.title,
      description:      params.description,
      deadline:         params.deadline,
      guidelines:       params.guidelines,
      pdf_storage_path: params.pdfStoragePath,
      course_id:        params.courseId,
      total_marks:      params.totalMarks,
      created_by:       params.createdBy,
    },
  });

  void writeAuditLog({
    actorId:    params.createdBy,
    action:     "TASK_CREATED",
    entityType: "task",
    entityId:   task.id,
    metadata:   { title: params.title, courseId: params.courseId, totalMarks: params.totalMarks },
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
  /** Sections that are not currently being taught, so nothing was assigned. */
  skippedUntaught: string[];
  /** Sections teaching a different course, so the rubric would not apply. */
  skippedWrongCourse: string[];
}

export async function assignTaskToSections(
  params: AssignTaskParams,
): Promise<AssignTaskResult> {
  let assigned            = 0;
  let evaluationsCreated  = 0;
  const skippedUntaught: string[] = [];
  const skippedWrongCourse: string[] = [];

  // The task's course decides which rubric grades it, so assigning it to a
  // class studying something else would mark OOP work against an OS scale.
  const task = await db.task.findUnique({
    where:  { id: params.taskId },
    select: { course_id: true },
  });

  for (const sectionId of params.sectionIds) {
    // Every assignment belongs to a term. A section with no active offering is
    // not being taught, so there is nothing to attach the task to — skip it
    // rather than creating an orphan row that no grade query would ever find.
    const offering = await activeOfferingForSection(sectionId);
    if (!offering) {
      skippedUntaught.push(sectionId);
      continue;
    }
    if (task?.course_id && offering.course_id !== task.course_id) {
      skippedWrongCourse.push(sectionId);
      continue;
    }

    // Atomic create — handle unique-constraint race by catching P2002
    try {
      await db.taskAssignment.create({
        // section_id is still written during the expand/contract migration;
        // offering_id is what everything reads going forward.
        data: { task_id: params.taskId, section_id: sectionId, offering_id: offering.id },
      });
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
    assigned++;

    // Evaluation rows come from the offering's frozen roster, not from live
    // section membership — the two diverge as soon as a class is promoted.
    const members = await db.offeringMember.findMany({
      where:  { offering_id: offering.id, left_at: null },
      select: { student_id: true },
    });

    if (members.length > 0) {
      const { count } = await db.studentTaskEvaluation.createMany({
        data: members.map((m) => ({
          task_id:     params.taskId,
          student_id:  m.student_id,
          section_id:  sectionId,
          offering_id: offering.id,
        })),
        skipDuplicates: true,
      });
      evaluationsCreated += count;
    }
  }

  void writeAuditLog({
    actorId:   params.assignedBy,
    action:    "TASK_ASSIGNED",
    entityType: "task",
    entityId:  params.taskId,
    metadata:  { sectionIds: params.sectionIds, evaluationsCreated, skippedUntaught, skippedWrongCourse },
    ipAddress: params.ipAddress,
  });

  return { assigned, evaluationsCreated, skippedUntaught, skippedWrongCourse };
}
