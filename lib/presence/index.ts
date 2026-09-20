/**
 * lib/presence/index.ts
 *
 * Server-side presence + email-debounce backed by Upstash Redis (same client
 * pattern as lib/ratelimit). A user is "online" while their chat page sends a
 * heartbeat (~every 25s) which refreshes a key with a 60s TTL. The server reads
 * these keys synchronously to decide whether the live message also needs an
 * email fallback.
 *
 * All helpers fail-OPEN-as-online-unknown safely: on Redis error we treat the
 * recipient as offline is risky (spam), so presence checks fail-CLOSED (assume
 * online → skip email) to avoid email floods if Redis is down.
 *
 * Required env vars:
 *   UPSTASH_REDIS_REST_URL
 *   UPSTASH_REDIS_REST_TOKEN
 */

import { Redis } from "@upstash/redis";

const redis = Redis.fromEnv();

const PRESENCE_TTL_S = 60; // key lives 60s; heartbeat refreshes every ~25s
const EMAIL_DEBOUNCE_S = 15 * 60; // suppress repeat offline emails for 15 min

function presenceKey(userId: string): string {
  return `chat:presence:${userId}`;
}

function emailDebounceKey(conversationId: string, scope: "admin" | "student"): string {
  return `chat:emailed:${conversationId}:${scope}`;
}

/** Marks a user online (called by the heartbeat endpoint). */
export async function markOnline(userId: string): Promise<void> {
  try {
    await redis.set(presenceKey(userId), "1", { ex: PRESENCE_TTL_S });
  } catch (err) {
    console.warn("[presence] markOnline error — ignoring:", err);
  }
}

/** True if the given user has a live presence key. */
export async function isOnline(userId: string): Promise<boolean> {
  try {
    return (await redis.get(presenceKey(userId))) !== null;
  } catch (err) {
    // Fail-closed: assume online so we don't risk email floods on Redis errors.
    console.warn("[presence] isOnline error — assuming online:", err);
    return true;
  }
}

/** True if ANY of the given staff members is currently online. */
export async function anyStaffOnline(staffIds: string[]): Promise<boolean> {
  if (staffIds.length === 0) return false;
  try {
    const values = await redis.mget<(string | null)[]>(
      ...staffIds.map(presenceKey),
    );
    return values.some((v) => v !== null);
  } catch (err) {
    console.warn("[presence] anyStaffOnline error — assuming online:", err);
    return true;
  }
}

/**
 * Returns true at most once per debounce window for a (conversation, scope)
 * pair. Sets the debounce key atomically via SET NX so concurrent sends don't
 * both send. Fail-closed (false) on Redis error to avoid email floods.
 */
export async function shouldSendOfflineEmail(
  conversationId: string,
  scope: "admin" | "student",
): Promise<boolean> {
  try {
    const result = await redis.set(emailDebounceKey(conversationId, scope), "1", {
      nx: true,
      ex: EMAIL_DEBOUNCE_S,
    });
    // Upstash returns "OK" when the key was set, null when it already existed.
    return result === "OK";
  } catch (err) {
    console.warn("[presence] shouldSendOfflineEmail error — skipping email:", err);
    return false;
  }
}
