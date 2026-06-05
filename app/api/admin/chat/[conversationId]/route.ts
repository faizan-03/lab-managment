/**
 * /api/admin/chat/[conversationId]
 *
 * GET  — full thread for one conversation (marks student messages read).
 * POST — admin reply to the conversation owner.
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { getIpAddress } from "@/lib/db/audit";
import { parseBody } from "@/lib/validations/auth";
import { sendMessageSchema } from "@/lib/validations/chat";
import { getAdminThread, sendMessage } from "@/lib/services/chatService";

type RouteParams = { params: Promise<{ conversationId: string }> };

function handleError(error: unknown, tag: string): Response {
  if (error instanceof Error) {
    if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
    if (error.name === "ForbiddenError") return NextResponse.json({ error: error.message }, { status: 403 });
  }
  console.error(tag, error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}

export async function GET(_request: Request, { params }: RouteParams): Promise<Response> {
  try {
    await requireRole("ADMIN");
    const { conversationId } = await params;
    const thread = await getAdminThread(conversationId);
    if (!thread) return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    return NextResponse.json(thread);
  } catch (error) {
    return handleError(error, "[admin/chat/[id] GET]");
  }
}

export async function POST(request: Request, { params }: RouteParams): Promise<Response> {
  try {
    const session = await requireRole("ADMIN");
    const { conversationId } = await params;
    const { data, error } = await parseBody(request, sendMessageSchema);
    if (!data) return NextResponse.json({ error }, { status: 400 });

    const message = await sendMessage({
      conversationId,
      senderId: session.userId,
      senderRole: "ADMIN",
      body: data.body,
      ipAddress: getIpAddress(request),
    });

    return NextResponse.json({ message }, { status: 201 });
  } catch (error) {
    return handleError(error, "[admin/chat/[id] POST]");
  }
}
