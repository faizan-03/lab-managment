/**
 * GET /api/admin/audit-logs
 * Returns the 100 most recent audit log entries (Admin only).
 */

import { NextResponse } from "next/server";
import { requireRole }  from "@/lib/auth/session";
import { db }           from "@/lib/db/prisma";

export async function GET(_request: Request): Promise<Response> {
  try {
    await requireRole("ADMIN");

    const logs = await db.auditLog.findMany({
      orderBy: { created_at: "desc" },
      take:    100,
      select: {
        id:          true,
        action:      true,
        actor_id:    true,
        entity_type: true,
        entity_id:   true,
        ip_address:  true,
        created_at:  true,
        metadata:    true,
      },
    });

    return NextResponse.json({ logs });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[admin/audit-logs GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
