/**
 * PUT    /api/admin/courses/[courseId]/prompts            — create/replace a rubric
 * DELETE /api/admin/courses/[courseId]/prompts?marks=10   — remove a rubric
 *
 * Keyed by (course, total_marks) rather than by row id: the admin thinks in
 * terms of "the 10-mark rubric for OOP", and that pair is the natural key.
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { getIpAddress } from "@/lib/db/audit";
import { apiError } from "@/lib/api/errors";
import { deleteCoursePrompt, upsertCoursePrompt } from "@/lib/services/courseService";
import { upsertCoursePromptSchema } from "@/lib/validations/course";

export async function PUT(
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

    const parsed = upsertCoursePromptSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 },
      );
    }

    const prompt = await upsertCoursePrompt({
      courseId,
      totalMarks: parsed.data.total_marks,
      systemPrompt: parsed.data.system_prompt,
      isActive: parsed.data.is_active,
      actorId: session.userId,
      ipAddress: ip,
    });

    return NextResponse.json({ prompt });
  } catch (error) {
    return apiError(error, "[admin/courses/:id/prompts PUT]");
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ courseId: string }> },
): Promise<Response> {
  try {
    const session = await requireRole("ADMIN");
    const ip = getIpAddress(request);
    const { courseId } = await params;

    const marks = Number(new URL(request.url).searchParams.get("marks"));
    if (!Number.isInteger(marks) || marks < 1) {
      return NextResponse.json({ error: "?marks= must be a positive integer" }, { status: 400 });
    }

    await deleteCoursePrompt({
      courseId,
      totalMarks: marks,
      actorId: session.userId,
      ipAddress: ip,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error, "[admin/courses/:id/prompts DELETE]");
  }
}
