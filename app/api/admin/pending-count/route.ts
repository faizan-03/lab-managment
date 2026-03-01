import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db/prisma";

export async function GET() {
  try {
    await requireRole("ADMIN");

    const [student, correction] = await Promise.all([
      db.studentRequest.count({ where: { status: "PENDING" } }),
      db.attendanceUpdateRequest.count({ where: { status: "PENDING" } }),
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
