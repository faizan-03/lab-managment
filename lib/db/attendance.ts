/**
 * lib/db/attendance.ts
 *
 * Typed data-access queries for LabSession and Attendance models.
 */

import { db } from "@/lib/db/prisma";
import type { AttendanceStatus } from "@prisma/client";

export type AttendanceRecord = {
  id:             string;
  student_id:     string;
  lab_session_id: string;
  status:         AttendanceStatus;
  created_at:     Date;
  student: {
    id:          string;
    name:        string;
    roll_number: string | null;
  };
};

export type LabSessionRecord = {
  id:             string;
  section_id:     string;
  session_date:   Date;
  session_number: number;
  marked_by:      string | null;
  marked_at:      Date | null;
  is_locked:      boolean;
  created_at:     Date;
};

export async function getSessionAttendance(
  labSessionId: string,
): Promise<AttendanceRecord[]> {
  return db.attendance.findMany({
    where: { lab_session_id: labSessionId },
    include: {
      student: { select: { id: true, name: true, roll_number: true } },
    },
    orderBy: { student: { name: "asc" } },
  });
}

export async function getSessionsForSection(
  sectionId: string,
): Promise<LabSessionRecord[]> {
  return db.labSession.findMany({
    where:   { section_id: sectionId },
    orderBy: [{ session_date: "desc" }, { session_number: "asc" }],
  });
}

export async function getStudentAttendance(
  studentId: string,
): Promise<Array<{ id: string; lab_session: LabSessionRecord; status: AttendanceStatus }>> {
  const records = await db.attendance.findMany({
    where:   { student_id: studentId },
    include: { lab_session: true },
    orderBy: { lab_session: { session_date: "desc" } },
  });

  return (records as Array<{ id: string; lab_session: LabSessionRecord; status: AttendanceStatus }>)
    .map((r) => ({
      id:          r.id,
      lab_session: r.lab_session,
      status:      r.status,
    }));
}
