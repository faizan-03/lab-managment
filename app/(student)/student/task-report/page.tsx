"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import {
  MessageSquare,
  CheckCircle2,
  XCircle,
  Clock,
  ClipboardList,
  AlertTriangle,
  CalendarClock,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

type TaskReport = {
  id:       string;
  title:    string;
  deadline: string | null;
  status:   "PENDING" | "COMPLETE" | "INCOMPLETE";
  feedback: string | null;
};

const STATUS_CFG = {
  COMPLETE:   { label: "Complete",   variant: "success"     as const, icon: <CheckCircle2 size={14} className="text-green-400" />,   dot: "bg-green-400" },
  INCOMPLETE: { label: "Incomplete", variant: "destructive" as const, icon: <XCircle       size={14} className="text-red-400"   />,   dot: "bg-red-400"   },
  PENDING:    { label: "Pending",    variant: "warning"     as const, icon: <Clock          size={14} className="text-yellow-400"/>,   dot: "bg-yellow-400"},
};

type FilterVal = "ALL" | "COMPLETE" | "INCOMPLETE" | "PENDING";

function deadlineUrgency(deadline: string | null) {
  if (!deadline) return null;
  const diff = new Date(deadline).getTime() - Date.now();
  const days  = diff / 86_400_000;
  if (diff < 0)   return { label: "Overdue",   cls: "text-red-400",    icon: <AlertTriangle size={11} className="text-red-400"    /> };
  if (days <= 2)  return { label: "Due soon",  cls: "text-orange-400", icon: <CalendarClock  size={11} className="text-orange-400" /> };
  if (days <= 7)  return { label: `${Math.ceil(days)}d left`, cls: "text-yellow-400", icon: <CalendarClock size={11} className="text-yellow-400" /> };
  return           { label: `${Math.ceil(days)}d left`, cls: "text-[--color-muted-foreground]", icon: <CalendarClock size={11} /> };
}

