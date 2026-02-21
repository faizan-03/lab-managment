/**
 * lib/auth/otp.ts
 *
 * OTP generation, hashing, persistence, and verification.
 *
 * Rules (from spec):
 *   - 6-digit numeric code, cryptographically secure random
 *   - Valid for 10 minutes from creation
 *   - Maximum 3 verification attempts; then permanently invalidated
 *   - Only the SHA-256 hash is stored in the DB — plaintext is ephemeral
 *   - Creating a new OTP invalidates all previous unused OTPs for that email
 */

import { createHash, randomInt } from "crypto";
import { db } from "@/lib/db/prisma";

// ── Constants ─────────────────────────────────────────────────────────────────

const OTP_LENGTH_BOUND   = 1_000_000; // 000000–999999
const OTP_EXPIRY_MS      = 10 * 60 * 1_000; // 10 minutes
const MAX_OTP_ATTEMPTS   = 3;

// ── Low-level helpers ─────────────────────────────────────────────────────────

/** Returns a cryptographically secure 6-digit string (zero-padded). */
export function generateOtpCode(): string {
  return String(randomInt(0, OTP_LENGTH_BOUND)).padStart(6, "0");
}

/** SHA-256 hex hash of an OTP code. Used for DB storage and comparison. */
export function hashOtpCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

// ── DB operations ─────────────────────────────────────────────────────────────

/**
 * Creates a new OTP record for `email`:
 *   1. Marks all existing unused OTPs for that email as used (invalidates them).
 *   2. Inserts a new OTP record with a hashed code and 10-min expiry.
 *
 * Returns the **plaintext** 6-digit code to be sent via email.
 * The plaintext is NOT stored anywhere — only the hash is.
 */
export async function createOtpRecord(email: string): Promise<string> {
  const code      = generateOtpCode();
  const codeHash  = hashOtpCode(code);
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MS);

  // Invalidate all previous unused OTPs for this email
  await db.otpCode.updateMany({
    where: { email, used: false },
    data:  { used: true },
  });

  await db.otpCode.create({
    data:   { email, code_hash: codeHash, expires_at: expiresAt },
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

/**
 * Verifies a submitted OTP code against the latest record for `email`.
 *
 * Side effects:
 *   - Increments the attempt counter on failure
 *   - Permanently invalidates the record when attempts reach MAX_OTP_ATTEMPTS
 *   - Marks the record as used on success
 */
export async function verifyOtpCode(
  email: string,
  code: string,
): Promise<VerifyOtpResult> {
  // Find the most recent unused OTP for this email
  const record = await db.otpCode.findFirst({
    where:   { email, used: false },
    orderBy: { created_at: "desc" },
    select:  { id: true, code_hash: true, attempts: true, expires_at: true },
  });

  if (!record) {
    return { success: false, reason: "not_found" };
  }

  // Expire check — invalidate and bail
  if (record.expires_at < new Date()) {
    await db.otpCode.update({
      where:  { id: record.id },
      data:   { used: true },
      select: { id: true },
    });
    return { success: false, reason: "expired" };
  }

  // Attempt limit check (before incrementing so the 3rd attempt is allowed)
  if (record.attempts >= MAX_OTP_ATTEMPTS) {
    await db.otpCode.update({
      where:  { id: record.id },
      data:   { used: true },
      select: { id: true },
    });
    return { success: false, reason: "too_many_attempts" };
  }

  // Compare hashes
  const inputHash = hashOtpCode(code);
  const isMatch   = inputHash === record.code_hash;
  const newAttempts = record.attempts + 1;

  if (!isMatch) {
    await db.otpCode.update({
      where:  { id: record.id },
      data: {
        attempts: newAttempts,
        // Permanently invalidate after the last allowed attempt
        ...(newAttempts >= MAX_OTP_ATTEMPTS && { used: true }),
      },
      select: { id: true },
    });
    return { success: false, reason: "invalid" };
  }

  // ✓ Correct code — mark as used
  await db.otpCode.update({
    where:  { id: record.id },
    data:   { used: true },
    select: { id: true },
  });

  return { success: true };
}
