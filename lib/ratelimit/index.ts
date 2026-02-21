/**
 * lib/ratelimit/index.ts
 *
 * Upstash Redis sliding-window rate limiters.
 *
 * Why Upstash Redis exclusively (never in-memory):
 *   Vercel serverless functions are stateless and can run across many isolated
 *   global containers. Any module-level or in-memory state (Map, Set, counters)
 *   is lost between invocations and offers a false security guarantee. Upstash
 *   Redis provides a shared, persistent rate-limit store that works correctly
 *   across all concurrent Vercel function instances.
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
 * Allows 3 OTP requests per 15 minutes per IP address.
 */
export const otpRatelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(3, "15 m"),
  prefix: "rl:otp",
  analytics: false,
});

/**
 * Login endpoint limiter.
 * Allows 10 login attempts per 15 minutes per IP address.
 */
export const loginRatelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(10, "15 m"),
  prefix: "rl:login",
  analytics: false,
});

// ── Type helpers ──────────────────────────────────────────────────────────────

export type RatelimitResult = Awaited<ReturnType<Ratelimit["limit"]>>;
