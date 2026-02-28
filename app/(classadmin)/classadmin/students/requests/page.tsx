"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Plus, Pencil, Trash2, X, Check, Users, ClipboardList } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TableSkeleton } from "@/components/ui/skeleton";
import type { Student } from "@/types/entities";

type RequestRecord = {
  id: string;
  type: string;
  status: string;
  created_at: string;
  reviewed_at: string | null;
};

type EditState = {
  studentId: string;
  name: string;
  rollNumber: string;
};

export default function StudentRequestsPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [requests, setRequests] = useState<RequestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [editState, setEditState] = useState<EditState | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null); // studentId being deleted

  // Add-student form fields
  const [addName, setAddName] = useState("");
  const [addRoll, setAddRoll] = useState("");
  const [addEmail, setAddEmail] = useState("");

  function load() {
    setLoading(true);
    Promise.all([
      fetch("/api/classadmin/students").then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ students?: Student[] }>;
      }),
      fetch("/api/classadmin/requests").then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ studentRequests?: RequestRecord[] }>;
      }),
    ])
      .then(([sd, rq]) => {
        setStudents(sd.students ?? []);
        setRequests(rq.studentRequests ?? []);
      })
      .catch(() => toast.error("Failed to load data"))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  // ── Submit helpers ────────────────────────────────────────────────────────

  async function submitRequest(body: Record<string, unknown>) {
    const res = await fetch("/api/classadmin/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) throw new Error(data.error ?? "Failed to submit request");
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await submitRequest({
        requestCategory: "student",
        type: "ADD",
        payload: { name: addName, roll_number: addRoll, email: addEmail },
      });
      toast.success("Add student request sent to admin for approval.");
      setShowAdd(false);
      setAddName("");
      setAddRoll("");
      setAddEmail("");
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editState) return;
    const changes: Record<string, string> = {};
    if (editState.name.trim()) changes["name"] = editState.name.trim();
    if (editState.rollNumber.trim())
      changes["roll_number"] = editState.rollNumber.trim();
    if (Object.keys(changes).length === 0) {
      toast.error("Enter at least one field to update.");
      return;
    }
    setSubmitting(true);
    try {
      await submitRequest({
        requestCategory: "student",
        type: "UPDATE",
        payload: { student_id: editState.studentId, changes },
      });
      toast.success("Update request sent to admin for approval.");
      setEditState(null);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(student: Student) {
    if (
      !confirm(
        `Remove ${student.name} (${student.roll_number ?? student.email}) from section? This sends a request to admin.`,
      )
    )
      return;
    setDeleting(student.id);
    try {
      await submitRequest({
        requestCategory: "student",
        type: "DELETE",
        payload: { student_id: student.id },
      });
      toast.success("Delete request sent to admin for approval.");
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setDeleting(null);
    }
  }

  const statusVariant = (
    s: string,
  ): "default" | "success" | "destructive" | "secondary" =>
    s === "APPROVED"
      ? "success"
      : s === "REJECTED"
        ? "destructive"
        : s === "EXPIRED"
          ? "secondary"
          : "default";

  if (loading) {
    return (
      <div className="max-w-4xl space-y-4">
        <div className="h-8 w-56 rounded-lg bg-[hsl(220_16%_18%)] animate-pulse" />
        <TableSkeleton cols={4} rows={6} />
      </div>
    );
  }

  return (
    <div className="max-w-4xl space-y-5">
      {/* Page header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Update Student Data</h1>
          <p className="text-sm text-[--color-muted-foreground] mt-0.5">Manage students in your section</p>
        </div>
        <Button
          size="sm"
          onClick={() => {
            setShowAdd((v) => !v);
            setEditState(null);
          }}
        >
          <Plus size={14} className="mr-1" />
          Add New Student
        </Button>
      </div>

      {/* Add student form */}
      {showAdd && (
        <Card className="border-[--color-border] bg-linear-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)]">
          <CardHeader className="border-b border-[--color-border]/50 pb-3">
            <CardTitle className="text-base flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Users size={15} className="text-primary" />
                Add New Student
              </span>
              <button
                onClick={() => setShowAdd(false)}
                className="text-[--color-muted-foreground] hover:text-[--color-foreground] p-1 rounded-md hover:bg-[hsl(220_16%_18%)] transition-colors"
              >
                <X size={16} />
              </button>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAdd} className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label htmlFor="add-name">Full Name</Label>
                <Input
                  id="add-name"
                  value={addName}
                  onChange={(e) => setAddName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="add-roll">Roll Number</Label>
                <Input
                  id="add-roll"
                  value={addRoll}
                  onChange={(e) => setAddRoll(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="add-email">Email</Label>
                <Input
                  id="add-email"
                  type="email"
                  value={addEmail}
                  onChange={(e) => setAddEmail(e.target.value)}
                  required
                />
              </div>
              <div className="col-span-3 flex gap-2">
                <Button type="submit" size="sm" disabled={submitting}>
                  {submitting && (
                    <Loader2 size={14} className="animate-spin mr-1" />
                  )}
                  Send Add Request to Admin
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setShowAdd(false)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Students table */}
      <Card className="border-[--color-border] bg-linear-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)]">
        <CardHeader className="border-b border-[--color-border]/50 pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Users size={15} className="text-primary" />
            My Section Students
            <span className="text-xs font-normal text-[--color-muted-foreground]">({students.length})</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {students.length === 0 ? (
            <p className="px-6 py-4 text-sm text-[--color-muted-foreground]">
              No students in your section yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
            <div className="min-w-140">
              {/* Table header */}
              <div className="grid grid-cols-[1fr_110px_1fr_140px] gap-3 px-6 py-2 text-xs font-semibold uppercase tracking-wider text-[--color-muted-foreground] border-b border-[--color-border]/50">
                <span>Name</span>
                <span>Roll No.</span>
                <span>Email / WhatsApp</span>
                <span>Actions</span>
              </div>

              <ul>
                {students.map((s, idx) => (
                  <li key={s.id} className={idx % 2 !== 0 ? "bg-[hsl(220_16%_12%/50%)]" : ""}>
                    {/* Normal row */}
                    {editState?.studentId !== s.id ? (
                      <div className="grid grid-cols-[1fr_110px_1fr_140px] gap-3 items-center px-6 py-3.5 transition-colors hover:bg-[hsl(220_16%_16%)]">
                        <span className="text-sm font-medium truncate">{s.name}</span>
                        <span className="text-sm text-[--color-muted-foreground]">{s.roll_number ?? "—"}</span>
                        <span className="text-sm text-[--color-muted-foreground] truncate">
                          {s.email}
                        </span>
                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setEditState({
                                studentId: s.id,
                                name: s.name,
                                rollNumber: s.roll_number ?? "",
                              })
                            }
                          >
                            <Pencil size={13} className="mr-1" />
                            Update
                          </Button>
                          <Button
                            variant="destructive"
                            size="sm"
                            disabled={deleting === s.id}
                            onClick={() => handleDelete(s)}
                          >
                            {deleting === s.id ? (
                              <Loader2 size={13} className="animate-spin" />
                            ) : (
                              <Trash2 size={13} />
                            )}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      /* Inline edit row */
                      <form
                        onSubmit={handleUpdate}
                        className="px-6 py-3 space-y-2 bg-[hsl(220_16%_14%/0.8)]"
                      >
                        <p className="text-xs font-semibold text-[--color-muted-foreground] uppercase tracking-wider">
                          Editing: {s.name}
                        </p>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <Label>New Name</Label>
                            <Input
                              placeholder={s.name}
                              value={editState.name}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  name: e.target.value,
                                })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>New Roll Number</Label>
                            <Input
                              placeholder={s.roll_number ?? "e.g. 2023-CS-01"}
                              value={editState.rollNumber}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  rollNumber: e.target.value,
                                })
                              }
                            />
                          </div>
                        </div>
                        <div className="flex gap-2 pt-1">
                          <Button type="submit" size="sm" disabled={submitting}>
                            {submitting ? (
                              <Loader2
                                size={13}
                                className="animate-spin mr-1"
                              />
                            ) : (
                              <Check size={13} className="mr-1" />
                            )}
                            Send Update Request
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setEditState(null)}
                          >
                            <X size={13} className="mr-1" /> Cancel
                          </Button>
                        </div>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* My pending requests history */}
      {requests.length > 0 && (
        <Card className="border-[--color-border] bg-linear-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)]">
          <CardHeader className="border-b border-[--color-border]/50 pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <ClipboardList size={15} className="text-primary" />
              My Submitted Requests
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <ul>
              {requests.map((r, idx) => (
                <li
                  key={r.id}
                  className={`flex items-center justify-between px-6 py-3.5 transition-colors hover:bg-[hsl(220_16%_16%)] ${idx % 2 !== 0 ? "bg-[hsl(220_16%_12%/50%)]" : ""}`}
                >
                  <div>
                    <p className="text-sm font-medium">{r.type} Student</p>
                    <p className="text-xs text-[--color-muted-foreground]">
                      {new Date(r.created_at).toLocaleString()}
                      {r.reviewed_at &&
                        ` · Reviewed: ${new Date(r.reviewed_at).toLocaleString()}`}
                    </p>
                  </div>
                  <Badge variant={statusVariant(r.status)}>{r.status}</Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
