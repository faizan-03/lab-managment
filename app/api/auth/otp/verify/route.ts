/**
 * POST /api/auth/otp/verify
 *
 * Verifies the submitted 6-digit OTP code against the DB record.
 *
 * On success:
 *   - Sets user.is_verified = true in DB
 *   - Issues a new access token with isVerified: true
 *   - Writes OTP_VERIFIED audit log
 *
 * On failure:
 *   - Increments attempt counter (max 3; then permanently invalidates OTP)
 *   - Writes OTP_FAILED audit log
 *   - Returns a descriptive but safe error message
 */

import { NextResponse }      from "next/server";
import { db }                from "@/lib/db/prisma";
import { writeAuditLog, getIpAddress } from "@/lib/db/audit";
import { getSession }        from "@/lib/auth/session";
import { verifyOtpCode }     from "@/lib/auth/otp";
import { signAccessToken }   from "@/lib/auth/jwt";
import { setAccessTokenCookie } from "@/lib/auth/cookies";
import { otpVerifySchema, parseBody } from "@/lib/validations/auth";
import { sendWelcomeEmail }  from "@/lib/email/brevo";

export async function POST(request: Request): Promise<Response> {
  const ip = getIpAddress(request);

  // ── 1. Require authenticated session ────────────────────────────────────────
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  // ── 2. Already verified — idempotent ────────────────────────────────────────
  if (session.isVerified) {
    return NextResponse.json({ success: true, alreadyVerified: true });
  }

  // ── 3. Validate body ────────────────────────────────────────────────────────
  const { data, error: validationError } = await parseBody(request, otpVerifySchema);
  if (!data) {
    return NextResponse.json({ error: validationError }, { status: 400 });
  }

  // ── 4. Verify OTP ───────────────────────────────────────────────────────────
  const result = await verifyOtpCode(session.email, data.code);

  if (!result.success) {
    // Audit — track failed attempts for security monitoring
    await writeAuditLog({
      actorId:    session.userId,
      action:     "OTP_FAILED",
      metadata:   { email: session.email, reason: result.reason },
      ipAddress:  ip,
    });

    const messages: Record<typeof result.reason, string> = {
      not_found:        "No active OTP found. Please request a new code.",
      expired:          "OTP has expired. Please request a new code.",
      too_many_attempts:"OTP has been invalidated after too many attempts. Request a new code.",
      invalid:          "Invalid OTP code. Please try again.",
    };

    return NextResponse.json(
      { error: messages[result.reason] },
      { status: 400 },
    );
  }

  // ── 5. Mark user as verified in DB ─────────────────────────────────────────
  const updatedUser = await db.user.update({
    where:  { id: session.userId },
    data:   { is_verified: true },
    select: { id: true, name: true },
  });

  // ── 5a. Send welcome email (non-blocking — never fail the request on email error) ──
  void sendWelcomeEmail({ to: session.email, name: updatedUser.name }).catch((err: unknown) => {
    console.error("[otp/verify] Welcome email failed:", err);
  });

  // ── 6. Issue new access token reflecting the updated is_verified flag ───────
  const newAccessToken = await signAccessToken({
    userId:             session.userId,
    role:               session.role,
    email:              session.email,
    sectionId:          session.sectionId,
    mustChangePassword: session.mustChangePassword,
    isVerified:         true, // updated
  });

  await setAccessTokenCookie(newAccessToken);

  // ── 7. Audit log ────────────────────────────────────────────────────────────
  await writeAuditLog({
    actorId:   session.userId,
    action:    "OTP_VERIFIED",
    metadata:  { email: session.email },
    ipAddress: ip,
  });

  return NextResponse.json({ 
    success: true,
    user: {
      role: session.role,
    }
  });
}
