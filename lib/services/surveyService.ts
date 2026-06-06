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
  await assertWrapUpOpen();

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

export type SurveyQuestionSummary =
  | { id: string; label: string; type: "rating"; count: number; average: number; distribution: Record<1 | 2 | 3 | 4 | 5, number> }
  | { id: string; label: string; type: "choice"; counts: Record<string, number> }
  | { id: string; label: string; type: "text"; responses: string[] };

export interface SurveyAggregate {
  total: number;
  questions: SurveyQuestionSummary[];
}

export async function aggregateSurveyForAdmin(): Promise<SurveyAggregate> {
  const rows = await db.surveyResponse.findMany({ select: { answers: true } });
  const all = rows.map((r) => r.answers as SurveyAnswers);

  const questions: SurveyQuestionSummary[] = SURVEY_QUESTIONS.map((q) => {
    if (q.type === "rating") {
      const distribution: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
      let sum = 0;
      let count = 0;
      for (const a of all) {
        const v = a[q.id];
        if (typeof v === "number" && v >= 1 && v <= 5) {
          distribution[v as 1 | 2 | 3 | 4 | 5] += 1;
          sum += v;
          count += 1;
        }
      }
      return { id: q.id, label: q.label, type: "rating", count, average: count ? Math.round((sum / count) * 10) / 10 : 0, distribution };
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

  return { total: rows.length, questions };
}
