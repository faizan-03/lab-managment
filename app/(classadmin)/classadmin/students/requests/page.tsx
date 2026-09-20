"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { motion, useReducedMotion } from "framer-motion";
import {
  Loader2,
  Plus,
  Pencil,
  Trash2,
  X,
  Check,
  Users,
  ClipboardList,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TableSkeleton } from "@/components/ui/skeleton";
import { Modal } from "@/components/ui/modal";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { PageHeader, SectionHeading } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { RowActions } from "@/components/ui/toolbar";
import { Tooltip } from "@/components/ui/tooltip";
import { Avatar } from "@/components/ui/avatar";
import { rise, stagger } from "@/lib/ui/motion";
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

/**
 * Pending is `warning`, not the accent: a request that is still with the admin
 * is unfinished business, and it should not look the same as an approved one.
 */
const statusVariant = (
  s: string,
): "success" | "destructive" | "secondary" | "warning" =>
  s === "APPROVED"
    ? "success"
    : s === "REJECTED"
      ? "destructive"
      : s === "EXPIRED"
        ? "secondary"
        : "warning";

const REQUEST_LABEL: Record<string, string> = {
  ADD: "Add student",
  UPDATE: "Update student",
  DELETE: "Remove student",
};

function RequestRow({ r }: { r: RequestRecord }) {
  return (
    <li className="flex items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-[hsl(var(--surface-2))] sm:px-5">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">
          {REQUEST_LABEL[r.type] ?? `${r.type} student`}
        </p>
        <p className="t-caption">
          Sent {new Date(r.created_at).toLocaleString()}
          {r.reviewed_at &&
            ` · reviewed ${new Date(r.reviewed_at).toLocaleString()}`}
        </p>
      </div>
      <Badge variant={statusVariant(r.status)} className="shrink-0">
        {r.status}
      </Badge>
    </li>
  );
}

