/**
 * POST /api/classadmin/attendance  — mark attendance for a session
 * GET  /api/classadmin/attendance  — list sessions + attendance for own section
 */

import { NextResponse }        from "next/server";
import { requireRole }         from "@/lib/auth/session";
import { resolveTargetSection } from "@/lib/auth/scope";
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

export async function GET(request: Request): Promise<Response> {
  try {
    const session = await requireRole("CLASSADMIN", "LAB_ATTENDANT", "ADMIN");
    const sectionId = await resolveTargetSection(
      session,
      new URL(request.url).searchParams.get("sectionId"),
    );

    const sessions = await getSessionsForSection(sectionId);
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
    const session = await requireRole("CLASSADMIN", "LAB_ATTENDANT", "ADMIN");
    const ip      = getIpAddress(request);

    const { data, error: validationError } = await parseBody(request, markAttendanceSchema);
    if (!data) {
      return NextResponse.json({ error: validationError }, { status: 400 });
    }

    const sectionId = await resolveTargetSection(session, data.sectionId);

    const result = await markAttendance({
      sectionId,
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
