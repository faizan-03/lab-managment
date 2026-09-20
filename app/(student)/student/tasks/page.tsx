"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  FileText,
  Loader2,
  Calendar,
  Clock,
  ArrowRight,
  ClipboardList,
  Timer,
  Upload,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CardSkeleton, Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusDot } from "@/components/ui/status-dot";
import { motion, useReducedMotion } from "framer-motion";
import { rise, stagger } from "@/lib/ui/motion";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import type { StudentTask as Task } from "@/types/entities";

const STATUS_CONFIG: Record<
  Task["status"],
  {
    variant: "warning" | "success" | "destructive" | "info";
    tone: "warning" | "success" | "danger" | "info";
    label: string;
    /** The hairline at the top of the card — state before the label is read. */
    rail: string;
  }
> = {
  PENDING: {
    variant: "warning",
    tone: "warning",
    label: "Pending",
    rail: "bg-[hsl(var(--warning))]",
  },
  REVIEW1: {
    variant: "info",
    tone: "info",
    label: "Under Review",
    rail: "bg-[hsl(var(--info))]",
  },
  REVIEW2: {
    variant: "info",
    tone: "info",
    label: "Under Review",
    rail: "bg-[hsl(var(--info))]",
  },
  COMPLETE: {
    variant: "success",
    tone: "success",
    label: "Complete",
    rail: "bg-[hsl(var(--success))]",
  },
  INCOMPLETE: {
    variant: "destructive",
    tone: "danger",
    label: "Incomplete",
    rail: "bg-[hsl(var(--destructive))]",
  },
};

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// ── Countdown helper ─────────────────────────────────────────────────────────

function getTimeRemaining(deadline: string): {
  expired: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  urgent: boolean; // < 6 hours
  label: string;
} {
  const diff = new Date(deadline).getTime() - Date.now();
  if (diff <= 0) {
    return {
      expired: true,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      urgent: false,
      label: "Expired",
    };
  }

  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  const urgent = diff < 6 * 60 * 60 * 1000;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0 || days > 0) parts.push(`${hours}h`);
  parts.push(`${minutes}m`);
  if (days === 0) parts.push(`${seconds}s`);

  return {
    expired: false,
    days,
    hours,
    minutes,
    seconds,
    urgent,
    label: parts.join(" "),
  };
}

/**
 * Overdue and "due in four minutes" are the two states worth shouting about, so
 * they are the only two that get a filled pill. Anything further out stays
 * quiet — a list where every row is loud is a list nobody scans.
 */
