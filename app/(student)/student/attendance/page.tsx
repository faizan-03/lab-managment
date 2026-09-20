"use client";

import { useState, useMemo } from "react";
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
import { useAttendance, useProfile } from "@/hooks/useStudentData";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import { ErrorState } from "@/components/student/ErrorState";
import { AttendanceChart } from "@/components/student/AttendanceChart";
import {
  CheckCircle2,
  Clock,
  XCircle,
  LayoutList,
  CalendarDays,
  Flame,
  ArrowDownWideNarrow,
  ArrowUpWideNarrow,
} from "lucide-react";

type FilterStatus = "ALL" | "PRESENT" | "LATE" | "ABSENT";

// Circular ring showing attendance percentage
function AttendanceRing({ pct }: { pct: number }) {
  const r = 52;
  const circ = 2 * Math.PI * r;
  const filled = (pct / 100) * circ;
  const color =
    pct >= 85
      ? "hsl(var(--success))"
      : pct >= 75
        ? "hsl(var(--warning))"
        : "hsl(var(--destructive))";

  return (
    <div className="flex flex-col items-center justify-center gap-2.5">
      <svg width="128" height="128" viewBox="0 0 128 128" aria-hidden="true">
        {/* Track */}
        <circle
          cx="64" cy="64" r={r}
          fill="none"
          style={{ stroke: "hsl(var(--surface-3))" }}
          strokeWidth="10"
        />
        {/* Fill */}
        <circle
          cx="64" cy="64" r={r}
          fill="none"
          style={{ stroke: color, transition: "stroke-dasharray 0.8s var(--ease-out)" }}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circ}`}
          strokeDashoffset={circ / 4}
        />
        <text
          x="64" y="59" textAnchor="middle" dominantBaseline="middle"
          style={{ fill: "hsl(var(--foreground))" }}
          fontSize="24" fontWeight="700"
        >
          {pct}%
        </text>
        <text
          x="64" y="79" textAnchor="middle" dominantBaseline="middle"
          style={{ fill: "hsl(var(--muted-foreground))" }}
          fontSize="10"
        >
          attended
        </text>
      </svg>
      <Badge variant={pct >= 75 ? "success" : "destructive"} className="gap-1.5">
        <StatusDot tone={pct >= 75 ? "success" : "danger"} />
        {pct >= 75 ? "On track" : "Below 75%"}
      </Badge>
    </div>
  );
}

// Compute longest current present/late streak
function computeStreak(records: { status: string; lab_session: { session_date: string } }[]) {
  const sorted = [...records].sort(
    (a, b) =>
      new Date(a.lab_session.session_date).getTime() -
      new Date(b.lab_session.session_date).getTime(),
  );
  let streak = 0;
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (sorted[i].status === "ABSENT") break;
    streak++;
  }
  return streak;
}

export default function StudentAttendancePage() {
  const { data: attendanceData, loading: attendanceLoading, error: attendanceError, refetch: refetchAttendance } = useAttendance();
  const { data: profileData, loading: profileLoading } = useProfile();

  const [filter, setFilter] = useState<FilterStatus>("ALL");
  const [sortDesc, setSortDesc] = useState(true);
  const reduce = useReducedMotion();

  const records = attendanceData?.records ?? [];
  const profile = profileData?.user ?? null;
  const loading = attendanceLoading || profileLoading;

  const total   = records.length;
  const present = records.filter((r) => r.status === "PRESENT").length;
  const late    = records.filter((r) => r.status === "LATE").length;
  const absent  = records.filter((r) => r.status === "ABSENT").length;
  const pct     = total > 0 ? Math.round(((present + late) / total) * 100) : null;
  const streak  = computeStreak(records);

  const filteredRecords = useMemo(() => {
    const base = filter === "ALL" ? records : records.filter((r) => r.status === filter);
    return base.slice().sort((a, b) => {
      const diff =
        new Date(b.lab_session.session_date).getTime() -
        new Date(a.lab_session.session_date).getTime();
      return sortDesc ? diff : -diff;
    });
  }, [records, filter, sortDesc]);

  const stats = [
    {
      label: "Sessions",
      value: total,
      hint: "held so far",
      icon: <LayoutList size={17} />,
      tone: "neutral" as const,
    },
    {
      label: "Present",
      value: present,
      hint: "on time",
      icon: <CheckCircle2 size={17} />,
      tone: "success" as const,
    },
    {
      label: "Late",
      value: late,
      hint: "still counted",
      icon: <Clock size={17} />,
      tone: "warning" as const,
    },
    {
      label: "Absent",
      value: absent,
      hint: "missed",
      icon: <XCircle size={17} />,
      tone: "neutral" as const,
    },
  ];

  if (loading)
    return (
      <div className="max-w-3xl space-y-6 animate-in fade-in duration-300">
        <div className="space-y-2">
          <Skeleton className="h-7 w-44" />
          <Skeleton className="h-4 w-56" />
        </div>
        <StatSkeleton count={4} />
        <TableSkeleton cols={2} rows={6} />
      </div>
    );

  return (
    <ErrorBoundary>
      <div className="max-w-3xl space-y-8">
        {attendanceError ? (
          <>
            <PageHeader title="My Attendance" />
            <ErrorState error={attendanceError} onRetry={refetchAttendance} type="network" />
          </>
        ) : (
          <>
            {/* ── Header ───────────────────────────────────────── */}
            <PageHeader
              title="My Attendance"
              description={
                profile
                  ? `${profile.name}${profile.roll_number ? ` · Roll No ${profile.roll_number}` : ""}`
                  : "Every lab session, and where you stood in it."
              }
              actions={
                streak > 1 ? (
                  <Badge variant="warning" className="gap-1.5 px-3 py-1">
                    <Flame size={12} />
                    {streak}-session streak
                  </Badge>
                ) : undefined
              }
            />

            {/* ── Ring + stats ─────────────────────────────────── */}
            <motion.div
              variants={reduce ? undefined : stagger}
              initial={reduce ? undefined : "hidden"}
              animate={reduce ? undefined : "show"}
              className="grid grid-cols-1 gap-4 sm:grid-cols-3"
            >
              {pct !== null && (
                <motion.div variants={reduce ? undefined : rise}>
                  <Card className="flex h-full items-center justify-center py-6">
                    <AttendanceRing pct={pct} />
                  </Card>
                </motion.div>
              )}

              <div
                className={`grid grid-cols-2 gap-3 ${pct !== null ? "sm:col-span-2" : "sm:col-span-3"}`}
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
              </div>
            </motion.div>

            {/* ── Attendance trend chart ───────────────────────── */}
            {records.length > 0 && (
              <section className="space-y-3">
                <SectionHeading>Trend by month</SectionHeading>
                <AttendanceChart records={records} />
              </section>
            )}

            {/* ── Session History ──────────────────────────────── */}
            <section className="space-y-3">
              <SectionHeading count={filteredRecords.length}>
                Session history
              </SectionHeading>

              <Toolbar
                end={
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSortDesc((v) => !v)}
                    aria-label={sortDesc ? "Sort oldest first" : "Sort newest first"}
                    className="h-10 gap-1.5 sm:h-8"
                  >
                    {sortDesc ? (
                      <ArrowDownWideNarrow size={13} />
                    ) : (
                      <ArrowUpWideNarrow size={13} />
                    )}
                    {sortDesc ? "Newest" : "Oldest"}
                  </Button>
                }
              >
                <div
                  role="group"
                  aria-label="Filter sessions by status"
                  className="flex w-full items-center gap-1 rounded-lg border border-[--color-border] bg-[hsl(var(--surface-1))] p-1 sm:w-auto"
                >
                  {(["ALL", "PRESENT", "LATE", "ABSENT"] as FilterStatus[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFilter(f)}
                      aria-pressed={filter === f}
                      className={`h-9 flex-1 rounded-md px-3 text-xs font-medium transition-colors sm:flex-none ${
                        filter === f
                          ? "bg-[hsl(var(--accent-role))] text-white"
                          : "text-[--color-muted-foreground] hover:bg-[hsl(var(--surface-2))] hover:text-[--color-foreground]"
                      }`}
                    >
                      {f === "ALL" ? "All" : f[0] + f.slice(1).toLowerCase()}
                    </button>
                  ))}
                </div>
              </Toolbar>

              {filteredRecords.length === 0 ? (
                <EmptyState
                  icon={<CalendarDays size={20} />}
                  title={
                    filter === "ALL"
                      ? "No sessions recorded yet"
                      : `No ${filter.toLowerCase()} sessions`
                  }
                  hint={
                    filter === "ALL"
                      ? "Attendance appears here once your class admin marks the first lab session."
                      : "Nothing matches this filter yet."
                  }
                  action={
                    filter === "ALL" ? undefined : (
                      <Button variant="outline" onClick={() => setFilter("ALL")}>
                        Show all sessions
                      </Button>
                    )
                  }
                />
              ) : (
                <Card>
                  <CardContent className="p-0">
                    <ul className="divide-y divide-[--color-border]">
                      {filteredRecords.map((r) => {
                        const isPresent = r.status === "PRESENT";
                        const isLate    = r.status === "LATE";
                        const isAbsent  = r.status === "ABSENT";

                        return (
                          <li
                            key={r.id}
                            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-4 transition-colors hover:bg-[hsl(var(--surface-2))] sm:px-5"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <StatusDot
                                tone={isPresent ? "success" : isLate ? "warning" : "danger"}
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-[--color-foreground]">
                                  {new Date(r.lab_session.session_date).toLocaleDateString("en-GB", {
                                    weekday: "short",
                                    day: "numeric",
                                    month: "short",
                                    year: "numeric",
                                  })}
                                </p>
                                <p className="t-caption mt-0.5">
                                  Session {r.lab_session.session_number}
                                  {isAbsent && " · missed"}
                                  {isLate && " · marked late"}
                                </p>
                              </div>
                            </div>

                            <Badge
                              variant={
                                isPresent ? "success" : isLate ? "warning" : "destructive"
                              }
                              className="shrink-0"
                            >
                              {isPresent ? "Present" : isLate ? "Late" : "Absent"}
                            </Badge>
                          </li>
                        );
                      })}
                    </ul>
                  </CardContent>
                </Card>
              )}
            </section>
          </>
        )}
      </div>
    </ErrorBoundary>
  );
}
