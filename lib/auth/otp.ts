

import { randomInt } from "crypto";
import { db } from "@/lib/db/prisma";

// ── Constants ─────────────────────────────────────────────────────────────────

const OTP_LENGTH_BOUND   = 1_000_000; // 000000–999999
const OTP_EXPIRY_MS      = 10 * 60 * 1_000; // 10 minutes
const MAX_OTP_ATTEMPTS   = 3;

export function generateOtpCode(): string {
  return String(randomInt(0, OTP_LENGTH_BOUND)).padStart(6, "0");
}

// ── DB operations ─────────────────────────────────────────────────────────────

export async function createOtpRecord(email: string): Promise<string> {
  const code      = generateOtpCode();
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MS);

  // Delete all previous OTPs for this email
  await db.otpCode.deleteMany({ where: { email } });

  await db.otpCode.create({
    data:   { email, code_hash: code, expires_at: expiresAt },
    select: { id: true },
  });

  return code;
}

// ── Verification ──────────────────────────────────────────────────────────────

export type VerifyOtpResult =
  | { success: true }
  | {
      success: false;
      reason: "not_found" | "expired" | "too_many_attempts" | "invalid";
    };

export async function verifyOtpCode(
  email: string,
  code: string,
): Promise<VerifyOtpResult> {
  return db.$transaction(async (tx) => {
    const record = await tx.otpCode.findFirst({
      where:   { email },
      orderBy: { created_at: "desc" },
      select:  { id: true, code_hash: true, attempts: true, expires_at: true },
    });

    if (!record) return { success: false, reason: "not_found" };

    if (record.expires_at < new Date()) {
      await tx.otpCode.delete({ where: { id: record.id } });
      return { success: false, reason: "expired" };
    }

    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      await tx.otpCode.delete({ where: { id: record.id } });
      return { success: false, reason: "too_many_attempts" };
    }

    const isMatch     = record.code_hash === code;
    const newAttempts = record.attempts + 1;

    if (!isMatch) {
      // Atomic conditional increment — only succeeds if no concurrent write changed attempts
      const updated = await tx.otpCode.updateMany({
        where: { id: record.id, attempts: record.attempts },
        data:  { attempts: newAttempts },
      });
      // If 0 rows updated, a concurrent request already mutated this record
      if (updated.count === 0) return { success: false, reason: "invalid" };

      if (newAttempts >= MAX_OTP_ATTEMPTS) {
        await tx.otpCode.delete({ where: { id: record.id } });
      }
      return { success: false, reason: "invalid" };
    }

    // ✓ Correct code — consume (delete) the record atomically
    await tx.otpCode.deleteMany({ where: { id: record.id } });
    return { success: true };
  });
}

/**
 * Checks if an OTP code is valid without consuming it.
 * Increments attempt counter on failure; deletes on max attempts.
 * On success: does NOT delete the record (use verifyOtpCode to consume it).
 */
export async function checkOtpCode(
  email: string,
  code: string,
): Promise<VerifyOtpResult> {
  return db.$transaction(async (tx) => {
    const record = await tx.otpCode.findFirst({
      where:   { email },
      orderBy: { created_at: "desc" },
      select:  { id: true, code_hash: true, attempts: true, expires_at: true },
    });

    if (!record) return { success: false, reason: "not_found" };

    if (record.expires_at < new Date()) {
      await tx.otpCode.delete({ where: { id: record.id } });
      return { success: false, reason: "expired" };
    }

    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      await tx.otpCode.delete({ where: { id: record.id } });
      return { success: false, reason: "too_many_attempts" };
    }

    const isMatch     = record.code_hash === code;
    const newAttempts = record.attempts + 1;

    if (!isMatch) {
      // Atomic conditional increment — only succeeds if no concurrent write changed attempts
      const updated = await tx.otpCode.updateMany({
        where: { id: record.id, attempts: record.attempts },
        data:  { attempts: newAttempts },
      });
      if (updated.count === 0) return { success: false, reason: "invalid" };

      if (newAttempts >= MAX_OTP_ATTEMPTS) {
        await tx.otpCode.delete({ where: { id: record.id } });
      }
      return { success: false, reason: "invalid" };
    }

    // ✓ Correct — leave record intact so reset step can consume it
    return { success: true };
  });
}
