"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ChevronRight, Loader2, Send, CalendarDays, Users, Lock, Unlock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableSkeleton } from "@/components/ui/skeleton";
import { Modal } from "@/components/ui/modal";

// ── Types ──────────────────────────────────────────────────────────────────────

type AttendanceStatus = "PRESENT" | "ABSENT" | "LATE";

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

// ── Component ──────────────────────────────────────────────────────────────────

export default function SessionRecordPage() {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loading, setLoading] = useState(true);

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
    fetch("/api/classadmin/sessions")
      .then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ sessions?: SessionSummary[] }>;
      })
      .then((d) => setSessions(d.sessions ?? []))
      .catch(() => toast.error("Failed to load sessions"))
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

  // ── Toggle a single student's status (Present ↔ Absent cycling) ───────────

  function cycleStatus(
    sessionId: string,
    studentId: string,
    current: AttendanceStatus,
  ) {
    const next: AttendanceStatus =
      current === "PRESENT"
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

    // Only submit students whose status actually changed
    const changed = rows.filter(
      (row) => row.status !== null && edMap[row.studentId] !== row.status,
    );

    if (changed.length === 0) {
      toast("No changes to submit. Toggle at least one student's status.");
      return;
    }

    setSubmitting(sessionId);
    let ok = 0,
      fail = 0;

    for (const row of changed) {
      const newStatus = edMap[row.studentId];
      const reason = `Status correction requested by class admin: ${row.status} → ${newStatus}`;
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

  // ── Status badge helpers ───────────────────────────────────────────────────

  const statusVariant = (
    s: AttendanceStatus,
  ): "success" | "destructive" | "secondary" =>
    s === "PRESENT" ? "success" : s === "LATE" ? "secondary" : "destructive";

  // ── Render ─────────────────────────────────────────────────────────────────

  if (loading)
    return (
      <div className="max-w-3xl space-y-4">
        <div className="h-8 w-48 rounded-lg bg-[hsl(220_16%_18%)] animate-pulse" />
        <TableSkeleton cols={3} rows={6} />
      </div>
    );

  // Only show sessions that have attendance records (i.e. were submitted)
  const markedSessions = sessions.filter(
    (s) => s._count.attendance_records > 0 || s.is_locked,
  );

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Session Record</h1>
        <p className="text-sm text-[--color-muted-foreground] mt-0.5">
          Click a session to review attendance and submit correction requests.
        </p>
      </div>

      {markedSessions.length === 0 ? (
        <Card className="border-[--color-border] bg-linear-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)]">
          <CardContent className="py-10 text-center">
            <CalendarDays size={32} className="mx-auto mb-2 opacity-30 text-[--color-muted-foreground]" />
            <p className="text-sm text-[--color-muted-foreground]">No sessions have been marked yet.</p>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-[--color-border] bg-linear-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)]">
          <CardHeader className="border-b border-[--color-border]/50 pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <CalendarDays size={15} className="text-primary" />
              Sessions
              <span className="text-xs font-normal text-[--color-muted-foreground]">({markedSessions.length})</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <ul>
              {markedSessions.map((s, idx) => {
                const dateLabel = new Date(s.session_date).toLocaleDateString("en-GB", {
                  weekday: "short", day: "numeric", month: "short", year: "numeric",
                });
                return (
                  <li
                    key={s.id}
                    className={`flex items-center justify-between px-6 py-3.5 transition-colors hover:bg-[hsl(220_16%_16%)] cursor-pointer ${idx % 2 !== 0 ? "bg-[hsl(220_16%_12%/50%)]" : ""}`}
                    onClick={() => toggleSession(s.id)}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`p-1.5 rounded-md ${ s.is_locked ? "bg-green-500/10" : "bg-blue-500/10" }`}>
                        {s.is_locked
                          ? <Lock size={13} className="text-green-400" />
                          : <Unlock size={13} className="text-blue-400" />}
                      </div>
                      <div>
                        <p className="text-sm font-medium">
                          Session #{s.session_number}
                          <span className="ml-2 font-normal text-[--color-muted-foreground]">· {dateLabel}</span>
                        </p>
                        <p className="text-xs text-[--color-muted-foreground] flex items-center gap-1 mt-0.5">
                          <Users size={10} /> {s._count.attendance_records} students
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge variant={s.is_locked ? "success" : "secondary"}>
                        {s.is_locked ? "Locked" : "Open"}
                      </Badge>
                      <ChevronRight size={15} className="text-[--color-muted-foreground]" />
                    </div>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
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
          ? detail.rows.filter((row) => row.status !== null && editMap[row.studentId] !== row.status).length
          : 0;

        return (
          <Modal
            isOpen={!!openId}
            onClose={() => setOpenId(null)}
            title={`Session #${s.session_number} Attendance`}
            description={dateLabel}
            maxWidth="max-w-2xl"
          >
            {/* Stats row */}
            <div className="flex items-center gap-3 mb-4 flex-wrap">
              <div className="flex items-center gap-1.5 text-xs text-[--color-muted-foreground] bg-[hsl(220_16%_18%)] px-3 py-1.5 rounded-full">
                <Users size={11} /> {s._count.attendance_records} students
              </div>
              <Badge variant={s.is_locked ? "success" : "secondary"}>
                {s.is_locked ? "Locked" : "Open"}
              </Badge>
              {changedCount > 0 && (
                <span className="text-xs font-semibold text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded-full border border-amber-500/20">
                  {changedCount} unsaved change{changedCount !== 1 ? "s" : ""}
                </span>
              )}
            </div>

            {!detail?.loaded ? (
              <div className="py-4"><TableSkeleton cols={3} rows={5} /></div>
            ) : detail.rows.length === 0 ? (
              <p className="py-4 text-sm text-[--color-muted-foreground] text-center">No student records found.</p>
            ) : (
              <>
                <div className="rounded-lg border border-[--color-border]/60 overflow-hidden">
                  {/* Column headers */}
                  <div className="grid grid-cols-[1fr_110px_140px] gap-3 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[--color-muted-foreground] bg-[hsl(220_16%_10%)] border-b border-[--color-border]/60">
                    <span>Student</span>
                    <span>Roll No.</span>
                    <span>Status</span>
                  </div>
                  <ul className="max-h-[52vh] overflow-y-auto">
                    {detail.rows.map((row, ridx) => {
                      const original = row.status;
                      const current = editMap[row.studentId] ?? original;
                      const changed = original !== null && current !== original;
                      return (
                        <li
                          key={row.studentId}
                          className={`grid grid-cols-[1fr_110px_140px] gap-3 items-center px-4 py-3 transition-colors hover:bg-[hsl(220_16%_16%)] ${ ridx % 2 !== 0 ? "bg-[hsl(220_16%_12%/40%)]" : "" }`}
                        >
                          <span className="text-sm font-medium truncate">{row.name}</span>
                          <span className="text-sm text-[--color-muted-foreground]">{row.roll_number ?? "—"}</span>
                          <div className="flex items-center gap-2">
                            {current === null ? (
                              <Badge variant="default" className="opacity-50 cursor-default select-none">—</Badge>
                            ) : (
                              <button
                                type="button"
                                title="Click to cycle: Present → Absent → Late → Present"
                                onClick={() => cycleStatus(s.id, row.studentId, current)}
                              >
                                <Badge
                                  variant={statusVariant(current)}
                                  className={`cursor-pointer select-none transition-all ${ changed ? "ring-2 ring-amber-400 ring-offset-1 ring-offset-[hsl(220_16%_13%)]" : "" }`}
                                >
                                  {current}
                                </Badge>
                              </button>
                            )}
                            {changed && (
                              <span className="text-[10px] text-amber-500 font-medium whitespace-nowrap">was {original}</span>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                {/* Footer */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[--color-border]/50 mt-4">
                  <p className="text-xs text-[--color-muted-foreground] flex-1">
                    {changedCount === 0
                      ? "Click any status badge to toggle it."
                      : `${changedCount} change${changedCount !== 1 ? "s" : ""} ready to submit.`}
                  </p>
                  <Button
                    size="sm"
                    disabled={changedCount === 0 || submitting === s.id}
                    onClick={() => submitCorrections(s.id)}
                  >
                    {submitting === s.id ? (
                      <><Loader2 size={14} className="animate-spin mr-1.5" /> Submitting…</>
                    ) : (
                      <><Send size={14} className="mr-1.5" /> Submit to Admin</>
                    )}
                  </Button>
                </div>
              </>
            )}
          </Modal>
        );
      })()}
    </div>
  );
}
