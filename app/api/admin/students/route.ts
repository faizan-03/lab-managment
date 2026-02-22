/**
 * GET  /api/admin/students             — list all students (optionally filter by sectionId)
 * POST /api/admin/students             — bulk create students in a section
 * POST /api/admin/students?action=promote — promote student to ClassAdmin
 * POST /api/admin/students?action=delete  — soft-delete a student directly
 * POST /api/admin/students?action=restore — restore a soft-deleted student
 */

import { NextResponse }        from "next/server";
import { requireRole }         from "@/lib/auth/session";
import { getIpAddress }        from "@/lib/db/audit";
import { getAllUsers, getUsersBySection } from "@/lib/db/users";
import {
  bulkCreateStudents,
  promoteToClassAdmin,
  demoteToStudent,
  softDeleteStudent,
  restoreStudent,
} from "@/lib/services/userService";
import { bulkCreateStudentRowSchema } from "@/lib/validations/student";
import { z } from "zod";

const bulkCreateSchema = z.object({
  sectionId: z.string().min(1),
  rows: z.array(bulkCreateStudentRowSchema).min(1, "At least one student is required"),
});

const promoteSchema = z.object({ studentId: z.string().min(1) });
const demoteSchema  = z.object({ studentId: z.string().min(1) });
const deleteSchema  = z.object({ studentId: z.string().min(1) });
const restoreSchema = z.object({ studentId: z.string().min(1) });

// ── GET ───────────────────────────────────────────────────────────────────────

export async function GET(request: Request): Promise<Response> {
  try {
    await requireRole("ADMIN");

    const { searchParams } = new URL(request.url);
    const sectionId = searchParams.get("sectionId");

    const users = sectionId
      ? await getUsersBySection(sectionId)
      : await getAllUsers();

    return NextResponse.json({ users });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[admin/students GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// ── POST ──────────────────────────────────────────────────────────────────────

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireRole("ADMIN");
    const ip      = getIpAddress(request);
    const { searchParams } = new URL(request.url);
    const action  = searchParams.get("action");

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
    }

    if (action === "promote") {
      const parsed = promoteSchema.safeParse(body);
      if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
      await promoteToClassAdmin({ studentId: parsed.data.studentId, promotedBy: session.userId, ipAddress: ip });
      return NextResponse.json({ success: true });
    }

    if (action === "demote") {
      const parsed = demoteSchema.safeParse(body);
      if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
      await demoteToStudent({ studentId: parsed.data.studentId, demotedBy: session.userId, ipAddress: ip });
      return NextResponse.json({ success: true });
    }

    if (action === "delete") {
      const parsed = deleteSchema.safeParse(body);
      if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
      await softDeleteStudent({ studentId: parsed.data.studentId, deletedBy: session.userId, ipAddress: ip });
      return NextResponse.json({ success: true });
    }

    if (action === "restore") {
      const parsed = restoreSchema.safeParse(body);
      if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
      await restoreStudent({ studentId: parsed.data.studentId, restoredBy: session.userId, ipAddress: ip });
      return NextResponse.json({ success: true });
    }

    // Default: bulk create
    const parsed = bulkCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join("; ") }, { status: 400 });
    }

    const result = await bulkCreateStudents({
      sectionId: parsed.data.sectionId,
      rows:      parsed.data.rows,
      createdBy: session.userId,
      ipAddress: ip,
    });

    return NextResponse.json({ success: true, ...result }, { status: 201 });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("[admin/students POST]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
