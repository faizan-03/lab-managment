/**
 * GET    /api/admin/offerings/[offeringId] — one class
 * PATCH  /api/admin/offerings/[offeringId] — term label + grading configuration
 * DELETE /api/admin/offerings/[offeringId] — end the term
 *
 * Reads use the read scope, so an attendant can still open a term he has
 * finished teaching. Writes use the write scope, which excludes closed terms.
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { getIpAddress } from "@/lib/db/audit";
import { apiError } from "@/lib/api/errors";
import { assertOfferingAccess, assertOfferingWritable } from "@/lib/auth/scope";
import { closeOffering, getOffering, updateOfferingSettings } from "@/lib/services/offeringService";
import { updateOfferingSchema } from "@/lib/validations/offering";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ offeringId: string }> },
): Promise<Response> {
  try {
    const session = await requireRole("ADMIN", "LAB_ATTENDANT");
    const { offeringId } = await params;
    await assertOfferingAccess(session, offeringId);
    return NextResponse.json({ offering: await getOffering(offeringId) });
  } catch (error) {
    return apiError(error, "[admin/offerings/:id GET]");
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ offeringId: string }> },
): Promise<Response> {
  try {
    const session = await requireRole("ADMIN", "LAB_ATTENDANT");
    const ip = getIpAddress(request);
    const { offeringId } = await params;
    await assertOfferingWritable(session, offeringId);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
    }

    const parsed = updateOfferingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 },
      );
    }

    const offering = await updateOfferingSettings({
      offeringId,
      data: parsed.data,
      actorId: session.userId,
      ipAddress: ip,
    });

    return NextResponse.json({ offering });
  } catch (error) {
    return apiError(error, "[admin/offerings/:id PATCH]");
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ offeringId: string }> },
): Promise<Response> {
  try {
    const session = await requireRole("ADMIN", "LAB_ATTENDANT");
    const ip = getIpAddress(request);
    const { offeringId } = await params;
    await assertOfferingWritable(session, offeringId);

    await closeOffering({ offeringId, actorId: session.userId, ipAddress: ip });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error, "[admin/offerings/:id DELETE]");
  }
}
