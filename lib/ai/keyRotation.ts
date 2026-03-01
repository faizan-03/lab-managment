/**
 * lib/ai/keyRotation.ts
 *
 * Atomic Gemini API key rotation using Upstash Redis.
 *
 * Strategy:
 *   - Keys are named: gemini:key:{index}:{YYYY-MM-DD}
 *   - INCR first (atomic), then check returned value ≤ 18
 *   - If > 18: DECR to undo, try next key
 *   - On first use of a key today: set a 48-hour TTL (safety net for cleanup)
 *   - All 4 keys exhausted → throw DailyLimitError
 *
 * Why INCR-then-check (not GET-then-INCR):
 *   Redis INCR is atomic. GET+INCR has a race window where two parallel
 *   requests can both read count=17 and both proceed — exceeding the limit.
 *
 * Uses the same Redis.fromEnv() pattern as lib/ratelimit/index.ts.
 *
 * Server-only.
 */

import { Redis } from "@upstash/redis";

// ── Constants ─────────────────────────────────────────────────────────────────

/** Max evaluations per API key per day (Gemini free tier: 5 RPM → 18/day safe) */
const MAX_PER_KEY = 18;

/** Number of Gemini API keys (GEMINI_API_1 … GEMINI_API_N) */
const KEY_COUNT = 4;

/** 48-hour TTL on Redis keys so stale keys from past days auto-clean */
const TTL_SECONDS = 48 * 60 * 60;

// ── Error types ───────────────────────────────────────────────────────────────

export class DailyLimitError extends Error {
  constructor() {
    super("All Gemini API keys have reached their daily limit (18 evals/key)");
    this.name = "DailyLimitError";
  }
}

// ── Redis client ──────────────────────────────────────────────────────────────

// Singleton — same pattern as lib/ratelimit/index.ts
let _redis: Redis | null = null;
function getRedis(): Redis {
  if (!_redis) _redis = Redis.fromEnv();
  return _redis;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Returns today's date string in YYYY-MM-DD format (UTC) */
function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Builds the Redis key for a given key index and date */
function redisKey(index: number, date: string): string {
  return `gemini:key:${index}:${date}`;
}

/**
 * Returns the raw API key string for a given index (0-based).
 * Reads from env vars GEMINI_API_1 … GEMINI_API_N (1-based naming).
 */
function getApiKeyByIndex(index: number): string {
  const key = process.env[`GEMINI_API_${index + 1}`];
  if (!key) {
    throw new Error(`Missing env var: GEMINI_API_${index + 1}`);
  }
  return key;
}

// ── Main export ───────────────────────────────────────────────────────────────

export interface SelectedKey {
  apiKey:   string;
  keyIndex: number;
}

/**
 * Atomically selects the first available Gemini API key for today.
 *
 * For each key (0 → KEY_COUNT-1):
 *   1. INCR the Redis counter atomically
 *   2. If count ≤ MAX_PER_KEY → this key is available, return it
 *   3. Otherwise DECR to undo, try next key
 *   4. On first use (count was 1 before any DECR): set 48h TTL
 *
 * @throws DailyLimitError if all keys are exhausted
 */
export async function selectApiKey(): Promise<SelectedKey> {
  const redis = getRedis();
  const today = todayKey();

  for (let i = 0; i < KEY_COUNT; i++) {
    const key      = redisKey(i, today);
    const newCount = await redis.incr(key);

    if (newCount === 1) {
      // First use of this key today — set TTL as cleanup safety net
      await redis.expire(key, TTL_SECONDS);
    }

    if (newCount <= MAX_PER_KEY) {
      // This key has capacity — use it.
      // Lookup the env var AFTER confirming capacity but BEFORE returning;
      // if the env var is missing, roll back the increment so the counter stays accurate.
      let apiKey: string;
      try {
        apiKey = getApiKeyByIndex(i);
      } catch (err) {
        await redis.decr(key);
        throw err;
      }
      return {
        apiKey,
        keyIndex: i,
      };
    }

    // Key is over limit — undo the increment and try the next one
    await redis.decr(key);
  }

  throw new DailyLimitError();
}

/**
 * Returns today's usage count for a specific key index.
 * Useful for building admin dashboards showing quota usage.
 */
export async function getKeyUsage(index: number): Promise<number> {
  const redis = getRedis();
  const count = await redis.get<number>(redisKey(index, todayKey()));
  return count ?? 0;
}

/**
 * Returns usage for all keys today as an array indexed 0–(KEY_COUNT-1).
 */
export async function getAllKeyUsages(): Promise<number[]> {
  const redis = getRedis();
  const today = todayKey();
  const keys  = Array.from({ length: KEY_COUNT }, (_, i) => redisKey(i, today));

  // Batch read with mget
  const counts = await redis.mget<number[]>(...keys);
  return counts.map((c) => c ?? 0);
}
