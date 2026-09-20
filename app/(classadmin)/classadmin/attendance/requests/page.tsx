"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { motion, useReducedMotion } from "framer-motion";
import {
  ChevronRight,
  ClipboardList,
  Loader2,
  Send,
  CalendarDays,
  Users,
  Lock,
  Unlock,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableSkeleton } from "@/components/ui/skeleton";
import { Modal } from "@/components/ui/modal";
import { PageHeader, SectionHeading } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { rise, stagger } from "@/lib/ui/motion";

// ── Types ──────────────────────────────────────────────────────────────────────

type AttendanceStatus = "PRESENT" | "ABSENT" | "LATE";

type CorrectionRecord = {
  id: string;
  requested_status: AttendanceStatus;
  status: "PENDING" | "APPROVED" | "REJECTED" | "EXPIRED";
  expires_at: string;
  created_at: string;
  reviewed_at: string | null;
  subject: { name: string; roll_number: string };
  lab_session: { session_date: string; session_number: number };
};

type SessionSummary = {
  id: string;
  session_date: string;
  session_number: number;
  is_locked: boolean;
  marked_at: string | null;
  _count: { attendance_records: number };
};

type StudentRow = {
  studentId: string;
  name: string;
  roll_number: string | null;
  status: AttendanceStatus | null;
};

type SessionDetail = {
  rows: StudentRow[];
  loaded: boolean;
};

const STATUS_LABEL: Record<AttendanceStatus, string> = {
  PRESENT: "Present",
  LATE: "Late",
  ABSENT: "Absent",
};

// ── Status, as a colour ────────────────────────────────────────────────────────

/**
 * Pending is deliberately `warning`, not the accent: these requests sit with
 * the admin, and a page of neutral badges gives no clue which ones are still
 * owed an answer.
 */
const requestStatusVariant = (
  s: string,
): "success" | "destructive" | "secondary" | "warning" =>
  s === "APPROVED"
    ? "success"
    : s === "REJECTED"
      ? "destructive"
      : s === "EXPIRED"
        ? "secondary"
        : "warning";

function RequestRow({ r }: { r: CorrectionRecord }) {
  const dateLabel = new Date(r.lab_session.session_date).toLocaleDateString(
    "en-GB",
    { day: "numeric", month: "short", year: "numeric" },
  );
  return (
    <li className="flex items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-[hsl(var(--surface-2))] sm:px-5">
      <div className="min-w-0 space-y-0.5">
        <p className="truncate text-sm font-medium">
          {r.subject.name}
          <span className="ml-2 font-mono text-xs font-normal text-[--color-muted-foreground]">
            {r.subject.roll_number}
          </span>
        </p>
        <p className="t-caption">
          Session {r.lab_session.session_number} · {dateLabel} ·{" "}
          <span className="font-medium text-[--color-foreground]">
            → {STATUS_LABEL[r.requested_status]}
          </span>
        </p>
        <p className="t-caption">
          Sent {new Date(r.created_at).toLocaleString()}
          {r.reviewed_at &&
            ` · reviewed ${new Date(r.reviewed_at).toLocaleString()}`}
        </p>
      </div>
      <Badge variant={requestStatusVariant(r.status)} className="shrink-0">
        {r.status}
      </Badge>
    </li>
  );
}

// ── Component ──────────────────────────────────────────────────────────────────

