import { NextResponse } from "next/server";
import { requireScopedStaff, offeringWhere } from "@/lib/auth/scope";
import { db } from "@/lib/db/prisma";

export async function GET() {
  try {
    const { scope } = await requireScopedStaff();

    // Mirrors the filters the requests list uses, so the badge count and the
    // page it links to can never disagree.
    const [student, correction] = await Promise.all([
      db.studentRequest.count({ where: { status: "PENDING", ...offeringWhere(scope) } }),
      db.attendanceUpdateRequest.count({
        where: { status: "PENDING", lab_session: offeringWhere(scope) },
      }),
    ]);

    return NextResponse.json({ total: student + correction, student, correction });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError") return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
