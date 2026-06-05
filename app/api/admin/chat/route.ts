/**
 * GET /api/admin/chat
 *
 * Admin inbox — all conversations ordered by most recent activity, with the
 * student's name/roll/section and the admin unread count.
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { listConversations } from "@/lib/services/chatService";

export async function GET(): Promise<Response> {
  try {
    await requireRole("ADMIN");
    const conversations = await listConversations();
    return NextResponse.json({ conversations });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
      if (error.name === "ForbiddenError") return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[admin/chat GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
