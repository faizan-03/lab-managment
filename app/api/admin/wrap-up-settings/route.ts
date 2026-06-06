/**
 * /api/admin/wrap-up-settings
 *
 * GET   — current wrap-up window state.
 * PATCH — open/close the wrap-up window (admin-only).
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { getIpAddress } from "@/lib/db/audit";
import { parseBody } from "@/lib/validations/auth";
import { getWrapUpSettings, setWrapUpOpen } from "@/lib/services/wrapUpService";
import { apiError } from "@/lib/api/errors";

const patchSchema = z.object({ is_open: z.boolean() });

export async function GET(): Promise<Response> {
  try {
    await requireRole("ADMIN");
    const settings = await getWrapUpSettings();
    return NextResponse.json({ settings });
  } catch (error) {
    return apiError(error, "[admin/wrap-up-settings GET]");
  }
}

export async function PATCH(request: Request): Promise<Response> {
  try {
    const session = await requireRole("ADMIN");
    const { data, error } = await parseBody(request, patchSchema);
    if (!data) return NextResponse.json({ error }, { status: 400 });

    const settings = await setWrapUpOpen(data.is_open, session.userId, getIpAddress(request));
    return NextResponse.json({ settings });
  } catch (error) {
    return apiError(error, "[admin/wrap-up-settings PATCH]");
  }
}
