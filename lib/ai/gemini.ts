/**
 * lib/ai/gemini.ts
 *
 * Gemini 2.5 Flash integration for PDF task evaluation.
 *
 * Responsibilities:
 *   - Upload a PDF buffer to the Gemini File API
 *   - Call gemini-2.5-flash with the file URI + evaluation prompt
 *   - Safely parse and Zod-validate the JSON response
 *   - Enforce a 55-second AbortController timeout
 *
 * Error contract:
 *   All errors are thrown (not caught here). The caller (process-next route)
 *   is responsible for catching and marking the queue entry as FAILED.
 *
 * Server-only — never import from client code.
 */

import { GoogleGenerativeAI } from "@google/generative-ai";
import { GoogleAIFileManager } from "@google/generative-ai/server";
import { z }                   from "zod";
import { tmpdir }              from "os";
import { join }                from "path";
import { writeFile, unlink }   from "fs/promises";

// ── Response schema (Zod) ─────────────────────────────────────────────────────

const GeminiResponseSchema = z.object({
  status:   z.enum(["COMPLETE", "INCOMPLETE"]),
  score:    z.number().min(0).max(5),
  feedback: z.string().min(1).max(2000),
  report:   z.string().min(1),
});

export type GeminiEvalResult = z.infer<typeof GeminiResponseSchema>;

// ── Evaluation prompt template ────────────────────────────────────────────────

function buildPrompt(
  taskTitle: string,
  description: string,
  guidelines: string | null,
): string {
  return `
You are a strict but fair academic evaluator for a university programming lab course.

Your task is to evaluate a student's PDF submission strictly based on the requirements below.

━━━━━━━━ IMPORTANT EVALUATION RULES ━━━━━━━━
- Evaluate only what is explicitly present in the PDF.
- Do NOT assume missing features exist.
- If you are uncertain whether a requirement is met, assume it is NOT met.
- Ignore minor syntax mistakes (e.g., missing semicolons, small typos).
- Focus on correctness of logic, requirement fulfillment, and completeness.
- Evaluate code regardless of whether it appears as text or screenshots inside the PDF.

━━━━━━━━ TASK DETAILS ━━━━━━━━
Title: ${taskTitle}

Description:
${description}

${guidelines ? `Marking Criteria / Guidelines:\n${guidelines}\n` : ""}

━━━━━━━━ SCORING RUBRIC (USE EXACTLY) ━━━━━━━━
0.0 = Not attempted or blank/corrupt PDF
0.5 = Submission present but completely off-topic or irrelevant
1.0 = Attempted but mostly incorrect or major misunderstanding
1.5 = Significant gaps — some effort visible but far from acceptable
2.0 = Below expectations — multiple key requirements missing
2.5 = Partially meets requirements — roughly half done correctly
3.0 = Meets minimum requirements — acceptable but room for improvement
3.5 = Above minimum — most requirements met with minor gaps
4.0 = Good — all core requirements met, minor issues only
4.5 = Very good — thorough and well-presented with negligible issues
5.0 = Excellent — fully correct, complete, and well-structured

━━━━━━━━ STATUS RULES ━━━━━━━━
Core requirements are the mandatory functional requirements explicitly stated in the task description.

If any explicitly required feature is completely missing, status must be INCOMPLETE regardless of score.

COMPLETE   = score ≥ 3.0 AND all core requirements addressed
INCOMPLETE = score < 3.0 OR any core requirement missing entirely

━━━━━━━━ EDGE CASES ━━━━━━━━
- Blank or unreadable PDF → score 0.0, status INCOMPLETE
- Clearly for a different task → score 0.5, status INCOMPLETE
- Only theory OR only code when both are required → maximum score 2.5

━━━━━━━━ RESPONSE FORMAT (STRICT) ━━━━━━━━
Return ONLY a single valid JSON object.
Your entire response must start with { and end with }.
No markdown fences.
No extra text before or after the JSON.

All string values must be valid JSON strings.
- Escape all internal double quotes as \"
- Represent newlines as \\n
- Do NOT include raw line breaks inside JSON string values.

The "report" field must be a single continuous JSON string.
Use escaped newlines (\\n) to represent the markdown structure.

The JSON structure must be exactly:

{
  "status": "COMPLETE" or "INCOMPLETE",
  "score": <number between 0.0 and 5.0 with one decimal place>,
  "feedback": "<2–3 constructive sentences for the student. Do NOT mention the score or status.>",
  "report": "<Detailed markdown report using escaped \\n with these exact sections:\\n## Summary\\nBrief overview of submission and overall quality.\\n## Strengths\\nSpecific strengths referencing their work.\\n## Issues Found\\nSpecific problems referencing requirements.\\n## Suggestions\\nActionable improvement advice.>"
}
`;
}
// ── File API upload ───────────────────────────────────────────────────────────

/**
 * Uploads a PDF buffer to the Gemini File API.
 * Returns the fileUri used in subsequent content generation calls.
 *
 * Google automatically deletes uploaded files after 48 hours.
 */
export async function uploadPdfToGemini(
  buffer:  Buffer,
  apiKey:  string,
): Promise<string> {
  const fileManager = new GoogleAIFileManager(apiKey);

  const tempPath = join(tmpdir(), `upload-${Date.now()}-${Math.random().toString(36).slice(2)}.pdf`);
  await writeFile(tempPath, buffer);

  try {
    const uploadResult = await fileManager.uploadFile(tempPath, {
      mimeType: "application/pdf",
      displayName: "Student Submission",
    });

    const fileUri = uploadResult.file?.uri;
    if (!fileUri) {
      throw new Error("Gemini File API returned no fileUri after upload");
    }

    return fileUri;
  } finally {
    await unlink(tempPath).catch(() => {});
  }
}

// ── Evaluation call ───────────────────────────────────────────────────────────

export interface EvaluateParams {
  fileUri:     string;
  taskTitle:   string;
  description: string;
  guidelines:  string | null;
  apiKey:      string;
}

/**
 * Calls Gemini 2.5 Flash with the uploaded file and evaluation prompt.
 * - Enforces a 55-second AbortController timeout.
 * - Strips markdown code fences before JSON.parse (Gemini occasionally wraps).
 * - Validates the parsed object against GeminiResponseSchema (Zod).
 *
 * Throws on timeout, network error, JSON parse failure, or Zod validation error.
 * The caller must catch and mark the queue entry as FAILED.
 */
export async function evaluateSubmission(
  params: EvaluateParams,
): Promise<GeminiEvalResult> {
  const { fileUri, taskTitle, description, guidelines, apiKey } = params;

  const ai    = new GoogleGenerativeAI(apiKey);
  const model = ai.getGenerativeModel({ model: "gemini-2.5-flash" });

  const controller = new AbortController();
  const timeoutId  = setTimeout(() => controller.abort(), 55_000);

  let rawText: string;

  try {
    const result = await model.generateContent({
      contents: [
        {
          role:  "user",
          parts: [
            {
              fileData: {
                mimeType: "application/pdf",
                fileUri,
              },
            },
            {
              text: buildPrompt(taskTitle, description, guidelines),
            },
          ],
        },
      ],
    });

    rawText = result.response.text();
  } catch (err: unknown) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("Gemini evaluation timed out after 55 seconds");
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }

  // Strip markdown fences Gemini occasionally wraps responses in
  const cleaned = rawText
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error(
      `Gemini returned non-JSON response. Raw: ${rawText.slice(0, 300)}`,
    );
  }

  // Strict Zod validation — throws ZodError if shape is wrong
  return GeminiResponseSchema.parse(parsed);
}
