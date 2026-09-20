/**
 * GET  /api/admin/sections  — list all sections
 * POST /api/admin/sections  — create a new section
 */

import { NextResponse }     from "next/server";
import { requireRole }      from "@/lib/auth/session";
import { requireScopedStaff, resolveScope } from "@/lib/auth/scope";
import { getIpAddress, writeAuditLog } from "@/lib/db/audit";
import { getAllSections, createSection } from "@/lib/db/sections";
import { z } from "zod";

const createSectionSchema = z.object({
  name:  z.string().min(1).max(100),
  batch: z.string().min(1).max(50),
});

// ── GET ───────────────────────────────────────────────────────────────────────

export async function GET(_request: Request): Promise<Response> {
  try {
    // CLASSADMIN still reads the list (it populates their own section pickers);
    // staff get it filtered to the classes they teach.
    const session = await requireRole("ADMIN", "LAB_ATTENDANT", "CLASSADMIN");
    const scope =
      session.role === "CLASSADMIN"
        ? ({ kind: "all" } as const)
        : await resolveScope(session);
    const sections = await getAllSections(scope);
    return NextResponse.json({ sections });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[admin/sections GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// ── POST ──────────────────────────────────────────────────────────────────────

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireRole("ADMIN");
    const ip      = getIpAddress(request);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
    }

    const parsed = createSectionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join("; ") }, { status: 400 });
    }

    const section = await createSection(parsed.data);

    void writeAuditLog({
      actorId:    session.userId,
      action:     "SECTION_CREATED",
      entityType: "section",
      entityId:   section.id,
      metadata:   { name: section.name, batch: section.batch },
      ipAddress:  ip,
    });

    return NextResponse.json({ section }, { status: 201 });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[admin/sections POST]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
