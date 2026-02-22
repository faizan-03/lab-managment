/**
 * lib/ratelimit/index.ts
 *
 * Hand-rolled fixed-window rate limiter using plain Redis INCR + EXPIRE.
 *
 * Why NOT @upstash/ratelimit:
 *   Every algorithm in that library (fixedWindow, slidingWindow, …) uses Lua
 *   scripts via EVALSHA internally. Upstash free-tier tokens often lack the
 *   "scripting" ACL permission, causing NOPERM runtime errors.
 *
 *   This implementation uses only INCR and EXPIRE — two basic commands that
 *   work on every Upstash plan and ACL configuration.
 *
 * Required env vars:
 *   UPSTASH_REDIS_REST_URL   — Upstash REST endpoint
 *   UPSTASH_REDIS_REST_TOKEN — Upstash REST token (read-write)
 */

import { Redis } from "@upstash/redis";

const redis = Redis.fromEnv();

export interface RatelimitResult {
  success: boolean;
  /** How many requests remain in the current window */
  remaining: number;
  /** Unix ms when the current window resets */
  reset: number;
}

/**
 * Fixed-window rate limiter.
 *
 * @param prefix  Redis key prefix (e.g. "rl:login")
 * @param id      Per-request identifier (e.g. IP address or user ID)
 * @param max     Maximum allowed requests per window
 * @param windowS Window size in seconds
 */
async function fixedWindow(
  prefix: string,
  id:     string,
  max:    number,
  windowS: number,
): Promise<RatelimitResult> {
  const key = `${prefix}:${id}`;

  try {
    // INCR returns the new count; first call creates the key atomically.
    const count = await redis.incr(key);

    // Set expiry only on the first increment so we don't keep resetting the TTL.
    if (count === 1) {
      await redis.expire(key, windowS);
    }

    const ttl   = await redis.ttl(key);
    const reset = Date.now() + (ttl > 0 ? ttl : windowS) * 1000;

    return {
      success:   count <= max,
      remaining: Math.max(0, max - count),
      reset,
    };
  } catch (err) {
    // Fail-open: if Redis is unavailable or the token lacks write permissions,
    // allow the request through rather than crashing the endpoint.
    // Fix the token: ensure UPSTASH_REDIS_REST_TOKEN has read-write access.
    console.warn("[ratelimit] Redis error — failing open:", err);
    return { success: true, remaining: max, reset: Date.now() + windowS * 1000 };
  }
}

// ── Exported limiters ──────────────────────────────────────────────────────────

/**
 * OTP send endpoint limiter.
 * Allows 3 OTP requests per 15 minutes per user ID.
 */
export const otpRatelimit = {
  limit: (id: string) => fixedWindow("rl:otp", id, 3, 15 * 60),
};

/**
 * Login endpoint limiter.
 * Allows 10 login attempts per 15 minutes per IP address.
 */
export const loginRatelimit = {
  limit: (id: string) => fixedWindow("rl:login", id, 10, 15 * 60),
};