function CountdownBadge({ deadline }: { deadline: string }) {
  const [remaining, setRemaining] = useState(() => getTimeRemaining(deadline));

  useEffect(() => {
    const id = setInterval(
      () => setRemaining(getTimeRemaining(deadline)),
      1000,
    );
    return () => clearInterval(id);
  }, [deadline]);

  if (remaining.expired) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[hsl(var(--danger-border))] bg-[hsl(var(--danger-surface))] px-2 py-0.5 text-[11px] font-semibold text-[hsl(var(--destructive))]">
        <Timer size={11} />
        Deadline passed
      </span>
    );
  }

  const tone = remaining.urgent
    ? "border-[hsl(var(--danger-border))] bg-[hsl(var(--danger-surface))] text-[hsl(var(--destructive))]"
    : remaining.days === 0
      ? "border-[hsl(var(--warning-border))] bg-[hsl(var(--warning-surface))] text-[hsl(var(--warning))]"
      : "border-transparent text-[--color-muted-foreground]";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${tone}`}
    >
      <Timer size={11} />
      {remaining.label} left
    </span>
  );
}

// ── Score bar ─────────────────────────────────────────────────────────────────

function ScoreBar({ score }: { score: number }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 150);
    return () => clearTimeout(t);
  }, []);

  const pct = (score / 5) * 100;
  const color =
    score >= 3.5
      ? "hsl(var(--success))"
      : score >= 2.5
        ? "hsl(var(--warning))"
        : "hsl(var(--destructive))";

  return (
    <div className="flex items-center gap-3">
      <span className="t-caption w-10 shrink-0">Score</span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[hsl(var(--surface-3))]">
        <div
          className="h-full rounded-full"
          style={{
            width: mounted ? `${pct}%` : "0%",
            backgroundColor: color,
            transition: "width 0.9s var(--ease-out)",
          }}
        />
      </div>
      <span
        className="shrink-0 text-xs font-semibold tabular-nums"
        style={{ color }}
      >
        {score}/5
      </span>
    </div>
  );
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
  const fileInputRef = useRef<HTMLInputElement>(null);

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
        let errorMsg = "Failed to upload";
        try {
          const data = await res.json();
          errorMsg = (data as { error?: string }).error ?? errorMsg;
        } catch {
          errorMsg = res.statusText || errorMsg;
        }
        throw new Error(errorMsg);
      }

      toast.success("Assignment submitted successfully!");
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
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
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        id={`upload-${taskId}`}
        className="hidden"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
      />
      <Upload size={14} className="shrink-0 text-[--color-muted-foreground]" />
      <label
        htmlFor={`upload-${taskId}`}
        className="flex-1 cursor-pointer truncate text-sm text-[--color-muted-foreground] transition-colors hover:text-[--color-foreground]"
      >
        {file ? file.name : "Select a PDF to submit…"}
      </label>
      {file && (
        <Button
          size="sm"
          onClick={handleUpload}
          disabled={uploading}
          className="h-10 shrink-0 sm:h-8"
        >
          {uploading ? (
            <Loader2 size={14} className="animate-spin" />
          ) : null}
          Submit
        </Button>
      )}
      {!file && (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => document.getElementById(`upload-${taskId}`)?.click()}
          className="h-10 shrink-0 sm:h-8"
        >
          Browse
        </Button>
      )}
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function StudentTasksPage() {
  const router = useRouter();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState<string | null>(null);
  const reduce = useReducedMotion();

  // Auto-animate handles smooth DOM-change animations (future filtering/removal)
  const [listParent] = useAutoAnimate({ duration: 300 });

  const loadTasks = () => {
    fetch("/api/student/tasks")
      .then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ tasks?: Task[] }>;
      })
      .then((d) => setTasks(d.tasks ?? []))
      .catch(() => toast.error("Failed to load tasks"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadTasks();
  }, []);

  async function openPdf(taskId: string) {
    setDownloading(taskId);
    try {
      const res = await fetch(`/api/student/tasks?taskId=${taskId}`);
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok) {
        toast.error(data.error ?? "Could not get PDF");
        return;
      }
      if (!data.url) {
        toast.error("Could not get PDF");
        return;
      }
      window.open(data.url, "_blank");
    } catch {
      toast.error("Network error");
    } finally {
      setDownloading(null);
    }
  }

  if (loading)
    return (
      <div className="max-w-3xl space-y-6 animate-in fade-in duration-300">
        <div className="space-y-2">
          <Skeleton className="h-7 w-36" />
          <Skeleton className="h-4 w-64" />
        </div>
        <CardSkeleton rows={4} />
      </div>
    );

  const pending = tasks.filter((t) => t.status === "PENDING").length;

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title="My Tasks"
        description={
          tasks.length === 0
            ? "Everything assigned to your section lands here."
            : pending > 0
              ? `${pending} of ${tasks.length} still need a submission.`
              : `All ${tasks.length} submitted. Nothing is waiting on you.`
        }
      />

      {tasks.length === 0 ? (
        <EmptyState
          icon={<ClipboardList size={20} />}
          title="No tasks yet"
          hint="Nothing has been assigned to your section. New tasks appear here the moment your instructor posts one — check your attendance in the meantime."
          action={
            <Button variant="outline" asChild>
              <Link href="/student/attendance">View my attendance</Link>
            </Button>
          }
        />
      ) : (
        <motion.div
          variants={reduce ? undefined : stagger}
          initial={reduce ? undefined : "hidden"}
          animate={reduce ? undefined : "show"}
        >
          <div ref={listParent} className="space-y-4">
            {tasks.map((t) => {
              const cfg = STATUS_CONFIG[t.status] ?? {
                variant: "info" as const,
                tone: "info" as const,
                label: t.status,
                rail: "bg-[hsl(var(--info))]",
              };
              const overdue =
                !!t.deadline &&
                t.status === "PENDING" &&
                new Date(t.deadline).getTime() < Date.now();

              return (
                <motion.div key={t.id} variants={reduce ? undefined : rise}>
                  <Card className="overflow-hidden">
                    {/* Status rail — the state, before a single word is read */}
                    <div className={`h-0.5 ${cfg.rail}`} />

                    <CardHeader className="space-y-2.5 pb-3 pt-4">
                      <div className="flex items-start justify-between gap-3">
                        <CardTitle className="min-w-0 flex-1 leading-snug">
                          {t.title}
                        </CardTitle>
                        <Badge
                          variant={cfg.variant}
                          className="mt-0.5 shrink-0 gap-1.5"
                        >
                          <StatusDot tone={cfg.tone} />
                          {cfg.label}
                        </Badge>
                      </div>

                      {/* Dates */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                        <span className="t-caption flex items-center gap-1.5">
                          <Clock size={11} />
                          Assigned {formatDateTime(t.created_at)}
                        </span>
                        {t.deadline && (
                          <span
                            className={`flex items-center gap-1.5 text-xs ${
                              overdue
                                ? "font-medium text-[hsl(var(--destructive))]"
                                : "text-[--color-muted-foreground]"
                            }`}
                          >
                            <Calendar size={11} />
                            Due {formatDateTime(t.deadline)}
                          </span>
                        )}
                        {t.deadline && t.status === "PENDING" && (
                          <CountdownBadge deadline={t.deadline} />
                        )}
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-4 pb-5">
                      {t.description && (
                        <p className="t-body text-[--color-muted-foreground]">
                          {t.description}
                        </p>
                      )}

                      {t.guidelines && (
                        <div className="rounded-lg border border-[--color-border] bg-[hsl(var(--surface-2))] p-3.5">
                          <div className="mb-2 flex items-center gap-1.5">
                            <ClipboardList
                              size={12}
                              className="text-[--color-muted-foreground]"
                            />
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-[--color-muted-foreground]">
                              Guidelines
                            </span>
                          </div>
                          <p className="t-body whitespace-pre-wrap text-[--color-foreground]">
                            {t.guidelines}
                          </p>
                        </div>
                      )}

                      {/* ── Animated score bar ── */}
                      {t.score !== null && <ScoreBar score={t.score} />}

                      {/* Upload Widget for PENDING or REVIEW1 tasks, or late-submission-allowed tasks */}
                      {((t.status === "PENDING" || t.status === "REVIEW1") ||
                        (t.allow_late_submission && (t.status === "REVIEW2" || t.status === "COMPLETE" || t.status === "INCOMPLETE"))
                      ) && (
                        <div className="space-y-2">
                          {t.status === "REVIEW1" && (
                            <p className="t-caption text-[hsl(var(--warning))]">
                              You can re-upload your submission while it is
                              still under AI review.
                            </p>
                          )}
                          {t.allow_late_submission && (t.status === "REVIEW2" || t.status === "COMPLETE" || t.status === "INCOMPLETE") && (
                            <p className="t-caption text-[hsl(var(--warning))]">
                              Late submission is allowed. You may upload a new submission.
                            </p>
                          )}
                          <UploadWidget
                            taskId={t.id}
                            onUploadSuccess={loadTasks}
                          />
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2 border-t border-[--color-border] pt-4">
                        {t.status !== "PENDING" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openPdf(t.id)}
                            disabled={downloading === t.id}
                            className="h-10 sm:h-8"
                          >
                            {downloading === t.id ? (
                              <Loader2 size={13} className="animate-spin" />
                            ) : (
                              <FileText size={13} />
                            )}
                            View Submission
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => router.push(`/student/tasks/${t.id}`)}
                          className="h-10 gap-1 sm:h-8"
                        >
                          Details
                          <ArrowRight size={13} />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        </motion.div>
      )}
    </div>
  );
}
