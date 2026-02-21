/**
 * lib/auth/session.ts
 *
 * Session extraction utilities — reads the access token from cookies and
 * returns a typed session object.
 *
 * Two variants:
 *   getSession()        — for Route Handlers / Server Components (next/headers)
 *   getSessionFromReq() — for Edge Middleware (NextRequest.cookies)
 *
 * Both return `null` when the user is unauthenticated or the token is invalid.
 * Callers are responsible for deciding what to do on null (redirect vs 401).
 */

import type { NextRequest } from "next/server";
import { COOKIE_NAMES, getAccessTokenFromCookies } from "./cookies";
import {
  verifyAccessToken,
  type AccessTokenPayload,
} from "./jwt";

// ── Session type ──────────────────────────────────────────────────────────────

/** Represents the authenticated user context available at the server layer. */
export type Session = AccessTokenPayload;

// ── Route Handler / Server Component variant ──────────────────────────────────

/**
 * Extracts and verifies the session from the `access_token` cookie.
 * Uses `next/headers` — call this in Route Handlers and Server Components.
 *
 * Returns `null` if the user is unauthenticated or the token is expired/invalid.
 */
export async function getSession(): Promise<Session | null> {
  const token = await getAccessTokenFromCookies();
  if (!token) return null;
  return verifyAccessToken(token);
}

/**
 * Same as `getSession()` but throws a typed error when not authenticated.
 * Useful in route handlers that always require auth, to avoid null-checks.
 */
export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) {
    throw new UnauthenticatedError();
  }
  return session;
}

/**
 * Asserts that the session belongs to a specific role.
 * Throws `ForbiddenError` when the role does not match.
 */
export async function requireRole(
  ...allowedRoles: Session["role"][]
): Promise<Session> {
  const session = await requireSession();
  if (!allowedRoles.includes(session.role)) {
    throw new ForbiddenError(session.role, allowedRoles);
  }
  return session;
}

// ── Edge Middleware variant ───────────────────────────────────────────────────

/**
 * Extracts and verifies the session from an Edge-compatible NextRequest.
 * Uses `request.cookies` directly — safe for use in middleware.ts.
 *
 * Returns `null` if the user is unauthenticated or the token is expired/invalid.
 */
export async function getSessionFromReq(
  request: NextRequest,
): Promise<Session | null> {
  const token = request.cookies.get(COOKIE_NAMES.ACCESS_TOKEN)?.value;
  if (!token) return null;
  return verifyAccessToken(token);
}

// ── Typed auth errors ─────────────────────────────────────────────────────────

export class UnauthenticatedError extends Error {
  readonly statusCode = 401;
  constructor() {
    super("Authentication required");
    this.name = "UnauthenticatedError";
  }
}

export class ForbiddenError extends Error {
  readonly statusCode = 403;
  constructor(actual: string, expected: string[]) {
    super(
      `Access denied. Role "${actual}" is not in [${expected.join(", ")}]`,
    );
    this.name = "ForbiddenError";
  }
}
