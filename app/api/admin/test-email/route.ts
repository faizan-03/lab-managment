/**
 * POST /api/admin/test-email
 *
 * Sends a test OTP-style verification email to any address.
 * ADMIN only — for development/test purposes.
 * Does NOT create a DB record.
 */

import { NextResponse }    from "next/server";
import { requireSession }  from "@/lib/auth/session";
import { generateOtpCode } from "@/lib/auth/otp";
import { sendOtpEmail }    from "@/lib/email/brevo";

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireSession();
    if (session.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json() as { to?: string };
    const to   = body.to?.trim();
    if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      return NextResponse.json({ error: "Invalid email address" }, { status: 400 });
    }

    const otp = generateOtpCode();
    await sendOtpEmail({ to, otp });

    return NextResponse.json({ ok: true, to, message: `Test email sent to ${to}` });
  } catch (error) {
    if (error instanceof Error && error.name === "UnauthenticatedError") {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    console.error("[admin/test-email]", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to send email" },
      { status: 502 },
    );
  }
}
