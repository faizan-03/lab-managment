/**
 * GET /api/admin/sections/[sectionId]/report
 *
 * Returns a full class report for a section:
 *   - Section meta
 *   - All members (students + classadmin), sorted by role then name
 *   - Total lab sessions & per-student attendance breakdown
 *   - Tasks assigned to the section & per-student evaluation breakdown
 */

import { NextResponse }    from "next/server";
import { requireSession }  from "@/lib/auth/session";
import { assertSectionAccess, activeOfferingForSection } from "@/lib/auth/scope";
import { db }              from "@/lib/db/prisma";
import { calcGrade }       from "@/lib/grading";
import { getQuizStatusFor } from "@/lib/services/quizService";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ sectionId: string }> },
): Promise<Response> {
  try {
    const session = await requireSession();
    if (session.role !== "ADMIN" && session.role !== "LAB_ATTENDANT") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { sectionId } = await params;
    // Ownership: the report is only produced for a class the caller teaches.
    await assertSectionAccess(session, sectionId);

    // ── 1. Section ─────────────────────────────────────────────────────────
    const section = await db.section.findUnique({
      where: { id: sectionId },
      select: { id: true, name: true, batch: true },
    });
    if (!section) {
      return NextResponse.json({ error: "Section not found" }, { status: 404 });
    }

    // Everything below is scoped to the term the class is CURRENTLY in.
    // Reading by section_id instead would merge every semester it has ever had
    // into one report — last term's tasks and sessions counted against this
    // term's students, under an instructor who never set them.
    const offering = await activeOfferingForSection(sectionId);
    if (!offering) {
      return NextResponse.json(
        { error: "This class is not currently being taught, so there is no report for it yet." },
        { status: 409 },
      );
    }

    // ── 2. All active members of the section ───────────────────────────────
    const members = await db.user.findMany({
      where:   { section_id: sectionId, is_active: true, role: { in: ["STUDENT", "CLASSADMIN"] } },
      select:  { id: true, name: true, email: true, roll_number: true, role: true },
      orderBy: [{ roll_number: { sort: "asc", nulls: "last" } }, { name: "asc" }],
    });

    const memberIds = members.map((m) => m.id);

    // ── 3. Lab sessions for this term ──────────────────────────────────────
    const sessions = await db.labSession.findMany({
      where:   { offering_id: offering.id },
      select:  { id: true, session_date: true, session_number: true, is_locked: true },
      orderBy: [{ session_date: "asc" }, { session_number: "asc" }],
    });
    const totalSessions = sessions.length;
    const sessionIds    = sessions.map((s) => s.id);

    // ── 4. Attendance for all members ──────────────────────────────────────
    const attendanceRows = memberIds.length > 0 && sessionIds.length > 0
      ? await db.attendance.findMany({
          where:  { student_id: { in: memberIds }, lab_session_id: { in: sessionIds } },
          select: { student_id: true, status: true },
        })
      : [];

    // Build per-student attendance maps
    const attMap: Record<string, { present: number; late: number; absent: number }> = {};
    for (const m of members) {
      attMap[m.id] = { present: 0, late: 0, absent: 0 };
    }
    for (const row of attendanceRows) {
      if (!attMap[row.student_id]) continue;
      if (row.status === "PRESENT") attMap[row.student_id]!.present++;
      else if (row.status === "LATE") attMap[row.student_id]!.late++;
      else                           attMap[row.student_id]!.absent++;
    }

    // ── 5. Tasks assigned to section ──────────────────────────────────────
    const taskAssignments = await db.taskAssignment.findMany({
      where:   { offering_id: offering.id },
      include: { task: { select: { id: true, title: true, deadline: true, total_marks: true } } },
      orderBy: { task: { deadline: "asc" } },
    });
    const totalTasks = taskAssignments.length;
    const taskIds    = taskAssignments.map((a) => a.task.id);

    // ── 6. Grading config — the offering's own, not the global default ─────
    // These are the weights the students' grades are actually computed with, so
    // reading the singleton here would let the report disagree with what they
    // see on their dashboard.
    const gradeSettings = {
      attendance_max_pts: offering.attendance_max_pts,
      attendance_weight:  offering.attendance_weight,
      task_weight:        offering.task_weight,
      quiz_weight:        offering.quiz_weight,
    };

    // ── 7. Evaluations for all members across section tasks ────────────────
    const evalRows = memberIds.length > 0 && taskIds.length > 0
      ? await db.studentTaskEvaluation.findMany({
          where:  { student_id: { in: memberIds }, task_id: { in: taskIds }, offering_id: offering.id },
          select: { student_id: true, task_id: true, status: true, score: true },
        })
      : [];

    // Build per-student task maps
    const taskMap: Record<string, { complete: number; incomplete: number; pending: number }> = {};
    // Per-student scores array — initialised to null for every assigned task
    // so unevaluated tasks count as 0 in the grade formula (totalTasks is always correct)
    const scoreMap: Record<string, { score: number | null; total_marks: number }[]> = {};
    const taskIdxMap = new Map(taskIds.map((id, idx) => [id, idx]));
    // Each slot carries its task's own worth, so a 10-mark lab counts double.
    const marksByTask = new Map(taskAssignments.map((a) => [a.task.id, a.task.total_marks]));
    for (const m of members) {
      taskMap[m.id]  = { complete: 0, incomplete: 0, pending: 0 };
      scoreMap[m.id] = taskIds.map((tid) => ({ score: null, total_marks: marksByTask.get(tid) ?? 5 }));
    }
    for (const row of evalRows) {
      if (!taskMap[row.student_id]) continue;
      if (row.status === "COMPLETE")        taskMap[row.student_id]!.complete++;
      else if (row.status === "INCOMPLETE") taskMap[row.student_id]!.incomplete++;
      else                                  taskMap[row.student_id]!.pending++;
      const idx = taskIdxMap.get(row.task_id);
      if (idx !== undefined && scoreMap[row.student_id]) {
        scoreMap[row.student_id]![idx]!.score = row.score;
      }
    }

    // ── 7. Tasks list (for column headers / per-task breakdown) ───────────
    const tasks = taskAssignments.map((a) => ({
      id:          a.task.id,
      title:       a.task.title,
      deadline:    a.task.deadline,
      totalMarks:  a.task.total_marks,
    }));

    // Per-student per-task evaluation status + score map
    const perTaskMap: Record<string, Record<string, { status: string; score: number | null }>> = {};
    for (const m of members) {
      perTaskMap[m.id] = {};
      for (const tid of taskIds) perTaskMap[m.id]![tid] = { status: "PENDING", score: null };
    }
    for (const row of evalRows) {
      if (perTaskMap[row.student_id]) {
        perTaskMap[row.student_id]![row.task_id] = { status: row.status, score: row.score };
      }
    }

    // Per-student attendance statuses for grade computation
    const attStatusMap: Record<string, string[]> = {};
    for (const m of members) attStatusMap[m.id] = [];
    for (const row of attendanceRows) attStatusMap[row.student_id]?.push(row.status);

    // ── 8. Quiz results (fold into each student's grade once taken) ─────────
    const quizByStudent = await getQuizStatusFor(memberIds);

    // ── 9. Assemble response ───────────────────────────────────────────────
    const students = members.map((m) => {
      const grade = calcGrade(
        scoreMap[m.id] ?? [],
        attStatusMap[m.id] ?? [],
        totalSessions,
        gradeSettings.attendance_max_pts,
        offering.wrapup_enabled ? quizByStudent.get(m.id) ?? null : null,
        {
          attendance: gradeSettings.attendance_weight,
          task:       gradeSettings.task_weight,
          quiz:       gradeSettings.quiz_weight,
        },
      );
      return {
        id:          m.id,
        name:        m.name,
        email:       m.email,
        rollNumber:  m.roll_number,
        role:        m.role,
        attendance:  { ...attMap[m.id]!, total: totalSessions },
        tasks:       { ...taskMap[m.id]!, total: totalTasks },
        taskDetails: perTaskMap[m.id] ?? {},
        grade,
      };
    });

    // Overall section stats
    const overall = {
      totalMembers:    members.length,
      totalSessions,
      totalTasks,
      totalPresent:    attendanceRows.filter((r) => r.status === "PRESENT").length,
      totalLate:       attendanceRows.filter((r) => r.status === "LATE").length,
      totalAbsent:     attendanceRows.filter((r) => r.status === "ABSENT").length,
      totalComplete:   evalRows.filter((r) => r.status === "COMPLETE").length,
      totalIncomplete: evalRows.filter((r) => r.status === "INCOMPLETE").length,
      totalPending:    evalRows.filter((r) => r.status === "PENDING").length,
    };

    return NextResponse.json({ section, students, tasks, overall });
  } catch (error) {
    if (error instanceof Error && error.name === "UnauthenticatedError") {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    console.error("[admin/sections/report GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
