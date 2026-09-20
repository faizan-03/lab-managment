"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { motion, useReducedMotion } from "framer-motion";
import {
  Plus,
  Loader2,
  Trash2,
  CalendarDays,
  Users,
  Lock,
  Unlock,
  ChevronRight,
  X,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { TableSkeleton } from "@/components/ui/skeleton";
import { Select } from "@/components/ui/select-dark";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { PageHeader, SectionHeading } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { RowActions } from "@/components/ui/toolbar";
import { Tooltip } from "@/components/ui/tooltip";
import { rise, stagger } from "@/lib/ui/motion";

type Session = {
  id: string;
  session_date: string;
  session_number: number;
  is_locked: boolean;
  marked_at: string | null;
  _count: { attendance_records: number };
};

export default function ClassAdminSessionsPage() {
  const router = useRouter();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [date, setDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [sessionNum, setSessionNum] = useState<1 | 2>(1);
  const reduce = useReducedMotion();

  // Deletion state
  const [sessionToDelete, setSessionToDelete] = useState<Session | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  function load() {
    setLoading(true);
    fetch("/api/classadmin/sessions")
      .then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ sessions?: Session[] }>;
      })
      .then((d) => setSessions(d.sessions ?? []))
      .catch(() => toast.error("Failed to load sessions"))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/classadmin/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionDate: date, sessionNumber: sessionNum }),
      });
      const data = (await res.json()) as {
        session?: { id: string };
        error?: string;
      };
      if (!res.ok) {
        toast.error(data.error ?? "Failed to create session");
        return;
      }
      toast.success("Session created!");
      setShowForm(false);
      router.push(`/classadmin/attendance/sessions/${data.session!.id}`);
    } catch {
      toast.error("Network error");
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete() {
    if (!sessionToDelete) return;
    setIsDeleting(true);
    try {
      const res = await fetch(
        `/api/classadmin/sessions/${sessionToDelete.id}`,
        {
          method: "DELETE",
        },
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data.error ?? "Failed to delete session");
        return;
      }
      toast.success("Session deleted.");
      setSessions((prev) => prev.filter((s) => s.id !== sessionToDelete.id));
      setSessionToDelete(null);
    } catch {
      toast.error("Network error");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <motion.div
      variants={reduce ? undefined : stagger}
      initial={reduce ? undefined : "hidden"}
      animate={reduce ? undefined : "show"}
      className="max-w-3xl space-y-5"
    >
      <motion.div variants={reduce ? undefined : rise}>
        <PageHeader
          title="Sessions"
          description="A class duty: each lab class your section sits is a session. Open one to mark it, then lock it so the record is final."
          actions={
            <Button size="sm" onClick={() => setShowForm((v) => !v)}>
              {showForm ? (
                <>
                  <X size={14} /> Close
                </>
              ) : (
                <>
                  <Plus size={14} /> New session
                </>
              )}
            </Button>
          }
        />
      </motion.div>

      {/* Create Form */}
      {showForm && (
        <motion.div
          variants={reduce ? undefined : rise}
          initial={reduce ? undefined : "hidden"}
          animate={reduce ? undefined : "show"}
        >
          <Card className="border-[hsl(var(--accent-role)/0.35)]">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-[--color-muted-foreground]">
                <CalendarDays size={14} aria-hidden />
                New session
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreate} className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="s-date">Session date</Label>
                  <Input
                    id="s-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="s-num">Session number</Label>
                  <Select
                    id="s-num"
                    value={sessionNum}
                    onChange={(e) =>
                      setSessionNum(Number(e.target.value) as 1 | 2)
                    }
                  >
                    <option value={1}>Session 1</option>
                    <option value={2}>Session 2</option>
                  </Select>
                </div>
                <div className="flex gap-2 sm:col-span-2">
                  <Button type="submit" disabled={creating} className="flex-1">
                    {creating && (
                      <Loader2 size={14} className="animate-spin" />
                    )}
                    {creating ? "Creating…" : "Create & open"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowForm(false)}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Sessions List */}
      <motion.section variants={reduce ? undefined : rise} className="space-y-3">
        <SectionHeading count={loading ? undefined : sessions.length}>
          All sessions
        </SectionHeading>

        {loading ? (
          <Card>
            <CardContent className="p-4">
              <TableSkeleton cols={4} rows={5} />
            </CardContent>
          </Card>
        ) : sessions.length === 0 ? (
          <EmptyState
            icon={<CalendarDays size={20} />}
            title="No sessions yet"
            hint="Create a session for the lab your section is sitting, then mark attendance against it."
            action={
              <Button size="sm" onClick={() => setShowForm(true)}>
                <Plus size={14} /> New session
              </Button>
            }
          />
        ) : (
          <Card>
            <CardContent className="p-0">
              <ul className="divide-y divide-[--color-border]">
                {sessions.map((s) => (
                  <li
                    key={s.id}
                    className="group flex items-center gap-2 pr-2 transition-colors hover:bg-[hsl(var(--surface-2))] sm:pr-3"
                  >
                    <button
                      type="button"
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-4 py-3 text-left sm:px-5"
                      onClick={() =>
                        router.push(`/classadmin/attendance/sessions/${s.id}`)
                      }
                    >
                      <span
                        aria-hidden
                        className={
                          s.is_locked
                            ? "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[hsl(var(--success-surface))] text-[hsl(var(--success))]"
                            : "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[hsl(var(--accent-role)/0.12)] text-[hsl(var(--accent-role))]"
                        }
                      >
                        {s.is_locked ? <Lock size={14} /> : <Unlock size={14} />}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">
                          {new Date(s.session_date).toLocaleDateString("en-GB", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                          <span className="ml-2 font-normal text-[--color-muted-foreground]">
                            · Session {s.session_number}
                          </span>
                        </span>
                        <span className="t-caption flex items-center gap-1">
                          <Users size={11} aria-hidden />
                          {s._count.attendance_records} marked
                        </span>
                      </span>
                    </button>

                    <Badge
                      variant={s.is_locked ? "success" : "info"}
                      className="shrink-0"
                    >
                      {s.is_locked ? "Locked" : "Open"}
                    </Badge>

                    <RowActions>
                      <Tooltip label="Delete session">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete session ${s.session_number} on ${new Date(s.session_date).toLocaleDateString("en-GB")}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSessionToDelete(s);
                          }}
                          className="hover:bg-[hsl(var(--danger-surface))] hover:text-[hsl(var(--destructive))]"
                        >
                          <Trash2 size={14} />
                        </Button>
                      </Tooltip>
                    </RowActions>

                    <ChevronRight
                      size={15}
                      aria-hidden
                      className="hidden shrink-0 text-[--color-muted-foreground] sm:block"
                    />
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </motion.section>

      <AlertDialog
        isOpen={!!sessionToDelete}
        onClose={() => setSessionToDelete(null)}
        onConfirm={handleDelete}
        isLoading={isDeleting}
        title="Delete Session?"
        description={`This will permanently delete the session from ${sessionToDelete ? new Date(sessionToDelete.session_date).toLocaleDateString() : ""} (Session ${sessionToDelete?.session_number}) and all its marked attendance. This cannot be undone.`}
        confirmText="Delete Session"
        isDestructive
      />
    </motion.div>
  );
}
