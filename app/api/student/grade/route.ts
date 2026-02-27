/**
 * GET /api/student/grade
 *
 * Returns the authenticated student's lab grade, subject to admin visibility
 * settings. If the admin has turned grades off, `visible: false` is returned
 * and the frontend must not display any grade information.
 *
 * Grade formula:
 *   Attendance: PRESENT=4.5, LATE=3, ABSENT=0  (out of 5 per session)
 *   Tasks:      score ?? 0                       (out of 5 per task)
 *   Overall:    taskPct × 0.60 + attendancePct × 0.40
 */

import { NextResponse }    from "next/server";
import { requireSession }  from "@/lib/auth/session";
import { db }              from "@/lib/db/prisma";
import { calcGrade }       from "@/lib/grading";

export async function GET(_req: Request): Promise<Response> {
  try {
    const session = await requireSession();

    if (session.role !== "STUDENT" && session.role !== "CLASSADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // ── 1. Grade visibility settings ──────────────────────────────────────────
    const settings = await db.gradeSettings.upsert({
      where:  { id: "singleton" },
      update: {},
      create: { id: "singleton" },
    });

    if (!settings.is_visible) {
      return NextResponse.json({
        visible:         false,
        showPercentage:  false,
        showLetterGrade: false,
        grade:           null,
      });
    }

    // ── 2. Student section ────────────────────────────────────────────────────
    const user = await db.user.findUnique({
      where:  { id: session.userId },
      select: { section_id: true },
    });

    if (!user?.section_id) {
      return NextResponse.json({
        visible:         settings.is_visible,
        showPercentage:  settings.show_percentage,
        showLetterGrade: settings.show_letter_grade,
        grade:           null,
      });
    }

    const sectionId = user.section_id;

    // ── 3. Task evaluations ───────────────────────────────────────────────────
    const evaluations = await db.studentTaskEvaluation.findMany({
      where:  { student_id: session.userId },
      select: { score: true },
    });

    // ── 4. Attendance ─────────────────────────────────────────────────────────
    const attendanceRows = await db.attendance.findMany({
      where:  { student_id: session.userId },
      select: { status: true },
    });

    // ── 5. Total sessions for the section (denominator) ───────────────────────
    const totalSessions = await db.labSession.count({
      where: { section_id: sectionId },
    });

    // ── 6. Compute grade ──────────────────────────────────────────────────────
    const grade = calcGrade(
      evaluations,
      attendanceRows.map((r) => r.status),
      totalSessions,
    );

    return NextResponse.json({
      visible:         true,
      showPercentage:  settings.show_percentage,
      showLetterGrade: settings.show_letter_grade,
      grade,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "UnauthenticatedError") {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    console.error("[student/grade GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
