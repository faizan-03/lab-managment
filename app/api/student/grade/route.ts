/**
 * GET /api/student/grade
 *
 * Returns the authenticated student's lab grade, subject to admin visibility
 * settings. If the admin has turned grades off, `visible: false` is returned
 * and the frontend must not display any grade information.
 *
 * Grade formula:
 *   Attendance: PRESENT=maxPts, LATE=maxPts×0.6, ABSENT=0  (out of maxPts per session)
 *   Tasks:      score ?? 0                                   (out of 5 per task)
 *   Overall:    taskPct × 0.60 + attendancePct × 0.40
 */

import { NextResponse }    from "next/server";
import { requireSession }  from "@/lib/auth/session";
import { db }              from "@/lib/db/prisma";
import { calcGrade }       from "@/lib/grading";
import { getQuizStatusFor } from "@/lib/services/quizService";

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

    // If admin has hidden all grade display modes, return no data at all.
    // Never send actual scores to the client — blur is only cosmetic.
    if (!settings.show_percentage && !settings.show_letter_grade) {
      return NextResponse.json({
        visible:         true,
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

    // ── 3. All tasks assigned to the student's section ────────────────────────
    const taskAssignments = await db.taskAssignment.findMany({
      where:  { section_id: sectionId },
      select: { task_id: true },
    });
    const taskIds = taskAssignments.map((a) => a.task_id);

    // ── 4. Task evaluations scoped to this section ────────────────────────────
    const evalRows = taskIds.length > 0
      ? await db.studentTaskEvaluation.findMany({
          where:  { student_id: session.userId, task_id: { in: taskIds } },
          select: { task_id: true, score: true },
        })
      : [];

    // Build score array: one entry per assigned task, null if not yet evaluated
    const evalMap = new Map(evalRows.map((e) => [e.task_id, e.score ?? null]));
    const evaluations = taskIds.map((tid) => ({
      score: evalMap.has(tid) ? evalMap.get(tid)! : null,
    }));

    // ── 5. Attendance scoped to section sessions only ─────────────────────────
    const attendanceRows = await db.attendance.findMany({
      where:  { student_id: session.userId, lab_session: { section_id: sectionId } },
      select: { status: true },
    });

    // ── 6. Total sessions for the section (denominator) ───────────────────────
    const totalSessions = await db.labSession.count({
      where: { section_id: sectionId },
    });

    // ── 7. Quiz result (folds into the grade once taken) ──────────────────────
    const quiz = (await getQuizStatusFor([session.userId])).get(session.userId) ?? null;

    // ── 8. Compute grade ──────────────────────────────────────────────────────
    const grade = calcGrade(
      evaluations,
      attendanceRows.map((r) => r.status),
      totalSessions,
      settings.attendance_max_pts,
      quiz,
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
