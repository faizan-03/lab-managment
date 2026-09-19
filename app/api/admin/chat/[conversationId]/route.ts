/**
 * /api/admin/chat/[conversationId]
 *
 * GET  — full thread for one conversation (marks student messages read).
 * POST — staff reply to the conversation owner.
 *
 * Scoped: an attendant reaches only threads from terms they teach. Anything
 * else reads as 404, never 403.
 */

import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/errors";
import { requireScopedStaff } from "@/lib/auth/scope";
import { getIpAddress } from "@/lib/db/audit";
import { parseBody } from "@/lib/validations/auth";
import { sendMessageSchema } from "@/lib/validations/chat";
import { getAdminThread, sendMessage } from "@/lib/services/chatService";

type RouteParams = { params: Promise<{ conversationId: string }> };

export async function GET(_request: Request, { params }: RouteParams): Promise<Response> {
  try {
    const { scope } = await requireScopedStaff();
    const { conversationId } = await params;
    const thread = await getAdminThread(conversationId, scope);
    if (!thread) return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    return NextResponse.json(thread);
  } catch (error) {
    return apiError(error, "[admin/chat/[id] GET]");
  }
}

export async function POST(request: Request, { params }: RouteParams): Promise<Response> {
  try {
    const { session, scope } = await requireScopedStaff();
    const { conversationId } = await params;
    const { data, error } = await parseBody(request, sendMessageSchema);
    if (!data) return NextResponse.json({ error }, { status: 400 });

    // Reply only where the thread is reachable — same 404 as the read path.
    if (!(await getAdminThread(conversationId, scope))) {
      return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    }

    const message = await sendMessage({
      conversationId,
      senderId: session.userId,
      // The real role is stored, so a reply is attributable to the person who
      // sent it rather than flattened to "ADMIN".
      senderRole: session.role,
      body: data.body,
      ipAddress: getIpAddress(request),
    });

    return NextResponse.json({ message }, { status: 201 });
  } catch (error) {
    return apiError(error, "[admin/chat/[id] POST]");
  }
}
