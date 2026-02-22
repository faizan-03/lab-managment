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
 *   - Session is locked atomically inside the same transaction that writes attendance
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
 *   1. Upsert the LabSession for (section, date, sessionNumber)
 *   2. Verify all submitted students belong to the section (students only)
 *   3. Inside a single transaction: atomically lock the session (requires
 *      is_locked = false) and create all Attendance rows
 *   4. Write audit log
 *
 * Throws SessionAlreadyLockedError if the session is already locked.
 * Throws if unknown students are submitted.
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

  // Early-exit if already locked (before any DB writes)
  if (labSession.is_locked) {
    throw new SessionAlreadyLockedError(
      "Attendance for this session has already been marked and locked. " +
        "Submit an attendance correction request to make changes.",
    );
  }

  // ── 2. Validate that all submitted students are in the section (students only) ──
  const sectionStudentIds = await db.user.findMany({
    where: { section_id: params.sectionId, role: "STUDENT" },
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

  // ── 3. Atomically lock the session and create attendance rows ─────────────
  // The updateMany for locking uses is_locked: false in the where clause so that
  // if a concurrent request already locked it, this update returns count = 0.
  const [lockResult, createResult] = await db.$transaction([
    db.labSession.updateMany({
      where: { id: labSession.id, is_locked: false },
      data:  {
        is_locked:  true,
        marked_by:  params.classAdminId,
        marked_at:  now,
      },
    }),
    db.attendance.createMany({
      data: params.records.map((r) => ({
        student_id:     r.studentId,
        lab_session_id: labSession.id,
        status:         r.status,
      })),
      skipDuplicates: true,
    }),
  ]);

  if (lockResult.count === 0) {
    throw new SessionAlreadyLockedError(
      "Attendance for this session has already been marked and locked. " +
        "Submit an attendance correction request to make changes.",
    );
  }

  // Use actual inserted count (skipDuplicates may have skipped some)
  const markedCount = createResult.count;

  // ── 4. Audit log ──────────────────────────────────────────────────────────
  await writeAuditLog({
    actorId:    params.classAdminId,
    action:     "ATTENDANCE_MARKED",
    entityType: "lab_session",
    entityId:   labSession.id,
    metadata: {
      labSessionId:  labSession.id,
      sectionId:     params.sectionId,
      sessionNumber: params.sessionNumber,
      markedCount,
      markedAt:      now.toISOString(),
    },
    ipAddress: params.ipAddress,
  });

  return { labSessionId: labSession.id, markedCount };
}

// ── Queries ───────────────────────────────────────────────────────────────────

/**
 * Returns the attendance records for a specific session.
 * Used by ClassAdmin to view their section's attendance.
 */
export async function getSessionAttendance(
  labSessionId: string,
  requestingSectionId: string,
): Promise<{ studentId: string; studentName: string | null; status: AttendanceStatus }[]> {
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
    studentName: r.student?.name ?? null,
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
