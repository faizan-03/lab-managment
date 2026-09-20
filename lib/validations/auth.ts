/**
 * lib/validations/auth.ts
 *
 * Zod schemas for all authentication-related inputs.
 * All schemas are validated server-side — never trust client-sent data.
 */

import { z } from "zod";

// ── Login ─────────────────────────────────────────────────────────────────────

export const loginSchema = z.object({
  // Lower-cased, not just trimmed: e-mail addresses are case-insensitive in
  // practice, but the lookup is `where: { email }` against a case-sensitive
  // column. Without this, a browser autocapitalising the first letter produces
  // "Invalid email or password" for an entirely correct login.
  email:    z.string().trim().toLowerCase().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

export type LoginInput = z.infer<typeof loginSchema>;

// ── OTP verify ────────────────────────────────────────────────────────────────

export const otpVerifySchema = z.object({
  code: z
    .string()
    .trim()
    .length(6, "OTP must be exactly 6 digits")
    .regex(/^\d{6}$/, "OTP must contain only digits"),
});

export type OtpVerifyInput = z.infer<typeof otpVerifySchema>;

// ── Change password ───────────────────────────────────────────────────────────

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z
      .string()
      .min(8,   "Password must be at least 8 characters")
      .max(100, "Password must be at most 100 characters"),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Passwords do not match",
    path:    ["confirmPassword"],
  })
  .refine((d) => d.currentPassword !== d.newPassword, {
    message: "New password must differ from the current password",
    path:    ["newPassword"],
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

// ── Complete profile ──────────────────────────────────────────────────────────

export const completeProfileSchema = z.object({
  whatsappNumber: z
    .string()
    .trim()
    .regex(
      /^\+?[1-9]\d{9,14}$/,
      "Invalid WhatsApp number. Use international format e.g. +923001234567",
    ),
});

export type CompleteProfileInput = z.infer<typeof completeProfileSchema>;

// ── Shared helper ─────────────────────────────────────────────────────────────

/**
 * Parses a JSON request body against a Zod schema.
 * Returns `{ data, error: null }` on success or `{ data: null, error }` on failure.
 * Never throws.
 */
export async function parseBody<T>(
  request: Request,
  schema: z.ZodSchema<T>,
): Promise<{ data: T; error: null } | { data: null; error: string }> {
  let raw: unknown;

  try {
    raw = await request.json();
  } catch {
    return { data: null, error: "Request body must be valid JSON" };
  }

  const result = schema.safeParse(raw);
  if (!result.success) {
    const message = result.error.issues
      .map((issue) =>issue.path.length > 0 
          ? `${issue.path.join(".")}: ${issue.message}` 
        : issue.message
     )
      .join("; ");
    return { data: null, error: message };
  }

  return { data: result.data, error: null };
}
