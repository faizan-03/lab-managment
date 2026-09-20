/**
 * GET /api/admin/chat
 *
 * Staff inbox — threads ordered by most recent activity, with the student's
 * name/roll/section and the unread count.
 *
 * An attendant sees only threads from terms they teach; admin sees every one.
 */

import { NextResponse } from "next/server";
import { requireScopedStaff } from "@/lib/auth/scope";
import { listConversations } from "@/lib/services/chatService";

export async function GET(): Promise<Response> {
  try {
    const { scope } = await requireScopedStaff();
    const conversations = await listConversations(scope);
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
