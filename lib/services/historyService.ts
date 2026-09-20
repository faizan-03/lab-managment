/**
 * lib/services/historyService.ts
 *
 * A student's record across every term they have been enrolled in.
 *
 * This exists because a promoted student's grade restarts at zero, and a number
 * that resets with no explanation looks like lost work. The history shows the
 * terms behind them, each graded exactly as it was when it was running — its own
 * tasks, its own sessions, its own weights — and says plainly that only the
 * current term counts toward the grade on their dashboard.
 *
 * ── Who may read this ────────────────────────────────────────────────────────
 * The student themselves, and ADMIN. Never an instructor — not the one who
 * taught a past term, and not the one teaching now. An instructor sees their own
 * term and nothing on either side of it; a cross-term timeline is exactly the
 * thing that rule exists to prevent. Enforcement lives in the route.
 */

import { db } from "@/lib/db/prisma";
import { computeGradeForOffering } from "@/lib/services/gradeService";
import { getQuizStatusFor } from "@/lib/services/quizService";
import type { LetterGrade } from "@/lib/grading";

export interface TermRecord {
  offeringId: string;
  term: string;
  /** The class name as it was during that term, not what the section is called now. */
  className: string;
  course: { code: string; name: string };
  isCurrent: boolean;
  startedAt: string;
  endedAt: string | null;
  /** Set when the student left mid-term. */
  leftAt: string | null;

  /** Null when that term's instructor kept grades hidden. */
  grade: {
    overallPct: number;
    letter: LetterGrade;
    taskPct: number;
    attendancePct: number;
    quizPct: number;
    quizTaken: boolean;
    taskPointsEarned: number;
    taskPointsPossible: number;
    totalTasks: number;
    scoredTasks: number;
    totalSessions: number;
    sessionsAttended: number;
  } | null;
}

export interface StudentHistory {
  terms: TermRecord[];
  /** The term the dashboard grade is computed from, if any. */
  currentTerm: string | null;
}

/**
 * Every term this student has been enrolled in, newest first.
 *
 * Each term is graded independently against its own configuration, so a term
 * that ran on 20/40/40 keeps those weights even if the instructor's next class
 * uses something else.
 */
export async function getStudentHistory(userId: string): Promise<StudentHistory> {
  const memberships = await db.offeringMember.findMany({
    where: { student_id: userId },
    select: {
      left_at: true,
      offering: {
        select: {
          id: true,
          term: true,
          section_label_snapshot: true,
          is_active: true,
          started_at: true,
          ended_at: true,
          grades_visible: true,
          wrapup_enabled: true,
          attendance_max_pts: true,
          attendance_weight: true,
          task_weight: true,
          quiz_weight: true,
          course: { select: { code: true, name: true } },
        },
      },
    },
    orderBy: { offering: { started_at: "desc" } },
  });

  if (memberships.length === 0) return { terms: [], currentTerm: null };

  // The quiz is a single global attempt, so it is fetched once rather than per
  // term, and only folded into terms that actually run one.
  const quizByStudent = await getQuizStatusFor([userId]);
  const quiz = quizByStudent.get(userId) ?? null;

  const terms: TermRecord[] = [];
  for (const m of memberships) {
    const o = m.offering;

    // A term whose instructor hid grades stays listed — the student can see they
    // took it — but its numbers are withheld rather than quietly revealed here.
    let grade: TermRecord["grade"] = null;
    if (o.grades_visible) {
      const g = await computeGradeForOffering(userId, o, o.wrapup_enabled ? quiz : null);
      const sessionsAttended = await db.attendance.count({
        where: { student_id: userId, lab_session: { offering_id: o.id } },
      });
      grade = {
        overallPct: g.overallPct,
        letter: g.letter,
        taskPct: g.taskPct,
        attendancePct: g.attendancePct,
        quizPct: g.quizPct,
        quizTaken: g.quizTaken,
        taskPointsEarned: g.taskPointsEarned,
        taskPointsPossible: g.taskPointsPossible,
        totalTasks: g.totalTasks,
        scoredTasks: g.scoredTasks,
        totalSessions: g.totalSessions,
        sessionsAttended,
      };
    }

    terms.push({
      offeringId: o.id,
      term: o.term,
      className: o.section_label_snapshot,
      course: o.course,
      isCurrent: o.is_active,
      startedAt: o.started_at.toISOString(),
      endedAt: o.ended_at?.toISOString() ?? null,
      leftAt: m.left_at?.toISOString() ?? null,
      grade,
    });
  }

  return {
    terms,
    currentTerm: terms.find((t) => t.isCurrent)?.term ?? null,
  };
}
