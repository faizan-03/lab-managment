import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db/prisma";

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // Get last 30 days of task completion data
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const evaluations = await db.studentTaskEvaluation.findMany({
      where: {
        created_at: { gte: thirtyDaysAgo },
      },
      select: {
        status: true,
        created_at: true,
      },
    });

    // Group by date
    const dataByDate = new Map<
      string,
      { completed: number; pending: number; incomplete: number }
    >();

    for (let i = 0; i < 30; i++) {
      const date = new Date();
      date.setDate(date.getDate() - (29 - i));
      const dateStr = date.toISOString().split("T")[0];
      dataByDate.set(dateStr, { completed: 0, pending: 0, incomplete: 0 });
    }

    evaluations.forEach((evaluation) => {
      const dateStr = evaluation.created_at.toISOString().split("T")[0];
      const data = dataByDate.get(dateStr);
      if (data) {
        if (evaluation.status === "COMPLETE") data.completed++;
        else if (evaluation.status === "PENDING") data.pending++;
        else if (evaluation.status === "INCOMPLETE") data.incomplete++;
        else console.warn("Unknown evaluation status:", evaluation.status);
      }
    });

    const chartData = Array.from(dataByDate.entries()).map(
      ([date, counts]) => ({
        date,
        ...counts,
      }),
    );

    return NextResponse.json(chartData);
  } catch (error) {
    console.error("Task completion chart error:", error);
    return NextResponse.json(
      { error: "Failed to fetch data" },
      { status: 500 },
    );
  }
}
