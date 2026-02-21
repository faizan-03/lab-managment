/**
 * lib/auth/password.ts
 *
 * bcryptjs-based password hashing and comparison.
 *
 * Uses bcryptjs (pure JS implementation) rather than the native `bcrypt`
 * package to avoid native binary compilation on Vercel and ensure consistent
 * behaviour across all platforms. The API and security properties are identical.
 *
 * Cost factor 12 is the mandated setting — do NOT lower it.
 * This file is server-only (Node.js runtime). Never import in Edge middleware.
 */

import bcrypt from "bcryptjs";

const COST_FACTOR = 12;

/**
 * Hashes a plaintext password with bcrypt at cost factor 12.
 * Always await this — bcrypt is intentionally slow.
 */
export async function hashPassword(plaintext: string): Promise<string> {
  return bcrypt.hash(plaintext, COST_FACTOR);
}

/**
 * Compares a plaintext password against a bcrypt hash.
 * Returns `true` if they match, `false` otherwise.
 * Safe against timing attacks (constant-time comparison).
 */
export async function verifyPassword(
  plaintext: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(plaintext, hash);
}
