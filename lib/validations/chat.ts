/**
 * lib/validations/chat.ts
 *
 * Zod schemas for live chat endpoints. Use with parseBody() from
 * lib/validations/auth.ts.
 */

import { z } from "zod";

export const sendMessageSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Message cannot be empty")
    .max(2000, "Message must be at most 2000 characters"),
});

export type SendMessageInput = z.infer<typeof sendMessageSchema>;
