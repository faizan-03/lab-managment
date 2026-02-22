/**
 * GET /api/student/attendance
 * Returns the student's own attendance records (with session details).
 */

import { NextResponse }    from "next/server";
import { requireRole }     from "@/lib/auth/session";
import { getStudentAttendance } from "@/lib/db/attendance";

export async function GET(_request: Request): Promise<Response> {
  try {
    const session = await requireRole("STUDENT", "CLASSADMIN");
    const records = await getStudentAttendance(session.userId);
    return NextResponse.json({ records });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[student/attendance GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
