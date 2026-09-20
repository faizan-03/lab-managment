/**
 * GET  /api/classadmin/sessions  — list all LabSessions for classadmin's section
 * POST /api/classadmin/sessions  — create a new (unlocked) LabSession
 */

import { NextResponse }          from "next/server";
import { requireRole }           from "@/lib/auth/session";
import { db }                    from "@/lib/db/prisma";
import { resolveTargetSection, activeOfferingForSection } from "@/lib/auth/scope";

// ── GET — list sessions ───────────────────────────────────────────────────────

export async function GET(request: Request): Promise<Response> {
  try {
    const session = await requireRole("CLASSADMIN", "LAB_ATTENDANT", "ADMIN");
    const sectionId = await resolveTargetSection(
      session,
      new URL(request.url).searchParams.get("sectionId"),
    );

    const sessions = await db.labSession.findMany({
      where:   { section_id: sectionId },
      orderBy: [{ session_date: "desc" }, { session_number: "asc" }],
      select: {
        id:             true,
        session_date:   true,
        session_number: true,
        is_locked:      true,
        marked_at:      true,
        _count: { select: { attendance_records: true } },
      },
    });

    return NextResponse.json({ sessions });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[classadmin/sessions GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// ── POST — create session ─────────────────────────────────────────────────────

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireRole("CLASSADMIN", "LAB_ATTENDANT", "ADMIN");

    let body: { sessionDate?: string; sessionNumber?: number; sectionId?: string };
    try {
      body = (await request.json()) as { sessionDate?: string; sessionNumber?: number; sectionId?: string };
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const sectionId = await resolveTargetSection(session, body.sectionId);

    if (!body.sessionDate || !body.sessionNumber) {
      return NextResponse.json({ error: "sessionDate and sessionNumber are required" }, { status: 400 });
    }
    if (body.sessionNumber !== 1 && body.sessionNumber !== 2) {
      return NextResponse.json({ error: "sessionNumber must be 1 or 2" }, { status: 400 });
    }

    // Normalise to midnight UTC (DATE field)
    const raw = new Date(body.sessionDate);
    if (Number.isNaN(raw.getTime())) {
      return NextResponse.json({ error: "sessionDate is not a valid date" }, { status: 400 });
    }
    const sessionDate = new Date(
      Date.UTC(raw.getUTCFullYear(), raw.getUTCMonth(), raw.getUTCDate()),
    );

    // A session belongs to a term, not just a section — without the offering
    // it would never appear in any grade or attendance calculation.
    const offering = await activeOfferingForSection(sectionId);
    if (!offering) {
      return NextResponse.json(
        { error: "This class is not currently being taught, so attendance cannot be recorded for it." },
        { status: 409 },
      );
    }

    // Insert unlocked session — duplicate check handled by unique constraint
    try {
      const labSession = await db.labSession.create({
        data: {
          section_id:     sectionId,
          offering_id:    offering.id,
          session_date:   sessionDate,
          session_number: body.sessionNumber,
        },
        select: { id: true, session_date: true, session_number: true, is_locked: true },
      });

      return NextResponse.json({ session: labSession }, { status: 201 });
    } catch (dbErr: unknown) {
      const err = dbErr as { code?: string };
      if (err?.code === "P2002") {
        return NextResponse.json(
          { error: "A session for this date and number already exists." },
          { status: 409 },
        );
      }
      throw dbErr;
    }
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[classadmin/sessions POST]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
