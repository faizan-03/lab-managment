import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db/prisma";

export async function GET(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const year = parseInt(
    searchParams.get("year") || new Date().getFullYear().toString(),
  );
  const month = parseInt(
    searchParams.get("month") || (new Date().getMonth() + 1).toString(),
  );

  try {
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0, 23, 59, 59);

    const tasks = await db.task.findMany({
      where: {
        deadline: {
          gte: startDate,
          lte: endDate,
        },
      },
      include: {
        assignments: {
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
