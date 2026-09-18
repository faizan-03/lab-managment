/**
 * GET  /api/admin/courses  — list courses with their marks schemes
 * POST /api/admin/courses  — create a course
 *
 * ADMIN-only. Attendants consume courses when creating offerings and tasks but
 * never author them, so this surface is not opened to LAB_ATTENDANT.
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { getIpAddress } from "@/lib/db/audit";
import { apiError } from "@/lib/api/errors";
import { createCourse, listCourses } from "@/lib/services/courseService";
import { createCourseSchema } from "@/lib/validations/course";

export async function GET(request: Request): Promise<Response> {
  try {
    await requireRole("ADMIN");
    const includeInactive = new URL(request.url).searchParams.get("includeInactive") === "true";
    return NextResponse.json({ courses: await listCourses({ includeInactive }) });
  } catch (error) {
    return apiError(error, "[admin/courses GET]");
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireRole("ADMIN");
    const ip = getIpAddress(request);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
    }

    const parsed = createCourseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 },
      );
    }

    const course = await createCourse({
      ...parsed.data,
      createdBy: session.userId,
      ipAddress: ip,
    });

    return NextResponse.json({ course }, { status: 201 });
  } catch (error) {
    return apiError(error, "[admin/courses POST]");
  }
}
