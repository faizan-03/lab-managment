"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type TaskReport = {
  id: string;
  title: string;
  deadline: string | null;
  status: "PENDING" | "COMPLETE" | "INCOMPLETE";
};

export default function StudentTaskReportPage() {
  const [tasks, setTasks] = useState<TaskReport[]>([]);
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

  const total = tasks.length;
  const complete = tasks.filter((t) => t.status === "COMPLETE").length;
  const incomplete = tasks.filter((t) => t.status === "INCOMPLETE").length;
  const pending = tasks.filter((t) => t.status === "PENDING").length;

  const statusVariant = (s: string) =>
    s === "COMPLETE"
      ? "success"
      : s === "INCOMPLETE"
        ? "destructive"
        : "secondary";

  if (loading)
    return <p className="text-[--color-muted-foreground]">Loading…</p>;

  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-2xl font-semibold">Task Report</h1>

      {/* Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Total", value: total, cls: "" },
          { label: "Complete", value: complete, cls: "text-green-600" },
          { label: "Incomplete", value: incomplete, cls: "text-red-600" },
          { label: "Pending", value: pending, cls: "text-yellow-600" },
        ].map((s) => (
          <Card key={s.label}>
            <CardContent className="pt-5">
              <p className={`text-2xl font-bold ${s.cls}`}>{s.value}</p>
              <p className="text-xs text-[--color-muted-foreground] mt-1">
                {s.label}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {total > 0 && (
        <p className="text-sm text-[--color-muted-foreground]">
          Completion rate:{" "}
          {total > 0 ? Math.round((complete / total) * 100) : 0}%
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
              {tasks.map((t) => (
                <li
                  key={t.id}
                  className="flex items-center justify-between px-6 py-3"
                >
                  <div>
                    <p className="text-sm font-medium">{t.title}</p>
                    {t.deadline && (
                      <p className="text-xs text-[--color-muted-foreground]">
                        Due {new Date(t.deadline).toLocaleDateString()}
                      </p>
                    )}
                  </div>
                  <Badge variant={statusVariant(t.status)}>{t.status}</Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
