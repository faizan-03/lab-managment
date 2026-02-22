/**
 * lib/ratelimit/index.ts
 *
 * Upstash Redis rate limiters.
 *
 * Why fixedWindow instead of slidingWindow:
 *   slidingWindow uses Lua scripts (EVALSHA) internally which requires the
 *   "scripting" ACL permission. Many Upstash free-tier tokens lack this
 *   permission, causing NOPERM runtime errors. fixedWindow uses only simple
 *   Redis commands (SET/INCR/EXPIRE) and works on all permission levels.
 *
 * Required env vars:
 *   UPSTASH_REDIS_REST_URL   — Upstash REST endpoint
 *   UPSTASH_REDIS_REST_TOKEN — Upstash REST token
 */

import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

// Shared Redis client — reads UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN from env
const redis = Redis.fromEnv();

/**
 * OTP send endpoint limiter.
 * Allows 3 OTP requests per 15 minutes per user ID.
 *
 * Note: fixedWindow(3, "15 m") permits up to 6 requests at a window boundary
 * (worst-case double-burst). This is acceptable for OTP given the rate is low,
 * but callers should be aware of this behavior.
 */
export const otpRatelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.fixedWindow(3, "15 m"),
  prefix: "rl:otp",
  analytics: false,
});

/**
 * Login endpoint limiter.
 * Allows 10 login attempts per 15 minutes per IP address.
 */
export const loginRatelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.fixedWindow(10, "15 m"),
  prefix: "rl:login",
  analytics: false,
});

// ── Type helpers ──────────────────────────────────────────────────────────────

export type RatelimitResult = Awaited<ReturnType<Ratelimit["limit"]>>;
