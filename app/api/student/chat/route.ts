/**
 * /api/student/chat
 *
 * GET  — the caller's own thread (creates the conversation on first access).
 * POST — send a message to the admin pool.
 *
 * Available to STUDENT and CLASSADMIN (class-admins are promoted students and
 * keep their own thread with the admin pool).
 */

import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { getIpAddress } from "@/lib/db/audit";
import { parseBody } from "@/lib/validations/auth";
import { sendMessageSchema } from "@/lib/validations/chat";
import { getStudentThread, sendMessage } from "@/lib/services/chatService";

function handleError(error: unknown, tag: string): Response {
  if (error instanceof Error) {
    if (error.name === "UnauthenticatedError") return NextResponse.json({ error: error.message }, { status: 401 });
    if (error.name === "ForbiddenError") return NextResponse.json({ error: error.message }, { status: 403 });
  }
  console.error(tag, error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}

export async function GET(): Promise<Response> {
  try {
    const session = await requireRole("STUDENT", "CLASSADMIN");
    const thread = await getStudentThread(session.userId);
    return NextResponse.json(thread);
  } catch (error) {
    return handleError(error, "[student/chat GET]");
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireRole("STUDENT", "CLASSADMIN");
    const { data, error } = await parseBody(request, sendMessageSchema);
    if (!data) return NextResponse.json({ error }, { status: 400 });

    const message = await sendMessage({
      ownerUserId: session.userId,
      senderId: session.userId,
      senderRole: session.role,
      body: data.body,
      ipAddress: getIpAddress(request),
    });

    return NextResponse.json({ message }, { status: 201 });
  } catch (error) {
    return handleError(error, "[student/chat POST]");
  }
}
