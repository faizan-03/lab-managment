/**
 * POST /api/auth/logout
 *
 * Revokes the current refresh token in the DB and clears both auth cookies.
 * Always returns 200 — even if the tokens are already missing or invalid —
 * to guarantee the client is always left in a logged-out state.
 */

import { NextResponse }          from "next/server";
import { db }                    from "@/lib/db/prisma";
import { writeAuditLog, getIpAddress } from "@/lib/db/audit";
import { getRefreshTokenFromCookies, clearAuthCookies } from "@/lib/auth/cookies";
import { getSession }            from "@/lib/auth/session";
import { verifyRefreshToken } from "@/lib/auth/jwt";
import { hashToken } from "@/lib/auth/hash";

export async function POST(request: Request): Promise<Response> {
  const ip      = getIpAddress(request);
  const session = await getSession();

  // ── Revoke refresh token in DB ──────────────────────────────────────────────
  // We still attempt revocation even if the access token is expired, because
  // the refresh token cookie may still be valid and should be invalidated.
  const rawRefreshToken = await getRefreshTokenFromCookies();

  if (rawRefreshToken) {
    const payload = await verifyRefreshToken(rawRefreshToken);

    if (payload) {
      const tokenHash = hashToken(rawRefreshToken);

      try {
        // Mark this specific token as revoked — does not affect other sessions
        await db.refreshToken.updateMany({
          where: { token_hash: tokenHash, revoked_at: null },
          data:  { revoked_at: new Date() },
        });
      } catch {
        // Best-effort revocation; continue to clear cookies regardless
      }
    }
  }

  // ── Clear cookies unconditionally ───────────────────────────────────────────
  await clearAuthCookies();

  // ── Audit log (best-effort — only when we have an actor) ───────────────────
  if (session) {
    await writeAuditLog({
      actorId:   session.userId,
      action:    "USER_LOGOUT",
      ipAddress: ip,
    });
  }

  return NextResponse.json({ success: true });
}
