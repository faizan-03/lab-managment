/**
 * lib/services/requestService.ts
 *
 * Submit and review two kinds of requests:
 *
 *   A. StudentRequest  (ClassAdmin submits → Admin reviews)
 *      Types: ADD | UPDATE | DELETE
 *      - ADD:    Create a student in the ClassAdmin's section
 *      - UPDATE: Change name / whatsapp_number for a student
 *      - DELETE: Soft-delete a student + revoke all their refresh tokens
 *
 *   B. AttendanceUpdateRequest  (ClassAdmin submits → Admin reviews)
 *      - Correction request for a locked session
 *      - Expires automatically 24 hours after creation
 *      - On approval: upsert the Attendance record
 *
 * All approval side-effects run inside a DB transaction followed by audit logs.
 */

import type { AttendanceStatus } from "@prisma/client";
import { z }                     from "zod";
import { db }                    from "@/lib/db/prisma";
import { writeAuditLog }         from "@/lib/db/audit";
import { hashPassword }          from "@/lib/auth/password";
import {
  addStudentPayloadSchema,
  updateStudentPayloadSchema,
  deleteStudentPayloadSchema,
} from "@/lib/validations/student";

// ── Constants ─────────────────────────────────────────────────────────────────

const CORRECTION_REQUEST_EXPIRY_MS = 24 * 60 * 60 * 1_000; // 24 hours

// ── A. Student Requests ───────────────────────────────────────────────────────

export interface SubmitStudentRequestParams {
  type:        "ADD" | "UPDATE" | "DELETE";
  sectionId:   string;
  requestedBy: string;
  payload:     Record<string, unknown>;
  ipAddress:   string;
}

/**
 * ClassAdmin submits a student management request for Admin review.
 * The payload is validated against the expected shape for each request type
 * before being persisted as JSON.
 */
export async function submitStudentRequest(
  params: SubmitStudentRequestParams,
): Promise<{ requestId: string }> {
  // Validate payload shape per type
  const validators: Record<string, z.ZodTypeAny> = {
    ADD:    addStudentPayloadSchema,
    UPDATE: updateStudentPayloadSchema,
    DELETE: deleteStudentPayloadSchema,
  };

  const parseResult = validators[params.type]?.safeParse(params.payload);
  if (!parseResult?.success) {
    throw new Error(`Invalid payload for ${params.type} request: ${parseResult?.error.message}`);
  }

  const request = await db.studentRequest.create({
    data: {
      type:         params.type,
      section_id:   params.sectionId,
      requested_by: params.requestedBy,
      payload:      params.payload,
    },
    select: { id: true },
  });

  await writeAuditLog({
    actorId:    params.requestedBy,
    action:     "STUDENT_REQUEST_SUBMITTED",
    entityType: "student_request",
    entityId:   request.id,
    metadata:   { type: params.type, sectionId: params.sectionId },
    ipAddress:  params.ipAddress,
  });

  return { requestId: request.id };
}

// ── Review student request ────────────────────────────────────────────────────

export interface ReviewStudentRequestParams {
  requestId:  string;
  reviewedBy: string;
  decision:   "APPROVED" | "REJECTED";
  ipAddress:  string;
}

/**
 * Admin approves or rejects a pending StudentRequest.
 * On APPROVED: executes the side-effect (create/update/soft-delete student).
 * On REJECTED: updates status only.
 */
export async function reviewStudentRequest(
  params: ReviewStudentRequestParams,
): Promise<void> {
  const request = await db.studentRequest.findUnique({
    where:  { id: params.requestId },
    select: { id: true, type: true, section_id: true, status: true, payload: true },
  });

  if (!request) throw new Error("Student request not found");
  if (request.status !== "PENDING") {
    throw new Error(`Request has already been ${request.status.toLowerCase()}`);
  }

  const now = new Date();

  if (params.decision === "REJECTED") {
    await db.studentRequest.update({
      where:  { id: params.requestId },
      data:   { status: "REJECTED", reviewed_by: params.reviewedBy, reviewed_at: now },
      select: { id: true },
    });

    await writeAuditLog({
      actorId:    params.reviewedBy,
      action:     "STUDENT_REQUEST_REJECTED",
      entityType: "student_request",
      entityId:   params.requestId,
      metadata:   { type: request.type, requestId: params.requestId },
      ipAddress:  params.ipAddress,
    });
    return;
  }

  // ── APPROVED — execute side-effect ─────────────────────────────────────────
  await executeStudentRequestApproval(request, params);
}

