/**
 * lib/validations/quiz.ts
 *
 * Zod schema for the quiz submit endpoint. `answers` maps questionId → chosen
 * optionId; both grading and the answer key live server-side in lib/quiz.
 */

import { z } from "zod";

export const quizSubmitSchema = z.object({
  answers: z.record(z.string(), z.string()),
  reason: z.enum(["manual", "timeup", "violation"]).default("manual"),
});
export type QuizSubmitInput = z.infer<typeof quizSubmitSchema>;
