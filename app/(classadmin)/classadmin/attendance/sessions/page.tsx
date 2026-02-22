"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Loader2, Trash2 } from "lucide-react";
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
    <div className="max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Sessions</h1>
        <Button size="sm" onClick={() => setShowForm((v) => !v)}>
          <Plus size={14} className="mr-1" /> New Session
        </Button>
      </div>

      {/* Create Form */}
      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Create New Session</CardTitle>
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
      <Card>
        <CardHeader>
          <CardTitle className="text-base">All Sessions</CardTitle>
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
              <div className="grid grid-cols-[1fr_80px_80px_100px_56px] gap-3 px-6 py-2 text-xs font-semibold uppercase tracking-wider text-[--color-muted-foreground] border-b border-[--color-border]">
                <span>Date</span>
                <span>Session</span>
                <span>Students</span>
                <span>Status</span>
                <span />
              </div>
              <ul className="divide-y divide-[--color-border]">
                {sessions.map((s) => (
                  <li
                    key={s.id}
                    className="grid grid-cols-[1fr_80px_80px_100px_56px] gap-3 items-center px-6 py-3"
                  >
                    {/* Clickable row */}
                    <button
                      type="button"
                      className="text-left text-sm font-medium hover:underline"
                      onClick={() =>
                        router.push(`/classadmin/attendance/sessions/${s.id}`)
                      }
                    >
                      {new Date(s.session_date).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </button>
                    <span className="text-sm text-[--color-muted-foreground]">
                      #{s.session_number}
                    </span>
                    <span className="text-sm text-[--color-muted-foreground]">
                      {s._count.attendance_records}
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
                      className="flex items-center justify-center h-8 w-8 rounded-md transition-colors text-[--color-muted-foreground] hover:bg-red-600/10 hover:text-red-500"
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
