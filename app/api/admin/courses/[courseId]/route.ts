/**
 * GET   /api/admin/courses/[courseId] — one course with its full rubrics
 * PATCH /api/admin/courses/[courseId] — rename / describe / activate
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { getIpAddress } from "@/lib/db/audit";
import { apiError } from "@/lib/api/errors";
import { getCourse, updateCourse } from "@/lib/services/courseService";
import { updateCourseSchema } from "@/lib/validations/course";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ courseId: string }> },
): Promise<Response> {
  try {
    // Rubrics are the marking criteria for a course an instructor may be
    // teaching, so reading them is not an admin privilege. Editing still is.
    await requireRole("ADMIN", "LAB_ATTENDANT");
    const { courseId } = await params;
    return NextResponse.json({ course: await getCourse(courseId) });
  } catch (error) {
    return apiError(error, "[admin/courses/:id GET]");
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ courseId: string }> },
): Promise<Response> {
  try {
    const session = await requireRole("ADMIN");
    const ip = getIpAddress(request);
    const { courseId } = await params;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
    }

    const parsed = updateCourseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 },
      );
    }

    const course = await updateCourse({
      courseId,
      data: parsed.data,
      actorId: session.userId,
      ipAddress: ip,
    });

    return NextResponse.json({ course });
  } catch (error) {
    return apiError(error, "[admin/courses/:id PATCH]");
  }
}
