/**
 * lib/survey/questions.ts
 *
 * Single source of truth for the exit survey: drives the student form, the Zod
 * validation, and the admin aggregation. Add/edit questions here only.
 */

import { z } from "zod";

export type SurveyQuestion =
  | { id: string; type: "rating"; label: string }
  | { id: string; type: "choice"; label: string; options: string[] }
  | { id: string; type: "text"; label: string };

export const SURVEY_QUESTIONS: SurveyQuestion[] = [
  { id: "overall", type: "rating", label: "Overall, how would you rate this lab course?" },
  { id: "instructor", type: "rating", label: "How helpful was the lab staff / instructor?" },
  {
    id: "difficulty",
    type: "choice",
    label: "How was the difficulty level?",
    options: ["Too easy", "Just right", "Too hard"],
  },
  {
    id: "pace",
    type: "choice",
    label: "How was the pace of the lab?",
    options: ["Too slow", "Just right", "Too fast"],
  },
  {
    id: "recommend",
    type: "choice",
    label: "Would you recommend this lab to a junior?",
    options: ["Yes", "Maybe", "No"],
  },
  { id: "improve", type: "text", label: "What is one thing we could improve?" },
  { id: "enjoyed", type: "text", label: "What did you enjoy the most?" },
];

/** Builds the Zod schema for the `answers` object from the question set. */
export function buildSurveyAnswerSchema() {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const q of SURVEY_QUESTIONS) {
    if (q.type === "rating") {
      shape[q.id] = z.number().int().min(1).max(5);
    } else if (q.type === "choice") {
      shape[q.id] = z.enum(q.options as [string, ...string[]]);
    } else {
      // Free text — optional, capped length.
      shape[q.id] = z.string().trim().max(2000).optional();
    }
  }
  return z.object(shape);
}

export type SurveyAnswers = Record<string, string | number | undefined>;