async function executeStudentRequestApproval(
  request: { id: string; type: string; section_id: string; payload: unknown },
  params:  ReviewStudentRequestParams,
): Promise<void> {
  const now = new Date();

  if (request.type === "ADD") {
    const payload = addStudentPayloadSchema.parse(request.payload);
    const email        = `${payload.roll_number}@uog.edu.pk`;
    const passwordHash = await hashPassword(payload.roll_number);

    await db.$transaction([
      db.user.create({
        data: {
          name:                 payload.name,
          email,
          password_hash:        passwordHash,
          role:                 "STUDENT",
          roll_number:          payload.roll_number,
          section_id:           request.section_id,
          must_change_password: true,
          is_verified:          false,
        },
      }),
      db.studentRequest.update({
        where: { id: request.id },
        data:  { status: "APPROVED", reviewed_by: params.reviewedBy, reviewed_at: now },
      }),
    ]);

    await Promise.all([
      writeAuditLog({
        actorId: params.reviewedBy, action: "STUDENT_CREATED",
        metadata: { rollNumber: payload.roll_number, sectionId: request.section_id },
        ipAddress: params.ipAddress,
      }),
      writeAuditLog({
        actorId: params.reviewedBy, action: "STUDENT_REQUEST_APPROVED",
        entityType: "student_request", entityId: request.id,
        metadata: { type: "ADD", requestId: request.id, reviewedBy: params.reviewedBy },
        ipAddress: params.ipAddress,
      }),
    ]);

  } else if (request.type === "UPDATE") {
    const payload = updateStudentPayloadSchema.parse(request.payload);

    await db.$transaction([
      db.user.update({
        where: { id: payload.student_id },
        data:  payload.changes,
      }),
      db.studentRequest.update({
        where: { id: request.id },
        data:  { status: "APPROVED", reviewed_by: params.reviewedBy, reviewed_at: now },
      }),
    ]);

    await writeAuditLog({
      actorId: params.reviewedBy, action: "STUDENT_REQUEST_APPROVED",
      entityType: "student_request", entityId: request.id,
      metadata: { type: "UPDATE", studentId: payload.student_id, changes: payload.changes,
                  reviewedBy: params.reviewedBy },
      ipAddress: params.ipAddress,
    });

  } else if (request.type === "DELETE") {
    const payload = deleteStudentPayloadSchema.parse(request.payload);

    await db.$transaction([
      // Soft-delete the student
      db.user.update({
        where: { id: payload.student_id },
        data:  { is_active: false },
      }),
      // Revoke ALL refresh tokens — force logout from all devices
      db.refreshToken.updateMany({
        where: { user_id: payload.student_id, revoked_at: null },
        data:  { revoked_at: now },
      }),
      db.studentRequest.update({
        where: { id: request.id },
        data:  { status: "APPROVED", reviewed_by: params.reviewedBy, reviewed_at: now },
      }),
    ]);

    await Promise.all([
      writeAuditLog({
        actorId: params.reviewedBy, action: "STUDENT_SOFT_DELETED",
        entityType: "user", entityId: payload.student_id,
        metadata:  { requestId: request.id },
        ipAddress: params.ipAddress,
      }),
      writeAuditLog({
        actorId: params.reviewedBy, action: "STUDENT_REQUEST_APPROVED",
        entityType: "student_request", entityId: request.id,
        metadata:  { type: "DELETE", studentId: payload.student_id, reviewedBy: params.reviewedBy },
        ipAddress: params.ipAddress,
      }),
    ]);
  }
}

// ── B. Attendance Correction Requests ─────────────────────────────────────────

export interface SubmitCorrectionRequestParams {
  labSessionId:    string;
  requestedBy:     string;
  studentId:       string;
  requestedStatus: AttendanceStatus;
  reason:          string;
  ipAddress:       string;
}

/**
 * ClassAdmin submits an attendance correction request for a locked session.
 * Expires 24 hours after creation.
 */
