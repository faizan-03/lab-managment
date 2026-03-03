"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { compareRollNumbers } from "@/lib/utils";

type EvalStatus = "PENDING" | "COMPLETE" | "INCOMPLETE";

type Evaluation = {
  id:       string;
  status:   EvalStatus;
  score:    number | null;
  feedback: string | null;
  student: {
    id:         string;
    name:       string;
    email:      string;
    rollNumber: string | null;
  };
};

const EVAL_STATUSES: { value: EvalStatus; label: string }[] = [
  { value: "PENDING",    label: "Pending"    },
  { value: "COMPLETE",   label: "Complete"   },
  { value: "INCOMPLETE", label: "Incomplete" },
];

export default function EvaluateSectionPage() {
  const params    = useParams();
  const taskId    = params.taskId    as string;
  const sectionId = params.sectionId as string;

  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
  const [loading, setLoading]         = useState(true);
  const [saving, setSaving]           = useState(false);

  // Local edits: studentId → { status, score, feedback }
  const [edits, setEdits] = useState<
    Record<string, { status: EvalStatus; score: string; feedback: string }>
  >({});

  useEffect(() => {
    fetch(`/api/admin/tasks/${taskId}/evaluate/${sectionId}`)
      .then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ evaluations?: Evaluation[] }>;
      })
      .then((d) => {
        const raw = d.evaluations ?? [];
        // Apply natural sort by roll number (handles any format, nulls last)
        const sorted = [...raw].sort((a, b) =>
          compareRollNumbers(a.student.rollNumber, b.student.rollNumber),
        );
        setEvaluations(sorted);

        const initial: typeof edits = {};
        sorted.forEach((e) => {
          initial[e.student.id] = {
            status:   e.status,
            score:    e.score !== null ? String(e.score) : "",
            feedback: e.feedback ?? "",
          };
        });
        setEdits(initial);
      })
      .catch(() => toast.error("Failed to load evaluations"))
      .finally(() => setLoading(false));
  }, [taskId, sectionId]);

  function updateEdit(
    studentId: string,
    field: "status" | "score" | "feedback",
    value: string,
  ) {
    setEdits((prev) => ({
      ...prev,
      [studentId]: { ...prev[studentId]!, [field]: value },
    }));
  }

  function markAll(status: EvalStatus) {
    setEdits((prev) => {
      const next = { ...prev };
      evaluations.forEach(({ student }) => {
        next[student.id] = { ...next[student.id]!, status };
      });
      return next;
    });
  }

  async function handleSave() {
    setSaving(true);
    const entries = evaluations.map((e) => {
      const scoreStr = edits[e.student.id]?.score ?? "";
      let score: number | undefined;
      if (scoreStr !== "") {
        const parsed = parseFloat(scoreStr);
        if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 5) {
          score = parsed;
        }
      }
      return {
        studentId: e.student.id,
        status:    edits[e.student.id]?.status   ?? e.status,
        score,
        feedback:  edits[e.student.id]?.feedback || undefined,
      };
    });

    try {
      const res = await fetch(
        `/api/admin/tasks/${taskId}/evaluate/${sectionId}`,
        {
          method:  "PATCH",
          headers: { "Content-Type": "application/json" },
          body:    JSON.stringify({ evaluations: entries }),
        },
      );
      const data = (await res.json()) as { error?: string; graded?: number };
      if (!res.ok) {
        toast.error(data.error ?? "Failed to save");
        return;
      }
      if (!data.graded) {
        toast.error(
          "No evaluations saved — set at least one student to Complete or Incomplete before saving",
        );
        return;
      }
      toast.success(`Saved evaluations for ${data.graded} student(s)`);
    } catch {
      toast.error("Network error");
    } finally {
      setSaving(false);
    }
  }

  if (loading)
    return <p className="text-[--color-muted-foreground]">Loading…</p>;

  return (
    <div className="max-w-4xl space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Grade Students</h1>

        <div className="flex flex-wrap items-center gap-2">
          {/* Bulk-status buttons */}
          {evaluations.length > 0 && (
            <>
              {EVAL_STATUSES.map(({ value, label }) => (
                <Button
                  key={value}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => markAll(value)}
                >
                  All {label}
                </Button>
              ))}
            </>
          )}

          {/* Save */}
          <Button onClick={handleSave} disabled={saving}>
            {saving ? (
              <Loader2 className="animate-spin" size={16} />
            ) : (
              <Save size={16} />
            )}
            {saving ? "Saving…" : "Save All"}
          </Button>
        </div>
      </div>

      {/* Student cards */}
      {evaluations.length === 0 ? (
        <p className="text-[--color-muted-foreground]">No evaluations found.</p>
      ) : (
        evaluations.map((ev) => (
          <Card key={ev.student.id}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base">{ev.student.name}</CardTitle>
                  {ev.student.rollNumber && (
                    <p className="text-xs text-[--color-muted-foreground]">
                      {ev.student.rollNumber}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex flex-col items-end gap-1">
                    <label className="text-[10px] text-[--color-muted-foreground] uppercase tracking-wide">Score (0–5)</label>
                    <input
                      type="number"
                      min="0" max="5" step="0.5"
                      aria-label={`Score for ${ev.student.name}`}
                      className="h-9 w-20 rounded-md border border-[--color-input] bg-[--color-background] px-2 text-sm text-center"
                      value={edits[ev.student.id]?.score ?? ""}
                      onChange={(e) => updateEdit(ev.student.id, "score", e.target.value)}
                      placeholder="—"
                    />
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <label className="text-[10px] text-[--color-muted-foreground] uppercase tracking-wide">Status</label>
                    <select
                      id={`status-${ev.student.id}`}
                      aria-label={`Evaluation status for ${ev.student.name}`}
                      className="h-9 rounded-md border border-[--color-input] bg-[--color-background] px-3 text-sm"
                      value={edits[ev.student.id]?.status ?? ev.status}
                      onChange={(e) =>
                        updateEdit(ev.student.id, "status", e.target.value)
                      }
                    >
                      {EVAL_STATUSES.map(({ value, label }) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <textarea
                id={`feedback-${ev.student.id}`}
                aria-label={`Feedback for ${ev.student.name}`}
                className="flex min-h-15 w-full rounded-md border border-[--color-input] bg-[--color-background] px-3 py-2 text-sm"
                placeholder="Private feedback (optional, max 2000 chars)"
                value={edits[ev.student.id]?.feedback ?? ""}
                onChange={(e) =>
                  updateEdit(ev.student.id, "feedback", e.target.value)
                }
                maxLength={2000}
              />
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
