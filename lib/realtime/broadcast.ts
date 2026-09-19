/**
 * lib/realtime/broadcast.ts
 *
 * Server-only helper to push live chat events to Supabase Realtime via the
 * HTTP Broadcast endpoint. Plain `fetch` (no persistent WebSocket) — safe to
 * call from serverless route handlers.
 *
 * The browser only ever SUBSCRIBES to these channels (read-only). Nothing
 * sensitive rides the shared `admin:inbox` channel — see signalAdminInbox.
 *
 * Required env vars:
 *   NEXT_PUBLIC_SUPABASE_URL   — Supabase project URL
 *   SUPABASE_SERVICE_ROLE_KEY  — full-access key (server-only)
 */

import { adminInboxTopic, conversationTopic, staffInboxTopic } from "./topics";

interface BroadcastMessage {
  topic: string;
  event: string;
  payload: Record<string, unknown>;
}

/**
 * Sends one or more broadcast messages. Fire-and-forget safe: never throws —
 * a Realtime hiccup must not fail a request whose message is already persisted.
 */
async function broadcast(messages: BroadcastMessage[]): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    console.warn("[realtime] Supabase env missing — skipping broadcast");
    return;
  }

  try {
    const res = await fetch(`${url}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: key,
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({ messages }),
    });

    if (!res.ok) {
      console.warn(`[realtime] broadcast failed: ${res.status} ${await res.text()}`);
    }
  } catch (err) {
    console.warn("[realtime] broadcast error — ignoring:", err);
  }
}

/** Public chat message shape pushed to the per-conversation channel. */
export interface BroadcastChatMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender_role: "STUDENT" | "CLASSADMIN" | "LAB_ATTENDANT" | "ADMIN";
  body: string;
  created_at: string;
}

/**
 * Pushes a new message to the per-conversation channel (instant render for the
 * open thread). The topic id is an unguessable cuid known only to the owner +
 * admins, so the message body is safe to include here.
 */
export async function broadcastNewMessage(
  conversationId: string,
  message: BroadcastChatMessage,
): Promise<void> {
  await broadcast([
    { topic: conversationTopic(conversationId), event: "new_message", payload: { message } },
  ]);
}

/**
 * Signal-only ping to the shared admin inbox channel. Carries NO message body —
 * just the conversation id so any subscribed admin client refetches its inbox
 * (RBAC re-enforced server-side on that fetch).
 */
export async function signalStaffInbox(
  conversationId: string,
  instructorIds: string[],
): Promise<void> {
  // The admin pool always watches; the owning instructor gets their own signal.
  await broadcast([
    { topic: adminInboxTopic(), event: "inbox_update", payload: { conversationId } },
    ...instructorIds.map((id) => ({
      topic: staffInboxTopic(id),
      event: "inbox_update",
      payload: { conversationId },
    })),
  ]);
}

export async function signalAdminInbox(conversationId: string): Promise<void> {
  await broadcast([
    { topic: adminInboxTopic(), event: "inbox_update", payload: { conversationId } },
  ]);
}
