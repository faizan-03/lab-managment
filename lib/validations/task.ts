/**
 * lib/validations/task.ts
 *
 * Zod schemas for task and evaluation inputs.
 */

import { z } from "zod";

// ── Grade students (bulk) ─────────────────────────────────────────────────────

export const gradeStudentsSchema = z.object({
  evaluations: z
    .array(
      z.object({
        studentId: z.string().min(1, "studentId is required"),
        status:    z.enum(["COMPLETE", "INCOMPLETE", "PENDING"]),
        // Upper bound is the task's own total_marks, which this schema cannot
        // see — the route re-checks it against the task before saving.
        score:     z.number().min(0).optional(),
        feedback: z.string().max(2000, "Feedback must be at most 2000 characters").optional(),
      }),
    )
    .min(1, "At least one evaluation is required"),
});

export type GradeStudentsInput = z.infer<typeof gradeStudentsSchema>;

// ── Create task ───────────────────────────────────────────────────────────────

export const createTaskSchema = z.object({
  title:       z.string().min(1).max(200),
  description: z.string().min(1).max(5000),
  deadline:    z.string().datetime({ message: "deadline must be an ISO 8601 datetime string" }),
  guidelines:  z.string().max(5000).optional(),
  courseId:    z.string().min(1, "A course is required"),
  // Must match an active CoursePrompt for the course — checked in createTask,
  // so a task can never exist that the evaluator has no scale to grade.
  totalMarks:  z.number().int().min(1).max(100),
});

export type CreateTaskInput = z.infer<typeof createTaskSchema>;

// ── Assign task to sections ───────────────────────────────────────────────────

export const assignTaskSchema = z.object({
  sectionIds: z.array(z.string().min(1)).min(1, "At least one section is required"),
});

export type AssignTaskInput = z.infer<typeof assignTaskSchema>;
