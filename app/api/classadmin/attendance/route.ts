/**
 * POST /api/classadmin/attendance  — mark attendance for a session
 * GET  /api/classadmin/attendance  — list sessions + attendance for own section
 */

import { NextResponse }        from "next/server";
import { requireRole }         from "@/lib/auth/session";
import { getIpAddress }        from "@/lib/db/audit";
import { parseBody }           from "@/lib/validations/auth";
import { markAttendanceSchema } from "@/lib/validations/attendance";
import {
  markAttendance,
  getSessionAttendance,
  SessionAlreadyLockedError,
} from "@/lib/services/attendanceService";
import { getSessionsForSection } from "@/lib/db/attendance";

// ── GET — list sessions ───────────────────────────────────────────────────────

export async function GET(_request: Request): Promise<Response> {
  try {
    const session = await requireRole("CLASSADMIN");

    if (!session.sectionId) {
      return NextResponse.json({ error: "Class admin has no section assigned" }, { status: 400 });
    }

    const sessions = await getSessionsForSection(session.sectionId);
    return NextResponse.json({ sessions });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[classadmin/attendance GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// ── POST — mark attendance ────────────────────────────────────────────────────

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireRole("CLASSADMIN");
    const ip      = getIpAddress(request);

    if (!session.sectionId) {
      return NextResponse.json({ error: "Class admin has no section assigned" }, { status: 400 });
    }

    const { data, error: validationError } = await parseBody(request, markAttendanceSchema);
    if (!data) {
      return NextResponse.json({ error: validationError }, { status: 400 });
    }

    const result = await markAttendance({
      sectionId:     session.sectionId,
      classAdminId:  session.userId,
      sessionDate:   data.sessionDate,
      sessionNumber: data.sessionNumber as 1 | 2,
      records:       data.records.map((r) => ({
        studentId: r.studentId,
        status:    r.status,
      })),
      ipAddress: ip,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    if (error instanceof SessionAlreadyLockedError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[classadmin/attendance POST]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
