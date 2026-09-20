import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { resolveScope, offeringWhere } from "@/lib/auth/scope";
import { db } from "@/lib/db/prisma";

export async function GET(request: Request) {
  const session = await getSession();
  if (!session || (session.role !== "ADMIN" && session.role !== "LAB_ATTENDANT")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const scope = await resolveScope(session);

  const { searchParams } = new URL(request.url);
  const now = new Date();
  const rawYear = parseInt(searchParams.get("year") ?? "", 10);
  const rawMonth = parseInt(searchParams.get("month") ?? "", 10);
  const year = Number.isFinite(rawYear) && rawYear > 1970 && rawYear < 3000
    ? rawYear
    : now.getFullYear();
  const month = Number.isFinite(rawMonth) && rawMonth >= 1 && rawMonth <= 12
    ? rawMonth
    : now.getMonth() + 1;

  try {
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0, 23, 59, 59);

    const tasks = await db.task.findMany({
      where: {
        deadline: {
          gte: startDate,
          lte: endDate,
        },
        assignments: { some: offeringWhere(scope) },
      },
      include: {
        assignments: {
          // Only the caller's own classes are listed under each deadline.
          where: offeringWhere(scope),
          include: {
            section: {
              select: { name: true },
            },
          },
        },
      },
      orderBy: { deadline: "asc" },
    });

    const deadlines = tasks.map((task) => ({
      id: task.id,
      title: task.title,
      deadline: task.deadline.toISOString(),
      sectionCount: task.assignments.length,
      sections: task.assignments.map((a) => a.section.name),
    }));

    return NextResponse.json(deadlines);
  } catch (error) {
    console.error("Calendar deadlines error:", error);
    return NextResponse.json(
      { error: "Failed to fetch deadlines" },
      { status: 500 },
    );
  }
}
