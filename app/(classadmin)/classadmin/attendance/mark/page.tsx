"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TableSkeleton } from "@/components/ui/skeleton";
import { compareRollNumbers } from "@/lib/utils";

type Student = {
  id: string;
  name: string;
  roll_number: string | null;
  email: string;
};

type AttendanceStatus = "PRESENT" | "ABSENT" | "LATE";

type StudentEntry = {
  studentId: string;
  name: string;
  roll_number: string | null;
  status: AttendanceStatus;
};

const ATTENDANCE_STATUSES: { value: AttendanceStatus; label: string }[] = [
  { value: "PRESENT", label: "Present" },
  { value: "ABSENT",  label: "Absent"  },
  { value: "LATE",    label: "Late"    },
];

export default function MarkAttendancePage() {
  const [sessionDate, setSessionDate] = useState(
    new Date().toLocaleDateString("en-CA"),
  );
  const [sessionNumber, setSessionNumber] = useState<1 | 2>(1);
  const [entries, setEntries] = useState<StudentEntry[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(true);
  const [submitting, setSubmitting] = useState(false);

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

  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-2xl font-semibold">Mark Attendance</h1>

      {/* Session Details */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Session Details</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="date">Session Date</Label>
              <Input
                id="date"
                type="date"
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="session">Session Number</Label>
              <select
                id="session"
                className="flex h-10 w-full rounded-md border border-[--color-input] bg-[--color-background] px-3 py-2 text-sm"
                value={sessionNumber}
                onChange={(e) =>
                  setSessionNumber(Number(e.target.value) as 1 | 2)
                }
              >
                <option value={1}>Session 1</option>
                <option value={2}>Session 2</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Students List */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">
              Section Students{" "}
              {!loadingStudents && (
                <span className="text-[--color-muted-foreground] font-normal text-sm">
                  ({entries.length})
                </span>
              )}
            </CardTitle>
            {!loadingStudents && entries.length > 0 && (
              <div className="flex gap-2">
                {ATTENDANCE_STATUSES.map(({ value, label }) => (
                  <Button
                    key={value}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => markAll(value)}
                  >
                    All {label}
                  </Button>
                ))}
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loadingStudents ? (
            <div className="p-4">
              <TableSkeleton cols={3} rows={6} />
            </div>
          ) : entries.length === 0 ? (
            <p className="px-6 py-4 text-sm text-[--color-muted-foreground]">
              No students found in your section.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <div className="min-w-96">
                {/* Header row */}
                <div className="grid grid-cols-[1fr_1fr_160px] gap-3 px-6 py-2 text-xs font-semibold uppercase tracking-wider text-[--color-muted-foreground] border-b border-[--color-border]">
                  <span>Student</span>
                  <span>Roll No.</span>
                  <span>Status</span>
                </div>
                <ul className="divide-y divide-[--color-border]">
                  {entries.map((entry, i) => (
                    <li
                      key={entry.studentId}
                      className="grid grid-cols-[1fr_1fr_160px] gap-3 items-center px-6 py-2.5"
                    >
                      <span className="text-sm font-medium truncate">
                        {entry.name}
                      </span>
                      <span className="text-sm text-[--color-muted-foreground]">
                        {entry.roll_number ?? "—"}
                      </span>
                      <select
                        className="h-9 rounded-md border border-[--color-input] bg-[--color-background] px-2 text-sm"
                        value={entry.status}
                        onChange={(e) =>
                          updateStatus(i, e.target.value as AttendanceStatus)
                        }
                      >
                        {ATTENDANCE_STATUSES.map(({ value, label }) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </li>
                  ))}
                </ul>
                <div className="px-6 py-4">
                  <Button
                    type="button"
                    className="w-full"
                    disabled={submitting}
                    onClick={handleSubmit}
                  >
                    {submitting && (
                      <Loader2 className="animate-spin mr-2" size={16} />
                    )}
                    {submitting ? "Submitting…" : "Submit Attendance"}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
