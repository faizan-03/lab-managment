"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { FileText, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type Task = {
  id: string;
  title: string;
  description: string | null;
  deadline: string | null;
  guidelines: string | null;
  created_at: string;
  status: "PENDING" | "COMPLETE" | "INCOMPLETE";
};

export default function StudentTaskDetailPage() {
  const params = useParams();
  const taskId = params.taskId as string;

  const [task, setTask] = useState<Task | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/student/tasks", { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ tasks?: Task[] }>;
      })
      .then((d) => setTask(d.tasks?.find((t) => t.id === taskId) ?? null))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        toast.error("Failed to load task");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      controller.abort();
    };
  }, [taskId]);

  async function openPdf() {
    setDownloading(true);
    try {
      const res = await fetch(`/api/student/tasks?taskId=${taskId}`);
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok) {
        toast.error(data.error ?? "Could not get PDF");
        return;
      }
      if (!data.url) {
        toast.error("PDF URL missing");
        return;
      }
      window.open(data.url, "_blank");
    } catch {
      toast.error("Network error");
    } finally {
      setDownloading(false);
    }
  }

  const statusVariant = (s: string) =>
    s === "COMPLETE"
      ? "success"
      : s === "INCOMPLETE"
        ? "destructive"
        : "secondary";

  if (loading)
    return <p className="text-[--color-muted-foreground]">Loading…</p>;
  if (!task)
    return <p className="text-[--color-destructive]">Task not found.</p>;

  return (
    <div className="max-w-2xl space-y-4">
      <div className="flex items-start justify-between gap-3">
        <h1 className="text-2xl font-semibold">{task.title}</h1>
        <Badge variant={statusVariant(task.status)}>{task.status}</Badge>
      </div>

      {task.deadline && (
        <p className="text-sm text-[--color-muted-foreground]">
          Due:{" "}
          {new Date(task.deadline).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </p>
      )}

      {task.description && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Description</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm">{task.description}</p>
          </CardContent>
        </Card>
      )}

      {task.guidelines && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Guidelines</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm">{task.guidelines}</p>
          </CardContent>
        </Card>
      )}

      <Button onClick={openPdf} disabled={downloading}>
        {downloading ? (
          <Loader2 size={14} className="animate-spin" />
        ) : (
          <FileText size={14} />
        )}
        View Task PDF
      </Button>
    </div>
  );
}
