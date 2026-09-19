/**
 * lib/validations/offering.ts
 *
 * Zod schemas for class offerings — the term-scoped unit a section is taught in.
 */

import { z } from "zod";

/**
 * Which semester of the programme a class is in. Promotion increments it.
 *
 * A fixed 1–8 rather than a typed label: there is nothing to spell wrong, the
 * ordering is meaningful, and "promote" becomes an obvious +1 instead of asking
 * the admin to invent a name for every term.
 */
const semester = z
  .number()
  .int("Semester must be a whole number")
  .min(1, "Semester must be between 1 and 8")
  .max(8, "Semester must be between 1 and 8");

/**
 * Grading weights are RELATIVE, not a percentage split — calcGrade drops
 * components with no data and rescales what remains. They therefore need not sum
 * to 100; they only need to not all be zero, which would leave nothing to grade.
 */
const weights = {
  attendance_max_pts: z.number().min(0.5).max(100).optional(),
  attendance_weight: z.number().min(0).max(1000).optional(),
  task_weight: z.number().min(0).max(1000).optional(),
  quiz_weight: z.number().min(0).max(1000).optional(),
  grades_visible: z.boolean().optional(),
  show_percentage: z.boolean().optional(),
  show_letter_grade: z.boolean().optional(),
};

export const createOfferingSchema = z.object({
  sectionId: z.string().min(1, "A section is required"),
  courseId: z.string().min(1, "A course is required"),
  /** Omitted by an attendant creating his own class — he is the instructor. */
  instructorId: z.string().min(1).optional(),
  semester,
});

export const createClassSchema = z.object({
  name: z.string().min(1, "Section name is required").max(100),
  batch: z.string().min(1, "Batch is required").max(50),
  courseId: z.string().min(1, "A course is required"),
  instructorId: z.string().min(1).optional(),
  semester,
});

export const assignInstructorSchema = z.object({
  instructorId: z.string().min(1, "An instructor is required"),
});

export const promoteClassSchema = z.object({
  /** New section label, e.g. "BSCS-5A". Omitted leaves the name unchanged. */
  name: z.string().min(1).max(100).optional(),
  batch: z.string().min(1).max(50).optional(),
  courseId: z.string().min(1, "The next course is required"),
  instructorId: z.string().min(1, "The next instructor is required"),
  /** The semester being moved INTO — normally the current one plus 1. */
  semester,
});

export const updateOfferingSchema = z
  .object({ semester: semester.optional(), ...weights })
  .refine((v) => Object.keys(v).length > 0, "No fields to update")
  .refine(
    (v) =>
      [v.attendance_weight, v.task_weight, v.quiz_weight].every((w) => w === undefined) ||
      (v.attendance_weight ?? 0) + (v.task_weight ?? 0) + (v.quiz_weight ?? 0) > 0,
    "At least one weight must be greater than zero",
  );

export const createAttendantSchema = z.object({
  name: z.string().min(1, "Name is required").max(120),
  email: z.string().trim().toLowerCase().email("A valid email is required").max(200),
  /** Courses they are qualified to teach. Editable afterwards. */
  courseIds: z.array(z.string().min(1)).optional(),
});

/** Replaces an instructor's course list wholesale. */
export const setInstructorCoursesSchema = z.object({
  courseIds: z.array(z.string().min(1)),
});

export type CreateOfferingInput = z.infer<typeof createOfferingSchema>;
export type CreateClassInput = z.infer<typeof createClassSchema>;
export type PromoteClassInput = z.infer<typeof promoteClassSchema>;
export type UpdateOfferingInput = z.infer<typeof updateOfferingSchema>;
export type CreateAttendantInput = z.infer<typeof createAttendantSchema>;
export type SetInstructorCoursesInput = z.infer<typeof setInstructorCoursesSchema>;
