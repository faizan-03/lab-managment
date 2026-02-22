/**
 * POST /api/auth/otp/send
 *
 * Generates a 6-digit OTP and sends it to the authenticated user's email.
 * The email is derived from the roll number: rollnumber@uog.edu.pk
 *
 * Security layers:
 *   - Upstash Redis rate limit: 3 requests per 15 minutes per IP
 *   - Requires authenticated session (access token cookie)
 *   - Rejects if user is already verified
 *   - Previous unused OTPs for this email are invalidated on creation
 */

import { NextResponse }   from "next/server";
import { getIpAddress }   from "@/lib/db/audit";
import { otpRatelimit }   from "@/lib/ratelimit/index";
import { getSession }     from "@/lib/auth/session";
import { createOtpRecord } from "@/lib/auth/otp";
import { sendOtpEmail }   from "@/lib/email/brevo";

export async function POST(request: Request): Promise<Response> {
  const ip = getIpAddress(request);

  // ── 1. Require authentication (before rate limit to prevent unauthenticated DoS) ──
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  // ── 2. Rate limit (keyed per user ID, not IP, to prevent shared-IP false positives) ─
  const { success: withinLimit } = await otpRatelimit.limit(session.userId);
  if (!withinLimit) {
    return NextResponse.json(
      { error: "Too many OTP requests. Try again in 15 minutes." },
      { status: 429 },
    );
  }

  // ── 3. Reject if already verified ──────────────────────────────────────────
  if (session.isVerified) {
    return NextResponse.json(
      { error: "Email is already verified" },
      { status: 409 },
    );
  }

  // ── 4. Create OTP record + send email ───────────────────────────────────────
  // email is derived from the session — it equals rollnumber@uog.edu.pk
  const plainOtp = await createOtpRecord(session.email);

  try {
    await sendOtpEmail({ to: session.email, otp: plainOtp });
  } catch (emailError) {
    // Log but return a generic error — don't expose Brevo internals
    console.error("[otp/send] Email delivery failed:", emailError);
    return NextResponse.json(
      { error: "Failed to send verification email. Please try again." },
      { status: 502 },
    );
  }

  return NextResponse.json({ success: true });
}
