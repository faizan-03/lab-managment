/**
 * GET /api/admin/tasks/[taskId]/submission/[studentId]
 *
 * Returns a 1-hour signed Supabase URL for viewing a student's submitted PDF.
 * Available for ALL submitted students regardless of evaluation status.
 */

import { NextResponse }    from "next/server";
import { requireRole }     from "@/lib/auth/session";
import { requireScopedStaff, assertTaskAccess } from "@/lib/auth/scope";
import { db }              from "@/lib/db/prisma";
import { getStorageClient, BUCKETS, SIGNED_URL_EXPIRY } from "@/lib/storage/supabase";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ taskId: string; studentId: string }> },
): Promise<Response> {
  try {
    const { session } = await requireScopedStaff();
    const { taskId, studentId } = await params;
    // Ownership: the task must belong to a class the caller teaches.
    await assertTaskAccess(session, taskId);

    const evaluation = await db.studentTaskEvaluation.findUnique({
      where:  { task_id_student_id: { task_id: taskId, student_id: studentId } },
      select: { submission_storage_path: true },
    });

    if (!evaluation?.submission_storage_path) {
      return NextResponse.json(
        { error: "No submission found for this student" },
        { status: 404 },
      );
    }

    const supabase = getStorageClient();
    const { data, error } = await supabase.storage
      .from(BUCKETS.TASK_PDFS)
      .createSignedUrl(evaluation.submission_storage_path, SIGNED_URL_EXPIRY.TASK_PDF);

    if (error || !data?.signedUrl) {
      throw new Error(`Failed to generate signed URL: ${error?.message}`);
    }

    return NextResponse.json({ url: data.signedUrl });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") {
        return NextResponse.json({ error: error.message }, { status: 401 });
      }
      if (error.name === "ForbiddenError") {
        return NextResponse.json({ error: error.message }, { status: 403 });
      }
    }
    console.error("[admin/tasks/submission GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
