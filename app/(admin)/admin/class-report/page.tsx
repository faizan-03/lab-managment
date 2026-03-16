"use client";

import { useEffect, useState, useMemo } from "react";
import { toast } from "sonner";
import {
  Users,
  CalendarDays,
  BookOpen,
  CheckCircle2,
  XCircle,
  Clock,
  ChevronDown,
  BarChart3,
  UserCheck,
  Loader2,
  Search,
  GraduationCap,
  Download,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CardSkeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { Section } from "@/hooks/useAdminData";

// ── Types ──────────────────────────────────────────────────────────────────────

type TaskMeta = { id: string; title: string; deadline: string };

type StudentRow = {
  id:         string;
  name:       string;
  email:      string;
  rollNumber: string | null;
  role:       "STUDENT" | "CLASSADMIN";
  attendance: { present: number; late: number; absent: number; total: number };
  tasks:      { complete: number; incomplete: number; pending: number; total: number };
  taskDetails: Record<string, { status: string; score: number | null }>; // taskId → { status, score }
  grade: {
    taskPct:       number;
    attendancePct: number;
    overallPct:    number;
    letter:        string;
    scoredTasks:   number;
    totalTasks:    number;
    totalSessions: number;
  };
};

type Overall = {
  totalMembers:    number;
  totalSessions:   number;
  totalTasks:      number;
  totalPresent:    number;
  totalLate:       number;
  totalAbsent:     number;
  totalComplete:   number;
  totalIncomplete: number;
  totalPending:    number;
};

type Report = {
  section:  Section;
  students: StudentRow[];
  tasks:    TaskMeta[];
  overall:  Overall;
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function pct(val: number, total: number) {
  if (total === 0) return "—";
  return `${Math.round((val / total) * 100)}%`;
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric", month: "short", year: "numeric",
  });
}

function statusColor(status: string) {
  if (status === "COMPLETE")   return "text-[hsl(152_60%_60%)]";
  if (status === "INCOMPLETE") return "text-[hsl(0_72%_65%)]";
  return "text-[--color-muted-foreground]";
}

function statusSymbol(status: string) {
  if (status === "COMPLETE")   return "✓";
  if (status === "INCOMPLETE") return "✗";
  return "–";
}

