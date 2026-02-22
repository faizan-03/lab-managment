/**
 * lib/validations/profile.ts
 *
 * Zod schemas for profile completion and updates.
 */

import { z } from "zod";

export const completeProfileSchema = z.object({
  whatsapp_number: z
    .string()
    .trim()
    .regex(
      /^\+?[1-9]\d{9,14}$/,
      "Invalid WhatsApp number. Use international format e.g. +923001234567",
    ),
});

export type CompleteProfileInput = z.infer<typeof completeProfileSchema>;

export const updateProfileSchema = z
  .object({
    name:            z.string().trim().min(1).max(200).optional(),
    whatsapp_number: z
      .string()
      .trim()
      .regex(/^\+?[1-9]\d{9,14}$/, "Invalid WhatsApp number")
      .optional(),
  })
  .refine((d) => d.name !== undefined || d.whatsapp_number !== undefined, {
    message: "At least one field must be provided",
  });

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
