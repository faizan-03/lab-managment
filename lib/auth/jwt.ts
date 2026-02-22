/**
 * lib/auth/jwt.ts
 *
 * JWT sign and verify utilities using `jose`.
 *
 * Why jose (not jsonwebtoken):
 *   `jsonwebtoken` is Node.js-only and will crash in Vercel Edge Runtime
 *   (used by middleware.ts). `jose` is Web Crypto API-based and runs in
 *   both Node.js and Edge Runtime.
 *
 * Token strategy:
 *   access_token  — 15 min, signed with JWT_ACCESS_SECRET
 *   refresh_token — 7 days,  signed with JWT_REFRESH_SECRET
 *
 * Required env vars:
 *   JWT_ACCESS_SECRET   — generate: openssl rand -base64 64
 *   JWT_REFRESH_SECRET  — generate: openssl rand -base64 64
 */

import { SignJWT, jwtVerify } from "jose";
import type { Role } from "@prisma/client";

// ── Payload types ─────────────────────────────────────────────────────────────

export interface AccessTokenPayload {
  userId:    string;
  role:      Role;
  email:     string;
  sectionId: string | null;
  /** When true, middleware redirects the user to /change-password on every request. */
  mustChangePassword: boolean;
  /** When false, the dashboard tabs are locked (UI enforced, not middleware-blocked). */
  isVerified: boolean;
}

export interface RefreshTokenPayload {
  userId: string;
  // No tokenId — the raw JWT is hashed (SHA-256) and stored in the DB.
  // On refresh, we hash the incoming token and look up by token_hash (unique index).
}

// ── Secret helpers ────────────────────────────────────────────────────────────

function getSecret(envKey: string): Uint8Array {
  const value = process.env[envKey];
  if (!value) {
    throw new Error(
      `JWT secret "${envKey}" is not set. Generate with: openssl rand -base64 64`,
    );
  }
  return new TextEncoder().encode(value);
}

// ── Access token ──────────────────────────────────────────────────────────────

/**
 * Signs a new access token.
 * Expiry is controlled by JWT_ACCESS_EXPIRY env var (default: 15m).
 * Store in an httpOnly, secure, SameSite=strict cookie.
 */
export async function signAccessToken(
  payload: AccessTokenPayload,
): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(process.env.JWT_ACCESS_EXPIRY ?? "15m")
    .sign(getSecret("JWT_ACCESS_SECRET"));
}

/**
 * Verifies an access token.
 * Returns the typed payload on success, or `null` if the token is
 * expired, malformed, or signed with the wrong secret.
 */
export async function verifyAccessToken(
  token: string,
): Promise<AccessTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret("JWT_ACCESS_SECRET"));

    // Runtime validation — type assertions compile away; check fields actually exist
    if (
      typeof payload["userId"]             !== "string"  ||
      typeof payload["role"]               !== "string"  ||
      typeof payload["email"]              !== "string"  ||
      typeof payload["mustChangePassword"] !== "boolean" ||
      typeof payload["isVerified"]         !== "boolean"
    ) {
      return null;
    }

    return {
      userId:             payload["userId"],
      role:               payload["role"] as Role,
      email:              payload["email"],
      sectionId:          typeof payload["sectionId"] === "string" ? payload["sectionId"] : null,
      mustChangePassword: payload["mustChangePassword"],
      isVerified:         payload["isVerified"],
    };
  } catch {
    return null;
  }
}

// ── Refresh token ─────────────────────────────────────────────────────────────

/**
 * Signs a new refresh token.
 * Expiry is controlled by JWT_REFRESH_EXPIRY env var (default: 7d).
 * Store in a separate httpOnly, secure, SameSite=strict cookie.
 * The raw token is NEVER stored in the DB — only its SHA-256 hash is.
 * Call hashToken(rawToken) to get the value to persist.
 */
export async function signRefreshToken(
  payload: RefreshTokenPayload,
): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(process.env.JWT_REFRESH_EXPIRY ?? "7d")
    .sign(getSecret("JWT_REFRESH_SECRET"));
}

/**
 * Verifies a refresh token.
 * Returns the typed payload on success, or `null` if invalid.
 */
export async function verifyRefreshToken(
  token: string,
): Promise<RefreshTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret("JWT_REFRESH_SECRET"));
    if (typeof payload["userId"] !== "string") {
     return null;
    }
    return { userId: payload["userId"]};
  } catch {
    return null;
  }
}

// ── Utilities ─────────────────────────────────────────────────────────────────

/**
 * Parses a duration string like "30d", "7d", "15m", "3600s" into milliseconds.
 */
function parseDurationMs(duration: string, fallbackMs: number): number {
  const m = duration.match(/^(\d+)(d|h|m|s)$/);
  if (!m) return fallbackMs;
  const n = parseInt(m[1]);
  switch (m[2]) {
    case "d": return n * 86_400_000;
    case "h": return n *  3_600_000;
    case "m": return n *     60_000;
    case "s": return n *      1_000;
    default:  return fallbackMs;
  }
}

/**
 * Returns the refresh token expiry Date.
 * Controlled by JWT_REFRESH_EXPIRY env var (default: 7d).
 * Pass this as `expires_at` when creating a RefreshToken DB row.
 */
export function refreshTokenExpiresAt(): Date {
  const ms = parseDurationMs(process.env.JWT_REFRESH_EXPIRY ?? "7d", 7 * 24 * 60 * 60 * 1000);
  return new Date(Date.now() + ms);
}
