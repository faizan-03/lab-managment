/**
 * lib/validations/course.ts
 *
 * Zod schemas for courses and their AI rubrics (ADMIN-authored).
 */

import { z } from "zod";

// ── Course ────────────────────────────────────────────────────────────────────

export const createCourseSchema = z.object({
  code: z
    .string()
    .min(1)
    .max(32)
    .regex(/^[A-Za-z0-9][A-Za-z0-9 _-]*$/, "Code may contain letters, digits, spaces, dashes and underscores"),
  name: z.string().min(1).max(200),
  description: z.string().max(1000).optional(),
});

export const updateCourseSchema = z
  .object({
    name: z.string().min(1).max(200),
    description: z.string().max(1000).nullable(),
    is_active: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "No fields to update");

export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;

// ── Rubric (CoursePrompt) ─────────────────────────────────────────────────────

/**
 * Upper bound on total_marks is a sanity rail, not a policy: the number is a
 * denominator the evaluator has to reason about, and a rubric for a 1000-mark
 * task is a mistake, not a use case.
 */
export const upsertCoursePromptSchema = z.object({
  total_marks: z
    .number()
    .int("Total marks must be a whole number")
    .min(1, "Total marks must be at least 1")
    .max(100, "Total marks must be at most 100"),
  system_prompt: z
    .string()
    .min(40, "A rubric needs enough detail for the evaluator to apply it")
    .max(20000),
  is_active: z.boolean().optional(),
});

export type UpsertCoursePromptInput = z.infer<typeof upsertCoursePromptSchema>;
