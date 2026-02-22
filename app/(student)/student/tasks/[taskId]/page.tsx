"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  FileText,
  Loader2,
  Calendar,
  Clock,
  ArrowLeft,
  ClipboardList,
} from "lucide-react";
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

const STATUS_CONFIG = {
  PENDING: {
    variant: "warning" as const,
    label: "Pending",
  },
  COMPLETE: {
    variant: "success" as const,
    label: "Complete",
  },
  INCOMPLETE: {
    variant: "destructive" as const,
    label: "Incomplete",
  },
};

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export default function StudentTaskDetailPage() {
  const params = useParams();
  const router = useRouter();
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

  if (loading)
    return (
      <div className="max-w-2xl space-y-4 animate-in fade-in duration-300">
        <div className="h-8 w-48 rounded-lg bg-[hsl(220_16%_18%)] animate-pulse" />
        <div className="h-28 rounded-lg bg-[hsl(220_16%_18%)] animate-pulse" />
        <div className="h-36 rounded-lg bg-[hsl(220_16%_18%)] animate-pulse" />
      </div>
    );

  if (!task)
    return (
      <div className="max-w-2xl space-y-4">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.push("/student/tasks")}
          className="gap-1.5"
        >
          <ArrowLeft size={14} />
          Back to Tasks
        </Button>
        <p className="text-[--color-destructive] text-sm">Task not found.</p>
      </div>
    );

  const cfg = STATUS_CONFIG[task.status];

  return (
    <div className="max-w-2xl space-y-5">
      {/* Back nav */}
      <Button
        variant="ghost"
        size="sm"
        onClick={() => router.push("/student/tasks")}
        className="gap-1.5 -ml-2"
      >
        <ArrowLeft size={14} />
        Back to Tasks
      </Button>

      {/* Title + status */}
      <div className="flex items-start justify-between gap-4">
        <h1 className="text-2xl font-semibold leading-snug">{task.title}</h1>
        <Badge variant={cfg.variant} className="shrink-0 mt-1 text-sm px-3 py-1">
          {cfg.label}
        </Badge>
      </div>

      {/* Meta info card */}
      <Card>
        <CardContent className="pt-4 pb-4">
          <div className="flex flex-wrap gap-x-8 gap-y-3">
            <div className="flex items-center gap-2 text-sm text-[--color-muted-foreground]">
              <Clock size={14} className="shrink-0" />
              <span>
                <span className="text-xs uppercase tracking-wide mr-1.5">
                  Assigned
                </span>
                {formatDateTime(task.created_at)}
              </span>
            </div>
            {task.deadline && (
              <div className="flex items-center gap-2 text-sm text-[--color-muted-foreground]">
                <Calendar size={14} className="shrink-0" />
                <span>
                  <span className="text-xs uppercase tracking-wide mr-1.5">
                    Due
                  </span>
                  {formatDate(task.deadline)}
                </span>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Description */}
      {task.description && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Description</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-[--color-muted-foreground] leading-relaxed whitespace-pre-wrap">
              {task.description}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Guidelines */}
      {task.guidelines && (
        <Card className="border-[hsl(220_16%_24%)]">
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <ClipboardList size={15} className="text-[--color-muted-foreground]" />
              <CardTitle className="text-base">Guidelines</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <div className="rounded-md bg-[hsl(220_16%_10%)] border border-[hsl(220_16%_20%)] p-4">
              <p className="text-sm leading-relaxed whitespace-pre-wrap">
                {task.guidelines}
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Actions */}
      <div className="flex gap-2 pt-1">
        <Button onClick={openPdf} disabled={downloading}>
          {downloading ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <FileText size={14} />
          )}
          View Task PDF
        </Button>
      </div>
    </div>
  );
}