function StatCard({ icon, label, value, sub }: {
  icon: React.ReactNode; label: string; value: string | number; sub?: string;
}) {
  return (
    <div className="rounded-lg border border-[--color-border] bg-[hsl(220_16%_11%)] px-4 py-3 flex items-center gap-3">
      <div className="shrink-0 text-[--color-muted-foreground]">{icon}</div>
      <div>
        <p className="text-xs text-[--color-muted-foreground]">{label}</p>
        <p className="text-xl font-semibold leading-tight">{value}</p>
        {sub && <p className="text-[10px] text-[--color-muted-foreground]">{sub}</p>}
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function ClassReportPage() {
  const [sections,         setSections]         = useState<Section[]>([]);
  const [sectionsLoading,  setSectionsLoading]  = useState(true);
  const [selectedId,       setSelectedId]       = useState<string>("");
  const [report,           setReport]           = useState<Report | null>(null);
  const [reportLoading,    setReportLoading]    = useState(false);
  const [studentSearch,    setStudentSearch]    = useState("");
  const [isDownloading,    setIsDownloading]    = useState(false);

  // Load available sections
  useEffect(() => {
    fetch("/api/admin/sections")
      .then((r) => r.json() as Promise<{ sections?: Section[] }>)
      .then((d) => {
        const secs = d.sections ?? [];
        setSections(secs);
        if (secs.length > 0) setSelectedId(secs[0]!.id);
      })
      .catch(() => toast.error("Failed to load sections"))
      .finally(() => setSectionsLoading(false));
  }, []);

  // Load report when section changes
  useEffect(() => {
    if (!selectedId) return;
    setReport(null);
    setStudentSearch("");
    setReportLoading(true);
    fetch(`/api/admin/sections/${selectedId}/report`)
      .then((r) => r.json() as Promise<Report & { error?: string }>)
      .then((d) => {
        if ("error" in d) { toast.error(d.error); return; }
        setReport(d);
      })
      .catch(() => toast.error("Failed to load report"))
      .finally(() => setReportLoading(false));
  }, [selectedId]);

  const ov = report?.overall;

  // Filter students by search query (name, roll number, or email)
  const displayStudents = useMemo(() => {
    if (!report) return [];
    const q = studentSearch.trim().toLowerCase();
    if (!q) return report.students;
    return report.students.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.rollNumber ?? "").toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q),
    );
  }, [report, studentSearch]);

  async function handleDownloadClassReport() {
    if (!report) return;
    setIsDownloading(true);
    try {
      const { generateClassReport } = await import("@/lib/pdf/reports");

      const students = report.students.map((s) => ({
        name: s.name,
        rollNumber: s.rollNumber,
        taskScores: s.taskDetails,
        attendance: s.attendance,
        taskPct: s.grade.taskPct,
        attendancePct: s.grade.attendancePct,
        overallPct: s.grade.overallPct,
        grade: s.grade.letter,
      }));

      await generateClassReport({
        section: report.section,
        tasks: report.tasks,
        students,
        generatedAt: new Date(),
      });
    } catch {
      toast.error("Failed to generate PDF");
    } finally {
      setIsDownloading(false);
    }
  }

  return (
    <div className="max-w-7xl pb-10 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2">
            <BarChart3 size={22} className="text-[--color-primary]" />
            Class Report
          </h1>
          <p className="text-sm text-[--color-muted-foreground] mt-0.5">
            Full attendance &amp; task summary for a section
          </p>
        </div>

        {/* Section selector + Download */}
        <div className="flex items-end gap-3">
          {sectionsLoading ? (
            <div className="h-9 w-44 animate-pulse rounded-md bg-[hsl(220_16%_18%)]" />
          ) : sections.length === 0 ? (
            <p className="text-sm text-[--color-destructive]">No sections found</p>
          ) : (
            <div className="relative">
              <select
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="h-9 w-52 appearance-none rounded-md border border-[--color-input] bg-[hsl(220_16%_11%)] pl-3 pr-8 text-sm text-[--color-foreground] focus:outline-none focus:ring-1 focus:ring-[--color-ring]"
                style={{ colorScheme: "dark" }}
              >
                {sections.map((s) => (
                  <option key={s.id} value={s.id} style={{ background: "hsl(220 16% 11%)" }}>
                    {s.name} — {s.batch}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[--color-muted-foreground]" />
            </div>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={handleDownloadClassReport}
            disabled={!report || reportLoading || isDownloading}
            className="gap-1"
          >
            <Download size={14} /> Download PDF
          </Button>
        </div>
      </div>

      {/* Loading */}
      {reportLoading && (
        <div className="space-y-4 animate-in fade-in duration-300">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-20 animate-pulse rounded-lg bg-[hsl(220_16%_14%)]" />
            ))}
          </div>
          <CardSkeleton rows={5} />
        </div>
      )}

      {/* Report content */}
      {!reportLoading && report && ov && (
        <>
          {/* ── Overall Stats ── */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard icon={<Users size={18} />}      label="Members"       value={ov.totalMembers} />
            <StatCard icon={<CalendarDays size={18} />} label="Total Sessions" value={ov.totalSessions} />
            <StatCard icon={<BookOpen size={18} />}   label="Total Tasks"   value={ov.totalTasks} />
            <StatCard icon={<UserCheck size={18} />}  label="Avg Attendance"
              value={ov.totalSessions > 0
                ? `${Math.round(((ov.totalPresent + ov.totalLate) / (ov.totalMembers * ov.totalSessions || 1)) * 100)}%`
                : "—"}
              sub={`${ov.totalPresent} present · ${ov.totalLate} late · ${ov.totalAbsent} absent`}
            />
          </div>

          {/* Task overall strip */}
          {ov.totalTasks > 0 && (
            <div className="flex flex-wrap gap-3">
              <span className="flex items-center gap-1.5 rounded-full border border-[hsl(152_60%_40%/0.4)] bg-[hsl(152_60%_40%/0.08)] px-3 py-1 text-xs font-medium text-[hsl(152_60%_65%)]">
                <CheckCircle2 size={13} /> {ov.totalComplete} Complete
              </span>
              <span className="flex items-center gap-1.5 rounded-full border border-[hsl(0_72%_58%/0.4)] bg-[hsl(0_72%_58%/0.08)] px-3 py-1 text-xs font-medium text-[hsl(0_72%_68%)]">
                <XCircle size={13} /> {ov.totalIncomplete} Incomplete
              </span>
              <span className="flex items-center gap-1.5 rounded-full border border-[hsl(38_92%_50%/0.4)] bg-[hsl(38_92%_50%/0.08)] px-3 py-1 text-xs font-medium text-[hsl(38_92%_68%)]">
                <Clock size={13} /> {ov.totalPending} Pending
              </span>
            </div>
          )}

          {/* ── Student search bar ── */}
          <div className="flex items-center gap-3">
            <div className="relative flex-1 max-w-xs">
              <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[--color-muted-foreground]" />
              <Input
                placeholder="Search students by name, roll no. or email…"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                className="h-8 pl-7 text-sm"
              />
            </div>
            {studentSearch.trim() && (
              <span className="text-xs text-[--color-muted-foreground]">
                {displayStudents.length} of {report.students.length} student{report.students.length !== 1 ? "s" : ""}
              </span>
            )}
          </div>

          {/* ── Attendance Table ── */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <CalendarDays size={16} className="text-[--color-primary]" />
                Attendance Summary
                <span className="text-xs font-normal text-[--color-muted-foreground]">
                  ({ov.totalSessions} session{ov.totalSessions !== 1 ? "s" : ""})
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {ov.totalSessions === 0 ? (
                <p className="px-5 py-4 text-sm text-[--color-muted-foreground]">
                  No lab sessions recorded yet for this section.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[--color-border] bg-[hsl(220_16%_10%)]">
                        <th className="sticky left-0 z-10 bg-[hsl(220_16%_10%)] px-4 py-2.5 text-left text-xs font-medium text-[--color-muted-foreground] uppercase tracking-wide whitespace-nowrap">Name</th>
                        {["Roll No.", "Present", "Late", "Absent", "Attended", "Rate"].map((h, i) => (
                          <th
                            key={i}
                            className="px-4 py-2.5 text-left text-xs font-medium text-[--color-muted-foreground] uppercase tracking-wide whitespace-nowrap"
                          >{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[--color-border]">
                      {displayStudents.map((s) => {
                        const attended = s.attendance.present + s.attendance.late;
                        return (
                          <tr key={s.id} className="hover:bg-[hsl(220_16%_12%)] transition-colors">
                            <td className="sticky left-0 z-10 bg-[hsl(220_16%_13%)] px-4 py-3 font-medium whitespace-nowrap">{s.name}</td>
                            <td className="px-4 py-3 text-xs text-[--color-muted-foreground] whitespace-nowrap">
                              {s.rollNumber ?? "—"}
                            </td>
                            <td className="px-4 py-3">
                              <span className="text-[hsl(152_60%_60%)] font-medium">{s.attendance.present}</span>
                            </td>
                            <td className="px-4 py-3">
                              <span className="text-[hsl(38_92%_68%)] font-medium">{s.attendance.late}</span>
                            </td>
                            <td className="px-4 py-3">
                              <span className="text-[hsl(0_72%_68%)] font-medium">{s.attendance.absent}</span>
                            </td>
                            <td className="px-4 py-3 text-[--color-muted-foreground]">
                              {attended}/{s.attendance.total}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <div className="h-1.5 w-20 rounded-full bg-[hsl(220_16%_20%)] overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-[hsl(152_60%_50%)]"
                                    style={{ width: `${s.attendance.total > 0 ? (attended / s.attendance.total) * 100 : 0}%` }}
                                  />
                                </div>
                                <span className="text-xs text-[--color-muted-foreground]">
                                  {pct(attended, s.attendance.total)}
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* ── Task Summary Table ── */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <BookOpen size={16} className="text-[--color-primary]" />
                Task Summary
                <span className="text-xs font-normal text-[--color-muted-foreground]">
                  ({ov.totalTasks} task{ov.totalTasks !== 1 ? "s" : ""} assigned)
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {ov.totalTasks === 0 ? (
                <p className="px-5 py-4 text-sm text-[--color-muted-foreground]">
                  No tasks assigned to this section yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[--color-border] bg-[hsl(220_16%_10%)]">
                        <th className="sticky left-0 z-10 bg-[hsl(220_16%_10%)] px-4 py-2.5 text-left text-xs font-medium text-[--color-muted-foreground] uppercase tracking-wide">Name</th>
                        <th className="px-4 py-2.5 text-left text-xs font-medium text-[--color-muted-foreground] uppercase tracking-wide">Roll No.</th>
                        <th className="px-4 py-2.5 text-left text-xs font-medium text-[--color-muted-foreground] uppercase tracking-wide">Complete</th>
                        <th className="px-4 py-2.5 text-left text-xs font-medium text-[--color-muted-foreground] uppercase tracking-wide">Incomplete</th>
                        <th className="px-4 py-2.5 text-left text-xs font-medium text-[--color-muted-foreground] uppercase tracking-wide">Pending</th>
                        <th className="px-4 py-2.5 text-left text-xs font-medium text-[--color-muted-foreground] uppercase tracking-wide">Rate</th>
                        {/* Per-task columns */}
                        {report.tasks.map((t) => (
                          <th key={t.id} className="px-3 py-2.5 text-center text-[10px] font-medium text-[--color-muted-foreground] uppercase tracking-wide max-w-20">
                            <div className="truncate max-w-20" title={t.title}>{t.title}</div>
                            <div className="text-[9px] font-normal mt-0.5 text-[--color-muted-foreground]/70">{fmtDate(t.deadline)}</div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[--color-border]">
                      {displayStudents.map((s) => (
                          <tr key={s.id} className="hover:bg-[hsl(220_16%_12%)] transition-colors">
                            <td className="sticky left-0 z-10 bg-[hsl(220_16%_13%)] px-4 py-3 font-medium whitespace-nowrap">{s.name}</td>
                            <td className="px-4 py-3 text-xs text-[--color-muted-foreground] whitespace-nowrap">
                              {s.rollNumber ?? "—"}
                            </td>
                            <td className="px-4 py-3">
                              <span className="text-[hsl(152_60%_60%)] font-medium">{s.tasks.complete}</span>
                            </td>
                            <td className="px-4 py-3">
                              <span className="text-[hsl(0_72%_68%)] font-medium">{s.tasks.incomplete}</span>
                            </td>
                            <td className="px-4 py-3">
                              <span className="text-[hsl(38_92%_68%)] font-medium">{s.tasks.pending}</span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <div className="h-1.5 w-20 rounded-full bg-[hsl(220_16%_20%)] overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-[hsl(152_60%_50%)]"
                                    style={{ width: `${s.tasks.total > 0 ? (s.tasks.complete / s.tasks.total) * 100 : 0}%` }}
                                  />
                                </div>
                                <span className="text-xs text-[--color-muted-foreground]">
                                  {pct(s.tasks.complete, s.tasks.total)}
                                </span>
                              </div>
                            </td>
                            {/* Per-task status cells */}
                            {report.tasks.map((t) => {
                              const detail = s.taskDetails[t.id];
                              const st = detail?.status ?? "PENDING";
                              const sc = detail?.score ?? null;
                              return (
                                <td key={t.id} className="px-3 py-3 text-center">
                                  <span className={`text-base font-bold ${statusColor(st)}`} title={st}>
                                    {statusSymbol(st)}
                                  </span>
                                  {sc !== null && (
                                    <div className="text-[10px] text-[--color-muted-foreground] mt-0.5">{sc}/5</div>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* ── Grades Summary Table ── */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <GraduationCap size={16} className="text-[--color-primary]" />
                Grades Summary
                <span className="text-xs font-normal text-[--color-muted-foreground]">
                  (60% Tasks · 40% Attendance)
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {displayStudents.length === 0 ? (
                <p className="px-5 py-4 text-sm text-[--color-muted-foreground]">
                  {report.students.length === 0
                    ? "No students in this section."
                    : "No students match your search."}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[--color-border] bg-[hsl(220_16%_10%)]">
                        {["Roll No.", "Name", "Task %", "Attend %", "Overall %", "Grade"].map((h, i) => (
                          <th
                            key={i}
                            className={[
                              "px-4 py-2.5 text-xs font-medium text-[--color-muted-foreground] uppercase tracking-wide whitespace-nowrap",
                              i === 0 ? "text-left" : i === 1 ? "text-left" : "text-center",
                            ].join(" ")}
                          >{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[--color-border]">
                      {displayStudents.map((s) => {
                        const g = s.grade;
                        const letterColor =
                          g.letter === "A" ? "text-[hsl(152_60%_65%)]" :
                          g.letter === "B" ? "text-[hsl(200_80%_65%)]" :
                          g.letter === "C" ? "text-[hsl(38_92%_68%)]"  :
                          g.letter === "D" ? "text-[hsl(25_85%_65%)]"  :
                                             "text-[hsl(0_72%_70%)]";
                        const overallColor =
                          g.overallPct >= 80 ? "text-[hsl(152_60%_65%)]" :
                          g.overallPct >= 60 ? "text-[hsl(38_92%_68%)]"  :
                                               "text-[hsl(0_72%_68%)]";
                        return (
                          <tr key={s.id} className="hover:bg-[hsl(220_16%_12%)] transition-colors">
                            <td className="px-4 py-3 text-xs text-[--color-muted-foreground] whitespace-nowrap">
                              {s.rollNumber ?? "—"}
                            </td>
                            <td className="px-4 py-3 font-medium whitespace-nowrap">{s.name}</td>
                            <td className="px-4 py-3 text-center text-xs">
                              <span className="text-[--color-foreground] font-medium">{g.taskPct}%</span>
                              <div className="text-[--color-muted-foreground]">{g.scoredTasks}/{g.totalTasks} scored</div>
                            </td>
                            <td className="px-4 py-3 text-center text-xs">
                              <span className="text-[--color-foreground] font-medium">{g.attendancePct}%</span>
                            </td>
                            <td className="px-4 py-3 text-center">
                              <div className="flex flex-col items-center gap-1">
                                <span className={`text-sm font-semibold ${overallColor}`}>{g.overallPct}%</span>
                                <div className="h-1 w-16 rounded-full bg-[hsl(220_16%_20%)] overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-[hsl(var(--primary)/0.7)]"
                                    style={{ width: `${Math.min(g.overallPct, 100)}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-center">
                              <span className={`text-lg font-bold ${letterColor}`}>{g.letter}</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

        </>
      )}

      {/* Empty state */}
      {!reportLoading && !report && selectedId && (
        <div className="flex items-center gap-2 text-sm text-[--color-muted-foreground]">
          <Loader2 size={14} className="animate-spin" />
          Loading…
        </div>
      )}
    </div>
  );
}
