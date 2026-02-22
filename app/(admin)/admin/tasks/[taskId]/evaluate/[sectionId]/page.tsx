"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

type Evaluation = {
  studentId: string;
  studentName: string;
  rollNumber: string | null;
  status: "PENDING" | "COMPLETE" | "INCOMPLETE";
  feedback: string | null;
};

export default function EvaluateSectionPage() {
  const params = useParams();
  const taskId = params.taskId as string;
  const sectionId = params.sectionId as string;

  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Local edits: studentId → { status, feedback }
  const [edits, setEdits] = useState<
    Record<string, { status: string; feedback: string }>
  >({});

  useEffect(() => {
    fetch(`/api/admin/tasks/${taskId}/evaluate/${sectionId}`)
      .then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ evaluations?: Evaluation[] }>;
      })
      .then((d) => {
        const evals = d.evaluations ?? [];
        setEvaluations(evals);
        const initial: typeof edits = {};
        evals.forEach((e) => {
          initial[e.studentId] = {
            status: e.status,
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
    field: "status" | "feedback",
    value: string,
  ) {
    setEdits((prev) => ({
      ...prev,
      [studentId]: { ...prev[studentId]!, [field]: value },
    }));
  }

  async function handleSave() {
    setSaving(true);
    const entries = evaluations.map((e) => ({
      studentId: e.studentId,
      status: edits[e.studentId]?.status ?? e.status,
      feedback: edits[e.studentId]?.feedback || undefined,
    }));

    try {
      const res = await fetch(
        `/api/admin/tasks/${taskId}/evaluate/${sectionId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ evaluations: entries }),
        },
      );
      const data = (await res.json()) as { error?: string; graded?: number };
      if (!res.ok) {
        toast.error(data.error ?? "Failed to save");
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
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Grade Students</h1>
        <Button onClick={handleSave} disabled={saving}>
          {saving ? (
            <Loader2 className="animate-spin" size={16} />
          ) : (
            <Save size={16} />
          )}
          {saving ? "Saving…" : "Save All"}
        </Button>
      </div>

      {evaluations.length === 0 ? (
        <p className="text-[--color-muted-foreground]">No evaluations found.</p>
      ) : (
        evaluations.map((ev) => (
          <Card key={ev.studentId}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base">{ev.studentName}</CardTitle>
                  {ev.rollNumber && (
                    <p className="text-xs text-[--color-muted-foreground]">
                      {ev.rollNumber}
                    </p>
                  )}
                </div>
                <select
                  id={`status-${ev.studentId}`}
                  aria-label={`Evaluation status for ${ev.studentName}`}
                  className="h-9 rounded-md border border-[--color-input] bg-[--color-background] px-3 text-sm"
                  value={edits[ev.studentId]?.status ?? ev.status}
                  onChange={(e) =>
                    updateEdit(ev.studentId, "status", e.target.value)
                  }
                >
                  <option value="PENDING">Pending</option>
                  <option value="COMPLETE">Complete</option>
                  <option value="INCOMPLETE">Incomplete</option>
                </select>
              </div>
            </CardHeader>
            <CardContent>
              <textarea
                id={`feedback-${ev.studentId}`}
                aria-label={`Feedback for ${ev.studentName}`}
                className="flex min-h-15 w-full rounded-md border border-[--color-input] bg-[--color-background] px-3 py-2 text-sm"
                placeholder="Private feedback (optional, max 2000 chars)"
                value={edits[ev.studentId]?.feedback ?? ""}
                onChange={(e) =>
                  updateEdit(ev.studentId, "feedback", e.target.value)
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
