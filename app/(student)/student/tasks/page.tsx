"use client";

import { useEffect, useState } from "react";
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

type Task = {
  id: string;
  title: string;
  description: string | null;
  deadline: string | null;
  guidelines: string | null;
  created_at: string;
  status: "PENDING" | "COMPLETE" | "INCOMPLETE";
  score: number | null;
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

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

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
  urgent: boolean;    // < 6 hours
  label: string;
} {
  const diff = new Date(deadline).getTime() - Date.now();
  if (diff <= 0) {
    return { expired: true, days: 0, hours: 0, minutes: 0, seconds: 0, urgent: false, label: "Expired" };
  }

  const days    = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours   = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  const urgent  = diff < 6 * 60 * 60 * 1000;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0 || days > 0) parts.push(`${hours}h`);
  parts.push(`${minutes}m`);
  if (days === 0) parts.push(`${seconds}s`);

  return { expired: false, days, hours, minutes, seconds, urgent, label: parts.join(" ") };
}

function CountdownBadge({ deadline }: { deadline: string }) {
  const [remaining, setRemaining] = useState(() => getTimeRemaining(deadline));

  useEffect(() => {
    const id = setInterval(() => setRemaining(getTimeRemaining(deadline)), 1000);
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

export default function StudentTasksPage() {
  const router = useRouter();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/student/tasks")
      .then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ tasks?: Task[] }>;
      })
      .then((d) => setTasks(d.tasks ?? []))
      .catch(() => toast.error("Failed to load tasks"))
      .finally(() => setLoading(false));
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
        tasks.map((t) => {
          const cfg = STATUS_CONFIG[t.status];
          return (
            <Card key={t.id} className="overflow-hidden">
              {/* Status accent bar */}
              <div
                className={
                  t.status === "COMPLETE"
                    ? "h-1 bg-[hsl(152_60%_40%/0.7)]"
                    : t.status === "INCOMPLETE"
                      ? "h-1 bg-[hsl(0_72%_58%/0.7)]"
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
                    {t.score !== null && (
                      <span className={[
                        "text-xs font-semibold px-2 py-0.5 rounded-full",
                        t.score >= 3.5 ? "bg-[hsl(152_60%_40%/0.15)] text-[hsl(152_60%_65%)]" :
                        t.score >= 2.5 ? "bg-[hsl(38_92%_50%/0.15)] text-[hsl(38_92%_68%)]"   :
                                         "bg-[hsl(0_72%_58%/0.15)] text-[hsl(0_72%_70%)]",
                      ].join(" ")}>
                        {t.score}/5
                      </span>
                    )}
                    <Badge variant={cfg.variant}>
                      {cfg.label}
                    </Badge>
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
                      <ClipboardList size={13} className="text-[--color-muted-foreground]" />
                      <span className="text-xs font-medium text-[--color-muted-foreground] uppercase tracking-wide">
                        Guidelines
                      </span>
                    </div>
                    <p className="text-sm text-[--color-foreground] whitespace-pre-wrap leading-relaxed">
                      {t.guidelines}
                    </p>
                  </div>
                )}

                <div className="flex gap-2 pt-1">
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
                    View PDF
                  </Button>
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
              </CardContent>
            </Card>
          );
        })
      )}
    </div>
  );
}