export default function StudentRequestsPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [requests, setRequests] = useState<RequestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [editState, setEditState] = useState<EditState | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null); // studentId being deleted
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);
  const reduce = useReducedMotion();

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

  function handleDelete(student: Student) {
    setDeleteTarget(student);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(deleteTarget.id);
    try {
      await submitRequest({
        requestCategory: "student",
        type: "DELETE",
        payload: { student_id: deleteTarget.id },
      });
      toast.success("Delete request sent to admin for approval.");
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setDeleting(null);
    }
  }

  if (loading) {
    return (
      <div className="max-w-4xl space-y-4">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-[hsl(var(--surface-3))]" />
        <TableSkeleton cols={4} rows={6} />
      </div>
    );
  }

  const pendingRequests = requests.filter((r) => r.status === "PENDING");
  const resolvedRequests = requests.filter((r) => r.status !== "PENDING");

  return (
    <motion.div
      variants={reduce ? undefined : stagger}
      initial={reduce ? undefined : "hidden"}
      animate={reduce ? undefined : "show"}
      className="max-w-4xl space-y-6"
    >
      <motion.div variants={reduce ? undefined : rise}>
        <PageHeader
          title="Student data"
          description="A class duty: keep your section's roster correct. Nothing here changes a record directly — each action sends the admin a request to approve."
          actions={
            <Button
              size="sm"
              onClick={() => {
                setShowAdd((v) => !v);
                setEditState(null);
              }}
            >
              {showAdd ? (
                <>
                  <X size={14} /> Close
                </>
              ) : (
                <>
                  <Plus size={14} /> Add student
                </>
              )}
            </Button>
          }
        />
      </motion.div>

      {/* Add student form */}
      {showAdd && (
        <motion.div
          variants={reduce ? undefined : rise}
          initial={reduce ? undefined : "hidden"}
          animate={reduce ? undefined : "show"}
        >
          <Card className="border-[hsl(var(--accent-role)/0.35)]">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-[--color-muted-foreground]">
                <Users size={14} aria-hidden />
                New student
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleAdd}
                className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
              >
                <div className="space-y-1.5">
                  <Label htmlFor="add-name">Full name</Label>
                  <Input
                    id="add-name"
                    value={addName}
                    onChange={(e) => setAddName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="add-roll">Roll number</Label>
                  <Input
                    id="add-roll"
                    value={addRoll}
                    onChange={(e) => setAddRoll(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="add-email">Email</Label>
                  <Input
                    id="add-email"
                    type="email"
                    value={addEmail}
                    onChange={(e) => setAddEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-3">
                  <Button type="submit" size="sm" disabled={submitting}>
                    {submitting && (
                      <Loader2 size={14} className="animate-spin" />
                    )}
                    Send request to admin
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
        </motion.div>
      )}

      {/* Students */}
      <motion.section variants={reduce ? undefined : rise} className="space-y-3">
        <SectionHeading count={students.length}>My section</SectionHeading>

        {students.length === 0 ? (
          <EmptyState
            icon={<Users size={20} />}
            title="No students in your section yet"
            hint="Add the people in your lab section. Each one goes to the admin for approval before they appear."
            action={
              <Button size="sm" onClick={() => setShowAdd(true)}>
                <Plus size={14} /> Add student
              </Button>
            }
          />
        ) : (
          <Card>
            <CardContent className="p-0">
              <ul className="divide-y divide-[--color-border]">
                {students.map((s) => (
                  <li
                    key={s.id}
                    className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-[hsl(var(--surface-2))] sm:px-5"
                  >
                    <Avatar name={s.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {s.name}
                        <span className="ml-2 font-mono text-xs font-normal text-[--color-muted-foreground]">
                          {s.roll_number ?? "—"}
                        </span>
                      </p>
                      <p className="t-caption truncate">{s.email}</p>
                    </div>

                    <RowActions>
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`Request an update to ${s.name}`}
                        onClick={() =>
                          setEditState({
                            studentId: s.id,
                            name: s.name,
                            rollNumber: s.roll_number ?? "",
                          })
                        }
                      >
                        <Pencil size={13} aria-hidden />
                        <span className="hidden sm:inline">Update</span>
                      </Button>
                      <Tooltip label="Request removal">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Request removal of ${s.name}`}
                          disabled={deleting === s.id}
                          onClick={() => handleDelete(s)}
                          className="hover:bg-[hsl(var(--danger-surface))] hover:text-[hsl(var(--destructive))]"
                        >
                          {deleting === s.id ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <Trash2 size={14} />
                          )}
                        </Button>
                      </Tooltip>
                    </RowActions>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </motion.section>

      {/* My submitted requests */}
      {requests.length > 0 && (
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
                hint="Every request you have sent has been reviewed."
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

      {/* ── Update Student Modal ──────────────────────────────── */}
      {editState && (() => {
        const student = students.find((s) => s.id === editState.studentId);
        return (
          <Modal
            isOpen={!!editState}
            onClose={() => setEditState(null)}
            title="Update student"
            description={`Editing details for ${student?.name ?? "student"}. Changes will be sent for admin approval.`}
          >
            <form onSubmit={handleUpdate} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="edit-name">New name</Label>
                <Input
                  id="edit-name"
                  placeholder={student?.name ?? ""}
                  value={editState.name}
                  onChange={(e) => setEditState({ ...editState, name: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-roll">New roll number</Label>
                <Input
                  id="edit-roll"
                  placeholder={student?.roll_number ?? "e.g. 2023-CS-01"}
                  value={editState.rollNumber}
                  onChange={(e) => setEditState({ ...editState, rollNumber: e.target.value })}
                />
              </div>
              <div className="flex gap-3 pt-1">
                <Button type="submit" className="flex-1" disabled={submitting}>
                  {submitting
                    ? <><Loader2 size={14} className="animate-spin" /> Sending…</>
                    : <><Check size={14} /> Send update request</>
                  }
                </Button>
                <Button type="button" variant="outline" onClick={() => setEditState(null)} disabled={submitting}>
                  Cancel
                </Button>
              </div>
            </form>
          </Modal>
        );
      })()}

      {/* Delete Confirmation Dialog */}
      <AlertDialog
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Remove Student"
        description={`Remove ${deleteTarget?.name} (${deleteTarget?.roll_number ?? deleteTarget?.email}) from your section? This will send a removal request to the admin for approval.`}
        confirmText="Remove"
        cancelText="Cancel"
        isDestructive
        isLoading={!!deleting}
      />
    </motion.div>
  );
}