export default function SessionRecordPage() {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [myRequests, setMyRequests] = useState<CorrectionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const reduce = useReducedMotion();

  // Which session is open in the modal
  const [openId, setOpenId] = useState<string | null>(null);
  // Session detail by id
  const [details, setDetails] = useState<Record<string, SessionDetail>>({});
  // Edited statuses (per session → per student)
  const [edits, setEdits] = useState<
    Record<string, Record<string, AttendanceStatus>>
  >({});
  // Submitting state per session
  const [submitting, setSubmitting] = useState<string | null>(null);

  // ── Load sessions list ─────────────────────────────────────────────────────

  useEffect(() => {
    Promise.all([
      fetch("/api/classadmin/sessions").then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ sessions?: SessionSummary[] }>;
      }),
      fetch("/api/classadmin/requests").then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ correctionRequests?: CorrectionRecord[] }>;
      }),
    ])
      .then(([sd, rq]) => {
        setSessions(sd.sessions ?? []);
        setMyRequests(rq.correctionRequests ?? []);
      })
      .catch(() => toast.error("Failed to load data"))
      .finally(() => setLoading(false));
  }, []);

  // ── Open a session modal ──────────────────────────────────────────────────

  async function toggleSession(sessionId: string) {
    setOpenId(sessionId);

    // Only fetch if not already loaded
    if (details[sessionId]?.loaded) return;

    setDetails((prev) => ({
      ...prev,
      [sessionId]: { rows: [], loaded: false },
    }));

    try {
      const r = await fetch(`/api/classadmin/sessions/${sessionId}`);
      if (!r.ok) throw new Error(await r.text());
      const d = (await r.json()) as { rows: StudentRow[] };
      const rows = d.rows;

      // Seed current statuses as edit defaults
      const statusMap: Record<string, AttendanceStatus> = {};
      rows.forEach((row) => {
        if (row.status) statusMap[row.studentId] = row.status;
      });

      setDetails((prev) => ({ ...prev, [sessionId]: { rows, loaded: true } }));
      setEdits((prev) => ({ ...prev, [sessionId]: statusMap }));
    } catch {
      toast.error("Failed to load session details");
      setDetails((prev) => ({
        ...prev,
        [sessionId]: { rows: [], loaded: true },
      }));
    }
  }

  // ── Toggle a single student's status (cycling, null starts at PRESENT) ─────

  function cycleStatus(
    sessionId: string,
    studentId: string,
    current: AttendanceStatus | null,
  ) {
    const next: AttendanceStatus =
      current === null
        ? "PRESENT"
        : current === "PRESENT"
          ? "ABSENT"
          : current === "ABSENT"
            ? "LATE"
            : "PRESENT";
    setEdits((prev) => ({
      ...prev,
      [sessionId]: { ...prev[sessionId], [studentId]: next },
    }));
  }

  // ── Submit all changed statuses as correction requests ────────────────────

  async function submitCorrections(sessionId: string) {
    const rows = details[sessionId]?.rows ?? [];
    const edMap = edits[sessionId] ?? {};

    // Submit students whose status changed OR who had no record (null) and now have one
    const changed = rows.filter((row) => {
      const edited = edMap[row.studentId];
      if (edited === undefined) return false;          // no edit made at all
      if (row.status === null) return true;            // new student — any status is a new record
      return edited !== row.status;                    // existing student — only if changed
    });

    if (changed.length === 0) {
      toast("No changes to submit. Toggle at least one student's status.");
      return;
    }

    setSubmitting(sessionId);
    let ok = 0,
      fail = 0;

    for (const row of changed) {
      const newStatus = edMap[row.studentId];
      const reason = row.status === null
        ? `Attendance set by class admin for newly added student: ${newStatus}`
        : `Status correction requested by class admin: ${row.status} → ${newStatus}`;
      try {
        const res = await fetch("/api/classadmin/requests", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            requestCategory: "attendance",
            labSessionId: sessionId,
            studentId: row.studentId,
            requestedStatus: newStatus,
            reason,
          }),
        });
        if (res.ok) ok++;
        else fail++;
      } catch {
        fail++;
      }
    }

    setSubmitting(null);

    if (fail === 0) {
      toast.success(
        `${ok} correction request${ok !== 1 ? "s" : ""} sent to admin for approval.`,
      );
      // Close the panel so the list refreshes naturally on re-open
      setOpenId(null);
      setDetails((prev) => {
        const n = { ...prev };
        delete n[sessionId];
        return n;
      });
    } else {
      toast.warning(`${ok} submitted, ${fail} failed.`);
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  if (loading)
    return (
      <div className="max-w-3xl space-y-4">
        <div className="h-8 w-48 animate-pulse rounded-lg bg-[hsl(var(--surface-3))]" />
        <TableSkeleton cols={3} rows={6} />
      </div>
    );

  // Only show sessions that have attendance records (i.e. were submitted)
  const markedSessions = sessions.filter(
    (s) => s._count.attendance_records > 0 || s.is_locked,
  );

  const pendingRequests = myRequests.filter((r) => r.status === "PENDING");
  const resolvedRequests = myRequests.filter((r) => r.status !== "PENDING");

  return (
    <motion.div
      variants={reduce ? undefined : stagger}
      initial={reduce ? undefined : "hidden"}
      animate={reduce ? undefined : "show"}
      className="max-w-3xl space-y-6"
    >
      <motion.div variants={reduce ? undefined : rise}>
        <PageHeader
          title="Session record"
          description="A class duty: open a marked session to check what it says. You cannot edit a finalised record — changing a status here sends the admin a correction request."
        />
      </motion.div>

      <motion.section variants={reduce ? undefined : rise} className="space-y-3">
        <SectionHeading count={markedSessions.length}>
          Marked sessions
        </SectionHeading>

        {markedSessions.length === 0 ? (
          <EmptyState
            icon={<CalendarDays size={20} />}
            title="Nothing has been marked yet"
            hint="Sessions appear here once attendance has been submitted against them."
            action={
              <Button asChild size="sm">
                <Link href="/classadmin/attendance/mark">Mark attendance</Link>
              </Button>
            }
          />
        ) : (
          <Card>
            <CardContent className="p-0">
              <ul className="divide-y divide-[--color-border]">
                {markedSessions.map((s) => {
                  const dateLabel = new Date(s.session_date).toLocaleDateString(
                    "en-GB",
                    {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    },
                  );
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => toggleSession(s.id)}
                        className="flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[hsl(var(--surface-2))] sm:px-5"
                      >
                        <span
                          aria-hidden
                          className={
                            s.is_locked
                              ? "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[hsl(var(--success-surface))] text-[hsl(var(--success))]"
                              : "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[hsl(var(--accent-role)/0.12)] text-[hsl(var(--accent-role))]"
                          }
                        >
                          {s.is_locked ? (
                            <Lock size={14} />
                          ) : (
                            <Unlock size={14} />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">
                            Session {s.session_number}
                            <span className="ml-2 font-normal text-[--color-muted-foreground]">
                              · {dateLabel}
                            </span>
                          </span>
                          <span className="t-caption flex items-center gap-1">
                            <Users size={11} aria-hidden />
                            {s._count.attendance_records} students
                          </span>
                        </span>
                        <Badge
                          variant={s.is_locked ? "success" : "info"}
                          className="shrink-0"
                        >
                          {s.is_locked ? "Locked" : "Open"}
                        </Badge>
                        <ChevronRight
                          size={15}
                          aria-hidden
                          className="shrink-0 text-[--color-muted-foreground]"
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>
        )}
      </motion.section>

      {/* ── My Submitted Correction Requests ─────────────────── */}
      {myRequests.length > 0 && (
        <motion.section
          variants={reduce ? undefined : rise}
          className="space-y-5"
        >
          <div className="space-y-3">
            <SectionHeading count={pendingRequests.length}>
              Waiting on the admin
            </SectionHeading>
            {pendingRequests.length === 0 ? (
              <EmptyState
                icon={<ClipboardList size={20} />}
                title="Nothing outstanding"
                hint="Every correction you have sent has been reviewed."
              />
            ) : (
              <Card>
                <CardContent className="p-0">
                  <ul className="divide-y divide-[--color-border]">
                    {pendingRequests.map((r) => (
                      <RequestRow key={r.id} r={r} />
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}
          </div>

          {resolvedRequests.length > 0 && (
            <div className="space-y-3">
              <SectionHeading count={resolvedRequests.length}>
                Reviewed
              </SectionHeading>
              <Card>
                <CardContent className="p-0">
                  <ul className="divide-y divide-[--color-border]">
                    {resolvedRequests.map((r) => (
                      <RequestRow key={r.id} r={r} />
                    ))}
                  </ul>
                </CardContent>
              </Card>
            </div>
          )}
        </motion.section>
      )}

      {/* ── Session Detail Modal ──────────────────────────────── */}
      {openId && (() => {
        const s = markedSessions.find((x) => x.id === openId);
        if (!s) return null;
        const detail = details[openId];
        const editMap = edits[openId] ?? {};
        const dateLabel = new Date(s.session_date).toLocaleDateString("en-GB", {
          weekday: "long", day: "numeric", month: "long", year: "numeric",
        });
        const changedCount = detail?.loaded
          ? detail.rows.filter((row) => {
              const edited = editMap[row.studentId];
              if (edited === undefined) return false;
              if (row.status === null) return true;
              return edited !== row.status;
            }).length
          : 0;

        return (
          <Modal
            isOpen={!!openId}
            onClose={() => setOpenId(null)}
            title={`Session ${s.session_number} attendance`}
            description={dateLabel}
            maxWidth="max-w-2xl"
          >
            {/* What this session is */}
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="t-caption flex items-center gap-1.5 rounded-full bg-[hsl(var(--surface-3))] px-3 py-1">
                <Users size={11} aria-hidden /> {s._count.attendance_records}{" "}
                students
              </span>
              <Badge variant={s.is_locked ? "success" : "info"}>
                {s.is_locked ? "Locked" : "Open"}
              </Badge>
              {changedCount > 0 && (
                <Badge variant="warning">
                  {changedCount} unsent change{changedCount !== 1 ? "s" : ""}
                </Badge>
              )}
            </div>

            {!detail?.loaded ? (
              <div className="py-4"><TableSkeleton cols={3} rows={5} /></div>
            ) : detail.rows.length === 0 ? (
              <EmptyState
                icon={<Users size={20} />}
                title="No student records"
                hint="This session has no attendance rows to correct."
                tone="blocked"
              />
            ) : (
              <>
                <div className="overflow-hidden rounded-lg border border-[--color-border]">
                  <ul className="max-h-[52vh] divide-y divide-[--color-border] overflow-y-auto">
                    {detail.rows.map((row) => {
                      const original = row.status;
                      const current = editMap[row.studentId] ?? original;
                      const changed = original !== null && current !== original;
                      return (
                        <li
                          key={row.studentId}
                          className="flex items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-[hsl(var(--surface-2))]"
                        >
                          <div className="flex min-w-0 items-baseline gap-2">
                            <span className="truncate text-sm font-medium">
                              {row.name}
                            </span>
                            <span className="shrink-0 font-mono text-xs text-[--color-muted-foreground]">
                              {row.roll_number ?? "—"}
                            </span>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            {changed && (
                              <span className="whitespace-nowrap text-[10px] font-medium text-[hsl(var(--warning))]">
                                {original === null
                                  ? "new"
                                  : `was ${STATUS_LABEL[original]}`}
                              </span>
                            )}
                            <button
                              type="button"
                              aria-label={`${row.name} — currently ${
                                current ? STATUS_LABEL[current] : "unmarked"
                              }. Change status.`}
                              onClick={() =>
                                cycleStatus(s.id, row.studentId, current)
                              }
                              className={`flex min-h-11 min-w-[6.5rem] cursor-pointer touch-manipulation items-center justify-center rounded-lg border px-3 text-xs font-semibold transition-colors ${
                                current === null
                                  ? "border-dashed border-[--color-border] text-[--color-muted-foreground] hover:bg-[hsl(var(--surface-2))]"
                                  : current === "PRESENT"
                                    ? "border-[hsl(var(--success-border))] bg-[hsl(var(--success-surface))] text-[hsl(var(--success))]"
                                    : current === "LATE"
                                      ? "border-[hsl(var(--warning-border))] bg-[hsl(var(--warning-surface))] text-[hsl(var(--warning))]"
                                      : "border-[hsl(var(--danger-border))] bg-[hsl(var(--danger-surface))] text-[hsl(var(--destructive))]"
                              } ${
                                changed
                                  ? "ring-2 ring-[hsl(var(--warning))] ring-offset-2 ring-offset-[hsl(var(--surface-3))]"
                                  : ""
                              }`}
                            >
                              {current ? STATUS_LABEL[current] : "Set status"}
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                {/* Footer */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[--color-border] pt-4">
                  <p className="t-caption flex-1">
                    {changedCount === 0
                      ? "Tap a status to cycle it — present, absent, late."
                      : `${changedCount} change${changedCount !== 1 ? "s" : ""} ready to send for approval.`}
                  </p>
                  <Button
                    size="sm"
                    disabled={changedCount === 0 || submitting === s.id}
                    onClick={() => submitCorrections(s.id)}
                  >
                    {submitting === s.id ? (
                      <><Loader2 size={14} className="animate-spin" /> Sending…</>
                    ) : (
                      <><Send size={14} /> Send to admin</>
                    )}
                  </Button>
                </div>
              </>
            )}
          </Modal>
        );
      })()}
    </motion.div>
  );
}
