/**
 * Shapes shared by the Tasks screen and the pieces it is built from.
 *
 * The page still owns every piece of state; these types only describe what it
 * hands down, so a sub-component can be read on its own without opening the
 * page to find out what a row is.
 */

export type EvalStatus = "COMPLETE" | "INCOMPLETE" | "PENDING" | "REVIEW1" | "REVIEW2";
export type QueueStatus = "PENDING" | "PROCESSING" | "DONE" | "FAILED" | null;

export type EvalRow = {
  evalId: string;
  studentId: string;
  name: string;
  rollNumber: string | null;
  status: EvalStatus;
  score: string;
  feedback: string;
  // AI fields
  aiSuggestedStatus: EvalStatus | null;
  aiSuggestedScore: string;
  aiFeedback: string | null;
  aiReport: string | null;
  aiEvaluatedAt: string | null;
  queueStatus: QueueStatus;
  queueError: string | null;
  submissionPath: string | null;
};

export type TabKey = "create" | "ongoing" | "previous";

/** A course as the create form sees it: its code, and the marks it has rubrics for. */
export type CourseOption = { id: string; code: string; name: string; marksOptions: number[] };

export const EVAL_STATUSES: { value: EvalStatus; label: string }[] = [
  { value: "PENDING", label: "Pending" },
  { value: "REVIEW1", label: "Submitted" },
  { value: "REVIEW2", label: "Under Review" },
  { value: "COMPLETE", label: "Complete" },
  { value: "INCOMPLETE", label: "Incomplete" },
];

/**
 * Queue state as a semantic badge rather than a hand-mixed colour: "failed"
 * then looks like every other failure in the app.
 */
export const QUEUE_STATUS_VARIANT: Record<
  NonNullable<QueueStatus>,
  "warning" | "info" | "success" | "destructive"
> = {
  PENDING: "warning",
  PROCESSING: "info",
  DONE: "success",
  FAILED: "destructive",
};

export function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
