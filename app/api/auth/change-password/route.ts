/**
 * POST /api/auth/change-password
 *
 * Allows an authenticated user to change their password.
 * On success: invalidates all refresh tokens (full session wipe) and
 * issues a fresh token pair so the user stays logged in on this device.
 * Clears must_change_password flag.
 */

import { NextResponse }     from "next/server";
import { requireSession }   from "@/lib/auth/session";
import { getIpAddress }     from "@/lib/db/audit";
import { db }               from "@/lib/db/prisma";
import { verifyPassword, hashPassword } from "@/lib/auth/password";
import { signAccessToken, signRefreshToken, refreshTokenExpiresAt } from "@/lib/auth/jwt";
import { hashToken } from "@/lib/auth/hash";
import { setAuthCookies }   from "@/lib/auth/cookies";
import { writeAuditLog }    from "@/lib/db/audit";
import { parseBody }        from "@/lib/validations/auth";
import { changePasswordSchema } from "@/lib/validations/auth";

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireSession();
    const ip      = getIpAddress(request);

    const { data, error: validationError } = await parseBody(request, changePasswordSchema);
    if (!data) {
      return NextResponse.json({ error: validationError }, { status: 400 });
    }

    // Fetch user with password hash
    const user = await db.user.findUnique({
      where:  { id: session.userId },
      select: { id: true, email: true, role: true, section_id: true, password_hash: true, must_change_password: true, is_verified: true },
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // Guard: user must have a local password hash (not an OAuth-only account)
    if (!user.password_hash) {
      return NextResponse.json(
        { error: "No local password is set for this account. Use your SSO provider or request a password reset." },
        { status: 400 },
      );
    }

    // Verify current password
    const valid = await verifyPassword(data.currentPassword, user.password_hash);
    if (!valid) {
      return NextResponse.json({ error: "Current password is incorrect" }, { status: 400 });
    }

    const newHash  = await hashPassword(data.newPassword);
    const now      = new Date();

    // Revoke ALL existing refresh tokens for this user (full session wipe)
    await db.$transaction([
      db.user.update({
        where: { id: user.id },
        data:  { password_hash: newHash, must_change_password: false },
        select: { id: true },
      }),
      db.refreshToken.updateMany({
        where: { user_id: user.id, revoked_at: null },
        data:  { revoked_at: now },
      }),
    ]);

    // Issue a fresh token pair so the user stays logged in
    const accessToken = await signAccessToken({
      userId:             user.id,
      role:               user.role,
      email:              user.email,
      sectionId:          user.section_id,
      mustChangePassword: false,
      isVerified:         user.is_verified,
    });
    const refreshToken = await signRefreshToken({ userId: user.id });
    const tokenHash    = hashToken(refreshToken);

    await db.refreshToken.create({
      data: {
        user_id:    user.id,
        token_hash: tokenHash,
        expires_at: refreshTokenExpiresAt(),
      },
    });

    await setAuthCookies({ accessToken, refreshToken });

    void writeAuditLog({
      actorId:   user.id,
      action:    "PASSWORD_CHANGED",
      ipAddress: ip,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "UnauthenticatedError") {
        return NextResponse.json({ error: error.message }, { status: 401 });
      }
    }
    console.error("[change-password]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
