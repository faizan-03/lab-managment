"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  FileText,
  Loader2,
  Calendar,
  Clock,
  ArrowRight,
  ClipboardList,
  Timer,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CardSkeleton } from "@/components/ui/skeleton";
import { motion } from "framer-motion";
import { useAutoAnimate } from "@formkit/auto-animate/react";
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
      <span className="flex items-center gap-1 text-xs font-medium text-[hsl(0_72%_65%)]">
        <Timer size={12} />
        Deadline passed
      </span>
    );
  }

  return (
    <span
      className={[
        "flex items-center gap-1 text-xs font-semibold tabular-nums",
        remaining.urgent
          ? "text-[hsl(0_72%_65%)] animate-pulse"
          : remaining.days === 0
            ? "text-[hsl(38_92%_65%)]"
            : "text-[hsl(152_60%_65%)]",
      ].join(" ")}
    >
      <Timer size={12} />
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
      ? "hsl(152,60%,50%)"
      : score >= 2.5
        ? "hsl(38,92%,55%)"
        : "hsl(0,72%,55%)";

  return (
    <div className="flex items-center gap-2.5">
      <span className="text-[10px] text-[--color-muted-foreground] shrink-0 w-10">
        Score
      </span>
      <div className="flex-1 h-1.5 rounded-full bg-[hsl(220_16%_16%)] overflow-hidden">
        <div
          className="h-full rounded-full"
          style={{
            width: mounted ? `${pct}%` : "0%",
            backgroundColor: color,
            transition: "width 0.9s cubic-bezier(0.4,0,0.2,1)",
          }}
        />
      </div>
      <span
        className="text-[10px] font-semibold tabular-nums shrink-0"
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
    <div className="flex items-center gap-2 mt-3 p-3 rounded-lg border border-[--color-border] bg-[hsl(220_16%_9%)]">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        id={`upload-${taskId}`}
        className="hidden"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
      />
      <label
        htmlFor={`upload-${taskId}`}
        className="flex-1 cursor-pointer truncate text-sm text-[--color-muted-foreground] hover:text-[--color-foreground] transition-colors"
      >
        {file ? file.name : "Select PDF file..."}
      </label>
      {file && (
        <Button size="sm" onClick={handleUpload} disabled={uploading}>
          {uploading ? (
            <Loader2 size={14} className="animate-spin mr-1" />
          ) : null}
          Submit
        </Button>
      )}
      {!file && (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => document.getElementById(`upload-${taskId}`)?.click()}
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
      <div className="max-w-3xl space-y-4 animate-in fade-in duration-300">
        <div className="h-8 w-36 rounded-lg bg-[hsl(220_16%_18%)] animate-pulse" />
        <CardSkeleton rows={4} />
      </div>
    );

  return (
    <div className="max-w-3xl space-y-5">
      <h1 className="text-2xl font-semibold">My Tasks</h1>

      {tasks.length === 0 ? (
        <p className="text-sm text-[--color-muted-foreground]">
          No tasks assigned to your section yet.
        </p>
      ) : (
        <div ref={listParent} className="space-y-5">
          {tasks.map((t, index) => {
            const cfg = STATUS_CONFIG[t.status] || {
              variant: "default" as any,
              label: t.status,
            };
            return (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  delay: index * 0.06,
                  duration: 0.3,
                  ease: [0.4, 0, 0.2, 1],
                }}
              >
                <Card className="overflow-hidden">
                  {/* Status accent bar */}
                  <div
                    className={
                      t.status === "COMPLETE"
                        ? "h-1 bg-[hsl(152_60%_40%/0.7)]"
                        : t.status === "INCOMPLETE"
                          ? "h-1 bg-[hsl(0_72%_58%/0.7)]"
                          : t.status === "REVIEW1" || t.status === "REVIEW2"
                            ? "h-1 bg-[hsl(var(--primary)/0.7)]"
                            : "h-1 bg-[hsl(38_92%_50%/0.7)]"
                    }
                  />

                  <CardHeader className="pb-2 pt-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <CardTitle className="text-base leading-snug">
                          {t.title}
                        </CardTitle>

                        {/* Timestamps row */}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5">
                          <span className="flex items-center gap-1 text-xs text-[--color-muted-foreground]">
                            <Clock size={11} />
                            Assigned {formatDateTime(t.created_at)}
                          </span>
                          {t.deadline && (
                            <span className="flex items-center gap-1 text-xs text-[--color-muted-foreground]">
                              <Calendar size={11} />
                              Due {formatDateTime(t.deadline)}
                            </span>
                          )}
                          {t.deadline && t.status === "PENDING" && (
                            <CountdownBadge deadline={t.deadline} />
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 mt-0.5">
                        <Badge variant={cfg.variant as any}>{cfg.label}</Badge>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3 pb-4">
                    {t.description && (
                      <p className="text-sm text-[--color-muted-foreground] leading-relaxed">
                        {t.description}
                      </p>
                    )}

                    {t.guidelines && (
                      <div className="rounded-md border border-[hsl(220_16%_22%)] bg-[hsl(220_16%_11%)] p-3">
                        <div className="flex items-center gap-1.5 mb-2">
                          <ClipboardList
                            size={13}
                            className="text-[--color-muted-foreground]"
                          />
                          <span className="text-xs font-medium text-[--color-muted-foreground] uppercase tracking-wide">
                            Guidelines
                          </span>
                        </div>
                        <p className="text-sm text-[--color-foreground] whitespace-pre-wrap leading-relaxed">
                          {t.guidelines}
                        </p>
                      </div>
                    )}

                    {/* ── Animated score bar ── */}
                    {t.score !== null && <ScoreBar score={t.score} />}

                    <div className="flex gap-2 pt-1 flex-col">
                      <div className="flex gap-2">
                        {t.status !== "PENDING" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openPdf(t.id)}
                            disabled={downloading === t.id}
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
                          className="gap-1"
                        >
                          Details
                          <ArrowRight size={13} />
                        </Button>
                      </div>

                      {/* Upload Widget for PENDING or REVIEW1 tasks, or late-submission-allowed tasks */}
                      {((t.status === "PENDING" || t.status === "REVIEW1") ||
                        (t.allow_late_submission && (t.status === "REVIEW2" || t.status === "COMPLETE" || t.status === "INCOMPLETE"))
                      ) && (
                        <div className="mt-2 text-sm text-[--color-muted-foreground]">
                          {t.status === "REVIEW1" && (
                            <p className="mb-2 text-xs text-[hsl(38_92%_68%)]">
                              You can re-upload your submission while it is
                              still under AI review.
                            </p>
                          )}
                          {t.allow_late_submission && (t.status === "REVIEW2" || t.status === "COMPLETE" || t.status === "INCOMPLETE") && (
                            <p className="mb-2 text-xs text-[hsl(38_92%_68%)]">
                              Late submission is allowed. You may upload a new submission.
                            </p>
                          )}
                          <UploadWidget
                            taskId={t.id}
                            onUploadSuccess={loadTasks}
                          />
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
