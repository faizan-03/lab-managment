/**
 * lib/services/courseService.ts
 *
 * Courses and their AI rubrics. ADMIN-only — attendants consume courses when
 * creating offerings and tasks, but never author them.
 *
 * A CoursePrompt is the rubric for one (course, total_marks) pair. The set of
 * rows for a course defines the marks options an attendant may pick when
 * creating a task for it: no rubric, no option. That invariant is what stops a
 * task existing that the evaluator has no scale to grade against, so it is
 * enforced here rather than in the UI.
 */

import { Prisma } from "@prisma/client";
import { db } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/db/audit";

// ── Errors ────────────────────────────────────────────────────────────────────

export class CourseCodeTakenError extends Error {
  readonly httpStatus = 409;
  constructor(code: string) {
    super(`A course with code "${code}" already exists.`);
    this.name = "CourseCodeTakenError";
  }
}

export class CourseNotFoundError extends Error {
  readonly httpStatus = 404;
  constructor() {
    super("Course not found.");
    this.name = "CourseNotFoundError";
  }
}

export class RubricInUseError extends Error {
  readonly httpStatus = 409;
  constructor(marks: number, taskCount: number) {
    super(
      `${taskCount} task(s) are worth ${marks} marks in this course. Re-point or delete them before removing this rubric, or the evaluator will have no scale to grade them against.`,
    );
    this.name = "RubricInUseError";
  }
}

export class MissingRubricError extends Error {
  readonly httpStatus = 400;
  constructor(marks: number) {
    super(`This course has no active rubric for ${marks} marks.`);
    this.name = "MissingRubricError";
  }
}

// ── Reads ─────────────────────────────────────────────────────────────────────

export interface CourseSummary {
  id: string;
  code: string;
  name: string;
  description: string | null;
  is_active: boolean;
  /** Marks schemes this course can grade — the task-creation options. */
  marksOptions: number[];
  offeringCount: number;
  taskCount: number;
  created_at: string;
}

export async function listCourses(opts: { includeInactive?: boolean } = {}): Promise<CourseSummary[]> {
  const courses = await db.course.findMany({
    where: opts.includeInactive ? {} : { is_active: true },
    select: {
      id: true,
      code: true,
      name: true,
      description: true,
      is_active: true,
      created_at: true,
      prompts: {
        where: { is_active: true },
        select: { total_marks: true },
        orderBy: { total_marks: "asc" },
      },
      _count: { select: { offerings: true, tasks: true } },
    },
    orderBy: { code: "asc" },
  });

  return courses.map((c) => ({
    id: c.id,
    code: c.code,
    name: c.name,
    description: c.description,
    is_active: c.is_active,
    marksOptions: c.prompts.map((p) => p.total_marks),
    offeringCount: c._count.offerings,
    taskCount: c._count.tasks,
    created_at: c.created_at.toISOString(),
  }));
}

export async function getCourse(courseId: string) {
  const course = await db.course.findUnique({
    where: { id: courseId },
    select: {
      id: true,
      code: true,
      name: true,
      description: true,
      is_active: true,
      created_at: true,
      prompts: {
        select: {
          id: true,
          total_marks: true,
          system_prompt: true,
          is_active: true,
          updated_at: true,
        },
        orderBy: { total_marks: "asc" },
      },
      _count: { select: { offerings: true, tasks: true } },
    },
  });
  if (!course) throw new CourseNotFoundError();
  return course;
}

/**
 * The rubric the evaluator must use for a task. Throws rather than falling back
 * to a default — silently grading against the wrong scale is worse than failing
 * the evaluation and leaving the row for manual marking.
 */
export async function getRubric(courseId: string, totalMarks: number): Promise<string> {
  const prompt = await db.coursePrompt.findUnique({
    where: { course_id_total_marks: { course_id: courseId, total_marks: totalMarks } },
    select: { system_prompt: true, is_active: true },
  });
  if (!prompt || !prompt.is_active) throw new MissingRubricError(totalMarks);
  return prompt.system_prompt;
}

/** Marks schemes an attendant may choose when creating a task for this course. */
export async function availableMarks(courseId: string): Promise<number[]> {
  const prompts = await db.coursePrompt.findMany({
    where: { course_id: courseId, is_active: true },
    select: { total_marks: true },
    orderBy: { total_marks: "asc" },
  });
  return prompts.map((p) => p.total_marks);
}

