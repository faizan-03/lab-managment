"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { MessageSquare } from "lucide-react";

type TaskReport = {
  id:       string;
  title:    string;
  deadline: string | null;
  status:   "PENDING" | "COMPLETE" | "INCOMPLETE";
  feedback: string | null;
};

const STATUS_CFG = {
  COMPLETE:   { label: "Complete",   variant: "success"     as const },
  INCOMPLETE: { label: "Incomplete", variant: "destructive" as const },
  PENDING:    { label: "Pending",    variant: "warning"     as const },
};

export default function StudentTaskReportPage() {
  const [tasks,   setTasks]   = useState<TaskReport[]>([]);
  const [loading, setLoading] = useState(true);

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
      <h1 className="text-2xl font-semibold">Task Report</h1>

      {/* Summary stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Total",      value: total,      cls: "" },
          { label: "Complete",   value: complete,   cls: "text-[hsl(152_60%_65%)]" },
          { label: "Incomplete", value: incomplete, cls: "text-[hsl(0_72%_70%)]" },
          { label: "Pending",    value: pending,    cls: "text-[hsl(38_92%_68%)]" },
        ].map((s) => (
          <Card key={s.label}>
            <CardContent className="pt-5 pb-4">
              <p className={`text-2xl font-bold ${s.cls}`}>{s.value}</p>
              <p className="text-xs text-[--color-muted-foreground] mt-1">{s.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {total > 0 && (
        <p className="text-sm text-[--color-muted-foreground]">
          Completion rate:{" "}
          <span className="text-[hsl(152_60%_65%)] font-medium">
            {Math.round((complete / total) * 100)}%
          </span>
        </p>
      )}

      {/* Task list */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">All Tasks</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {tasks.length === 0 ? (
            <p className="px-6 py-4 text-sm text-[--color-muted-foreground]">
              No tasks assigned yet.
            </p>
          ) : (
            <ul className="divide-y divide-[--color-border]">
              {tasks.map((t) => {
                const cfg = STATUS_CFG[t.status];
                return (
                  <li key={t.id} className="px-6 py-4 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium">{t.title}</p>
                        {t.deadline && (
                          <p className="text-xs text-[--color-muted-foreground] mt-0.5">
                            Due{" "}
                            {new Date(t.deadline).toLocaleDateString("en-GB", {
                              day: "numeric", month: "short", year: "numeric",
                            })}
                          </p>
                        )}
                      </div>
                      <Badge variant={cfg.variant} className="shrink-0">
                        {cfg.label}
                      </Badge>
                    </div>

                    {/* Feedback — only shown when present */}
                    {t.feedback && (
                      <div className="flex items-start gap-2 rounded-md bg-[hsl(220_16%_11%)] border border-[hsl(220_16%_22%)] px-3 py-2.5">
                        <MessageSquare
                          size={13}
                          className="text-[--color-muted-foreground] shrink-0 mt-0.5"
                        />
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-[--color-muted-foreground] mb-1">
                            Instructor Feedback
                          </p>
                          <p className="text-sm leading-relaxed whitespace-pre-wrap">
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
