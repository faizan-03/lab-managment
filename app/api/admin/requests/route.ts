/**
 * GET  /api/admin/requests                 — list all pending requests
 * POST /api/admin/requests?type=student    — review a StudentRequest
 * POST /api/admin/requests?type=attendance — review an AttendanceUpdateRequest
 */

import { NextResponse }     from "next/server";
import { requireRole }      from "@/lib/auth/session";
import {
  requireScopedStaff, offeringWhere,
  assertStudentRequestAccess, assertCorrectionRequestAccess,
} from "@/lib/auth/scope";
import { getIpAddress }     from "@/lib/db/audit";
import { db }               from "@/lib/db/prisma";
import { reviewRequestSchema } from "@/lib/validations/attendance";
import {
  reviewStudentRequest,
  reviewAttendanceCorrectionRequest,
} from "@/lib/services/requestService";
import { z } from "zod";

const reviewBodySchema = reviewRequestSchema.extend({
  requestId: z.string().min(1),
});

// ── GET — all pending requests ────────────────────────────────────────────────

export async function GET(_request: Request): Promise<Response> {
  try {
    const { scope } = await requireScopedStaff();

    const [studentRequests, correctionRequests] = await Promise.all([
      db.studentRequest.findMany({
        // Requests route to whoever owns the class they were raised in.
        where:   { status: "PENDING", ...offeringWhere(scope) },
        orderBy: { created_at: "asc" },
        include: {
          submitter: { select: { name: true, email: true } },
          section:   { select: { name: true, batch: true } },
        },
      }),
      db.attendanceUpdateRequest.findMany({
        // Corrections reach their term through the session they refer to.
        where:   { status: "PENDING", lab_session: offeringWhere(scope) },
        orderBy: { created_at: "asc" },
        include: {
          requestor:   { select: { name: true, email: true } },
          subject:     { select: { name: true, roll_number: true } },
          lab_session: { select: { session_date: true, session_number: true } },
        },
      }),
    ]);

    return NextResponse.json({ studentRequests, correctionRequests });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[admin/requests GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// ── POST — review a request ───────────────────────────────────────────────────

export async function POST(request: Request): Promise<Response> {
  try {
    const { session } = await requireScopedStaff();
    const ip      = getIpAddress(request);
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type");

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
    }

    const parsed = reviewBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join("; ") }, { status: 400 });
    }

    const { requestId, decision } = parsed.data;

    if (type !== "attendance" && type !== "student") {
      return NextResponse.json(
        { error: `Invalid type "${type ?? ""}". Must be "student" or "attendance".` },
        { status: 400 },
      );
    }

    if (type === "attendance") {
      await assertCorrectionRequestAccess(session, requestId);
      await reviewAttendanceCorrectionRequest({
        requestId,
        reviewedBy: session.userId,
        decision,
        ipAddress:  ip,
      });
    } else {
      await assertStudentRequestAccess(session, requestId);
      await reviewStudentRequest({
        requestId,
        reviewedBy: session.userId,
        decision,
        ipAddress:  ip,
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("[admin/requests POST]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
