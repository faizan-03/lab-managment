"use client";

import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatSkeleton, TableSkeleton } from "@/components/ui/skeleton";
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
  ChevronUp,
  ChevronDown,
  SlidersHorizontal,
} from "lucide-react";

type FilterStatus = "ALL" | "PRESENT" | "LATE" | "ABSENT";

// Circular ring showing attendance percentage
function AttendanceRing({ pct }: { pct: number }) {
  const r = 52;
  const circ = 2 * Math.PI * r;
  const filled = (pct / 100) * circ;
  const color =
    pct >= 85 ? "#4ade80" : pct >= 75 ? "#facc15" : "#f87171";

  return (
    <div className="flex flex-col items-center justify-center gap-1">
      <svg width="128" height="128" viewBox="0 0 128 128">
        {/* Track */}
        <circle
          cx="64" cy="64" r={r}
          fill="none"
          stroke="hsl(220 16% 18%)"
          strokeWidth="10"
        />
        {/* Fill */}
        <circle
          cx="64" cy="64" r={r}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circ}`}
          strokeDashoffset={circ / 4}
          style={{ transition: "stroke-dasharray 0.8s ease" }}
        />
        <text x="64" y="60" textAnchor="middle" dominantBaseline="middle" fill="white" fontSize="22" fontWeight="700">{pct}%</text>
        <text x="64" y="78" textAnchor="middle" dominantBaseline="middle" fill="hsl(220 10% 55%)" fontSize="10">Attendance</text>
      </svg>
      <span
        className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
          pct >= 75
            ? "bg-green-500/15 text-green-400"
            : "bg-red-500/15 text-red-400"
        }`}
      >
        {pct >= 75 ? "✓ On Track" : "⚠ Below 75%"}
      </span>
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
      label: "Total Sessions",
      value: total,
      icon: <LayoutList size={18} />,
      iconBg: "bg-blue-500/15",
      iconColor: "text-blue-400",
      valueColor: "text-[--color-foreground]",
      border: "border-blue-500/20",
    },
    {
      label: "Present",
      value: present,
      icon: <CheckCircle2 size={18} />,
      iconBg: "bg-green-500/15",
      iconColor: "text-green-400",
      valueColor: "text-green-400",
      border: "border-green-500/20",
    },
    {
      label: "Late",
      value: late,
      icon: <Clock size={18} />,
      iconBg: "bg-yellow-500/15",
      iconColor: "text-yellow-400",
      valueColor: "text-yellow-400",
      border: "border-yellow-500/20",
    },
    {
      label: "Absent",
      value: absent,
      icon: <XCircle size={18} />,
      iconBg: "bg-red-500/15",
      iconColor: "text-red-400",
      valueColor: "text-red-400",
      border: "border-red-500/20",
    },
  ];

  if (loading)
    return (
      <div className="max-w-3xl space-y-4 animate-in fade-in duration-300">
        <div className="h-8 w-48 rounded-lg bg-[hsl(220_16%_18%)] animate-pulse" />
        <StatSkeleton count={4} />
        <TableSkeleton cols={2} rows={6} />
      </div>
    );

  return (
    <ErrorBoundary>
      <div className="max-w-3xl space-y-5">
        {attendanceError ? (
          <ErrorState error={attendanceError} onRetry={refetchAttendance} type="network" />
        ) : (
          <>
            {/* ── Header ───────────────────────────────────────── */}
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <h1 className="text-2xl font-bold tracking-tight">My Attendance</h1>
                {profile && (
                  <p className="text-sm text-[--color-muted-foreground] mt-0.5">
                    {profile.name}
                    {profile.roll_number && (
                      <span className="ml-2 font-medium text-[--color-foreground]">
                        · Roll No: {profile.roll_number}
                      </span>
                    )}
                  </p>
                )}
              </div>
              {streak > 1 && (
                <div className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-orange-500/15 text-orange-400 border border-orange-500/20">
                  <Flame size={13} />
                  {streak}-session streak
                </div>
              )}
            </div>

            {/* ── Stat cards + Ring ────────────────────────────── */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Ring occupies left column */}
              {pct !== null && (
                <Card className="flex items-center justify-center py-4 border-[--color-border] bg-gradient-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)]">
                  <AttendanceRing pct={pct} />
                </Card>
              )}

              {/* 4 stats stacked in 2×2 grid */}
              <div className={`grid grid-cols-2 gap-3 ${pct !== null ? "sm:col-span-2" : "sm:col-span-3"}`}>
                {stats.map((s) => (
                  <Card
                    key={s.label}
                    className={`border bg-gradient-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)] ${s.border} transition-all hover:scale-[1.02]`}
                  >
                    <CardContent className="pt-4 pb-4 px-4">
                      <div className="flex items-center justify-between mb-2">
                        <div className={`p-1.5 rounded-lg ${s.iconBg}`}>
                          <span className={s.iconColor}>{s.icon}</span>
                        </div>
                      </div>
                      <p className={`text-2xl font-bold tabular-nums ${s.valueColor}`}>{s.value}</p>
                      <p className="text-xs text-[--color-muted-foreground] mt-0.5">{s.label}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>

            {/* ── Attendance trend chart ───────────────────────── */}
            {records.length > 0 && <AttendanceChart records={records} />}

            {/* ── Session History ──────────────────────────────── */}
            <Card className="border-[--color-border] bg-linear-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)]">
              <CardHeader className="border-b border-[--color-border]/50 pb-3">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <CardTitle className="text-base flex items-center gap-2">
                    <CalendarDays size={16} className="text-primary" />
                    Session History
                    <span className="text-xs font-normal text-[--color-muted-foreground]">
                      ({filteredRecords.length} shown)
                    </span>
                  </CardTitle>

                  {/* Controls */}
                  <div className="flex items-center gap-2">
                    {/* Filter */}
                    <div className="flex items-center gap-1 bg-[hsl(220_16%_10%)] border border-[--color-border] rounded-lg p-0.5">
                      {(["ALL", "PRESENT", "LATE", "ABSENT"] as FilterStatus[]).map((f) => (
                        <button
                          key={f}
                          onClick={() => setFilter(f)}
                          className={`text-[10px] px-2 py-1 rounded-md transition-all font-medium ${
                            filter === f
                              ? "bg-primary text-white shadow"
                              : "text-[--color-muted-foreground] hover:text-[--color-foreground]"
                          }`}
                        >
                          {f === "ALL" ? "All" : f[0] + f.slice(1).toLowerCase()}
                        </button>
                      ))}
                    </div>

                    {/* Sort toggle */}
                    <button
                      onClick={() => setSortDesc((v) => !v)}
                      title={sortDesc ? "Newest first" : "Oldest first"}
                      className="flex items-center gap-1 text-xs text-[--color-muted-foreground] hover:text-[--color-foreground] transition-colors p-1.5 rounded-md hover:bg-[hsl(220_16%_18%)] border border-[--color-border]"
                    >
                      <SlidersHorizontal size={13} />
                      {sortDesc ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
                    </button>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="p-0">
                {filteredRecords.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center gap-2">
                    <CalendarDays size={32} className="text-[--color-muted-foreground] opacity-40" />
                    <p className="text-sm text-[--color-muted-foreground]">
                      {filter === "ALL" ? "No attendance records yet." : `No ${filter.toLowerCase()} records.`}
                    </p>
                  </div>
                ) : (
                  <ul>
                    {filteredRecords.map((r, idx) => {
                      const isPresent = r.status === "PRESENT";
                      const isLate    = r.status === "LATE";
                      const isAbsent  = r.status === "ABSENT";
                      const rowBg     = idx % 2 === 0 ? "" : "bg-[hsl(220_16%_12%/50%)]";

                      return (
                        <li
                          key={r.id}
                          className={`flex items-center justify-between px-5 py-3.5 transition-colors hover:bg-[hsl(220_16%_16%)] ${rowBg}`}
                        >
                          <div className="flex items-center gap-3">
                            {/* Status dot */}
                            <div
                              className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                                isPresent ? "bg-green-400" : isLate ? "bg-yellow-400" : "bg-red-400"
                              }`}
                            />
                            <div>
                              <p className="text-sm font-medium">
                                {new Date(r.lab_session.session_date).toLocaleDateString("en-GB", {
                                  weekday: "short",
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                })}
                              </p>
                              <p className="text-xs text-[--color-muted-foreground] mt-0.5">
                                Session {r.lab_session.session_number}
                                {isAbsent && (
                                  <span className="ml-1.5 text-red-400">· Missed</span>
                                )}
                                {isLate && (
                                  <span className="ml-1.5 text-yellow-400">· Marked late</span>
                                )}
                              </p>
                            </div>
                          </div>

                          <Badge
                            variant={
                              isPresent ? "success" : isLate ? "secondary" : "destructive"
                            }
                            className="shrink-0 text-xs"
                          >
                            {isPresent ? "Present" : isLate ? "Late" : "Absent"}
                          </Badge>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </ErrorBoundary>
  );
}
