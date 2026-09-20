/**
 * POST /api/auth/forgot-password/verify-otp
 *
 * Step 2 of the forgot-password flow.
 * Validates the 6-digit OTP without consuming it, so the reset step can
 * consume it as the final authorization check.
 */

import { NextResponse }   from "next/server";
import { z }              from "zod";
import { checkOtpCode }   from "@/lib/auth/otp";

const bodySchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  code:  z.string().trim().length(6).regex(/^\d{6}$/),
});

export async function POST(request: Request): Promise<Response> {
  let email: string, code: string;
  try {
    const body = await request.json() as unknown;
    ({ email, code } = bodySchema.parse(body));
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  let result: Awaited<ReturnType<typeof checkOtpCode>>;
  try {
    result = await checkOtpCode(email, code);
  } catch (dbErr) {
    console.error("[forgot-password/verify-otp] DB error:", dbErr);
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 503 },
    );
  }

  if (!result.success) {
    const messages: Record<typeof result.reason, string> = {
      not_found:         "No active reset code found. Please request a new one.",
      expired:           "Reset code has expired. Please request a new one.",
      too_many_attempts: "Too many failed attempts. Please request a new code.",
      invalid:           "Incorrect code. Please try again.",
    };
    return NextResponse.json({ error: messages[result.reason] }, { status: 400 });
  }

  return NextResponse.json({ success: true });
}
