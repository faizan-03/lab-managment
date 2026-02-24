/**
 * POST /api/auth/login
 *
 * Authenticates a user with email + password, issues a JWT access + refresh
 * token pair, and sets both as httpOnly cookies.
 *
 * Security layers:
 *   - Upstash Redis sliding-window rate limit (10 req / 15 min per IP)
 *   - Zod validation on request body
 *   - bcrypt password comparison (constant-time)
 *   - Explicit Prisma select (never returns password_hash)
 *   - Audit log on every successful login
 */

import { NextResponse }        from "next/server";
import { db }                  from "@/lib/db/prisma";
import { writeAuditLog, getIpAddress } from "@/lib/db/audit";
import { loginRatelimit }      from "@/lib/ratelimit/index";
import { verifyPassword }      from "@/lib/auth/password";
import { signAccessToken, signRefreshToken, refreshTokenExpiresAt } from "@/lib/auth/jwt";
import { hashToken } from "@/lib/auth/hash";
import { setAuthCookies }      from "@/lib/auth/cookies";
import { loginSchema, parseBody } from "@/lib/validations/auth";

export async function POST(request: Request): Promise<Response> {
  const ip = getIpAddress(request);

  // ── 1. Rate limit ───────────────────────────────────────────────────────────
  const { success: withinLimit } = await loginRatelimit.limit(ip);
  if (!withinLimit) {
    return NextResponse.json(
      { error: "Too many login attempts. Try again in 15 minutes." },
      { status: 429 },
    );
  }

  // ── 2. Parse + validate body ────────────────────────────────────────────────
  const { data, error: validationError } = await parseBody(request, loginSchema);
  if (!data) {
    return NextResponse.json({ error: validationError }, { status: 400 });
  }

  // ── 3. Find user — explicit select, never expose password_hash in response ──
  const user = await db.user.findFirst({
    where: { email: data.email },
    select: {
      id:                   true,
      name:                 true,
      email:                true,
      role:                 true,
      password_hash:        true, // needed for verification only
      must_change_password: true,
      is_verified:          true,
      is_active:            true,
      section_id:           true,
    },
  });

  // ── 4. Verify credentials — vague error to avoid user enumeration ───────────
  if (!user || !user.is_active) {
    return NextResponse.json(
      { error: "Invalid email or password" },
      { status: 401 },
    );
  }

  if (!user.password_hash) {
    return NextResponse.json(
      { error: "Invalid email or password" },
      { status: 401 },
    );
  }

  const passwordValid = await verifyPassword(data.password, user.password_hash);
  if (!passwordValid) {
    return NextResponse.json(
      { error: "Invalid email or password" },
      { status: 401 },
    );
  }

  // ── 5. Issue token pair ─────────────────────────────────────────────────────
  const accessToken = await signAccessToken({
    userId:             user.id,
    role:               user.role,
    email:              user.email,
    sectionId:          user.section_id,
    mustChangePassword: user.must_change_password,
    isVerified:         user.is_verified,
  });

  const rawRefreshToken = await signRefreshToken({ userId: user.id });

  // ── 6. Persist hashed refresh token in DB ──────────────────────────────────
  await db.refreshToken.create({
    data: {
      user_id:    user.id,
      token_hash: hashToken(rawRefreshToken),
      expires_at: refreshTokenExpiresAt(),
    },
    select: { id: true },
  });

  // ── 7. Set httpOnly cookies ─────────────────────────────────────────────────
  await setAuthCookies({ accessToken, refreshToken: rawRefreshToken });

  // ── 8. Update last_login_at ─────────────────────────────────────────────────
  await db.user.update({
    where:  { id: user.id },
    data:   { last_login_at: new Date() },
    select: { id: true },
  });

  // ── 9. Audit log ────────────────────────────────────────────────────────────
  await writeAuditLog({
    actorId:   user.id,
    action:    "USER_LOGIN",
    ipAddress: ip,
  });

  // ── 10. Return safe user object (no password_hash, no token_hash) ───────────
  return NextResponse.json({
    user: {
      id:                 user.id,
      name:               user.name,
      email:              user.email,
      role:               user.role,
      mustChangePassword: user.must_change_password,
      isVerified:         user.is_verified,
      sectionId:          user.section_id,
    },
  });
}
