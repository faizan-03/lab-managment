/**
 * GET /api/student/hall-of-fame
 *
 * Hall of Fame — all students with grade C or above (below-C hidden), name +
 * final grade. Visible to all roles. For students it appears only once the
 * admin has opened the wrap-up window; admins can always view it.
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { getHallOfFame } from "@/lib/services/leaderboardService";
import { isWrapUpOpen } from "@/lib/services/wrapUpService";
import { apiError } from "@/lib/api/errors";

export async function GET(): Promise<Response> {
  try {
    const session = await requireRole("STUDENT", "CLASSADMIN", "ADMIN");
    const open = await isWrapUpOpen(session.userId);

    if (!open && session.role !== "ADMIN") {
      return NextResponse.json({ open: false, students: [] });
    }

    const students = await getHallOfFame();
    return NextResponse.json({ open, students });
  } catch (error) {
    return apiError(error, "[student/hall-of-fame GET]");
  }
}
