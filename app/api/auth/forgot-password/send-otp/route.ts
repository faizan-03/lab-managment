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
  email: z.string().trim().email("Invalid email address"),
});

export async function POST(request: Request): Promise<Response> {
  const ip = getIpAddress(request);

  // ── Rate limit ──────────────────────────────────────────────────────────────
  const { success: withinLimit } = await otpRatelimit.limit(ip ?? "unknown");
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

  // ── Find user (silently succeed if not found — anti-enumeration) ────────────
  const user = await db.user.findUnique({
    where:  { email },
    select: { id: true, email: true },
  });

  if (!user) {
    // Return success to prevent email enumeration
    return NextResponse.json({ success: true });
  }

  // ── Create OTP + send email ─────────────────────────────────────────────────
  const plainOtp = await createOtpRecord(user.email);

  try {
    await sendPasswordResetOtpEmail({ to: user.email, otp: plainOtp });
  } catch (err) {
    console.error("[forgot-password/send-otp] Email failed:", err);
    return NextResponse.json(
      { error: "Failed to send reset email. Please try again." },
      { status: 502 },
    );
  }

  return NextResponse.json({ success: true });
}
