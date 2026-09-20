"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatSkeleton, TableSkeleton, Skeleton } from "@/components/ui/skeleton";
import { PageHeader, SectionHeading } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusDot } from "@/components/ui/status-dot";
import { Toolbar } from "@/components/ui/toolbar";
import { Button } from "@/components/ui/button";
import { motion, useReducedMotion } from "framer-motion";
import { rise, stagger } from "@/lib/ui/motion";
import {
  MessageSquare,
  CheckCircle2,
  XCircle,
  Clock,
  ClipboardList,
  AlertTriangle,
  CalendarClock,
  ArrowDownWideNarrow,
  ArrowUpWideNarrow,
} from "lucide-react";

type TaskReport = {
  id:       string;
  title:    string;
  deadline: string | null;
  status:   "PENDING" | "COMPLETE" | "INCOMPLETE";
  feedback: string | null;
};

const STATUS_CFG = {
  COMPLETE:   { label: "Complete",   variant: "success"     as const, tone: "success" as const, icon: <CheckCircle2 size={12} /> },
  INCOMPLETE: { label: "Incomplete", variant: "destructive" as const, tone: "danger"  as const, icon: <XCircle      size={12} /> },
  PENDING:    { label: "Pending",    variant: "warning"     as const, tone: "warning" as const, icon: <Clock        size={12} /> },
};

type FilterVal = "ALL" | "COMPLETE" | "INCOMPLETE" | "PENDING";

const FILTER_LABEL: Record<FilterVal, string> = {
  ALL: "All",
  COMPLETE: "Complete",
  INCOMPLETE: "Incomplete",
  PENDING: "Pending",
};

function deadlineUrgency(deadline: string | null) {
  if (!deadline) return null;
  const diff = new Date(deadline).getTime() - Date.now();
  const days  = diff / 86_400_000;
  if (diff < 0)   return { label: "Overdue",   cls: "text-[hsl(var(--destructive))] font-medium", icon: <AlertTriangle size={11} /> };
  if (days <= 2)  return { label: "Due soon",  cls: "text-[hsl(var(--warning))] font-medium",     icon: <CalendarClock size={11} /> };
  if (days <= 7)  return { label: `${Math.ceil(days)}d left`, cls: "text-[hsl(var(--warning))]",  icon: <CalendarClock size={11} /> };
  return           { label: `${Math.ceil(days)}d left`, cls: "text-[--color-muted-foreground]",   icon: <CalendarClock size={11} /> };
}

