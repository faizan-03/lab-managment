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

/**
 * Shared admin-pool inbox channel — signal-only (no message content).
 * Still used by admins, who watch every thread.
 */
export function adminInboxTopic(): string {
  return "admin:inbox";
}

/**
 * One instructor's inbox channel — signal-only.
 *
 * Per-instructor rather than shared: on a single channel every attendant would
 * be woken by every other attendant's students, and the signal itself would
 * leak that a conversation exists.
 */
export function staffInboxTopic(instructorId: string): string {
  return `staff:inbox:${instructorId}`;
}
