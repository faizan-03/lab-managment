/**
 * lib/auth/cookies.ts
 *
 * Typed cookie helpers for setting, clearing, and reading auth cookies.
 *
 * Two contexts:
 *   1. Route Handlers / Server Components → use `next/headers` cookies() API
 *   2. Edge Middleware → use NextRequest / NextResponse cookies directly
 *
 * Cookie security policy (non-negotiable):
 *   httpOnly   = true  — inaccessible to JavaScript
 *   secure     = true  — HTTPS only in production
 *   sameSite   = strict — no cross-site requests
 *   path       = /     — available across the whole app
 */

import { cookies } from "next/headers";

// ── Cookie names ──────────────────────────────────────────────────────────────

export const COOKIE_NAMES = {
  ACCESS_TOKEN:  "access_token",
  REFRESH_TOKEN: "refresh_token",
} as const;

// ── Cookie options ────────────────────────────────────────────────────────────

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure:   process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path:     "/",
};

/** Converts a duration string ("30d", "15m", etc.) to seconds. */
function parseDurationSeconds(duration: string, fallback: number): number {
  const m = duration.match(/^(\d+)(d|h|m|s)$/);
  if (!m) return fallback;
  const n = parseInt(m[1]);
  switch (m[2]) {
    case "d": return n * 86400;
    case "h": return n * 3600;
    case "m": return n * 60;
    case "s": return n;
    default:  return fallback;
  }
}

const ACCESS_TOKEN_OPTIONS = {
  ...BASE_COOKIE_OPTIONS,
  // Matches JWT_ACCESS_EXPIRY so cookie and token expire together
  maxAge: parseDurationSeconds(process.env.JWT_ACCESS_EXPIRY ?? "15m", 15 * 60),
};

const REFRESH_TOKEN_OPTIONS = {
  ...BASE_COOKIE_OPTIONS,
  // Matches JWT_REFRESH_EXPIRY so cookie and token expire together
  maxAge: parseDurationSeconds(process.env.JWT_REFRESH_EXPIRY ?? "7d", 7 * 24 * 60 * 60),
};

// ── Route Handler helpers (next/headers) ──────────────────────────────────────

/**
 * Sets both auth cookies from within a Route Handler or Server Action.
 * Must be called server-side — uses `next/headers` cookies().
 */
export async function setAuthCookies(tokens: {
  accessToken: string;
  refreshToken: string;
}): Promise<void> {
  const store = await cookies();
  store.set(COOKIE_NAMES.ACCESS_TOKEN,  tokens.accessToken,  ACCESS_TOKEN_OPTIONS);
  store.set(COOKIE_NAMES.REFRESH_TOKEN, tokens.refreshToken, REFRESH_TOKEN_OPTIONS);
}

/**
 * Clears both auth cookies (sets them to empty with maxAge 0).
 * Use on logout.
 */
export async function clearAuthCookies(): Promise<void> {
  const store = await cookies();
  store.set(COOKIE_NAMES.ACCESS_TOKEN,  "", { ...BASE_COOKIE_OPTIONS, maxAge: 0 });
  store.set(COOKIE_NAMES.REFRESH_TOKEN, "", { ...BASE_COOKIE_OPTIONS, maxAge: 0 });
}

/**
 * Reads the raw access token string from the cookie store.
 * Returns `undefined` if the cookie is absent.
 */
export async function getAccessTokenFromCookies(): Promise<string | undefined> {
  const store = await cookies();
  return store.get(COOKIE_NAMES.ACCESS_TOKEN)?.value;
}

/**
 * Reads the raw refresh token string from the cookie store.
 * Returns `undefined` if the cookie is absent.
 */
export async function getRefreshTokenFromCookies(): Promise<string | undefined> {
  const store = await cookies();
  return store.get(COOKIE_NAMES.REFRESH_TOKEN)?.value;
}

/**
 * Updates only the access token cookie (e.g. after OTP verification when
 * isVerified changes but the refresh token should not be rotated).
 */
export async function setAccessTokenCookie(token: string): Promise<void> {
  const store = await cookies();
  store.set(COOKIE_NAMES.ACCESS_TOKEN, token, ACCESS_TOKEN_OPTIONS);
}

// ── Middleware helpers (NextResponse / NextRequest) ───────────────────────────
// These operate on `ResponseCookies` (from NextResponse) rather than
// `next/headers`, keeping middleware Edge-compatible.

import type { NextResponse } from "next/server";

/**
 * Sets both auth cookies on a NextResponse (for use in Edge middleware).
 */
export function setAuthCookiesOnResponse(
  response: NextResponse,
  tokens: { accessToken: string; refreshToken: string },
): void {
  response.cookies.set(COOKIE_NAMES.ACCESS_TOKEN,  tokens.accessToken,  ACCESS_TOKEN_OPTIONS);
  response.cookies.set(COOKIE_NAMES.REFRESH_TOKEN, tokens.refreshToken, REFRESH_TOKEN_OPTIONS);
}

/**
 * Clears both auth cookies on a NextResponse (for use in Edge middleware).
 */
export function clearAuthCookiesOnResponse(response: NextResponse): void {
  response.cookies.set(COOKIE_NAMES.ACCESS_TOKEN,  "", { ...BASE_COOKIE_OPTIONS, maxAge: 0 });
  response.cookies.set(COOKIE_NAMES.REFRESH_TOKEN, "", { ...BASE_COOKIE_OPTIONS, maxAge: 0 });
}
