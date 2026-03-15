/**
 * GET /api/student/tasks
 * Returns all tasks assigned to the student's section,
 * each decorated with the student's own evaluation status (never feedback).
 *
 * GET /api/student/tasks?taskId=<id>
 * Returns signed PDF URL for one task (section membership checked in signedUrls).
 */

import { NextResponse }       from "next/server";
import { requireRole }        from "@/lib/auth/session";
import { db }                 from "@/lib/db/prisma";
import { getTaskPdfSignedUrl } from "@/lib/storage/signedUrls";
import { AccessDeniedError, InvalidStoragePathError } from "@/lib/storage/signedUrls";

export async function GET(request: Request): Promise<Response> {
  try {
    const session = await requireRole("STUDENT", "CLASSADMIN");
    const { searchParams } = new URL(request.url);
    const taskId = searchParams.get("taskId");

    // ── Signed PDF URL for single task ────────────────────────────────────────
    if (taskId) {
      const task = await db.task.findUnique({
        where:  { id: taskId },
        select: { pdf_storage_path: true },
      });

      if (!task) {
        return NextResponse.json({ error: "Task not found" }, { status: 404 });
      }
      if (!task.pdf_storage_path) {
        return NextResponse.json({ error: "No PDF attached to this task" }, { status: 404 });
      }

      const url = await getTaskPdfSignedUrl({
        requestingUserId:        session.userId,
        requestingUserRole:      session.role,
        requestingUserSectionId: session.sectionId,
        storagePath:             task.pdf_storage_path,
        taskId,
      });

      return NextResponse.json({ url });
    }

    // ── Task list for student's section ──────────────────────────────────────
    if (!session.sectionId) {
      return NextResponse.json({ tasks: [] });
    }

    const assignments = await db.taskAssignment.findMany({
      where:   { section_id: session.sectionId },
      include: {
        task: {
          select: {
            id:                    true,
            title:                 true,
            description:           true,
            deadline:              true,
            guidelines:            true,
            allow_late_submission: true,
            created_at:            true,
          },
        },
      },
      orderBy: { task: { deadline: "asc" } },
    });

    // Fetch student's own evaluation status for each task
    const taskIds = assignments.map((a) => a.task_id);
    const evaluations = await db.studentTaskEvaluation.findMany({
      where:  { student_id: session.userId, task_id: { in: taskIds } },
      select: {
        task_id:                 true,
        status:                  true,
        score:                   true,
        feedback:                true,
        submission_storage_path: true,
        submitted_at:            true,
      },
    });

    const evalMap = new Map(evaluations.map((e) => [e.task_id, e]));

    const tasks = assignments.map((a) => {
      const ev = evalMap.get(a.task_id);
      const status = ev?.status ?? "PENDING";
      const isFinalized = status === "COMPLETE" || status === "INCOMPLETE";
      return {
        ...a.task,
        status,
        score:                    isFinalized ? (ev?.score ?? null) : null,
        // Feedback only visible after admin finalizes the grade
        feedback:                 isFinalized ? (ev?.feedback ?? null) : null,
        submission_storage_path:  ev?.submission_storage_path ?? null,
        submitted_at:             ev?.submitted_at?.toISOString() ?? null,
      };
    });

    return NextResponse.json({ tasks });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
      if (error instanceof AccessDeniedError)    return NextResponse.json({ error: error.message }, { status: 403 });
      if (error instanceof InvalidStoragePathError) return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("[student/tasks GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
