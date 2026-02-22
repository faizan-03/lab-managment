/**
 * lib/services/attendanceService.ts
 *
 * Class Admin attendance marking with session locking.
 *
 * Rules:
 *   - Up to 2 sessions per day per section (session_number 1 or 2)
 *   - Marking is ONE-TIME: once the LabSession is locked it cannot be directly
 *     edited — only via an approved AttendanceUpdateRequest
 *   - All submitted attendance records are created in a single transaction
 *   - Session is locked immediately after marking (marked_by, marked_at, is_locked)
 *   - Audit log ATTENDANCE_MARKED is emitted on success
 *
 * Caller responsibility:
 *   Verify that `classAdminSectionId === params.sectionId` before calling.
 *   This service trusts the section_id it receives.
 */

import type { AttendanceStatus } from "@prisma/client";
import { db }                    from "@/lib/db/prisma";
import { writeAuditLog }         from "@/lib/db/audit";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface AttendanceRecord {
  studentId: string;
  status:    AttendanceStatus;
}

export interface MarkAttendanceParams {
  sectionId:     string;
  classAdminId:  string;
  /** ISO date string or Date; only the date part is used. */
  sessionDate:   string | Date;
  sessionNumber: 1 | 2;
  records:       AttendanceRecord[];
  ipAddress:     string;
}

export interface AttendanceResult {
  labSessionId: string;
  markedCount:  number;
}

// ── Commands ──────────────────────────────────────────────────────────────────

/**
 * Marks attendance for a lab session.
 *
 * Workflow:
 *   1. Find or create the LabSession for (section, date, sessionNumber)
 *   2. Reject if the session is already locked
 *   3. Verify all submitted students belong to the section
 *   4. Create all Attendance rows in a transaction + lock the session
 *   5. Write audit log
 *
 * Throws if the session is already locked or if unknown students are submitted.
 */
export async function markAttendance(
  params: MarkAttendanceParams,
): Promise<AttendanceResult> {
  // Normalise session date to midnight UTC (DATE field, no time component)
  const rawDate    = new Date(params.sessionDate);
  const sessionDate = new Date(
    Date.UTC(rawDate.getUTCFullYear(), rawDate.getUTCMonth(), rawDate.getUTCDate()),
  );

  // ── 1. Find or create LabSession ──────────────────────────────────────────
  const labSession = await db.labSession.upsert({
    where: {
      section_id_session_date_session_number: {
        section_id:     params.sectionId,
        session_date:   sessionDate,
        session_number: params.sessionNumber,
      },
    },
    update: {}, // no-op if it already exists
    create: {
      section_id:     params.sectionId,
      session_date:   sessionDate,
      session_number: params.sessionNumber,
    },
    select: { id: true, is_locked: true },
  });

  // ── 2. Reject if already locked ───────────────────────────────────────────
  if (labSession.is_locked) {
    throw new SessionAlreadyLockedError(
      "Attendance for this session has already been marked and locked. " +
        "Submit an attendance correction request to make changes.",
    );
  }

  // ── 3. Validate that all submitted students are in the section ────────────
  const sectionStudentIds = await db.user.findMany({
    where: { section_id: params.sectionId },
    select: { id: true },
  });
  const validIds = new Set(sectionStudentIds.map((s) => s.id));

  const unknownStudents = params.records.filter((r) => !validIds.has(r.studentId));
  if (unknownStudents.length > 0) {
    throw new Error(
      `Students not in section: ${unknownStudents.map((s) => s.studentId).join(", ")}`,
    );
  }

  const now = new Date();

  // ── 4. Atomically create attendance rows + lock the session ──────────────
  await db.$transaction([
    db.attendance.createMany({
      data: params.records.map((r) => ({
        student_id:     r.studentId,
        lab_session_id: labSession.id,
        status:         r.status,
      })),
      skipDuplicates: true, // safety guard against double-submission race
    }),
    db.labSession.update({
      where: { id: labSession.id },
      data: {
        is_locked:  true,
        marked_by:  params.classAdminId,
        marked_at:  now,
      },
    }),
  ]);

  // ── 5. Audit log ──────────────────────────────────────────────────────────
  await writeAuditLog({
    actorId:    params.classAdminId,
    action:     "ATTENDANCE_MARKED",
    entityType: "lab_session",
    entityId:   labSession.id,
    metadata: {
      labSessionId:  labSession.id,
      sectionId:     params.sectionId,
      sessionNumber: params.sessionNumber,
      markedCount:   params.records.length,
      markedAt:      now.toISOString(),
    },
    ipAddress: params.ipAddress,
  });

  return { labSessionId: labSession.id, markedCount: params.records.length };
}

// ── Queries ───────────────────────────────────────────────────────────────────

/**
 * Returns the attendance records for a specific session.
 * Used by ClassAdmin to view their section's attendance.
 */
export async function getSessionAttendance(
  labSessionId: string,
  requestingSectionId: string,
): Promise<{ studentId: string; studentName: string; status: AttendanceStatus }[]> {
  const session = await db.labSession.findUnique({
    where:  { id: labSessionId },
    select: { id: true, section_id: true },
  });

  if (!session || session.section_id !== requestingSectionId) {
    throw new Error("Lab session not found in your section");
  }

  const records = await db.attendance.findMany({
    where:   { lab_session_id: labSessionId },
    orderBy: { student: { roll_number: "asc" } },
    select: {
      student_id: true,
      status:     true,
      student: { select: { name: true } },
    },
  });

  return records.map((r) => ({
    studentId:   r.student_id,
    studentName: r.student.name,
    status:      r.status,
  }));
}

// ── Typed errors ──────────────────────────────────────────────────────────────

export class SessionAlreadyLockedError extends Error {
  readonly statusCode = 409;
  constructor(message: string) {
    super(message);
    this.name = "SessionAlreadyLockedError";
  }
}