export async function submitAttendanceCorrectionRequest(
  params: SubmitCorrectionRequestParams,
): Promise<{ requestId: string }> {
  // Verify session exists and is locked
  const session = await db.labSession.findUnique({
    where:  { id: params.labSessionId },
    select: { id: true, is_locked: true },
  });

  if (!session) throw new Error("Lab session not found");
  if (!session.is_locked) {
    throw new Error(
      "Attendance has not been marked yet. Mark attendance directly instead of submitting a correction.",
    );
  }

  const expiresAt = new Date(Date.now() + CORRECTION_REQUEST_EXPIRY_MS);

  const request = await db.attendanceUpdateRequest.create({
    data: {
      lab_session_id:   params.labSessionId,
      requested_by:     params.requestedBy,
      student_id:       params.studentId,
      requested_status: params.requestedStatus,
      reason:           params.reason,
      expires_at:       expiresAt,
    },
    select: { id: true },
  });

  await writeAuditLog({
    actorId:    params.requestedBy,
    action:     "ATTENDANCE_CORRECTION_REQUESTED",
    entityType: "attendance_update_request",
    entityId:   request.id,
    metadata: {
      labSessionId:    params.labSessionId,
      studentId:       params.studentId,
      requestedStatus: params.requestedStatus,
    },
    ipAddress: params.ipAddress,
  });

  return { requestId: request.id };
}

// ── Review attendance correction request ──────────────────────────────────────

export interface ReviewCorrectionRequestParams {
  requestId:  string;
  reviewedBy: string;
  decision:   "APPROVED" | "REJECTED";
  ipAddress:  string;
}

/**
 * Admin approves or rejects an attendance correction request.
 * On APPROVED: upserts the Attendance record to the requested status.
 * On REJECTED: updates status only.
 * Expired requests cannot be reviewed (status set to EXPIRED automatically).
 */
export async function reviewAttendanceCorrectionRequest(
  params: ReviewCorrectionRequestParams,
): Promise<void> {
  const request = await db.attendanceUpdateRequest.findUnique({
    where:  { id: params.requestId },
    select: {
      id:               true,
      status:           true,
      expires_at:       true,
      lab_session_id:   true,
      student_id:       true,
      requested_status: true,
    },
  });

  if (!request) throw new Error("Attendance correction request not found");
  if (request.status !== "PENDING") {
    throw new Error(`Request has already been ${request.status.toLowerCase()}`);
  }

  const now = new Date();

  // Auto-expire
  if (request.expires_at < now) {
    await db.attendanceUpdateRequest.update({
      where:  { id: params.requestId },
      data:   { status: "EXPIRED" },
      select: { id: true },
    });
    throw new Error("Correction request has expired (24-hour window passed)");
  }

  if (params.decision === "REJECTED") {
    await db.attendanceUpdateRequest.update({
      where:  { id: params.requestId },
      data:   { status: "REJECTED", reviewed_by: params.reviewedBy, reviewed_at: now },
      select: { id: true },
    });

    await writeAuditLog({
      actorId:    params.reviewedBy,
      action:     "ATTENDANCE_CORRECTION_REJECTED",
      entityType: "attendance_update_request",
      entityId:   params.requestId,
      ipAddress:  params.ipAddress,
    });
    return;
  }

  // ── APPROVED — upsert the attendance record ────────────────────────────────
  await db.$transaction([
    db.attendance.upsert({
      where: {
        student_id_lab_session_id: {
          student_id:     request.student_id,
          lab_session_id: request.lab_session_id,
        },
      },
      update: { status: request.requested_status },
      create: {
        student_id:     request.student_id,
        lab_session_id: request.lab_session_id,
        status:         request.requested_status,
      },
    }),
    db.attendanceUpdateRequest.update({
      where: { id: params.requestId },
      data:  { status: "APPROVED", reviewed_by: params.reviewedBy, reviewed_at: now },
    }),
  ]);

  await writeAuditLog({
    actorId:    params.reviewedBy,
    action:     "ATTENDANCE_CORRECTION_APPROVED",
    entityType: "attendance_update_request",
    entityId:   params.requestId,
    metadata: {
      studentId:       request.student_id,
      labSessionId:    request.lab_session_id,
      requestedStatus: request.requested_status,
    },
    ipAddress: params.ipAddress,
  });
}