export default function StudentTaskReportPage() {
  const [tasks,   setTasks]   = useState<TaskReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter,  setFilter]  = useState<FilterVal>("ALL");
  const [sortDesc, setSortDesc] = useState(true);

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
    { label: "Total",      value: total,      icon: <ClipboardList size={18} />, iconBg: "bg-blue-500/15",    iconColor: "text-blue-400",    vc: "",                        border: "border-blue-500/20"    },
    { label: "Complete",   value: complete,   icon: <CheckCircle2  size={18} />, iconBg: "bg-green-500/15",   iconColor: "text-green-400",   vc: "text-green-400",          border: "border-green-500/20"   },
    { label: "Incomplete", value: incomplete, icon: <XCircle       size={18} />, iconBg: "bg-red-500/15",     iconColor: "text-red-400",     vc: "text-red-400",            border: "border-red-500/20"     },
    { label: "Pending",    value: pending,    icon: <Clock         size={18} />, iconBg: "bg-yellow-500/15",  iconColor: "text-yellow-400",  vc: "text-yellow-400",         border: "border-yellow-500/20"  },
  ];

  if (loading)
    return (
      <div className="max-w-3xl space-y-4 animate-in fade-in duration-300">
        <div className="h-8 w-40 rounded-lg bg-[hsl(220_16%_18%)] animate-pulse" />
        <StatSkeleton count={4} />
        <TableSkeleton cols={3} rows={6} />
      </div>
    );

  return (
    <div className="max-w-3xl space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h1 className="text-2xl font-bold tracking-tight">Task Report</h1>
        {total > 0 && (
          <span
            className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
              rate >= 75 ? "bg-green-500/15 text-green-400 border border-green-500/20"
                        : "bg-yellow-500/15 text-yellow-400 border border-yellow-500/20"
            }`}
          >
            {rate}% Complete
          </span>
        )}
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {stats.map((s) => (
          <Card
            key={s.label}
            className={`border bg-linear-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)] ${s.border} transition-all hover:scale-[1.02]`}
          >
            <CardContent className="pt-4 pb-4 px-4">
              <div className={`p-1.5 rounded-lg ${s.iconBg} w-fit mb-2`}>
                <span className={s.iconColor}>{s.icon}</span>
              </div>
              <p className={`text-2xl font-bold tabular-nums ${s.vc}`}>{s.value}</p>
              <p className="text-xs text-[--color-muted-foreground] mt-0.5">{s.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Segmented progress bar */}
      {total > 0 && (
        <div className="space-y-2">
          <div className="flex h-3 rounded-full overflow-hidden w-full bg-[hsl(220_16%_18%)]">
            {complete   > 0 && <div style={{ width: `${(complete   / total) * 100}%` }} className="bg-green-400  transition-all duration-700" />}
            {pending    > 0 && <div style={{ width: `${(pending    / total) * 100}%` }} className="bg-yellow-400 transition-all duration-700" />}
            {incomplete > 0 && <div style={{ width: `${(incomplete / total) * 100}%` }} className="bg-red-400   transition-all duration-700" />}
          </div>
          <div className="flex gap-4 text-[10px] text-[--color-muted-foreground]">
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-green-400" />Complete</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-yellow-400" />Pending</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-red-400" />Incomplete</span>
          </div>
        </div>
      )}

      {/* Task list */}
      <Card className="border-[--color-border] bg-linear-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)]">
        <CardHeader className="border-b border-[--color-border]/50 pb-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <CardTitle className="text-base flex items-center gap-2">
              <ClipboardList size={15} className="text-primary" />
              All Tasks
              <span className="text-xs font-normal text-[--color-muted-foreground]">
                ({filtered.length} shown)
              </span>
            </CardTitle>

            {/* Controls */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-0.5 bg-[hsl(220_16%_10%)] border border-[--color-border] rounded-lg p-0.5">
                {(["ALL", "COMPLETE", "INCOMPLETE", "PENDING"] as FilterVal[]).map((f) => (
                  <button
                    key={f}
                    onClick={() => setFilter(f)}
                    className={`text-[10px] px-2 py-1 rounded-md transition-all font-medium ${
                      filter === f
                        ? "bg-primary text-white shadow"
                        : "text-[--color-muted-foreground] hover:text-[--color-foreground]"
                    }`}
                  >
                    {f === "ALL" ? "All" : f === "COMPLETE" ? "Done" : f === "INCOMPLETE" ? "Miss" : "Pend"}
                  </button>
                ))}
              </div>
              <button
                onClick={() => setSortDesc((v) => !v)}
                title={sortDesc ? "Newest deadline first" : "Oldest deadline first"}
                className="flex items-center gap-1 text-xs text-[--color-muted-foreground] hover:text-[--color-foreground] p-1.5 rounded-md hover:bg-[hsl(220_16%_18%)] border border-[--color-border]"
              >
                <SlidersHorizontal size={13} />
                {sortDesc ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
              </button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 gap-2">
              <ClipboardList size={32} className="text-[--color-muted-foreground] opacity-40" />
              <p className="text-sm text-[--color-muted-foreground]">No tasks to display.</p>
            </div>
          ) : (
            <ul>
              {filtered.map((t, idx) => {
                const cfg     = STATUS_CFG[t.status] ?? STATUS_CFG.PENDING;
                const urgency = t.status !== "COMPLETE" ? deadlineUrgency(t.deadline) : null;
                const rowBg   = idx % 2 === 0 ? "" : "bg-[hsl(220_16%_12%/50%)]";
                return (
                  <li
                    key={t.id}
                    className={`px-5 py-4 space-y-2 transition-colors hover:bg-[hsl(220_16%_16%)] cursor-pointer ${rowBg}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 flex-1 min-w-0">
                        {/* Status dot */}
                        <div className={`h-2.5 w-2.5 rounded-full shrink-0 mt-1.5 ${cfg.dot}`} />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium leading-snug">{t.title}</p>
                          {t.deadline && (
                            <div className="flex items-center gap-1 mt-0.5">
                              {urgency?.icon}
                              <span className={`text-xs ${urgency?.cls ?? "text-[--color-muted-foreground]"}`}>
                                Due {new Date(t.deadline).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                                {urgency && ` · ${urgency.label}`}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                      <Badge variant={cfg.variant} className="shrink-0 text-xs flex items-center gap-1">
                        {cfg.icon}{cfg.label}
                      </Badge>
                    </div>

                    {/* Feedback quote block */}
                    {t.feedback && (
                      <div className="ml-5 flex items-start gap-0 rounded-lg overflow-hidden">
                        <div className="w-0.5 shrink-0 self-stretch bg-[hsl(var(--primary)/50%)]" />
                        <div className="flex-1 bg-[hsl(220_16%_10%)] border border-[hsl(220_16%_20%)] border-l-0 rounded-r-lg px-3 py-2">
                          <div className="flex items-center gap-1.5 mb-1">
                            <MessageSquare size={11} className="text-primary" />
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-primary">
                              Instructor Feedback
                            </p>
                          </div>
                          <p className="text-xs leading-relaxed text-[--color-muted-foreground] whitespace-pre-wrap">
                            {t.feedback}
                          </p>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
