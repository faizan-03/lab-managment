/**
 * lib/auth/hash.ts
 *
 * Node.js-only crypto utilities.
 * Do NOT import this file from middleware.ts or any Edge Runtime code.
 */

import { createHash } from "crypto";

/**
 * SHA-256 hex digest of any string value.
 * Use to hash refresh tokens and OTP codes before persisting to DB.
 * The plaintext is never stored.
 */
export function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}
