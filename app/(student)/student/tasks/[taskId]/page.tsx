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
  SearchX,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusDot } from "@/components/ui/status-dot";
import { motion, useReducedMotion } from "framer-motion";
import { rise, stagger } from "@/lib/ui/motion";
import type { StudentTask as Task } from "@/types/entities";

const STATUS_CONFIG: Record<
  Task["status"],
  {
    variant: "warning" | "success" | "destructive" | "info";
    tone: "warning" | "success" | "danger" | "info";
    label: string;
  }
> = {
  PENDING: {
    variant: "warning",
    tone: "warning",
    label: "Pending",
  },
  REVIEW1: {
    variant: "info",
    tone: "info",
    label: "Under Review",
  },
  REVIEW2: {
    variant: "info",
    tone: "info",
    label: "Under Review",
  },
  COMPLETE: {
    variant: "success",
    tone: "success",
    label: "Complete",
  },
  INCOMPLETE: {
    variant: "destructive",
    tone: "danger",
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
    <div className="flex items-center gap-2 rounded-lg border border-dashed border-[--color-border] bg-[hsl(var(--surface-1))] p-2.5">
      <input
        type="file"
        accept="application/pdf,.pdf"
        id="detail-upload"
        className="hidden"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
      />
      <Upload size={14} className="shrink-0 text-[--color-muted-foreground]" />
      <label
        htmlFor="detail-upload"
        className="flex-1 cursor-pointer truncate text-sm text-[--color-muted-foreground] transition-colors hover:text-[--color-foreground]"
      >
        {file ? file.name : "Select a PDF to submit…"}
      </label>
      {file ? (
        <Button
          size="sm"
          onClick={handleUpload}
          disabled={uploading}
          className="h-10 shrink-0 sm:h-8"
        >
          {uploading ? <Loader2 size={14} className="animate-spin" /> : null}
          Submit
        </Button>
      ) : (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => document.getElementById("detail-upload")?.click()}
          className="h-10 shrink-0 sm:h-8"
        >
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
  const reduce = useReducedMotion();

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

  const backButton = (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => router.push("/student/tasks")}
      className="-ml-2 gap-1.5"
    >
      <ArrowLeft size={14} />
      Back to Tasks
    </Button>
  );

  if (loading)
    return (
      <div className="max-w-2xl space-y-5 animate-in fade-in duration-300">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-36 w-full" />
      </div>
    );

  if (!task)
    return (
      <div className="max-w-2xl space-y-5">
        {backButton}
        <EmptyState
          icon={<SearchX size={20} />}
          title="Task not found"
          hint="This task is no longer assigned to your section, or the link is out of date. Your current tasks are all on the tasks page."
          action={
            <Button variant="outline" onClick={() => router.push("/student/tasks")}>
              Back to Tasks
            </Button>
          }
        />
      </div>
    );

  const cfg = STATUS_CONFIG[task.status];
  const submissionOpen =
    ((task.status === "PENDING" || task.status === "REVIEW1") &&
      task.deadline &&
      new Date() < new Date(task.deadline)) ||
    (task.allow_late_submission &&
      (task.status === "PENDING" || task.status === "REVIEW1" || task.status === "REVIEW2" || task.status === "COMPLETE" || task.status === "INCOMPLETE"));

  return (
    <motion.div
      variants={reduce ? undefined : stagger}
      initial={reduce ? undefined : "hidden"}
      animate={reduce ? undefined : "show"}
      className="max-w-2xl space-y-6"
    >
      {/* Back nav */}
      {backButton}

      <PageHeader
        title={task.title}
        description={
          <span className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <span className="flex items-center gap-1.5">
              <Clock size={12} className="shrink-0" />
              Assigned {formatDateTime(task.created_at)}
            </span>
            {task.deadline && (
              <span className="flex items-center gap-1.5">
                <Calendar size={12} className="shrink-0" />
                Due {formatDate(task.deadline)}
              </span>
            )}
          </span>
        }
        actions={
          <Badge variant={cfg.variant} className="gap-1.5 px-3 py-1 text-xs">
            <StatusDot tone={cfg.tone} />
            {cfg.label}
          </Badge>
        }
      />

      {/* Result for COMPLETE / INCOMPLETE — the answer to why you opened this */}
      {(task.status === "COMPLETE" || task.status === "INCOMPLETE") && (
        <motion.div variants={reduce ? undefined : rise}>
          <div
            className={
              task.status === "COMPLETE"
                ? "space-y-3 rounded-xl border border-[hsl(var(--success-border))] bg-[hsl(var(--success-surface))] p-4"
                : "space-y-3 rounded-xl border border-[hsl(var(--danger-border))] bg-[hsl(var(--danger-surface))] p-4"
            }
          >
            <div className="flex items-center gap-2">
              {task.status === "COMPLETE" ? (
                <CheckCircle2 size={18} className="text-[hsl(var(--success))]" />
              ) : (
                <XCircle size={18} className="text-[hsl(var(--destructive))]" />
              )}
              <span
                className={`text-sm font-semibold ${
                  task.status === "COMPLETE"
                    ? "text-[hsl(var(--success))]"
                    : "text-[hsl(var(--destructive))]"
                }`}
              >
                {task.status === "COMPLETE" ? "Task Complete" : "Task Incomplete"}
              </span>
              {task.score !== null && (
                <span className="ml-auto text-sm font-semibold tabular-nums text-[--color-foreground]">
                  {task.score} / 5
                </span>
              )}
            </div>
            {task.feedback && (
              <p className="t-body border-t border-[--color-border] pt-3 text-[--color-foreground]">
                {task.feedback}
              </p>
            )}
          </div>
        </motion.div>
      )}

      {/* Status hint for REVIEW1 / REVIEW2 */}
      {task.status === "REVIEW1" && (
        <motion.p
          variants={reduce ? undefined : rise}
          className="t-body flex items-start gap-2 rounded-xl border border-[hsl(var(--info-border))] bg-[hsl(var(--info-surface))] p-3.5 text-[hsl(var(--info))]"
        >
          <ClipboardList size={15} className="mt-0.5 shrink-0" />
          Submitted and under review. You may re-submit before the deadline.
        </motion.p>
      )}
      {task.status === "REVIEW2" && (
        <motion.p
          variants={reduce ? undefined : rise}
          className="t-body flex items-start gap-2 rounded-xl border border-[--color-border] bg-[hsl(var(--surface-2))] p-3.5 text-[--color-muted-foreground]"
        >
          <ClipboardList size={15} className="mt-0.5 shrink-0" />
          {task.allow_late_submission
            ? "Under review. Late submission is allowed, so you may still upload a new one."
            : "Under review — submission is now closed."}
        </motion.p>
      )}

      {/* Upload widget for PENDING / REVIEW1, or late-submission-allowed tasks */}
      {submissionOpen && (
        <motion.div variants={reduce ? undefined : rise}>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2">
                <Upload size={15} />
                {task.allow_late_submission && task.deadline && new Date() > new Date(task.deadline)
                  ? "Late Submission"
                  : task.status === "PENDING" ? "Submit Your Work" : "Re-submit Your Work"}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {task.allow_late_submission && (task.status === "REVIEW2" || task.status === "COMPLETE" || task.status === "INCOMPLETE") && (
                <p className="t-caption text-[hsl(var(--warning))]">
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
        </motion.div>
      )}

      {/* Description */}
      {task.description && (
        <motion.div variants={reduce ? undefined : rise}>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle>Description</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="t-body whitespace-pre-wrap text-[--color-muted-foreground]">
                {task.description}
              </p>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Guidelines */}
      {task.guidelines && (
        <motion.div variants={reduce ? undefined : rise}>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2">
                <ClipboardList
                  size={15}
                  className="text-[--color-muted-foreground]"
                />
                Guidelines
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="rounded-lg border border-[--color-border] bg-[hsl(var(--surface-2))] p-4">
                <p className="t-body whitespace-pre-wrap">{task.guidelines}</p>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Actions */}
      <motion.div variants={reduce ? undefined : rise} className="flex gap-2">
        <Button onClick={openPdf} disabled={downloading} className="h-10">
          {downloading ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <FileText size={14} />
          )}
          View Task PDF
        </Button>
      </motion.div>
    </motion.div>
  );
}
