/**
 * GET /api/classadmin/students — list all students in the classadmin's section
 */

import { NextResponse }           from "next/server";
import { requireRole }            from "@/lib/auth/session";
import { resolveTargetSection } from "@/lib/auth/scope";
import { getStudentsBySection }   from "@/lib/db/users";

export async function GET(request: Request): Promise<Response> {
  try {
    const session = await requireRole("CLASSADMIN", "LAB_ATTENDANT", "ADMIN");
    const sectionId = await resolveTargetSection(
      session,
      new URL(request.url).searchParams.get("sectionId"),
    );

    const students = await getStudentsBySection(sectionId);

    return NextResponse.json({ students });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError")
        return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")
        return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[classadmin/students GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
