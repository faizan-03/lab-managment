/**
 * POST /api/chat/heartbeat
 *
 * Presence heartbeat — any authenticated user pings this every ~25s while a
 * chat page is open. Refreshes a 60s Redis TTL key so the server can tell who
 * is online when deciding whether to send the offline email fallback.
 */

import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { markOnline } from "@/lib/presence";

export async function POST(): Promise<Response> {
  try {
    const session = await requireSession();
    await markOnline(session.userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.name === "UnauthenticatedError") {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    console.error("[chat/heartbeat POST]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
