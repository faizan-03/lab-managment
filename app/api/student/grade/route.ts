/**
 * GET /api/student/grade
 *
 * The authenticated student's lab grade for their CURRENT term.
 *
 * Everything — the tasks, the sessions, the weights and the visibility toggles
 * — comes from that one ClassOffering. That is what makes a promoted student's
 * grade restart at zero: the new term has nothing in it yet, so there is nothing
 * to grade. Their previous terms still exist and are still readable, they just
 * are not part of this number.
 *
 * Grade formula (weights configured per offering, default 20 / 40 / 40):
 *   Attendance: PRESENT=maxPts, LATE=maxPts×0.6, ABSENT=0 (per session held)
 *   Tasks:      sum(score ?? 0) / sum(each task's total_marks)
 *   Quiz:       correct / total, and only where the term has the quiz enabled
 *   Overall:    weighted across whichever components have data, rescaled to 100
 */

import { NextResponse }    from "next/server";
import { requireSession }  from "@/lib/auth/session";
import { db }              from "@/lib/db/prisma";
import { calcGrade }       from "@/lib/grading";
import { activeOfferingForStudent } from "@/lib/auth/scope";
import { getQuizStatusFor } from "@/lib/services/quizService";

export async function GET(_req: Request): Promise<Response> {
  try {
    const session = await requireSession();

    if (session.role !== "STUDENT" && session.role !== "CLASSADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // ── 1. The student's current term ─────────────────────────────────────────
    const offering = await activeOfferingForStudent(session.userId);

    // Not enrolled in a running class — nothing to grade.
    if (!offering) {
      return NextResponse.json({
        visible:         false,
        showPercentage:  false,
        showLetterGrade: false,
        grade:           null,
      });
    }

    // ── 2. Visibility, set by the instructor for this term ────────────────────
    if (!offering.grades_visible) {
      return NextResponse.json({
        visible:         false,
        showPercentage:  false,
        showLetterGrade: false,
        grade:           null,
      });
    }

    // With every display mode off there is nothing to show, so send no scores
    // at all — blurring on the client would still ship the numbers.
    if (!offering.show_percentage && !offering.show_letter_grade) {
      return NextResponse.json({
        visible:         true,
        showPercentage:  false,
        showLetterGrade: false,
        grade:           null,
      });
    }

    // ── 3. This term's tasks, attendance and sessions ─────────────────────────
    const [assignments, evalRows, attendanceRows, totalSessions] = await Promise.all([
      db.taskAssignment.findMany({
        where:  { offering_id: offering.id },
        select: { task: { select: { id: true, total_marks: true } } },
      }),
      db.studentTaskEvaluation.findMany({
        where:  { student_id: session.userId, offering_id: offering.id },
        select: { task_id: true, score: true },
      }),
      db.attendance.findMany({
        where:  { student_id: session.userId, lab_session: { offering_id: offering.id } },
        select: { status: true },
      }),
      db.labSession.count({ where: { offering_id: offering.id } }),
    ]);

    // One entry per assigned task — an unmarked task still occupies its share
    // of the denominator, so a grade cannot look better than it is.
    const scoreByTask = new Map(evalRows.map((e) => [e.task_id, e.score]));
    const evaluations = assignments.map((a) => ({
      score:       scoreByTask.get(a.task.id) ?? null,
      total_marks: a.task.total_marks,
    }));

    // ── 4. Quiz — only where this term runs one ───────────────────────────────
    const quiz = offering.wrapup_enabled
      ? (await getQuizStatusFor([session.userId])).get(session.userId) ?? null
      : null;

    // ── 5. Compute ────────────────────────────────────────────────────────────
    const grade = calcGrade(
      evaluations,
      attendanceRows.map((r) => r.status),
      totalSessions,
      offering.attendance_max_pts,
      quiz,
      {
        attendance: offering.attendance_weight,
        task:       offering.task_weight,
        quiz:       offering.quiz_weight,
      },
    );

    return NextResponse.json({
      visible:         true,
      showPercentage:  offering.show_percentage,
      showLetterGrade: offering.show_letter_grade,
      term:            offering.term,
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
