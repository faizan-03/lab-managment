"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Loader2, Users } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select-dark";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Toolbar } from "@/components/ui/toolbar";
import { TableSkeleton } from "@/components/ui/skeleton";
import { AttendanceStatusToggle } from "@/components/classadmin/AttendanceStatusToggle";
import { AttendanceTally, tallyOf } from "@/components/classadmin/AttendanceTally";
import { rise, stagger } from "@/lib/ui/motion";
import { compareRollNumbers } from "@/lib/utils";
import type { Student } from "@/types/entities";

type AttendanceStatus = "PRESENT" | "ABSENT" | "LATE";

type StudentEntry = {
  studentId: string;
  name: string;
  roll_number: string | null;
  status: AttendanceStatus;
};

const ATTENDANCE_STATUSES: { value: AttendanceStatus; label: string }[] = [
  { value: "PRESENT", label: "Present" },
  { value: "LATE",    label: "Late"    },
  { value: "ABSENT",  label: "Absent"  },
];

/** The exceptions carry a coloured edge; a present roster stays quiet. */
const ROW_EDGE: Record<AttendanceStatus, string> = {
  PRESENT: "border-l-transparent",
  LATE: "border-l-[hsl(var(--warning))]",
  ABSENT: "border-l-[hsl(var(--destructive))]",
};

export default function MarkAttendancePage() {
  const [sessionDate, setSessionDate] = useState(
    new Date().toLocaleDateString("en-CA"),
  );
  const [sessionNumber, setSessionNumber] = useState<1 | 2>(1);
  const [entries, setEntries] = useState<StudentEntry[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const reduce = useReducedMotion();

  // Load the classadmin's section students on mount
  useEffect(() => {
    setLoadingStudents(true);
    fetch("/api/classadmin/students")
      .then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ students?: Student[] }>;
      })
      .then((d) => {
        const students = d.students ?? [];
        if (students.length === 0) {
          toast.info("No students found in your section.");
        }
        // Apply natural sort by roll number (handles any format, nulls last)
        const sorted = [...students].sort((a, b) =>
          compareRollNumbers(a.roll_number, b.roll_number),
        );
        setEntries(
          sorted.map((s) => ({
            studentId:   s.id,
            name:        s.name,
            roll_number: s.roll_number,
            status:      "PRESENT",
          })),
        );
      })
      .catch(() => toast.error("Failed to load section students"))
      .finally(() => setLoadingStudents(false));
  }, []);

  function updateStatus(idx: number, status: AttendanceStatus) {
    setEntries((prev) =>
      prev.map((e, i) => (i === idx ? { ...e, status } : e)),
    );
  }

  function markAll(status: AttendanceStatus) {
    setEntries((prev) => prev.map((e) => ({ ...e, status })));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (entries.length === 0) {
      toast.error("No students to mark attendance for.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/classadmin/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionDate,
          sessionNumber,
          records: entries.map((e) => ({
            studentId: e.studentId,
            status:    e.status,
          })),
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        markedCount?: number;
      };
      if (!res.ok) {
        toast.error(data.error ?? "Failed to mark attendance");
      } else {
        toast.success(`Attendance marked for ${data.markedCount} student(s)`);
        // Reset all back to PRESENT for next use
        setEntries((prev) => prev.map((e) => ({ ...e, status: "PRESENT" })));
      }
    } catch {
      toast.error("Network error");
    } finally {
      setSubmitting(false);
    }
  }

  const tally = tallyOf(entries.map((e) => e.status));

  return (
    <motion.div
      variants={reduce ? undefined : stagger}
      initial={reduce ? undefined : "hidden"}
      animate={reduce ? undefined : "show"}
      className="max-w-3xl space-y-4"
    >
      <motion.div variants={reduce ? undefined : rise}>
        <PageHeader
          title="Mark attendance"
          description="A class duty: record today's lab for every student in your section. Everyone starts present — change only the exceptions, then submit."
        />
      </motion.div>

      {/* Which session is being marked */}
      <motion.div variants={reduce ? undefined : rise}>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold uppercase tracking-wider text-[--color-muted-foreground]">
              Session
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="date">Session date</Label>
                <Input
                  id="date"
                  type="date"
                  value={sessionDate}
                  onChange={(e) => setSessionDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="session">Session number</Label>
                <Select
                  id="session"
                  value={sessionNumber}
                  onChange={(e) =>
                    setSessionNumber(Number(e.target.value) as 1 | 2)
                  }
                >
                  <option value={1}>Session 1</option>
                  <option value={2}>Session 2</option>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* The roster */}
      <motion.div variants={reduce ? undefined : rise}>
        <Card>
          <CardHeader className="pb-3">
            <Toolbar
              end={
                !loadingStudents && entries.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="t-caption hidden sm:inline">Set all</span>
                    {ATTENDANCE_STATUSES.map(({ value, label }) => (
                      <Button
                        key={value}
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => markAll(value)}
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                ) : undefined
              }
            >
              <CardTitle className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-[--color-muted-foreground]">
                <Users size={14} aria-hidden />
                Section students
                {!loadingStudents && (
                  <span className="rounded-full bg-[hsl(var(--surface-3))] px-1.5 py-0.5 text-[10px] tabular-nums">
                    {entries.length}
                  </span>
                )}
              </CardTitle>
            </Toolbar>
          </CardHeader>

          <CardContent className="p-0">
            {loadingStudents ? (
              <div className="p-4">
                <TableSkeleton cols={3} rows={6} />
              </div>
            ) : entries.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={<Users size={20} />}
                  title="No students in your section"
                  hint="Attendance needs a roster. Students are added by the admin — send an add request and it will appear here once approved."
                  tone="blocked"
                  action={
                    <Button asChild size="sm">
                      <Link href="/classadmin/students/requests">
                        Request a student
                      </Link>
                    </Button>
                  }
                />
              </div>
            ) : (
              <ul className="divide-y divide-[--color-border]">
                {entries.map((entry, i) => (
                  <li
                    key={entry.studentId}
                    className={`flex flex-col gap-2.5 border-l-2 px-4 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5 ${ROW_EDGE[entry.status]}`}
                  >
                    <div className="flex min-w-0 items-baseline gap-2">
                      <span className="truncate text-sm font-medium">
                        {entry.name}
                      </span>
                      <span className="shrink-0 font-mono text-xs text-[--color-muted-foreground]">
                        {entry.roll_number ?? "—"}
                      </span>
                    </div>
                    <AttendanceStatusToggle
                      label={entry.name}
                      value={entry.status}
                      onChange={(next) => updateStatus(i, next)}
                      className="w-full sm:w-[15.5rem] sm:shrink-0"
                    />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* Running count and the one action, in reach at the bottom of a long scroll */}
      {!loadingStudents && entries.length > 0 && (
        <div className="sticky bottom-0 z-20 rounded-xl border border-[--color-border] elev-3 px-4 py-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <AttendanceTally tally={tally} total={entries.length} />
            <Button
              type="button"
              size="lg"
              className="w-full shrink-0 sm:w-auto"
              disabled={submitting}
              onClick={handleSubmit}
            >
              {submitting && (
                <Loader2 className="animate-spin mr-2" size={16} />
              )}
              {submitting ? "Submitting…" : "Submit attendance"}
            </Button>
          </div>
        </div>
      )}
    </motion.div>
  );
}
