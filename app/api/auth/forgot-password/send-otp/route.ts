/**
 * POST /api/auth/forgot-password/send-otp
 *
 * Step 1 of the forgot-password flow.
 * Accepts an email, checks if a user exists, creates an OTP, and sends a
 * password-reset email.
 *
 * Security:
 *   - Returns the same success response whether the email exists or not
 *     (prevents user enumeration).
 *   - Rate-limited by the shared OTP limiter (3 requests / 15 min per IP).
 */

import { NextResponse }              from "next/server";
import { z }                         from "zod";
import { db }                        from "@/lib/db/prisma";
import { otpRatelimit }              from "@/lib/ratelimit/index";
import { getIpAddress }              from "@/lib/db/audit";
import { createOtpRecord }           from "@/lib/auth/otp";
import { sendPasswordResetOtpEmail } from "@/lib/email/brevo";

const bodySchema = z.object({
  email: z.string().trim().toLowerCase().email("Invalid email address"),
});

export async function POST(request: Request): Promise<Response> {
  const ip = getIpAddress(request);

  // ── Rate limit ──────────────────────────────────────────────────────────────
  if (!ip) {
    return NextResponse.json(
      { error: "Unable to determine request origin." },
      { status: 400 },
    );
  }
  const { success: withinLimit } = await otpRatelimit.limit(ip);
  if (!withinLimit) {
    return NextResponse.json(
      { error: "Too many requests. Please wait before trying again." },
      { status: 429 },
    );
  }

  // ── Validate body ───────────────────────────────────────────────────────────
  let email: string;
  try {
    const body = await request.json() as unknown;
    email = bodySchema.parse(body).email;
  } catch {
    return NextResponse.json({ error: "Invalid email address" }, { status: 400 });
  }

  // ── Find user + create OTP (silently succeed if not found — anti-enumeration) ─
  let user: { id: string; email: string } | null;
  let plainOtp: string;
  try {
    user = await db.user.findUnique({
      where:  { email },
      select: { id: true, email: true },
    });

    if (!user) {
      // Return success to prevent email enumeration
      return NextResponse.json({ success: true });
    }

    plainOtp = await createOtpRecord(user.email);
  } catch (dbErr) {
    console.error("[forgot-password/send-otp] DB error:", dbErr);
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 503 },
    );
  }

  // ── Send email (OTP already persisted; clean it up on send failure) ─────────
  try {
    await sendPasswordResetOtpEmail({ to: user.email, otp: plainOtp });
  } catch (emailErr) {
    console.error("[forgot-password/send-otp] Email delivery failed:", emailErr);
    // Clean up the OTP record so it doesn't sit as an orphan
    await db.otpCode.deleteMany({ where: { email: user.email } }).catch((delErr: unknown) =>
      console.error("[forgot-password/send-otp] OTP cleanup failed:", delErr),
    );
    return NextResponse.json(
      { error: "Failed to send reset email. Please try again." },
      { status: 502 },
    );
  }

  return NextResponse.json({ success: true });
}
