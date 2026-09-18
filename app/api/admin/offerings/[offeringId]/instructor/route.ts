/**
 * PUT /api/admin/offerings/[offeringId]/instructor — hand a class to someone else
 *
 * ADMIN-only, and distinct from promotion: the term is unchanged, so the
 * incoming instructor inherits this class exactly as it stands — tasks, sessions
 * and grades included. Use the promote endpoint for a fresh start.
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { getIpAddress } from "@/lib/db/audit";
import { apiError } from "@/lib/api/errors";
import { assignInstructor } from "@/lib/services/offeringService";
import { assignInstructorSchema } from "@/lib/validations/offering";

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ offeringId: string }> },
): Promise<Response> {
  try {
    const session = await requireRole("ADMIN");
    const ip = getIpAddress(request);
    const { offeringId } = await params;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
    }

    const parsed = assignInstructorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 },
      );
    }

    const offering = await assignInstructor({
      offeringId,
      instructorId: parsed.data.instructorId,
      actorId: session.userId,
      ipAddress: ip,
    });

    return NextResponse.json({ offering });
  } catch (error) {
    return apiError(error, "[admin/offerings/:id/instructor PUT]");
  }
}
