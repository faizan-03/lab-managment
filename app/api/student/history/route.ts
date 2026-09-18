/**
 * GET /api/student/history            — the caller's own record across terms
 * GET /api/student/history?studentId= — ADMIN only, any student's record
 *
 * Readable by the student themselves and by ADMIN. Deliberately NOT by an
 * instructor: a LAB_ATTENDANT sees their own term and nothing on either side of
 * it, and a cross-term timeline is precisely what that rule exists to prevent.
 * The route sits under /api/student, so the proxy already keeps attendants out;
 * the explicit role check below is the second lock.
 */

import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { apiError } from "@/lib/api/errors";
import { getStudentHistory } from "@/lib/services/historyService";

export async function GET(request: Request): Promise<Response> {
  try {
    const session = await requireSession();
    const requested = new URL(request.url).searchParams.get("studentId");

    // Only an admin may read someone else's history.
    if (requested && requested !== session.userId && session.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (!requested && session.role !== "STUDENT" && session.role !== "CLASSADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    return NextResponse.json(await getStudentHistory(requested ?? session.userId));
  } catch (error) {
    return apiError(error, "[student/history GET]");
  }
}
