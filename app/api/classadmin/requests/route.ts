/**
 * POST /api/classadmin/requests
 * ClassAdmin submits a student management request (ADD/UPDATE/DELETE)
 * or an attendance correction request.
 *
 * GET /api/classadmin/requests
 * List all requests submitted by this ClassAdmin.
 */

import { NextResponse }          from "next/server";
import { requireRole }           from "@/lib/auth/session";
import { getIpAddress }          from "@/lib/db/audit";
import { db }                    from "@/lib/db/prisma";
import { parseBody }             from "@/lib/validations/auth";
import { submitStudentRequestSchema } from "@/lib/validations/student";
import { correctionRequestSchema }    from "@/lib/validations/attendance";
import {
  submitStudentRequest,
  submitAttendanceCorrectionRequest,
} from "@/lib/services/requestService";
import { z } from "zod";

// Request type discriminator schema
const requestTypeSchema = z.object({ requestCategory: z.enum(["student", "attendance"]) });

// ── GET — list own requests ───────────────────────────────────────────────────

export async function GET(_request: Request): Promise<Response> {
  try {
    const session = await requireRole("CLASSADMIN");

    const [studentRequests, correctionRequests] = await Promise.all([
      db.studentRequest.findMany({
        where:   { requested_by: session.userId },
        orderBy: { created_at: "desc" },
        select: {
          id:          true,
          type:        true,
          status:      true,
          created_at:  true,
          reviewed_at: true,
        },
      }),
      db.attendanceUpdateRequest.findMany({
        where:   { requested_by: session.userId },
        orderBy: { created_at: "desc" },
        select: {
          id:               true,
          requested_status: true,
          status:           true,
          expires_at:       true,
          created_at:       true,
          reviewed_at:      true,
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
    console.error("[classadmin/requests GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// ── POST — submit a request ───────────────────────────────────────────────────

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireRole("CLASSADMIN");
    const ip      = getIpAddress(request);

    if (!session.sectionId) {
      return NextResponse.json({ error: "Class admin has no section assigned" }, { status: 400 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
    }

    // Route by requestCategory
    const categoryParse = requestTypeSchema.safeParse(body);
    if (!categoryParse.success) {
      return NextResponse.json({ error: "requestCategory must be 'student' or 'attendance'" }, { status: 400 });
    }

    if (categoryParse.data.requestCategory === "attendance") {
      const parsed = correctionRequestSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join("; ") }, { status: 400 });
      }
      const { requestId } = await submitAttendanceCorrectionRequest({
        labSessionId:    parsed.data.labSessionId,
        requestedBy:     session.userId,
        studentId:       parsed.data.studentId,
        requestedStatus: parsed.data.requestedStatus,
        reason:          parsed.data.reason,
        ipAddress:       ip,
      });
      return NextResponse.json({ requestId }, { status: 201 });
    }

    // Student request (ADD / UPDATE / DELETE)
    const parsed = submitStudentRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join("; ") }, { status: 400 });
    }

    const { requestId } = await submitStudentRequest({
      type:        parsed.data.type,
      sectionId:   session.sectionId,
      requestedBy: session.userId,
      payload:     parsed.data.payload as Record<string, unknown>,
      ipAddress:   ip,
    });

    return NextResponse.json({ requestId }, { status: 201 });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[classadmin/requests POST]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
