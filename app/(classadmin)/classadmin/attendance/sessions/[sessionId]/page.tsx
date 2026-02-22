"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Loader2, Lock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TableSkeleton } from "@/components/ui/skeleton";
import { Select } from "@/components/ui/select-dark";

type AttendanceStatus = "PRESENT" | "ABSENT" | "LATE";

type SessionInfo = {
  id: string;
  session_date: string;
  session_number: number;
  is_locked: boolean;
  marked_at: string | null;
};

type StudentRow = {
  studentId: string;
  name: string;
  roll_number: string | null;
  status: AttendanceStatus | null;
};

type UserProfile = {
  name: string;
  roll_number: string | null;
};

export default function SessionDetailPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const router = useRouter();
  const [info, setInfo] = useState<SessionInfo | null>(null);
  const [rows, setRows] = useState<StudentRow[]>([]);
  const [adminProfile, setAdminProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Editable statuses per student
  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>(
    {},
  );

  useEffect(() => {
    if (!sessionId) return;
    setLoading(true);

    Promise.all([
      fetch(`/api/classadmin/sessions/${sessionId}`).then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{
          session: SessionInfo;
          rows: StudentRow[];
        }>;
      }),
      fetch("/api/student/profile").then(async (r) => {
        if (!r.ok) return { user: null };
        return r.json() as Promise<{ user?: UserProfile }>;
      }),
    ])
      .then(([sess, prof]) => {
        setInfo(sess.session);
        setRows(sess.rows);
        if (prof.user) setAdminProfile(prof.user);
        const init: Record<string, AttendanceStatus> = {};
        sess.rows.forEach((r) => {
          init[r.studentId] = r.status ?? "PRESENT";
        });
        setStatuses(init);
      })
      .catch(() => toast.error("Failed to load session"))
      .finally(() => setLoading(false));
  }, [sessionId]);

  function updateStatus(studentId: string, status: AttendanceStatus) {
    setStatuses((prev) => ({ ...prev, [studentId]: status }));
  }

  function markAll(status: AttendanceStatus) {
    setStatuses((prev) => {
      const next = { ...prev };
      rows.forEach((r) => {
        next[r.studentId] = status;
      });
      return next;
    });
  }

  /** Finalise & Lock — saves attendance directly, no admin approval needed. */
  async function handleFinalise() {
    if (rows.length === 0) {
      toast.error("No students to mark.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/classadmin/sessions/${sessionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          records: rows.map((r) => ({
            studentId: r.studentId,
            status: statuses[r.studentId] ?? "PRESENT",
          })),
        }),
      });

      const data = (await res.json()) as {
        error?: string;
        markedCount?: number;
      };
      if (!res.ok) {
        toast.error(data.error ?? "Failed to save attendance");
        return;
      }
      toast.success(
        `Attendance saved for ${data.markedCount} student(s). Session locked.`,
      );
      router.push("/classadmin/attendance/sessions");
    } catch {
      toast.error("Network error");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="max-w-3xl space-y-4">
        <div className="h-8 w-48 rounded-lg bg-[hsl(220_16%_18%)] animate-pulse" />
        <TableSkeleton cols={3} rows={8} />
      </div>
    );
  }

  if (!info) {
    return (
      <p className="text-[--color-muted-foreground]">Session not found.</p>
    );
  }

  const dateLabel = new Date(info.session_date).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const statusVariant = (s: AttendanceStatus) =>
    s === "PRESENT" ? "success" : s === "LATE" ? "secondary" : "destructive";

  return (
    <div className="max-w-4xl space-y-4">
      {/* Page header */}
      <div className="flex items-start gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.back()} className="shrink-0 mt-0.5">
          <ArrowLeft size={18} />
        </Button>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold leading-snug">
            Session #{info.session_number} — {dateLabel}
          </h1>
          {/* ClassAdmin's own roll number */}
          {adminProfile && (
            <p className="text-sm text-[--color-muted-foreground] mt-0.5">
              Marked by: {adminProfile.name}
              {adminProfile.roll_number && (
                <span className="ml-2 font-medium text-[--color-foreground]">
                  · Roll No: {adminProfile.roll_number}
                </span>
              )}
            </p>
          )}
        </div>
        <Badge variant={info.is_locked ? "success" : "secondary"}>
          {info.is_locked ? "Locked" : "Open"}
        </Badge>
      </div>

      {/* Students card */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">
              Students{" "}
              <span className="font-normal text-sm text-[--color-muted-foreground]">
                ({rows.length})
              </span>
            </CardTitle>
            {!info.is_locked && rows.length > 0 && (
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => markAll("PRESENT")}
                >
                  All Present
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => markAll("ABSENT")}
                >
                  All Absent
                </Button>
              </div>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {rows.length === 0 ? (
            <p className="px-6 py-4 text-sm text-[--color-muted-foreground]">
              No students found in your section.
            </p>
          ) : (
            <>
              {/* Column headers */}
              <div className="overflow-x-auto">
              <div className="min-w-96">
              <div className="grid grid-cols-[1fr_130px_160px] gap-3 px-6 py-2 text-xs font-semibold uppercase tracking-wider text-[--color-muted-foreground] border-b border-[--color-border]">
                <span>Student</span>
                <span>Roll No.</span>
                <span>Status</span>
              </div>

              <ul className="divide-y divide-[--color-border]">
                {rows.map((row) => (
                  <li
                    key={row.studentId}
                    className="grid grid-cols-[1fr_130px_160px] gap-3 items-center px-6 py-2.5"
                  >
                    <span className="text-sm font-medium truncate">
                      {row.name}
                    </span>
                    <span className="text-sm text-[--color-muted-foreground]">
                      {row.roll_number ?? "—"}
                    </span>

                    {info.is_locked ? (
                      <Badge
                        variant={statusVariant(
                          statuses[row.studentId] ?? "ABSENT",
                        )}
                      >
                        {statuses[row.studentId] ?? row.status ?? "—"}
                      </Badge>
                    ) : (
                      <Select
                        value={statuses[row.studentId] ?? "PRESENT"}
                        onChange={(e) =>
                          updateStatus(
                            row.studentId,
                            e.target.value as AttendanceStatus,
                          )
                        }
                      >
                        <option value="PRESENT">Present</option>
                        <option value="ABSENT">Absent</option>
                        <option value="LATE">Late</option>
                      </Select>
                    )}
                  </li>
                ))}
              </ul>

              {/* Finalise footer */}
              {!info.is_locked && (
                <div className="px-6 py-4 border-t border-[--color-border] bg-[hsl(220_16%_12%/0.5)]">
                  <Button
                    className="w-full"
                    disabled={submitting}
                    onClick={handleFinalise}
                  >
                    {submitting ? (
                      <>
                        <Loader2 size={16} className="animate-spin mr-2" />
                        Saving…
                      </>
                    ) : (
                      <>
                        <Lock size={16} className="mr-2" />
                        Finalise & Lock Session
                      </>
                    )}
                  </Button>
                </div>
              )}
              </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
