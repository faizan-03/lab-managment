/**
 * POST /api/admin/sections/[sectionId]/promote — move a class to its next term
 *
 * ADMIN-only. Renames the class, ends the current term, clears the outgoing
 * class admin, and opens a new term under the chosen course and instructor. The
 * students come along; their grades start from zero because the new term is
 * empty, while the closed term keeps the full history.
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { getIpAddress } from "@/lib/db/audit";
import { apiError } from "@/lib/api/errors";
import { promoteClass } from "@/lib/services/offeringService";
import { promoteClassSchema } from "@/lib/validations/offering";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ sectionId: string }> },
): Promise<Response> {
  try {
    const session = await requireRole("ADMIN");
    const ip = getIpAddress(request);
    const { sectionId } = await params;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
    }

    const parsed = promoteClassSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 },
      );
    }

    const result = await promoteClass({
      sectionId,
      ...parsed.data,
      actorId: session.userId,
      ipAddress: ip,
    });

    return NextResponse.json(result);
  } catch (error) {
    return apiError(error, "[admin/sections/:id/promote POST]");
  }
}
