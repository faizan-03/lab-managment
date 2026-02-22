/**
 * lib/validations/student.ts
 *
 * Zod schemas for ClassAdmin student request submissions and Admin reviews.
 */

import { z } from "zod";

// ── ADD student request payload ───────────────────────────────────────────────

export const addStudentPayloadSchema = z.object({
  name:        z.string().min(1).max(200),
  roll_number: z
    .string()
    .min(1)
    .max(50)
    .regex(/^[a-zA-Z0-9-]+$/, "Roll number may only contain letters, digits, and hyphens"),
});

// ── UPDATE student request payload ────────────────────────────────────────────

export const updateStudentPayloadSchema = z.object({
  student_id: z.string().min(1),
  changes: z
    .object({
      name:            z.string().min(1).max(200).optional(),
      whatsapp_number: z
        .string()
        .regex(/^\+?[1-9]\d{9,14}$/)
        .optional(),
    })
    .strict() // reject any extra fields — prevents role/email escalation
    .refine(
      (obj) => obj.name !== undefined || obj.whatsapp_number !== undefined,
      { message: "At least one field must be provided in changes" },
    ),
});

// ── DELETE student request payload ────────────────────────────────────────────

export const deleteStudentPayloadSchema = z.object({
  student_id: z.string().min(1),
});

// ── Submit student request (ClassAdmin) ──────────────────────────────────────

export const submitStudentRequestSchema = z
  .discriminatedUnion("type", [
    z.object({ type: z.literal("ADD"),    payload: addStudentPayloadSchema }),
    z.object({ type: z.literal("UPDATE"), payload: updateStudentPayloadSchema }),
    z.object({ type: z.literal("DELETE"), payload: deleteStudentPayloadSchema }),
  ]);

export type SubmitStudentRequestInput = z.infer<typeof submitStudentRequestSchema>;

// ── Bulk create students (Admin) ──────────────────────────────────────────────

/**
 * Each line in the bulk input is "Name, RollNumber".
 * The schema validates the parsed rows (after splitting by newline).
 */
export const bulkCreateStudentRowSchema = z.object({
  name:        z.string().min(1).max(200),
  roll_number: z.string().min(1).max(50).regex(/^[a-zA-Z0-9-]+$/),
});

export type BulkCreateStudentRow = z.infer<typeof bulkCreateStudentRowSchema>;