// ── Writes ────────────────────────────────────────────────────────────────────

export interface CreateCourseParams {
  code: string;
  name: string;
  description?: string;
  createdBy: string;
  ipAddress: string;
}

export async function createCourse(params: CreateCourseParams) {
  try {
    const course = await db.course.create({
      data: {
        code: params.code.trim(),
        name: params.name.trim(),
        description: params.description?.trim() || null,
        created_by: params.createdBy,
      },
    });

    void writeAuditLog({
      actorId: params.createdBy,
      action: "COURSE_CREATED",
      entityType: "course",
      entityId: course.id,
      metadata: { code: course.code, name: course.name },
      ipAddress: params.ipAddress,
    });

    return course;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new CourseCodeTakenError(params.code);
    }
    throw err;
  }
}

export async function updateCourse(params: {
  courseId: string;
  data: { name?: string; description?: string | null; is_active?: boolean };
  actorId: string;
  ipAddress: string;
}) {
  const existing = await db.course.findUnique({ where: { id: params.courseId }, select: { id: true } });
  if (!existing) throw new CourseNotFoundError();

  const course = await db.course.update({
    where: { id: params.courseId },
    data: params.data,
  });

  void writeAuditLog({
    actorId: params.actorId,
    action: "COURSE_UPDATED",
    entityType: "course",
    entityId: course.id,
    metadata: { changes: params.data },
    ipAddress: params.ipAddress,
  });

  return course;
}

/**
 * Creates or replaces the rubric for one marks scheme.
 *
 * Upsert rather than separate create/update: (course, marks) is the natural key
 * and the admin thinks in terms of "the 10-mark rubric for OOP", not row ids.
 */
export async function upsertCoursePrompt(params: {
  courseId: string;
  totalMarks: number;
  systemPrompt: string;
  isActive?: boolean;
  actorId: string;
  ipAddress: string;
}) {
  const course = await db.course.findUnique({ where: { id: params.courseId }, select: { id: true } });
  if (!course) throw new CourseNotFoundError();

  const existing = await db.coursePrompt.findUnique({
    where: { course_id_total_marks: { course_id: params.courseId, total_marks: params.totalMarks } },
    select: { id: true },
  });

  const prompt = await db.coursePrompt.upsert({
    where: { course_id_total_marks: { course_id: params.courseId, total_marks: params.totalMarks } },
    update: {
      system_prompt: params.systemPrompt,
      ...(params.isActive !== undefined ? { is_active: params.isActive } : {}),
    },
    create: {
      course_id: params.courseId,
      total_marks: params.totalMarks,
      system_prompt: params.systemPrompt,
      is_active: params.isActive ?? true,
    },
  });

  void writeAuditLog({
    actorId: params.actorId,
    action: existing ? "COURSE_PROMPT_UPDATED" : "COURSE_PROMPT_CREATED",
    entityType: "course_prompt",
    entityId: prompt.id,
    metadata: { courseId: params.courseId, totalMarks: params.totalMarks },
    ipAddress: params.ipAddress,
  });

  return prompt;
}

/**
 * Removes a rubric, refusing while tasks still depend on it.
 *
 * Deactivating is blocked for the same reason as deleting: an inactive rubric is
 * indistinguishable from a missing one at evaluation time, so allowing it would
 * just move the breakage to the moment the AI runs.
 */
export async function deleteCoursePrompt(params: {
  courseId: string;
  totalMarks: number;
  actorId: string;
  ipAddress: string;
}) {
  const taskCount = await db.task.count({
    where: { course_id: params.courseId, total_marks: params.totalMarks },
  });
  if (taskCount > 0) throw new RubricInUseError(params.totalMarks, taskCount);

  await db.coursePrompt.deleteMany({
    where: { course_id: params.courseId, total_marks: params.totalMarks },
  });

  void writeAuditLog({
    actorId: params.actorId,
    action: "COURSE_PROMPT_UPDATED",
    entityType: "course_prompt",
    entityId: `${params.courseId}:${params.totalMarks}`,
    metadata: { courseId: params.courseId, totalMarks: params.totalMarks, deleted: true },
    ipAddress: params.ipAddress,
  });
}
