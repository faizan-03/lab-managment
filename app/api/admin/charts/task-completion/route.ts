import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { resolveScope, offeringWhere } from "@/lib/auth/scope";
import { db } from "@/lib/db/prisma";

const ALLOWED_DAYS = [7, 30, 90] as const;
type AllowedDays = (typeof ALLOWED_DAYS)[number];

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session || (session.role !== "ADMIN" && session.role !== "LAB_ATTENDANT")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const scope = await resolveScope(session);

  try {
    // Accept a `days` query param; default to 30
    const rawDays = request.nextUrl.searchParams.get("days");
    const parsedDays = rawDays ? parseInt(rawDays, 10) : 30;
    const days: AllowedDays = (ALLOWED_DAYS as readonly number[]).includes(parsedDays)
      ? (parsedDays as AllowedDays)
      : 30;

    const since = new Date();
    since.setDate(since.getDate() - days);

    const evaluations = await db.studentTaskEvaluation.findMany({
      where: {
        created_at: { gte: since },
        ...offeringWhere(scope),
      },
      select: {
        status: true,
        created_at: true,
      },
    });

    // Pre-fill every calendar day in the range with zeroes
    const dataByDate = new Map<
      string,
      { completed: number; pending: number; incomplete: number }
    >();

    for (let i = 0; i < days; i++) {
      const date = new Date();
      date.setDate(date.getDate() - (days - 1 - i));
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

    // Compute summary totals for the wrapper to surface in the UI
    const totals = chartData.reduce(
      (acc, d) => ({
        completed: acc.completed + d.completed,
        pending: acc.pending + d.pending,
        incomplete: acc.incomplete + d.incomplete,
      }),
      { completed: 0, pending: 0, incomplete: 0 },
    );

    return NextResponse.json({ days, data: chartData, totals });
  } catch (error) {
    console.error("Task completion chart error:", error);
    return NextResponse.json(
      { error: "Failed to fetch data" },
      { status: 500 },
    );
  }
}
