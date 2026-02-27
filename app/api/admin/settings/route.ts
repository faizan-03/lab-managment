/**
 * GET  /api/admin/settings  — read grade visibility settings
 * PATCH /api/admin/settings — update grade visibility settings
 */

import { NextResponse }   from "next/server";
import { requireRole }    from "@/lib/auth/session";
import { db }             from "@/lib/db/prisma";
import { z }              from "zod";
import { parseBody }      from "@/lib/validations/auth";

const settingsSchema = z.object({
  isVisible:          z.boolean().optional(),
  showPercentage:     z.boolean().optional(),
  showLetterGrade:    z.boolean().optional(),
  attendanceMaxPts:   z.number().positive().optional(),
});

// ── GET ───────────────────────────────────────────────────────────────────────

export async function GET(_req: Request): Promise<Response> {
  try {
    await requireRole("ADMIN");

    const row = await db.gradeSettings.upsert({
      where:  { id: "singleton" },
      update: {},
      create: { id: "singleton" },
    });

    return NextResponse.json({
      isVisible:        row.is_visible,
      showPercentage:   row.show_percentage,
      showLetterGrade:  row.show_letter_grade,
      attendanceMaxPts: row.attendance_max_pts,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[admin/settings GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// ── PATCH ─────────────────────────────────────────────────────────────────────

export async function PATCH(req: Request): Promise<Response> {
  try {
    await requireRole("ADMIN");

    const { data, error: validationError } = await parseBody(req, settingsSchema);
    if (!data) return NextResponse.json({ error: validationError }, { status: 400 });

    const row = await db.gradeSettings.upsert({
      where:  { id: "singleton" },
      update: {
        ...(data.isVisible          !== undefined && { is_visible:           data.isVisible }),
        ...(data.showPercentage     !== undefined && { show_percentage:      data.showPercentage }),
        ...(data.showLetterGrade    !== undefined && { show_letter_grade:    data.showLetterGrade }),
        ...(data.attendanceMaxPts   !== undefined && { attendance_max_pts:   data.attendanceMaxPts }),
      },
      create: {
        id:                 "singleton",
        is_visible:         data.isVisible        ?? true,
        show_percentage:    data.showPercentage   ?? true,
        show_letter_grade:  data.showLetterGrade  ?? true,
        attendance_max_pts: data.attendanceMaxPts ?? 5,
      },
    });

    return NextResponse.json({
      success:          true,
      isVisible:        row.is_visible,
      showPercentage:   row.show_percentage,
      showLetterGrade:  row.show_letter_grade,
      attendanceMaxPts: row.attendance_max_pts,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[admin/settings PATCH]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
