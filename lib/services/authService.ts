/**
 * lib/services/authService.ts
 *
 * Higher-level helpers that compose auth primitives.
 * Route handlers call these instead of directly touching jwt/cookies/db.
 */

import { db }                  from "@/lib/db/prisma";
import { refreshTokenExpiresAt } from "@/lib/auth/jwt";
import { hashToken } from "@/lib/auth/hash";

/**
 * Revoke all active refresh tokens for a user.
 * Called on password change to force logout from all sessions.
 */
export async function revokeAllRefreshTokens(userId: string): Promise<void> {
  await db.refreshToken.updateMany({
    where: { user_id: userId, revoked_at: null },
    data:  { revoked_at: new Date() },
  });
}

/**
 * Persist a newly issued refresh token to DB.
 */
export async function persistRefreshToken(
  userId: string,
  rawToken: string,
): Promise<string> {
  const tokenHash = hashToken(rawToken);
  await db.refreshToken.create({
    data: {
      user_id:    userId,
      token_hash: tokenHash,
      expires_at: refreshTokenExpiresAt(),
    },
  });
  return tokenHash;
}
