/**
 * PATCH  /api/admin/sections/[sectionId] — rename / update a section
 * DELETE /api/admin/sections/[sectionId] — delete a section
 */

import { NextResponse }     from "next/server";
import { requireRole }      from "@/lib/auth/session";
import { getIpAddress, writeAuditLog } from "@/lib/db/audit";
import { deleteSection, getSectionById, updateSection } from "@/lib/db/sections";
import { z } from "zod";

const updateSectionSchema = z.object({
  name:  z.string().min(1).max(100).optional(),
  batch: z.string().min(1).max(50).optional(),
}).refine((d) => d.name || d.batch, { message: "Provide at least name or batch to update" });

// ── PATCH ─────────────────────────────────────────────────────────────────────────

export async function PATCH(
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

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
    }

    const parsed = updateSectionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join("; ") }, { status: 400 });
    }

    const updated = await updateSection(id, parsed.data);

    writeAuditLog({
      actorId:    session.userId,
      action:     "SECTION_CREATED",
      entityType: "section",
      entityId:   id,
      metadata:   { previous: { name: section.name, batch: section.batch }, updated: parsed.data },
      ipAddress:  ip,
    }).catch((err) => console.error("[admin/sections PATCH] audit log failed", err));

    return NextResponse.json({ section: updated });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[admin/sections PATCH]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// ── DELETE ────────────────────────────────────────────────────────────────────────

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

    writeAuditLog({
      actorId:    session.userId,
      action:     "SECTION_DELETED",
      entityType: "section",
      entityId:   id,
      metadata:   { name: section.name, batch: section.batch },
      ipAddress:  ip,
    }).catch((err) => console.error("[admin/sections DELETE] audit log failed", err));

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
