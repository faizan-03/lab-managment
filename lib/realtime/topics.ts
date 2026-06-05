/**
 * lib/realtime/topics.ts
 *
 * Shared Realtime channel topic builders. Imported by both server (broadcast)
 * and browser (subscribe) code, so this file must stay free of server-only
 * imports.
 */

/** Per-conversation channel — carries message payloads (unguessable cuid topic). */
export function conversationTopic(conversationId: string): string {
  return `conversation:${conversationId}`;
}

/** Shared admin inbox channel — signal-only (no message content). */
export function adminInboxTopic(): string {
  return "admin:inbox";
}
