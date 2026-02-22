/**
 * GET    /api/classadmin/sessions/[sessionId]  — session details + all student attendance
 * PATCH  /api/classadmin/sessions/[sessionId]  — finalise (lock) session with attendance records
 * DELETE /api/classadmin/sessions/[sessionId]  — delete session + all attendance (+ audit log)
 */

import { NextResponse }        from "next/server";
import { requireRole }         from "@/lib/auth/session";
import { db }                  from "@/lib/db/prisma";
import { getStudentsBySection } from "@/lib/db/users";
import { writeAuditLog }       from "@/lib/db/audit";
import type { AttendanceStatus } from "@prisma/client";

type RouteContext = { params: Promise<{ sessionId: string }> };

// ── GET — session details with merged student list ────────────────────────────

export async function GET(_req: Request, { params }: RouteContext): Promise<Response> {
  try {
    const session    = await requireRole("CLASSADMIN");
    const { sessionId } = await params;

    if (!session.sectionId) {
      return NextResponse.json({ error: "No section assigned" }, { status: 400 });
    }

    const labSession = await db.labSession.findUnique({
      where:  { id: sessionId },
      select: {
        id:             true,
        section_id:     true,
        session_date:   true,
        session_number: true,
        is_locked:      true,
        marked_at:      true,
        attendance_records: {
          select: {
            student_id: true,
            status:     true,
          },
        },
      },
    });

    if (!labSession || labSession.section_id !== session.sectionId) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    // Merge section students with existing attendance records
    const students  = await getStudentsBySection(session.sectionId);
    const attended  = new Map<string, AttendanceStatus>(
      labSession.attendance_records.map((r) => [r.student_id, r.status]),
    );

    const rows = students.map((s) => ({
      studentId:   s.id,
      name:        s.name,
      roll_number: s.roll_number,
      status:      attended.get(s.id) ?? null,  // null = not yet marked
    }));

    return NextResponse.json({
      session: {
        id:             labSession.id,
        session_date:   labSession.session_date,
        session_number: labSession.session_number,
        is_locked:      labSession.is_locked,
        marked_at:      labSession.marked_at,
      },
      rows,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[classadmin/sessions/[id] GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// ── PATCH — finalise session (lock + upsert attendance) ───────────────────────

export async function PATCH(request: Request, { params }: RouteContext): Promise<Response> {
  try {
    const session    = await requireRole("CLASSADMIN");
    const { sessionId } = await params;

    if (!session.sectionId) {
      return NextResponse.json({ error: "No section assigned" }, { status: 400 });
    }

    const body = (await request.json()) as {
      records?: { studentId: string; status: AttendanceStatus }[];
    };

    if (!body.records || body.records.length === 0) {
      return NextResponse.json({ error: "records array is required" }, { status: 400 });
    }

    const labSession = await db.labSession.findUnique({
      where:  { id: sessionId },
      select: { id: true, section_id: true, is_locked: true },
    });

    if (!labSession || labSession.section_id !== session.sectionId) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }
    if (labSession.is_locked) {
      return NextResponse.json(
        { error: "Session is already locked. Use an attendance correction request to make changes." },
        { status: 409 },
      );
    }

    // Validate every submitted studentId belongs to this section
    const sectionStudents = await getStudentsBySection(session.sectionId);
    const validStudentIds = new Set(sectionStudents.map((s) => s.id));
    const invalidIds = body.records
      .map((r) => r.studentId)
      .filter((id) => !validStudentIds.has(id));
    if (invalidIds.length > 0) {
      return NextResponse.json(
        { error: `Student IDs not in this section: ${invalidIds.join(", ")}` },
        { status: 400 },
      );
    }

    const now = new Date();

    // Atomically lock + upsert attendance in one transaction
    await db.$transaction(async (tx) => {
      const lockResult = await tx.labSession.updateMany({
        where: { id: labSession.id, is_locked: false },
        data:  { is_locked: true, marked_by: session.userId, marked_at: now },
      });
      if (lockResult.count === 0) {
        throw new Error("ALREADY_LOCKED");
      }

      // Delete existing records then recreate (upsert alternative for createMany)
      await tx.attendance.deleteMany({ where: { lab_session_id: labSession.id } });
      await tx.attendance.createMany({
        data: body.records!.map((r) => ({
          student_id:     r.studentId,
          lab_session_id: labSession.id,
          status:         r.status,
        })),
      });
    });

    await writeAuditLog({
      actorId:    session.userId,
      action:     "ATTENDANCE_MARKED",
      entityType: "lab_session",
      entityId:   labSession.id,
      metadata:   { sessionId: labSession.id, markedCount: body.records.length },
      ipAddress:  "server",
    });

    return NextResponse.json({ ok: true, markedCount: body.records.length });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "ALREADY_LOCKED") {
        return NextResponse.json({ error: "Session was locked by another request." }, { status: 409 });
      }
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[classadmin/sessions/[id] PATCH]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// ── DELETE — delete session and all attendance records ────────────────────────

export async function DELETE(request: Request, { params }: RouteContext): Promise<Response> {
  try {
    const session       = await requireRole("CLASSADMIN");
    const { sessionId } = await params;

    if (!session.sectionId) {
      return NextResponse.json({ error: "No section assigned" }, { status: 400 });
    }

    const labSession = await db.labSession.findUnique({
      where:  { id: sessionId },
      select: { id: true, section_id: true, session_number: true, session_date: true },
    });

    if (!labSession || labSession.section_id !== session.sectionId) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    // Delete attendance records + session atomically
    await db.$transaction(async (tx) => {
      await tx.attendance.deleteMany({ where: { lab_session_id: sessionId } });
      await tx.labSession.delete({ where: { id: sessionId } });
    });

    await writeAuditLog({
      actorId:    session.userId,
      action:     "SESSION_DELETED",
      entityType: "lab_session",
      entityId:   sessionId,
      metadata:   {
        sessionNumber: labSession.session_number,
        sessionDate:   labSession.session_date,
      },
      ipAddress:  request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown",
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[classadmin/sessions/[id] DELETE]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
