/**
 * GET  /api/admin/offerings — classes visible to the caller
 * POST /api/admin/offerings — start a term, on an existing section or a new one
 *
 * ADMIN sees every class; a LAB_ATTENDANT sees only his own, including terms he
 * has finished teaching. The filtering is the scope layer's job, not this file's.
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { getIpAddress } from "@/lib/db/audit";
import { apiError } from "@/lib/api/errors";
import { resolveScope } from "@/lib/auth/scope";
import { createClassWithOffering, createOffering, listOfferings } from "@/lib/services/offeringService";
import { createClassSchema, createOfferingSchema } from "@/lib/validations/offering";

export async function GET(request: Request): Promise<Response> {
  try {
    const session = await requireRole("ADMIN", "LAB_ATTENDANT");
    const scope = await resolveScope(session);
    const activeOnly = new URL(request.url).searchParams.get("activeOnly") === "true";
    return NextResponse.json({ offerings: await listOfferings(scope, { activeOnly }) });
  } catch (error) {
    return apiError(error, "[admin/offerings GET]");
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireRole("ADMIN", "LAB_ATTENDANT");
    const ip = getIpAddress(request);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
    }

    /**
     * An attendant always teaches what he creates — he cannot hand a class to
     * someone else, so any instructorId in his request is ignored rather than
     * trusted. Only an admin may name a different instructor.
     */
    const forcedInstructor = session.role === "ADMIN" ? undefined : session.userId;

    // Existing section → start a term on it. ADMIN-only: the section may already
    // hold students, so allowing an instructor to name one would let them claim
    // a roster that was never assigned to them. They create new classes instead.
    const asOffering = createOfferingSchema.safeParse(body);
    if (asOffering.success) {
      if (session.role !== "ADMIN") {
        return NextResponse.json(
          { error: "Only an admin can start a term on an existing class. Create a new class instead." },
          { status: 403 },
        );
      }
      const offering = await createOffering({
        sectionId: asOffering.data.sectionId,
        courseId: asOffering.data.courseId,
        instructorId: forcedInstructor ?? asOffering.data.instructorId ?? session.userId,
        semester: asOffering.data.semester,
        createdBy: session.userId,
        ipAddress: ip,
      });
      return NextResponse.json({ offering }, { status: 201 });
    }

    // New section → create it together with its first term.
    const asClass = createClassSchema.safeParse(body);
    if (asClass.success) {
      const result = await createClassWithOffering({
        name: asClass.data.name,
        batch: asClass.data.batch,
        courseId: asClass.data.courseId,
        instructorId: forcedInstructor ?? asClass.data.instructorId ?? session.userId,
        semester: asClass.data.semester,
        createdBy: session.userId,
        ipAddress: ip,
      });
      return NextResponse.json(result, { status: 201 });
    }

    return NextResponse.json(
      { error: "Provide either sectionId (existing section) or name + batch (new section), plus courseId and semester." },
      { status: 400 },
    );
  } catch (error) {
    return apiError(error, "[admin/offerings POST]");
  }
}
