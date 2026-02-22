/**
 * DELETE /api/admin/sections/[sectionId] — delete a section
 */

import { NextResponse }     from "next/server";
import { requireRole }      from "@/lib/auth/session";
import { getIpAddress, writeAuditLog } from "@/lib/db/audit";
import { deleteSection, getSectionById } from "@/lib/db/sections";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ sectionId: string }> }
): Promise<Response> {
  try {
    const session = await requireRole("ADMIN");
    const ip      = getIpAddress(request);
    const { sectionId: id } = await params;

    const section = await getSectionById(id);
    if (!section) {
      return NextResponse.json({ error: "Section not found" }, { status: 404 });
    }

    await deleteSection(id);

    void writeAuditLog({
      actorId:    session.userId,
      action:     "SECTION_DELETED",
      entityType: "section",
      entityId:   id,
      metadata:   { name: section.name, batch: section.batch },
      ipAddress:  ip,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[admin/sections DELETE]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
