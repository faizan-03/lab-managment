/**
 * DELETE /api/admin/attendants/[attendantId] — deactivate a lab attendant
 *
 * Their classes are left in place: the students are still there and the term is
 * still running, so an admin reassigns them rather than having them disappear
 * with the account. The response reports how many need a new instructor.
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { getIpAddress } from "@/lib/db/audit";
import { apiError } from "@/lib/api/errors";
import { deactivateAttendant } from "@/lib/services/offeringService";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ attendantId: string }> },
): Promise<Response> {
  try {
    const session = await requireRole("ADMIN");
    const ip = getIpAddress(request);
    const { attendantId } = await params;

    if (attendantId === session.userId) {
      return NextResponse.json({ error: "You cannot deactivate your own account." }, { status: 400 });
    }

    const result = await deactivateAttendant({
      attendantId,
      actorId: session.userId,
      ipAddress: ip,
    });

    return NextResponse.json(result);
  } catch (error) {
    return apiError(error, "[admin/attendants DELETE]");
  }
}
