/**
 * lib/validations/wrapup.ts
 *
 * Zod schemas for the wrap-up module. Use with parseBody() from
 * lib/validations/auth.ts. The survey schema is derived from the question set
 * in lib/survey/questions.ts so the form, validation, and aggregation stay in sync.
 */

import { z } from "zod";
import { buildSurveyAnswerSchema } from "@/lib/survey/questions";

export const feedbackSchema = z.object({
  rating: z.number().int().min(1, "Rating is required").max(5),
  comment: z.string().trim().min(1, "Comment cannot be empty").max(2000),
  is_anonymous: z.boolean(),
});
export type FeedbackInput = z.infer<typeof feedbackSchema>;

export const farewellSchema = z.object({
  kind: z.enum(["YEARBOOK", "KUDOS"]),
  message: z.string().trim().min(1, "Message cannot be empty").max(2000),
});
export type FarewellInput = z.infer<typeof farewellSchema>;

export const surveySchema = z.object({
  answers: buildSurveyAnswerSchema(),
});
export type SurveyInput = z.infer<typeof surveySchema>;
