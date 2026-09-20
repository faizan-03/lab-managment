"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Loader2, Lock, Users } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TableSkeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Toolbar } from "@/components/ui/toolbar";
import {
  AttendanceStatusToggle,
  statusBadgeVariant,
} from "@/components/classadmin/AttendanceStatusToggle";
import { AttendanceTally, tallyOf } from "@/components/classadmin/AttendanceTally";
import { rise, stagger } from "@/lib/ui/motion";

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

const STATUS_LABEL: Record<AttendanceStatus, string> = {
  PRESENT: "Present",
  LATE: "Late",
  ABSENT: "Absent",
};

/** The exceptions carry a coloured edge; a present roster stays quiet. */
const ROW_EDGE: Record<AttendanceStatus, string> = {
  PRESENT: "border-l-transparent",
  LATE: "border-l-[hsl(var(--warning))]",
  ABSENT: "border-l-[hsl(var(--destructive))]",
};

export default function SessionDetailPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const router = useRouter();
  const [info, setInfo] = useState<SessionInfo | null>(null);
  const [rows, setRows] = useState<StudentRow[]>([]);
  const [adminProfile, setAdminProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const reduce = useReducedMotion();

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
        <div className="h-8 w-48 animate-pulse rounded-lg bg-[hsl(var(--surface-3))]" />
        <TableSkeleton cols={3} rows={8} />
      </div>
    );
  }

  if (!info) {
    return (
      <div className="max-w-3xl">
        <EmptyState
          icon={<Users size={20} />}
          title="Session not found"
          hint="It may have been deleted. Go back to the session list and pick another."
          tone="blocked"
          action={
            <Button
              size="sm"
              onClick={() => router.push("/classadmin/attendance/sessions")}
            >
              Back to sessions
            </Button>
          }
        />
      </div>
    );
  }

  const dateLabel = new Date(info.session_date).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const tally = tallyOf(
    rows.map((r) => statuses[r.studentId] ?? "PRESENT"),
  );

  return (
    <motion.div
      variants={reduce ? undefined : stagger}
      initial={reduce ? undefined : "hidden"}
      animate={reduce ? undefined : "show"}
      className="max-w-3xl space-y-4"
    >
      <motion.div variants={reduce ? undefined : rise} className="space-y-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.back()}
          className="-ml-2"
        >
          <ArrowLeft size={15} aria-hidden /> Back
        </Button>

        <PageHeader
          title={`Session ${info.session_number}`}
          description={
            info.is_locked
              ? `${dateLabel}. This session is finalised — the record below is what the class was marked as.`
              : `${dateLabel}. A class duty: set each student's status, then finalise. Locking makes the record final, and corrections after that go through the admin.`
          }
          actions={
            <Badge variant={info.is_locked ? "success" : "info"}>
              {info.is_locked ? "Locked" : "Open"}
            </Badge>
          }
        />

        {adminProfile && (
          <p className="t-caption">
            Marked by {adminProfile.name}
            {adminProfile.roll_number && (
              <span className="ml-1 font-medium text-[--color-foreground]">
                · {adminProfile.roll_number}
              </span>
            )}
          </p>
        )}
      </motion.div>

      <motion.div variants={reduce ? undefined : rise}>
        <Card>
          <CardHeader className="pb-3">
            <Toolbar
              end={
                !info.is_locked && rows.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="t-caption hidden sm:inline">Set all</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => markAll("PRESENT")}
                    >
                      Present
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => markAll("ABSENT")}
                    >
                      Absent
                    </Button>
                  </div>
                ) : undefined
              }
            >
              <CardTitle className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-[--color-muted-foreground]">
                <Users size={14} aria-hidden />
                Students
                <span className="rounded-full bg-[hsl(var(--surface-3))] px-1.5 py-0.5 text-[10px] tabular-nums">
                  {rows.length}
                </span>
              </CardTitle>
            </Toolbar>
          </CardHeader>

          <CardContent className="p-0">
            {rows.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={<Users size={20} />}
                  title="No students in your section"
                  hint="There is nobody to mark yet. Students are added by the admin — send an add request from Update Student Data."
                  tone="blocked"
                />
              </div>
            ) : (
              <ul className="divide-y divide-[--color-border]">
                {rows.map((row) => {
                  const current = statuses[row.studentId] ?? "PRESENT";
                  return (
                    <li
                      key={row.studentId}
                      className={`flex flex-col gap-2.5 border-l-2 px-4 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5 ${
                        info.is_locked ? "border-l-transparent" : ROW_EDGE[current]
                      }`}
                    >
                      <div className="flex min-w-0 items-baseline gap-2">
                        <span className="truncate text-sm font-medium">
                          {row.name}
                        </span>
                        <span className="shrink-0 font-mono text-xs text-[--color-muted-foreground]">
                          {row.roll_number ?? "—"}
                        </span>
                      </div>

                      {info.is_locked ? (
                        <Badge
                          variant={statusBadgeVariant(
                            statuses[row.studentId] ?? "ABSENT",
                          )}
                          className="w-fit shrink-0"
                        >
                          {statuses[row.studentId]
                            ? STATUS_LABEL[statuses[row.studentId]]
                            : row.status
                              ? STATUS_LABEL[row.status]
                              : "—"}
                        </Badge>
                      ) : (
                        <AttendanceStatusToggle
                          label={row.name}
                          value={current}
                          onChange={(next) => updateStatus(row.studentId, next)}
                          className="w-full sm:w-[15.5rem] sm:shrink-0"
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* Running count and the one action, in reach at the bottom of a long scroll */}
      {!info.is_locked && rows.length > 0 && (
        <div className="sticky bottom-0 z-20 rounded-xl border border-[--color-border] elev-3 px-4 py-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <AttendanceTally tally={tally} total={rows.length} />
            <Button
              size="lg"
              className="w-full shrink-0 sm:w-auto"
              disabled={submitting}
              onClick={handleFinalise}
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Saving…
                </>
              ) : (
                <>
                  <Lock size={16} />
                  Finalise & lock
                </>
              )}
            </Button>
          </div>
        </div>
      )}
    </motion.div>
  );
}
