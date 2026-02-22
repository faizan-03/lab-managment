/**
 * GET /api/admin/tasks/ongoing
 *
 * Returns all tasks that have been assigned to at least one section,
 * with per-section student evaluation summary counts.
 *
 * Also auto-marks PENDING → INCOMPLETE for any task whose deadline has passed.
 * Admin can still manually override status to any value after this.
 */

import { NextResponse } from "next/server";
import { requireRole }  from "@/lib/auth/session";
import { db }           from "@/lib/db/prisma";

type Summary = { complete: number; incomplete: number; pending: number; total: number };

export async function GET(_request: Request): Promise<Response> {
  try {
    await requireRole("ADMIN");

    const now = new Date();

    // Auto-mark PENDING → INCOMPLETE for tasks whose deadline has passed
    await db.studentTaskEvaluation.updateMany({
      where: {
        status: "PENDING",
        task:   { deadline: { lt: now } },
      },
      data: { status: "INCOMPLETE" },
    });

    // Fetch all tasks that have at least one section assignment
    const tasks = await db.task.findMany({
      where:   { assignments: { some: {} } },
      orderBy: { created_at: "desc" },
      select: {
        id:         true,
        title:      true,
        deadline:   true,
        created_at: true,
        assignments: {
          select: {
            section: {
              select: { id: true, name: true, batch: true },
            },
          },
        },
      },
    });

    if (tasks.length === 0) {
      return NextResponse.json({ tasks: [] });
    }

    // Fetch evaluation counts grouped by task + section + status
    const taskIds  = tasks.map((t) => t.id);
    const summaries = await db.studentTaskEvaluation.groupBy({
      by:    ["task_id", "section_id", "status"],
      where: { task_id: { in: taskIds } },
      _count: { _all: true },
    });

    // Build summaryMap: taskId → sectionId → Summary
    const summaryMap = new Map<string, Map<string, Summary>>();
    for (const row of summaries) {
      if (!summaryMap.has(row.task_id)) summaryMap.set(row.task_id, new Map());
      const sMap = summaryMap.get(row.task_id)!;
      if (!sMap.has(row.section_id)) {
        sMap.set(row.section_id, { complete: 0, incomplete: 0, pending: 0, total: 0 });
      }
      const s     = sMap.get(row.section_id)!;
      const count = row._count._all;
      if (row.status === "COMPLETE")   s.complete   += count;
      else if (row.status === "INCOMPLETE") s.incomplete += count;
      else                             s.pending    += count;
      s.total += count;
    }

    const result = tasks.map((task) => ({
      id:         task.id,
      title:      task.title,
      deadline:   task.deadline,
      created_at: task.created_at,
      sections:   task.assignments.map((a) => {
        const s = summaryMap.get(task.id)?.get(a.section.id) ?? {
          complete: 0, incomplete: 0, pending: 0, total: 0,
        };
        return {
          sectionId: a.section.id,
          name:      a.section.name,
          batch:     a.section.batch,
          ...s,
        };
      }),
    }));

    return NextResponse.json({ tasks: result });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[admin/tasks/ongoing GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
