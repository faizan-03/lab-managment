/**
 * POST /api/auth/forgot-password/reset
 *
 * Step 3 of the forgot-password flow.
 * Consumes the OTP as the final authorization proof, then updates the
 * user's password. Requires the same email + code from step 2.
 */

import { NextResponse }     from "next/server";
import { z }                from "zod";
import { db }               from "@/lib/db/prisma";
import { verifyOtpCode }    from "@/lib/auth/otp";
import { hashPassword }     from "@/lib/auth/password";
import { writeAuditLog, getIpAddress } from "@/lib/db/audit";

const bodySchema = z.object({
  email:           z.string().trim().toLowerCase().email(),
  code:            z.string().trim().length(6).regex(/^\d{6}$/),
  newPassword:     z.string().min(8, "Password must be at least 8 characters").max(100),
  confirmPassword: z.string(),
}).refine((d) => d.newPassword === d.confirmPassword, {
  message: "Passwords do not match",
  path:    ["confirmPassword"],
});

export async function POST(request: Request): Promise<Response> {
  const ip = getIpAddress(request);

  let email: string, code: string, newPassword: string;
  try {
    const body = await request.json() as unknown;
    ({ email, code, newPassword } = bodySchema.parse(body));
  } catch (err) {
    const msg =
      err instanceof z.ZodError
        ? err.issues[0]?.message ?? "Invalid request"
        : "Invalid request";
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  let user: { id: string } | null;
  let result: Awaited<ReturnType<typeof verifyOtpCode>>;
  try {
    // ── Find user ─────────────────────────────────────────────────────────────
    user = await db.user.findUnique({
      where:  { email },
      select: { id: true },
    });
    if (!user) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    // ── Consume OTP (this deletes it on success) ──────────────────────────────
    result = await verifyOtpCode(email, code);
    if (!result.success) {
      const messages: Record<typeof result.reason, string> = {
        not_found:         "Reset code not found or already used.",
        expired:           "Reset code has expired. Please start over.",
        too_many_attempts: "Too many failed attempts. Please start over.",
        invalid:           "Incorrect code.",
      };
      return NextResponse.json({ error: messages[result.reason] }, { status: 400 });
    }

    // ── Hash and update password ──────────────────────────────────────────────
    const hashed = await hashPassword(newPassword);
    await db.user.update({
      where: { id: user.id },
      data:  { password_hash: hashed, must_change_password: false },
    });
  } catch (dbErr) {
    console.error("[forgot-password/reset] DB error:", dbErr);
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 503 },
    );
  }

  // ── Audit log (best-effort — never block a successful reset) ─────────────────
  try {
    await writeAuditLog({
      actorId:   user.id,
      action:    "PASSWORD_CHANGED",
      metadata:  { method: "forgot_password" },
      ipAddress: ip,
    });
  } catch (auditErr) {
    console.error("[forgot-password/reset] Audit log failed:", auditErr);
  }

  return NextResponse.json({ success: true });
}
