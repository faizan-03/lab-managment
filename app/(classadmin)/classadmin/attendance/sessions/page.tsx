"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Loader2, Trash2, CalendarDays, Users, Lock, Unlock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { TableSkeleton } from "@/components/ui/skeleton";
import { Select } from "@/components/ui/select-dark";
import { AlertDialog } from "@/components/ui/alert-dialog";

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
    <div className="max-w-3xl space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Sessions</h1>
          <p className="text-sm text-[--color-muted-foreground] mt-0.5">Manage lab attendance sessions</p>
        </div>
        <Button size="sm" onClick={() => setShowForm((v) => !v)}>
          <Plus size={14} className="mr-1" /> New Session
        </Button>
      </div>

      {/* Create Form */}
      {showForm && (
        <Card className="border-[--color-border] bg-linear-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)]">
          <CardHeader className="border-b border-[--color-border]/50 pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <CalendarDays size={15} className="text-primary" />
              Create New Session
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="s-date">Session Date</Label>
                <Input
                  id="s-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="s-num">Session Number</Label>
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
              <div className="col-span-2 flex gap-2">
                <Button type="submit" disabled={creating} className="flex-1">
                  {creating && (
                    <Loader2 size={14} className="animate-spin mr-1" />
                  )}
                  {creating ? "Creating…" : "Create & Open"}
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
      )}

      {/* Sessions List */}
      <Card className="border-[--color-border] bg-linear-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)]">
        <CardHeader className="border-b border-[--color-border]/50 pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <CalendarDays size={15} className="text-primary" />
            All Sessions
            <span className="text-xs font-normal text-[--color-muted-foreground]">({sessions.length})</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-4">
              <TableSkeleton cols={4} rows={5} />
            </div>
          ) : sessions.length === 0 ? (
            <p className="px-6 py-4 text-sm text-[--color-muted-foreground]">
              No sessions yet. Create one to get started.
            </p>
          ) : (
            <div className="overflow-x-auto">
            <div className="min-w-120">
              {/* Header */}
              <div className="grid grid-cols-[1fr_80px_80px_100px_56px] gap-3 px-6 py-2 text-xs font-semibold uppercase tracking-wider text-[--color-muted-foreground] border-b border-[--color-border]/50">
                <span>Date</span>
                <span>Session</span>
                <span>Students</span>
                <span>Status</span>
                <span />
              </div>
              <ul>
                {sessions.map((s, idx) => (
                  <li
                    key={s.id}
                    className={`grid grid-cols-[1fr_80px_80px_100px_56px] gap-3 items-center px-6 py-3.5 transition-colors hover:bg-[hsl(220_16%_16%)] ${idx % 2 !== 0 ? "bg-[hsl(220_16%_12%/50%)]" : ""}`}
                  >
                    {/* Clickable row */}
                    <button
                      type="button"
                      className="text-left text-sm font-medium hover:text-primary transition-colors flex items-center gap-2 cursor-pointer"
                      onClick={() =>
                        router.push(`/classadmin/attendance/sessions/${s.id}`)
                      }
                    >
                      <div className={`p-1 rounded ${s.is_locked ? "bg-green-500/10" : "bg-blue-500/10"}`}>
                        {s.is_locked ? <Lock size={11} className="text-green-400" /> : <Unlock size={11} className="text-blue-400" />}
                      </div>
                      {new Date(s.session_date).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </button>
                    <span className="text-sm text-[--color-muted-foreground] font-medium">
                      #{s.session_number}
                    </span>
                    <span className="text-sm text-[--color-muted-foreground] flex items-center gap-1">
                      <Users size={11} />{s._count.attendance_records}
                    </span>
                    <Badge variant={s.is_locked ? "success" : "secondary"}>
                      {s.is_locked ? "Locked" : "Open"}
                    </Badge>
                    {/* Delete button — triggers AlertDialog */}
                    <button
                      type="button"
                      title="Delete session"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSessionToDelete(s);
                      }}
                      className="flex items-center justify-center h-8 w-8 rounded-md transition-colors text-[--color-muted-foreground] hover:bg-red-600/10 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            </div>
          )}
        </CardContent>
      </Card>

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
    </div>
  );
}
