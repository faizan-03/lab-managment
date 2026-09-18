/**
 * lib/validations/attendance.ts
 *
 * Zod schemas for attendance marking and correction request inputs.
 */

import { z } from "zod";

// ── Mark attendance ───────────────────────────────────────────────────────────

export const markAttendanceSchema = z.object({
  /**
   * Which class this is for. A CLASSADMIN may omit it — they are pinned to
   * their own section — while an instructor, who may teach several, must name
   * one, and it is checked against what they actually teach.
   */
  sectionId: z.string().min(1).optional(),
  sessionDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "sessionDate must be YYYY-MM-DD"),
  sessionNumber: z.union([z.literal(1), z.literal(2)]).refine(Boolean, {
    message: "sessionNumber must be 1 or 2",
  }),
  records: z
    .array(
      z.object({
        studentId: z.string().min(1),
        status:    z.enum(["PRESENT", "ABSENT", "LATE"]),
      }),
    )
    .min(1, "At least one attendance record is required"),
});

export type MarkAttendanceInput = z.infer<typeof markAttendanceSchema>;

// ── Attendance correction request ─────────────────────────────────────────────

export const correctionRequestSchema = z.object({
  labSessionId:    z.string().min(1),
  studentId:       z.string().min(1),
  requestedStatus: z.enum(["PRESENT", "ABSENT", "LATE"]),
  reason:          z.string().min(10, "Reason must be at least 10 characters").max(1000),
});

export type CorrectionRequestInput = z.infer<typeof correctionRequestSchema>;

// ── Review request ────────────────────────────────────────────────────────────

export const reviewRequestSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
});

export type ReviewRequestInput = z.infer<typeof reviewRequestSchema>;
