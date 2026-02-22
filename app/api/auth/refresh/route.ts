/**
 * GET /api/auth/refresh?callbackUrl=<path>
 *
 * Silently rotates the token pair when the access token has expired.
 * Called automatically by middleware via redirect when the access token is
 * missing or expired but a refresh token cookie is present.
 *
 * Token rotation strategy:
 *   1. Verify refresh token JWT signature
 *   2. Look up the hashed token in DB — reject if revoked or expired
 *   3. Atomically: revoke old token + insert new token
 *   4. Issue new access token + new refresh token
 *   5. Set new cookies
 *   6. If callbackUrl present → redirect browser back to original page
 *      Otherwise → return JSON (for programmatic API callers)
 *
 * On any failure → clear cookies + redirect to /login (or return 401).
 */

import { type NextRequest, NextResponse } from "next/server";
import { db }                from "@/lib/db/prisma";
import { writeAuditLog, getIpAddress } from "@/lib/db/audit";
import {
  verifyRefreshToken,
  signAccessToken,
  signRefreshToken,
  refreshTokenExpiresAt,
} from "@/lib/auth/jwt";
import { hashToken } from "@/lib/auth/hash";
import {
  setAuthCookies,
  clearAuthCookies,
  setAuthCookiesOnResponse,
  clearAuthCookiesOnResponse,
  COOKIE_NAMES,
} from "@/lib/auth/cookies";

export async function GET(request: NextRequest): Promise<Response> {
  const ip           = getIpAddress(request);
  const callbackUrl  = request.nextUrl.searchParams.get("callbackUrl") ?? "/";
  const isApiCaller  = !request.nextUrl.searchParams.has("callbackUrl");

  // ── Helper: fail cleanly ────────────────────────────────────────────────────
  async function failWithRedirect(reason: string): Promise<Response> {
    if (isApiCaller) {
      return NextResponse.json({ error: reason }, { status: 401 });
    }
    const response = NextResponse.redirect(new URL("/login", request.url));
    clearAuthCookiesOnResponse(response);
    return response;
  }

  // ── 1. Read and verify the refresh token JWT ────────────────────────────────
  const rawRefreshToken = request.cookies.get(COOKIE_NAMES.REFRESH_TOKEN)?.value;
  if (!rawRefreshToken) return failWithRedirect("No refresh token");

  const payload = await verifyRefreshToken(rawRefreshToken);
  if (!payload) return failWithRedirect("Invalid refresh token");

  // ── 2. Look up in DB by token hash ──────────────────────────────────────────
  const tokenHash   = hashToken(rawRefreshToken);
  const tokenRecord = await db.refreshToken.findUnique({
    where:  { token_hash: tokenHash },
    select: { id: true, user_id: true, expires_at: true, revoked_at: true },
  });

  if (!tokenRecord)                           return failWithRedirect("Refresh token not found");
  if (tokenRecord.revoked_at !== null)        return failWithRedirect("Refresh token revoked");
  if (tokenRecord.expires_at < new Date())    return failWithRedirect("Refresh token expired");
  if (tokenRecord.user_id !== payload.userId) return failWithRedirect("Token user mismatch");

  // ── 3. Load user (bypassing soft-delete filter is intentional here) ─────────
  const user = await db.user.findFirst({
    where:  { id: payload.userId, is_active: true },
    select: {
      id:                   true,
      email:                true,
      role:                 true,
      section_id:           true,
      must_change_password: true,
      is_verified:          true,
    },
  });

  if (!user) return failWithRedirect("User not found or deactivated");

  // ── 4. Sign new token pair ──────────────────────────────────────────────────
  const newAccessToken = await signAccessToken({
    userId:             user.id,
    role:               user.role,
    email:              user.email,
    sectionId:          user.section_id,
    mustChangePassword: user.must_change_password,
    isVerified:         user.is_verified,
  });

  const newRawRefreshToken = await signRefreshToken({ userId: user.id });
  const newTokenHash       = hashToken(newRawRefreshToken);

  // ── 5. Atomic token rotation (revoke old, insert new) ──────────────────────
  await db.$transaction([
    db.refreshToken.update({
      where: { id: tokenRecord.id },
      data:  { revoked_at: new Date() },
    }),
    db.refreshToken.create({
      data: {
        user_id:    user.id,
        token_hash: newTokenHash,
        expires_at: refreshTokenExpiresAt(),
      },
    }),
  ]);

  // ── 6. Audit log (non-blocking) ─────────────────────────────────────────────
  void writeAuditLog({
    actorId:   user.id,
    action:    "TOKEN_REFRESHED",
    metadata:  { userId: user.id },
    ipAddress: ip,
  });

  // ── 7. Set cookies + respond ────────────────────────────────────────────────
  const tokens = { accessToken: newAccessToken, refreshToken: newRawRefreshToken };

  if (!isApiCaller) {
    // Browser redirect path: set cookies directly on the redirect response
    // Reject protocol-relative URLs (//evil.com) which browsers treat as https://evil.com
    const safeCallbackUrl =
      callbackUrl.startsWith("/") && !callbackUrl.startsWith("//")
        ? callbackUrl
        : "/";
    const response = NextResponse.redirect(new URL(safeCallbackUrl, request.url));
    setAuthCookiesOnResponse(response, tokens);
    return response;
  }

  // API caller path: set cookies via next/headers, return JSON
  await setAuthCookies(tokens);
  return NextResponse.json({
    user: {
      id:                 user.id,
      email:              user.email,
      role:               user.role,
      mustChangePassword: user.must_change_password,
      isVerified:         user.is_verified,
    },
  });
}
