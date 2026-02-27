"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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

type GradeData = {
  taskPct:       number;
  attendancePct: number;
  overallPct:    number;
  letter:        string;
  scoredTasks:   number;
  totalTasks:    number;
  totalSessions: number;
};

type GradeResponse = {
  visible:         boolean;
  showPercentage:  boolean;
  showLetterGrade: boolean;
  grade:           GradeData | null;
};

export default function StudentDashboardPage() {
  const [tasks, setTasks]           = useState<Task[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [gradeInfo, setGradeInfo]   = useState<GradeResponse | null>(null);
  const [loading, setLoading]       = useState(true);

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
      fetch("/api/student/grade").then(async (r) => {
        if (!r.ok) return null;
        return r.json() as Promise<GradeResponse>;
      }),
    ])
      .then(([t, a, g]) => {
        setTasks(t.tasks ?? []);
        setAttendance(a.records ?? []);
        if (g) setGradeInfo(g);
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

      {/* Grade Card — shown only if admin enabled visibility */}
      {gradeInfo?.visible && gradeInfo.grade && (() => {
        const g = gradeInfo.grade;
        const showAny = gradeInfo.showPercentage || gradeInfo.showLetterGrade;

        // Both flags off — show a locked/blurred placeholder
        if (!showAny) {
          return (
            <Card className="relative overflow-hidden">
              <CardHeader className="pb-2 pt-4">
                <CardTitle className="text-sm text-[--color-muted-foreground] font-medium uppercase tracking-wide">
                  Lab Grade
                </CardTitle>
              </CardHeader>
              <CardContent className="pb-4">
                <div className="flex items-center justify-between gap-4 select-none pointer-events-none">
                  <div className="flex items-baseline gap-3 blur-sm opacity-40">
                    <span className="text-3xl font-bold">—%</span>
                    <span className="text-2xl font-bold text-[--color-muted-foreground]">—</span>
                  </div>
                  <div className="text-right text-xs text-[--color-muted-foreground]/40 space-y-0.5 blur-sm">
                    <div>Tasks: —%</div>
                    <div>Attendance: —%</div>
                  </div>
                </div>
                <div className="mt-3 h-1.5 w-full rounded-full bg-[hsl(220_16%_20%)] overflow-hidden blur-sm opacity-40">
                  <div className="h-full w-1/2 rounded-full bg-[hsl(220_16%_40%)]" />
                </div>
                <p className="mt-3 text-center text-xs text-[--color-muted-foreground]">
                  Grade details are currently hidden by your instructor.
                </p>
              </CardContent>
            </Card>
          );
        }

        const letterColor =
          g.letter === "A" ? "text-[hsl(152_60%_60%)]" :
          g.letter === "B" ? "text-[hsl(200_80%_65%)]" :
          g.letter === "C" ? "text-[hsl(38_92%_68%)]"  :
          g.letter === "D" ? "text-[hsl(25_85%_65%)]"  :
                             "text-[hsl(0_72%_70%)]";
        const barColor =
          g.overallPct >= 80 ? "bg-[hsl(152_60%_50%)]" :
          g.overallPct >= 60 ? "bg-[hsl(38_92%_50%)]"  :
                               "bg-[hsl(0_72%_55%)]";
        return (
          <Card>
            <CardHeader className="pb-2 pt-4">
              <CardTitle className="text-sm text-[--color-muted-foreground] font-medium uppercase tracking-wide">
                Lab Grade
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-baseline gap-3">
                  {gradeInfo.showPercentage && (
                    <span className="text-3xl font-bold">{g.overallPct}%</span>
                  )}
                  {gradeInfo.showLetterGrade && (
                    <span className={`text-2xl font-bold ${letterColor}`}>{g.letter}</span>
                  )}
                </div>
                <div className="text-right text-xs text-[--color-muted-foreground] space-y-0.5">
                  <div>Tasks: {g.taskPct}% ({g.scoredTasks}/{g.totalTasks} scored)</div>
                  <div>Attendance: {g.attendancePct}%</div>
                </div>
              </div>
              <div className="mt-3 h-1.5 w-full rounded-full bg-[hsl(220_16%_20%)] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${barColor}`}
                  style={{ width: `${Math.min(g.overallPct, 100)}%` }}
                />
              </div>
            </CardContent>
          </Card>
        );
      })()}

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
