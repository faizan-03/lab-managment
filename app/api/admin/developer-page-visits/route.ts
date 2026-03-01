/**
 * GET /api/admin/developer-page-visits
 * Returns the 100 most recent visits to the developer /about page (Admin only).
 */

import { NextResponse } from "next/server";
import { requireRole }  from "@/lib/auth/session";
import { db }           from "@/lib/db/prisma";

export async function GET(_request: Request): Promise<Response> {
  try {
    await requireRole("ADMIN");

    const visits = await db.pageVisit.findMany({
      where:   { page: "developer" },
      orderBy: { created_at: "desc" },
      take:    100,
      select: {
        id:           true,
        visitor_id:   true,
        visitor_name: true,
        visitor_role: true,
        ip_address:   true,
        user_agent:   true,
        created_at:   true,
      },
    });

    return NextResponse.json({ visits });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError")       return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[admin/developer-page-visits GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
