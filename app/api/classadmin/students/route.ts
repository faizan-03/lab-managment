/**
 * GET /api/classadmin/students — list all students in the classadmin's section
 */

import { NextResponse }           from "next/server";
import { requireRole }            from "@/lib/auth/session";
import { getStudentsBySection }   from "@/lib/db/users";

export async function GET(): Promise<Response> {
  try {
    const session = await requireRole("CLASSADMIN");

    if (!session.sectionId) {
      return NextResponse.json(
        { error: "Class admin has no section assigned" },
        { status: 400 },
      );
    }

    const students = await getStudentsBySection(session.sectionId);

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
