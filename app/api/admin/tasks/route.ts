/**
 * GET  /api/admin/tasks         — list all tasks
 * POST /api/admin/tasks         — create a new task (with optional PDF upload)
 * POST /api/admin/tasks?action=assign — assign task to sections
 */

import { NextResponse }      from "next/server";
import { requireRole }       from "@/lib/auth/session";
import { requireScopedStaff, assertSectionAccess } from "@/lib/auth/scope";
import { getIpAddress }      from "@/lib/db/audit";
import { getAllTasks }        from "@/lib/db/tasks";
import { createTask, assignTaskToSections } from "@/lib/services/taskService";
import { uploadFile, BUCKETS } from "@/lib/storage/supabase";
import { assignTaskSchema }  from "@/lib/validations/task";
import { randomUUID }        from "crypto";
import { z } from "zod";

const createTaskBodySchema = z.object({
  title:       z.string().min(1).max(200),
  description: z.string().min(1).max(5000),
  deadline:    z.string().datetime({ message: "deadline must be an ISO 8601 datetime" }),
  guidelines:  z.string().max(5000).optional(),
  courseId:    z.string().min(1, "A course is required"),
  // Coerced because multipart form fields always arrive as strings.
  totalMarks:  z.coerce.number().int().min(1).max(100),
});

const assignBodySchema = z.object({
  taskId:     z.string().min(1),
  sectionIds: z.array(z.string().min(1)).min(1),
});

// ── GET ───────────────────────────────────────────────────────────────────────

export async function GET(_request: Request): Promise<Response> {
  try {
    const { session, scope } = await requireScopedStaff();
    const tasks = await getAllTasks(scope, session.userId);
    return NextResponse.json({ tasks });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[admin/tasks GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// ── POST ──────────────────────────────────────────────────────────────────────

export async function POST(request: Request): Promise<Response> {
  try {
    const { session } = await requireScopedStaff();
    const ip      = getIpAddress(request);
    const { searchParams } = new URL(request.url);
    const action  = searchParams.get("action");

    // Assign task to sections
    if (action === "assign") {
      let body: unknown;
      try { body = await request.json(); } catch {
        return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
      }
      const parsed = assignBodySchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join("; ") }, { status: 400 });
      }
      // A task may only be assigned to classes the caller actually teaches.
      for (const sectionId of parsed.data.sectionIds) {
        await assertSectionAccess(session, sectionId);
      }
      const result = await assignTaskToSections({
        taskId:     parsed.data.taskId,
        sectionIds: parsed.data.sectionIds,
        assignedBy: session.userId,
        ipAddress:  ip,
      });
      return NextResponse.json({ success: true, ...result });
    }

    // Create task — supports both multipart (with PDF) and JSON (no PDF)
    const contentType = request.headers.get("content-type") ?? "";

    let taskData: z.infer<typeof createTaskBodySchema>;
    let pdfStoragePath: string | undefined;
    let sectionIds: string[] = [];

    if (contentType.includes("multipart/form-data")) {
      let formData: FormData;
      try { formData = await request.formData(); } catch {
        return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
      }

      const rawBody = {
        title:       formData.get("title"),
        description: formData.get("description"),
        deadline:    formData.get("deadline"),
        guidelines:  formData.get("guidelines") ?? undefined,
        courseId:    formData.get("courseId"),
        totalMarks:  formData.get("totalMarks"),
      };

      const parsed = createTaskBodySchema.safeParse(rawBody);
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join("; ") }, { status: 400 });
      }
      taskData = parsed.data;

      const pdfFile = formData.get("pdf") as File | null;
      if (pdfFile && pdfFile.size > 0) {
        if (pdfFile.size > 20 * 1024 * 1024) {
          return NextResponse.json({ error: "PDF must be under 20 MB" }, { status: 400 });
        }
        const storagePath = `task-pdfs/${randomUUID()}.pdf`;
        const buffer      = Buffer.from(await pdfFile.arrayBuffer());
        await uploadFile({
          bucket:      BUCKETS.TASK_PDFS,
          path:        storagePath,
          file:        buffer,
          contentType: "application/pdf",
        });
        pdfStoragePath = storagePath;
      }

      // Extract sectionIds from formData
      const sections = formData.getAll("sectionIds");
      sectionIds = sections.map(s => s.toString());
    } else {
      let body: any;
      try { body = await request.json(); } catch {
        return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
      }
      const parsed = createTaskBodySchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join("; ") }, { status: 400 });
      }
      taskData = parsed.data;
      if (Array.isArray(body.sectionIds)) {
        sectionIds = body.sectionIds;
      }
    }

    const task = await createTask({
      title:           taskData.title,
      description:     taskData.description,
      deadline:        new Date(taskData.deadline),
      guidelines:      taskData.guidelines,
      courseId:        taskData.courseId,
      totalMarks:      taskData.totalMarks,
      pdfStoragePath,
      createdBy:       session.userId,
      ipAddress:       ip,
    });

    // Assign to sections if provided
    for (const sectionId of sectionIds) {
      await assertSectionAccess(session, sectionId);
    }
    if (sectionIds.length > 0) {
      await assignTaskToSections({
        taskId: task.id,
        sectionIds,
        assignedBy: session.userId,
        ipAddress: ip,
      });
    }

    return NextResponse.json({ task }, { status: 201 });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[admin/tasks POST]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
