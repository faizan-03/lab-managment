"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatSkeleton, CardSkeleton } from "@/components/ui/skeleton";

type Task = {
  id: string;
  title: string;
  deadline: string | null;
  status: string;
};

type AttendanceRecord = {
  id: string;
  status: string;
  lab_session: { session_date: string; session_number: number };
};

export default function StudentDashboardPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch("/api/student/tasks").then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ tasks?: Task[] }>;
      }),
      fetch("/api/student/attendance").then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ records?: AttendanceRecord[] }>;
      }),
    ])
      .then(([t, a]) => {
        setTasks(t.tasks ?? []);
        setAttendance(a.records ?? []);
      })
      .catch(() => toast.error("Failed to load dashboard"))
      .finally(() => setLoading(false));
  }, []);

  const totalSessions = attendance.length;
  const presentCount = attendance.filter(
    (r) => r.status === "PRESENT" || r.status === "LATE",
  ).length;
  const attendancePct =
    totalSessions > 0 ? Math.round((presentCount / totalSessions) * 100) : null;
  const pendingTasks = tasks.filter((t) => t.status === "PENDING").length;
  const completedTasks = tasks.filter((t) => t.status === "COMPLETE").length;

  const statusVariant = (s: string) =>
    s === "COMPLETE"
      ? "success"
      : s === "INCOMPLETE"
        ? "destructive"
        : "secondary";

  if (loading)
    return (
      <div className="space-y-6 max-w-4xl animate-in fade-in duration-300">
        <div className="h-8 w-36 rounded-lg bg-[hsl(220_16%_18%)] animate-pulse" />
        <StatSkeleton count={3} />
        <CardSkeleton rows={5} />
      </div>
    );

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-[--color-foreground]">
          Dashboard
        </h1>
        <p className="text-sm text-[--color-muted-foreground] mt-1">
          Your lab overview
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <StatCard label="Tasks Assigned" value={tasks.length} />
        <StatCard
          label="Tasks Pending"
          value={pendingTasks}
          color="text-yellow-600"
        />
        <StatCard
          label="Tasks Completed"
          value={completedTasks}
          color="text-green-600"
        />
        <StatCard label="Sessions" value={totalSessions} />
        {attendancePct !== null && (
          <StatCard
            label="Attendance"
            value={`${attendancePct}%`}
            color={attendancePct >= 75 ? "text-green-600" : "text-red-600"}
          />
        )}
      </div>

      {/* Recent tasks */}
      <div>
        <h2 className="text-base font-semibold mb-3">Recent Tasks</h2>
        {tasks.length === 0 ? (
          <p className="text-sm text-[--color-muted-foreground]">
            No tasks assigned yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {tasks.slice(0, 5).map((t) => (
              <li
                key={t.id}
                className="flex items-center justify-between rounded-md border border-[--color-border] px-4 py-3"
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
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  color = "",
}: {
  label: string;
  value: number | string;
  color?: string;
}) {
  return (
    <Card>
      <CardContent className="pt-6">
        <p className={`text-2xl font-bold ${color}`}>{value}</p>
        <p className="text-xs text-[--color-muted-foreground] mt-1">{label}</p>
      </CardContent>
    </Card>
  );
}