export default function StudentTaskReportPage() {
  const [tasks,   setTasks]   = useState<TaskReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter,  setFilter]  = useState<FilterVal>("ALL");
  const [sortDesc, setSortDesc] = useState(true);
  const reduce = useReducedMotion();

  useEffect(() => {
    fetch("/api/student/tasks")
      .then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ tasks?: TaskReport[] }>;
      })
      .then((d) => setTasks(d.tasks ?? []))
      .catch(() => toast.error("Failed to load task report"))
      .finally(() => setLoading(false));
  }, []);

  const total      = tasks.length;
  const complete   = tasks.filter((t) => t.status === "COMPLETE").length;
  const incomplete = tasks.filter((t) => t.status === "INCOMPLETE").length;
  const pending    = tasks.filter((t) => t.status === "PENDING").length;
  const rate       = total > 0 ? Math.round((complete / total) * 100) : 0;

  const filtered = useMemo(() => {
    const base = filter === "ALL" ? tasks : tasks.filter((t) => t.status === filter);
    return base.slice().sort((a, b) => {
      const da = a.deadline ? new Date(a.deadline).getTime() : 0;
      const db = b.deadline ? new Date(b.deadline).getTime() : 0;
      return sortDesc ? db - da : da - db;
    });
  }, [tasks, filter, sortDesc]);

  const stats = [
    {
      label: "Assigned",
      value: total,
      hint: "this term",
      icon: <ClipboardList size={17} />,
      tone: "neutral" as const,
    },
    {
      label: "Complete",
      value: complete,
      hint: total > 0 ? `${rate}% of the term` : "nothing yet",
      icon: <CheckCircle2 size={17} />,
      tone: "success" as const,
    },
    {
      label: "Pending",
      value: pending,
      hint: "awaiting a submission",
      icon: <Clock size={17} />,
      tone: "warning" as const,
    },
    {
      label: "Incomplete",
      value: incomplete,
      hint: "marked down",
      icon: <XCircle size={17} className="text-[hsl(var(--destructive))]" />,
      tone: "neutral" as const,
    },
  ];

  if (loading)
    return (
      <div className="max-w-3xl space-y-6 animate-in fade-in duration-300">
        <div className="space-y-2">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-4 w-60" />
        </div>
        <StatSkeleton count={4} />
        <TableSkeleton cols={3} rows={6} />
      </div>
    );

  return (
    <div className="max-w-3xl space-y-8">
      {/* Header */}
      <PageHeader
        title="Task Report"
        description="Every task of the term, how it was marked, and what your instructor said."
        actions={
          total > 0 ? (
            <Badge
              variant={rate >= 75 ? "success" : "warning"}
              className="px-3 py-1"
            >
              {rate}% complete
            </Badge>
          ) : undefined
        }
      />

      {/* Stat cards */}
      <motion.div
        variants={reduce ? undefined : stagger}
        initial={reduce ? undefined : "hidden"}
        animate={reduce ? undefined : "show"}
        className="grid grid-cols-2 gap-3 sm:grid-cols-4"
      >
        {stats.map((s) => (
          <motion.div key={s.label} variants={reduce ? undefined : rise}>
            <StatCard
              icon={s.icon}
              label={s.label}
              value={s.value}
              hint={s.hint}
              tone={s.tone}
              className="h-full"
            />
          </motion.div>
        ))}
      </motion.div>

      {/* Segmented progress bar */}
      {total > 0 && (
        <div className="space-y-2.5">
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[hsl(var(--surface-3))]">
            {complete   > 0 && <div style={{ width: `${(complete   / total) * 100}%` }} className="bg-[hsl(var(--success))] transition-all duration-700" />}
            {pending    > 0 && <div style={{ width: `${(pending    / total) * 100}%` }} className="bg-[hsl(var(--warning))] transition-all duration-700" />}
            {incomplete > 0 && <div style={{ width: `${(incomplete / total) * 100}%` }} className="bg-[hsl(var(--destructive))] transition-all duration-700" />}
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            <span className="t-caption flex items-center gap-1.5"><StatusDot tone="success" />Complete</span>
            <span className="t-caption flex items-center gap-1.5"><StatusDot tone="warning" />Pending</span>
            <span className="t-caption flex items-center gap-1.5"><StatusDot tone="danger" />Incomplete</span>
          </div>
        </div>
      )}

      {/* Task list */}
      <section className="space-y-3">
        <SectionHeading count={filtered.length}>All tasks</SectionHeading>

        <Toolbar
          end={
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSortDesc((v) => !v)}
              aria-label={sortDesc ? "Sort by earliest deadline" : "Sort by latest deadline"}
              className="h-10 gap-1.5 sm:h-8"
            >
              {sortDesc ? (
                <ArrowDownWideNarrow size={13} />
              ) : (
                <ArrowUpWideNarrow size={13} />
              )}
              {sortDesc ? "Latest" : "Earliest"}
            </Button>
          }
        >
          <div
            role="group"
            aria-label="Filter tasks by status"
            className="flex w-full items-center gap-1 rounded-lg border border-[--color-border] bg-[hsl(var(--surface-1))] p-1 sm:w-auto"
          >
            {(["ALL", "COMPLETE", "INCOMPLETE", "PENDING"] as FilterVal[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                aria-pressed={filter === f}
                className={`h-9 flex-1 rounded-md px-2.5 text-xs font-medium transition-colors sm:flex-none sm:px-3 ${
                  filter === f
                    ? "bg-[hsl(var(--accent-role))] text-white"
                    : "text-[--color-muted-foreground] hover:bg-[hsl(var(--surface-2))] hover:text-[--color-foreground]"
                }`}
              >
                {FILTER_LABEL[f]}
              </button>
            ))}
          </div>
        </Toolbar>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<ClipboardList size={20} />}
            title={filter === "ALL" ? "No tasks yet" : `No ${filter.toLowerCase()} tasks`}
            hint={
              filter === "ALL"
                ? "Your report fills in as your instructor assigns and marks work."
                : "Nothing matches this filter yet."
            }
            action={
              filter === "ALL" ? undefined : (
                <Button variant="outline" onClick={() => setFilter("ALL")}>
                  Show all tasks
                </Button>
              )
            }
          />
        ) : (
          <Card>
            <CardContent className="p-0">
              <ul className="divide-y divide-[--color-border]">
                {filtered.map((t) => {
                  const cfg     = STATUS_CFG[t.status] ?? STATUS_CFG.PENDING;
                  const urgency = t.status !== "COMPLETE" ? deadlineUrgency(t.deadline) : null;
                  return (
                    <li
                      key={t.id}
                      className="space-y-2.5 px-4 py-4 transition-colors hover:bg-[hsl(var(--surface-2))] sm:px-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <span className="mt-1.5">
                            <StatusDot tone={cfg.tone} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium leading-snug text-[--color-foreground]">
                              {t.title}
                            </p>
                            {t.deadline && (
                              <div className={`mt-1 flex items-center gap-1.5 text-xs ${urgency?.cls ?? "text-[--color-muted-foreground]"}`}>
                                {urgency?.icon}
                                <span>
                                  Due {new Date(t.deadline).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                                  {urgency && ` · ${urgency.label}`}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                        <Badge variant={cfg.variant} className="shrink-0 gap-1.5">
                          {cfg.icon}
                          {cfg.label}
                        </Badge>
                      </div>

                      {/* Feedback quote block */}
                      {t.feedback && (
                        <div className="ml-5 rounded-lg border border-[hsl(var(--info-border))] border-l-2 border-l-[hsl(var(--info))] bg-[hsl(var(--info-surface)/0.5)] px-3.5 py-2.5">
                          <div className="mb-1 flex items-center gap-1.5">
                            <MessageSquare size={11} className="text-[hsl(var(--info))]" />
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-[hsl(var(--info))]">
                              Instructor feedback
                            </p>
                          </div>
                          <p className="whitespace-pre-wrap text-xs leading-relaxed text-[--color-foreground]">
                            {t.feedback}
                          </p>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>
        )}
      </section>
    </div>
  );
}
