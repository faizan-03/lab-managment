import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { resolveScope, offeringWhere } from "@/lib/auth/scope";
import { db } from "@/lib/db/prisma";

export async function GET() {
  const session = await getSession();
  if (!session || (session.role !== "ADMIN" && session.role !== "LAB_ATTENDANT")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const scope = await resolveScope(session);

  try {
    const evaluations = await db.studentTaskEvaluation.findMany({
      where: {
        status: "COMPLETE",
        score: { not: null },
        ...offeringWhere(scope),
      },
      select: {
        score: true,
      },
    });

    const distribution = { A: 0, B: 0, C: 0, D: 0, F: 0 };
    let totalScore = 0;

    evaluations.forEach((evaluation) => {
      const score = evaluation.score!;
      totalScore += score;

      if (score >= 4.5) distribution.A++;
      else if (score >= 3.5) distribution.B++;
      else if (score >= 2.5) distribution.C++;
      else if (score >= 1.5) distribution.D++;
      else distribution.F++;
    });

    const gpa = evaluations.length > 0 ? totalScore / evaluations.length : 0;

    const gradeData = Object.entries(distribution).map(([grade, count]) => ({
      grade: grade as "A" | "B" | "C" | "D" | "F",
      count,
      percentage:
        evaluations.length > 0
          ? Math.round((count / evaluations.length) * 100)
          : 0,
    }));

    return NextResponse.json({
      data: gradeData,
      gpa: parseFloat(gpa.toFixed(2)),
      totalEvaluations: evaluations.length,
    });
  } catch (error) {
    console.error("Grade distribution chart error:", error);
    return NextResponse.json(
      { error: "Failed to fetch data" },
      { status: 500 },
    );
  }
}
