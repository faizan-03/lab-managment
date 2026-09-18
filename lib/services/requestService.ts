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
import { syncMemberJoin } from "@/lib/services/offeringService";
import { activeOfferingForSection } from "@/lib/auth/scope";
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
  // Validate type then payload shape
  const validators: Record<string, z.ZodTypeAny> = {
    ADD:    addStudentPayloadSchema,
    UPDATE: updateStudentPayloadSchema,
    DELETE: deleteStudentPayloadSchema,
  };

  const validator = validators[params.type];
  if (!validator) {
    throw new Error(`Unknown request type: ${params.type}`);
  }

  const parseResult = validator.safeParse(params.payload);
  if (!parseResult.success) {
    throw new Error(`Invalid payload for ${params.type} request: ${parseResult.error.message}`);
  }

  // Stamp the term the request belongs to. This is what routes it to the
  // instructor who owns the class, rather than to every admin.
  const offering = await activeOfferingForSection(params.sectionId);

  const request = await db.studentRequest.create({
    data: {
      type:         params.type,
      section_id:   params.sectionId,
      offering_id:  offering?.id ?? null,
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
 * Uses an atomic conditional update to prevent TOCTOU races.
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
    // Atomic conditional update — only updates if still PENDING
    const result = await db.studentRequest.updateMany({
      where: { id: params.requestId, status: "PENDING" },
      data:  { status: "REJECTED", reviewed_by: params.reviewedBy, reviewed_at: now },
    });

    if (result.count === 0) {
      throw new Error("Request was already processed by another reviewer");
    }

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

    const addedStudentIds: string[] = [];

    await db.$transaction(async (tx) => {
      const updateResult = await tx.studentRequest.updateMany({
        where: { id: request.id, status: "PENDING" },
        data:  { status: "APPROVED", reviewed_by: params.reviewedBy, reviewed_at: now },
      });
      if (updateResult.count === 0) {
        throw new Error("Request was already processed by another reviewer");
      }

      const newStudent = await tx.user.create({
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
        select: { id: true },
      });

      addedStudentIds.push(newStudent.id);

      // Enroll the new student in every task already assigned to this section
      // so they appear in all previous tasks with a default PENDING status.
      const assignedTasks = await tx.taskAssignment.findMany({
        where:  { section_id: request.section_id },
        select: { task_id: true },
      });

      if (assignedTasks.length > 0) {
        await tx.studentTaskEvaluation.createMany({
          data: assignedTasks.map((a) => ({
            task_id:    a.task_id,
            student_id: newStudent.id,
            section_id: request.section_id,
          })),
          skipDuplicates: true,
        });
      }
    });

    await syncMemberJoin(request.section_id, addedStudentIds);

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

    // Verify the target student exists and belongs to this section
    const student = await db.user.findUnique({
      where:  { id: payload.student_id },
      select: { id: true, section_id: true },
    });
    if (!student) throw new Error(`Student ${payload.student_id} not found`);
    if (student.section_id !== request.section_id) {
      throw new Error(`Student does not belong to section ${request.section_id}`);
    }

    const updateResult = await db.studentRequest.updateMany({
      where: { id: request.id, status: "PENDING" },
      data:  { status: "APPROVED", reviewed_by: params.reviewedBy, reviewed_at: now },
    });
    if (updateResult.count === 0) {
      throw new Error("Request was already processed by another reviewer");
    }

    await db.user.update({
      where: { id: payload.student_id },
      data:  payload.changes,
    });

    await writeAuditLog({
      actorId: params.reviewedBy, action: "STUDENT_REQUEST_APPROVED",
      entityType: "student_request", entityId: request.id,
      metadata: { type: "UPDATE", studentId: payload.student_id, changes: payload.changes,
                  reviewedBy: params.reviewedBy },
      ipAddress: params.ipAddress,
    });

  } else if (request.type === "DELETE") {
    const payload = deleteStudentPayloadSchema.parse(request.payload);

    // Verify the student exists and is currently active before soft-deleting
    const student = await db.user.findUnique({
      where:  { id: payload.student_id },
      select: { id: true, is_active: true },
    });
    if (!student) throw new Error(`Student ${payload.student_id} not found`);
    if (!student.is_active) throw new Error("Student is already inactive");

    const updateResult = await db.studentRequest.updateMany({
      where: { id: request.id, status: "PENDING" },
      data:  { status: "APPROVED", reviewed_by: params.reviewedBy, reviewed_at: now },
    });
    if (updateResult.count === 0) {
      throw new Error("Request was already processed by another reviewer");
    }

    await db.$transaction([
      // Soft-delete the student (requires is_active: true to guard against double-delete)
      db.user.updateMany({
        where: { id: payload.student_id, is_active: true },
        data:  { is_active: false },
      }),
      // Revoke ALL refresh tokens — force logout from all devices
      db.refreshToken.updateMany({
        where: { user_id: payload.student_id, revoked_at: null },
        data:  { revoked_at: now },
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

  } else {
    // Unrecognised request type — record the anomaly and fail loudly
    await writeAuditLog({
      actorId:    params.reviewedBy,
      action:     "STUDENT_REQUEST_APPROVED", // closest available action
      entityType: "student_request",
      entityId:   request.id,
      metadata:   { type: request.type, requestId: request.id, error: "unknown_type" },
      ipAddress:  params.ipAddress,
    }).catch((e) => console.error("[requestService] audit for unknown type failed:", e));

    throw new Error(
      `Unknown student request type "${request.type}" (request id: ${request.id})`,
    );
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
 * Uses atomic conditional updates to prevent TOCTOU races.
 * On APPROVED: upserts the Attendance record to the requested status.
 * On REJECTED: updates status only.
 * Expired requests cannot be reviewed (status set to EXPIRED atomically).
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

  // Atomically expire if past the deadline
  if (request.expires_at < now) {
    await db.attendanceUpdateRequest.updateMany({
      where: { id: params.requestId, status: "PENDING" },
      data:  { status: "EXPIRED" },
    });
    throw new Error("Correction request has expired (24-hour window passed)");
  }

  if (params.decision === "REJECTED") {
    const result = await db.attendanceUpdateRequest.updateMany({
      where: { id: params.requestId, status: "PENDING" },
      data:  { status: "REJECTED", reviewed_by: params.reviewedBy, reviewed_at: now },
    });

    if (result.count === 0) {
      throw new Error("Request was already processed by another reviewer");
    }

    await writeAuditLog({
      actorId:    params.reviewedBy,
      action:     "ATTENDANCE_CORRECTION_REJECTED",
      entityType: "attendance_update_request",
      entityId:   params.requestId,
      ipAddress:  params.ipAddress,
    });
    return;
  }

  // ── APPROVED — atomically update request status then upsert attendance ─────
  const result = await db.attendanceUpdateRequest.updateMany({
    where: { id: params.requestId, status: "PENDING" },
    data:  { status: "APPROVED", reviewed_by: params.reviewedBy, reviewed_at: now },
  });

  if (result.count === 0) {
    throw new Error("Request was already processed by another reviewer");
  }

  await db.attendance.upsert({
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
  });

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
