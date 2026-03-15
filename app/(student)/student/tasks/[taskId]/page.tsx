"use client";

import { useEffect, useState, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  FileText,
  Loader2,
  Calendar,
  Clock,
  ArrowLeft,
  ClipboardList,
  Upload,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { StudentTask as Task } from "@/types/entities";

const STATUS_CONFIG: Record<
  Task["status"],
  { variant: "warning" | "success" | "destructive" | "default"; label: string }
> = {
  PENDING: {
    variant: "warning",
    label: "Pending",
  },
  REVIEW1: {
    variant: "default",
    label: "Under Review",
  },
  REVIEW2: {
    variant: "default",
    label: "Under Review",
  },
  COMPLETE: {
    variant: "success",
    label: "Complete",
  },
  INCOMPLETE: {
    variant: "destructive",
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

// ── Upload Widget ─────────────────────────────────────────────────────────────

function UploadWidget({
  taskId,
  onUploadSuccess,
}: {
  taskId: string;
  onUploadSuccess: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  async function handleUpload() {
    if (!file) return;
    setUploading(true);
    const formData = new FormData();
    formData.append("file", file);
    try {
      const res = await fetch(`/api/student/tasks/${taskId}/submit`, {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error((data as { error?: string }).error ?? "Failed to upload");
      }
      toast.success("Assignment submitted successfully!");
      setFile(null);
      onUploadSuccess();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Upload failed";
      toast.error(
        msg === "Failed to fetch"
          ? "Upload failed — check your internet connection and try again."
          : msg,
      );
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="flex items-center gap-2 p-3 rounded-lg border border-[--color-border] bg-[hsl(220_16%_9%)]">
      <input
        type="file"
        accept="application/pdf,.pdf"
        id="detail-upload"
        className="hidden"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
      />
      <label
        htmlFor="detail-upload"
        className="flex-1 cursor-pointer truncate text-sm text-[--color-muted-foreground] hover:text-[--color-foreground] transition-colors"
      >
        {file ? file.name : "Select PDF file…"}
      </label>
      {file ? (
        <Button size="sm" onClick={handleUpload} disabled={uploading}>
          {uploading ? <Loader2 size={14} className="animate-spin mr-1" /> : null}
          Submit
        </Button>
      ) : (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => document.getElementById("detail-upload")?.click()}
        >
          <Upload size={13} className="mr-1" />
          Browse
        </Button>
      )}
    </div>
  );
}

export default function StudentTaskDetailPage() {
  const params = useParams();
  const router = useRouter();
  const taskId = params.taskId as string;

  const [task, setTask] = useState<Task | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  function loadTask() {
    // Abort any in-flight request from a previous call
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    fetch("/api/student/tasks", { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ tasks?: Task[] }>;
      })
      .then((d) => {
        if (controller.signal.aborted) return;
        setTask(d.tasks?.find((t) => t.id === taskId) ?? null);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        toast.error("Failed to load task");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return controller;
  }

  useEffect(() => {
    loadTask();
    return () => abortRef.current?.abort();
  // eslint-disable-next-line react-hooks/exhaustive-deps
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
        <Badge
          variant={cfg.variant}
          className="shrink-0 mt-1 text-sm px-3 py-1"
        >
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
              <ClipboardList
                size={15}
                className="text-[--color-muted-foreground]"
              />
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

      {/* Result card for COMPLETE / INCOMPLETE */}
      {(task.status === "COMPLETE" || task.status === "INCOMPLETE") && (
        <Card
          className={
            task.status === "COMPLETE"
              ? "border-[hsl(152_60%_35%/0.5)] bg-[hsl(152_60%_6%)]"
              : "border-[hsl(0_72%_35%/0.5)] bg-[hsl(0_72%_6%)]"
          }
        >
          <CardContent className="pt-4 pb-4 space-y-3">
            <div className="flex items-center gap-2">
              {task.status === "COMPLETE" ? (
                <CheckCircle2 size={18} className="text-[hsl(152_60%_55%)]" />
              ) : (
                <XCircle size={18} className="text-[hsl(0_72%_55%)]" />
              )}
              <span className="font-medium text-sm">
                {task.status === "COMPLETE" ? "Task Complete" : "Task Incomplete"}
              </span>
              {task.score !== null && (
                <span className="ml-auto text-sm font-semibold tabular-nums">
                  Score: {task.score} / 5
                </span>
              )}
            </div>
            {task.feedback && (
              <p className="text-sm text-[--color-muted-foreground] leading-relaxed border-t border-[hsl(220_16%_20%)] pt-3">
                {task.feedback}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Status hint for REVIEW1 / REVIEW2 */}
      {task.status === "REVIEW1" && (
        <p className="text-xs text-[hsl(38_92%_68%)] -mt-1">
          📋 Submitted — Under Review. You may re-submit before the deadline.
        </p>
      )}
      {task.status === "REVIEW2" && (
        <p className="text-xs text-[--color-muted-foreground] -mt-1">
          {task.allow_late_submission
            ? "📋 Late submission is allowed. You may upload a new submission."
            : "🔒 Under Review — submission is now closed."}
        </p>
      )}

      {/* Upload widget for PENDING / REVIEW1, or late-submission-allowed tasks */}
      {(((task.status === "PENDING" || task.status === "REVIEW1") &&
        task.deadline &&
        new Date() < new Date(task.deadline)) ||
        (task.allow_late_submission &&
          (task.status === "PENDING" || task.status === "REVIEW1" || task.status === "REVIEW2" || task.status === "COMPLETE" || task.status === "INCOMPLETE"))
      ) && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Upload size={15} />
                {task.allow_late_submission && task.deadline && new Date() > new Date(task.deadline)
                  ? "Late Submission"
                  : task.status === "PENDING" ? "Submit Your Work" : "Re-submit Your Work"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {task.allow_late_submission && (task.status === "REVIEW2" || task.status === "COMPLETE" || task.status === "INCOMPLETE") && (
                <p className="mb-2 text-xs text-[hsl(38_92%_68%)]">
                  Your previous evaluation will be cleared upon re-submission.
                </p>
              )}
              <UploadWidget
                taskId={taskId}
                onUploadSuccess={() => {
                  setLoading(true);
                  loadTask();
                }}
              />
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
