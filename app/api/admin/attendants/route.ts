/**
 * GET  /api/admin/attendants — list lab attendants
 * POST /api/admin/attendants — create one
 *
 * ADMIN-only. Attendants are created here and then assigned classes; they never
 * manage each other.
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { getIpAddress } from "@/lib/db/audit";
import { apiError } from "@/lib/api/errors";
import { createAttendant, listAttendants } from "@/lib/services/offeringService";
import { createAttendantSchema } from "@/lib/validations/offering";

export async function GET(): Promise<Response> {
  try {
    await requireRole("ADMIN");
    return NextResponse.json({ attendants: await listAttendants() });
  } catch (error) {
    return apiError(error, "[admin/attendants GET]");
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireRole("ADMIN");
    const ip = getIpAddress(request);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
    }

    const parsed = createAttendantSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 },
      );
    }

    const attendant = await createAttendant({
      ...parsed.data,
      createdBy: session.userId,
      ipAddress: ip,
    });

    // tempPassword is returned once and never recoverable — the admin hands it over.
    return NextResponse.json({ attendant }, { status: 201 });
  } catch (error) {
    return apiError(error, "[admin/attendants POST]");
  }
}
