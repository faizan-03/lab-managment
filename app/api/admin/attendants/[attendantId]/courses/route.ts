/**
 * GET /api/admin/attendants/[attendantId]/courses — what they may teach
 * PUT /api/admin/attendants/[attendantId]/courses — replace that list
 *
 * ADMIN-only. Assigning a section to an instructor offers only these courses,
 * so this is what decides which subjects they can be given.
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { getIpAddress } from "@/lib/db/audit";
import { apiError } from "@/lib/api/errors";
import { listInstructorCourses, setInstructorCourses } from "@/lib/services/offeringService";
import { setInstructorCoursesSchema } from "@/lib/validations/offering";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ attendantId: string }> },
): Promise<Response> {
  try {
    // An instructor may read their own list — they need it to pick a course
    // when starting a class. Only an admin may read anyone else's.
    const session = await requireRole("ADMIN", "LAB_ATTENDANT");
    const { attendantId } = await params;
    if (session.role !== "ADMIN" && session.userId !== attendantId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.json({ courses: await listInstructorCourses(attendantId) });
  } catch (error) {
    return apiError(error, "[admin/attendants/:id/courses GET]");
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ attendantId: string }> },
): Promise<Response> {
  try {
    const session = await requireRole("ADMIN");
    const ip = getIpAddress(request);
    const { attendantId } = await params;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
    }

    const parsed = setInstructorCoursesSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 },
      );
    }

    // A course they are currently teaching is kept regardless — dropping it
    // would leave that class set to a subject they are no longer qualified for.
    const result = await setInstructorCourses({
      instructorId: attendantId,
      courseIds: parsed.data.courseIds,
      actorId: session.userId,
      ipAddress: ip,
    });

    return NextResponse.json(result);
  } catch (error) {
    return apiError(error, "[admin/attendants/:id/courses PUT]");
  }
}
