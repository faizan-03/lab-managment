"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ChevronDown, ChevronRight, Loader2, Send } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableSkeleton } from "@/components/ui/skeleton";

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

  // Which session is expanded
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

  // ── Toggle session open/closed ─────────────────────────────────────────────

  async function toggleSession(sessionId: string) {
    if (openId === sessionId) {
      setOpenId(null);
      return;
    }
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
    <div className="max-w-3xl space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Session Record</h1>
        <p className="text-sm text-[--color-muted-foreground] mt-0.5">
          Click a session to review attendance and submit correction requests.
        </p>
      </div>

      {markedSessions.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-[--color-muted-foreground]">
            No sessions have been marked yet.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {markedSessions.map((s) => {
            const isOpen = openId === s.id;
            const detail = details[s.id];
            const editMap = edits[s.id] ?? {};
            const dateLabel = new Date(s.session_date).toLocaleDateString(
              "en-GB",
              {
                day: "numeric",
                month: "short",
                year: "numeric",
              },
            );

            // Count pending changes
            const changedCount = detail?.loaded
              ? detail.rows.filter(
                  (row) =>
                    row.status !== null &&
                    editMap[row.studentId] !== row.status,
                ).length
              : 0;

            return (
              <Card key={s.id} className="overflow-hidden">
                {/* Session header — click to expand */}
                <button
                  type="button"
                  className="w-full text-left"
                  onClick={() => toggleSession(s.id)}
                >
                  <CardHeader className="py-3 hover:bg-[hsl(220_16%_16%/0.6)] transition-colors">
                    <div className="flex items-center gap-3">
                      {isOpen ? (
                        <ChevronDown
                          size={16}
                          className="shrink-0 text-[--color-muted-foreground]"
                        />
                      ) : (
                        <ChevronRight
                          size={16}
                          className="shrink-0 text-[--color-muted-foreground]"
                        />
                      )}
                      <CardTitle className="text-sm font-medium flex-1">
                        Session #{s.session_number} — {dateLabel}
                      </CardTitle>
                      <span className="text-xs text-[--color-muted-foreground]">
                        {s._count.attendance_records} students
                      </span>
                      <Badge variant={s.is_locked ? "success" : "secondary"}>
                        {s.is_locked ? "Locked" : "Open"}
                      </Badge>
                    </div>
                  </CardHeader>
                </button>

                {/* Expanded detail */}
                {isOpen && (
                  <CardContent className="p-0 border-t border-[--color-border]">
                    {!detail?.loaded ? (
                      <div className="px-6 py-4">
                        <TableSkeleton cols={3} rows={4} />
                      </div>
                    ) : detail.rows.length === 0 ? (
                      <p className="px-6 py-4 text-sm text-[--color-muted-foreground]">
                        No student records found.
                      </p>
                    ) : (
                      <>
                      <div className="overflow-x-auto">
                      <div className="min-w-96">
                        {/* Column headers */}
                        <div className="grid grid-cols-[1fr_110px_130px] gap-3 px-6 py-2 text-xs font-semibold uppercase tracking-wider text-[--color-muted-foreground] border-b border-[--color-border]">
                          <span>Student</span>
                          <span>Roll No.</span>
                          <span>Status</span>
                        </div>

                        {/* Student rows */}
                        <ul className="divide-y divide-[--color-border]">
                          {detail.rows.map((row) => {
                            const original = row.status;
                            const current = editMap[row.studentId] ?? original;
                            const changed =
                              original !== null && current !== original;

                            return (
                              <li
                                key={row.studentId}
                                className="grid grid-cols-[1fr_110px_130px] gap-3 items-center px-6 py-2.5"
                              >
                                <span className="text-sm font-medium truncate">
                                  {row.name}
                                </span>
                                <span className="text-sm text-[--color-muted-foreground]">
                                  {row.roll_number ?? "—"}
                                </span>
                                {/* Clickable status badge — toggles Present/Absent/Late */}
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    title="Click to cycle: Present → Absent → Late → Present"
                                    onClick={() =>
                                      cycleStatus(
                                        s.id,
                                        row.studentId,
                                        current ?? "PRESENT",
                                      )
                                    }
                                  >
                                    <Badge
                                      variant={
                                        current
                                          ? statusVariant(current)
                                          : "default"
                                      }
                                      className={`cursor-pointer select-none transition-opacity ${changed ? "ring-2 ring-amber-400" : ""}`}
                                    >
                                      {current ?? "—"}
                                    </Badge>
                                  </button>
                                  {changed && (
                                    <span className="text-[10px] text-amber-500 font-medium">
                                      was {original}
                                    </span>
                                  )}
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                        </div>
                        </div>

                        {/* Submit footer */}
                        <div className="px-6 py-4 border-t border-[--color-border] bg-[hsl(220_16%_12%/0.5)] flex flex-wrap items-center justify-between gap-4">
                          <p className="text-xs text-[--color-muted-foreground] flex-1">
                            {changedCount === 0
                              ? "Click any status badge to toggle it, then submit for admin approval."
                              : `${changedCount} change${changedCount !== 1 ? "s" : ""} pending submission.`}
                          </p>
                          <Button
                            size="sm"
                            disabled={changedCount === 0 || submitting === s.id}
                            onClick={() => submitCorrections(s.id)}
                          >
                            {submitting === s.id ? (
                              <>
                                <Loader2
                                  size={14}
                                  className="animate-spin mr-1"
                                />
                                Submitting…
                              </>
                            ) : (
                              <>
                                <Send size={14} className="mr-1" />
                                Submit to Admin
                              </>
                            )}
                          </Button>
                        </div>
                      </>
                    )}
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
