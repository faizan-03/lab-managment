/**
 * lib/services/surveyService.ts
 *
 * One locked exit-survey response per user. ADMIN-ONLY aggregation.
 */

import { Prisma } from "@prisma/client";
import { db } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/db/audit";
import { AlreadySubmittedError, assertWrapUpOpen } from "@/lib/services/wrapUpService";
import { SURVEY_QUESTIONS, type SurveyAnswers } from "@/lib/survey/questions";

export async function getOwnSurvey(authorId: string): Promise<SurveyAnswers | null> {
  const row = await db.surveyResponse.findUnique({
    where: { author_id: authorId },
    select: { answers: true },
  });
  return row ? (row.answers as SurveyAnswers) : null;
}

export interface SubmitSurveyParams {
  authorId: string;
  // Validated upstream by surveySchema; stored verbatim as JSON.
  answers: Record<string, unknown>;
  ipAddress: string;
}

export async function submitSurvey(params: SubmitSurveyParams): Promise<void> {
  await assertWrapUpOpen(params.authorId);

  const existing = await db.surveyResponse.findUnique({
    where: { author_id: params.authorId },
    select: { id: true },
  });
  if (existing) throw new AlreadySubmittedError("Survey");

  const created = await db.surveyResponse.create({
    data: { author_id: params.authorId, answers: params.answers as Prisma.InputJsonValue },
    select: { id: true },
  });

  await writeAuditLog({
    actorId: params.authorId,
    action: "SURVEY_SUBMITTED",
    entityType: "survey_response",
    entityId: created.id,
    ipAddress: params.ipAddress,
  });
}

// ── Admin aggregation ───────────────────────────────────────────────────────────

/** A 1–2★ rater on a rating question — surfaced to the admin in a tooltip. */
export interface LowRater {
  name: string;
  rollNumber: string | null;
  section: string | null;
  rating: number;
}

export type SurveyQuestionSummary =
  | { id: string; label: string; type: "rating"; count: number; average: number; distribution: Record<1 | 2 | 3 | 4 | 5, number>; lowRaters: LowRater[] }
  | { id: string; label: string; type: "choice"; counts: Record<string, number> }
  | { id: string; label: string; type: "text"; responses: string[] };

/** Per-student survey identity + their two free-text answers (admin-only). */
export interface SurveyRespondent {
  name: string;
  rollNumber: string | null;
  section: string | null;
  improve: string | null;
  enjoyed: string | null;
}

export interface SurveyAggregate {
  total: number;
  questions: SurveyQuestionSummary[];
  respondents: SurveyRespondent[];
}

export async function aggregateSurveyForAdmin(): Promise<SurveyAggregate> {
  const rows = await db.surveyResponse.findMany({
    select: {
      answers: true,
      author: { select: { name: true, roll_number: true, section: { select: { name: true } } } },
    },
    orderBy: { created_at: "desc" },
  });

  // Pair each answer-set with its author so rating drill-downs can name names.
  const entries = rows.map((r) => ({
    answers: r.answers as SurveyAnswers,
    name: r.author.name,
    rollNumber: r.author.roll_number,
    section: r.author.section?.name ?? null,
  }));
  const all = entries.map((e) => e.answers);

  const respondents: SurveyRespondent[] = entries.map((e) => ({
    name: e.name,
    rollNumber: e.rollNumber,
    section: e.section,
    improve: typeof e.answers["improve"] === "string" ? (e.answers["improve"] as string) : null,
    enjoyed: typeof e.answers["enjoyed"] === "string" ? (e.answers["enjoyed"] as string) : null,
  }));

  const questions: SurveyQuestionSummary[] = SURVEY_QUESTIONS.map((q) => {
    if (q.type === "rating") {
      const distribution: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
      const lowRaters: LowRater[] = [];
      let sum = 0;
      let count = 0;
      for (const e of entries) {
        const v = e.answers[q.id];
        if (typeof v === "number" && v >= 1 && v <= 5) {
          distribution[v as 1 | 2 | 3 | 4 | 5] += 1;
          sum += v;
          count += 1;
          if (v <= 2) lowRaters.push({ name: e.name, rollNumber: e.rollNumber, section: e.section, rating: v });
        }
      }
      return { id: q.id, label: q.label, type: "rating", count, average: count ? Math.round((sum / count) * 10) / 10 : 0, distribution, lowRaters };
    }

    if (q.type === "choice") {
      const counts: Record<string, number> = {};
      for (const opt of q.options) counts[opt] = 0;
      for (const a of all) {
        const v = a[q.id];
        if (typeof v === "string" && v in counts) counts[v] += 1;
      }
      return { id: q.id, label: q.label, type: "choice", counts };
    }

    // text
    const responses: string[] = [];
    for (const a of all) {
      const v = a[q.id];
      if (typeof v === "string" && v.trim().length > 0) responses.push(v.trim());
    }
    return { id: q.id, label: q.label, type: "text", responses };
  });

  return { total: rows.length, questions, respondents };
}
