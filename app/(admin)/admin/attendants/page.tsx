"use client";

/**
 * Admin → Lab Attendants
 *
 * Creates the accounts that hold classes. An attendant sees only the classes he
 * is assigned, so this page is purely about the accounts themselves — the
 * assignment happens on the Classes page.
 */

import { useCallback, useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import { Plus, UserPlus, Copy, Check, ShieldOff, BookOpen, Users } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { PageHeader, SectionHeading } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { RowActions } from "@/components/ui/toolbar";
import { Tooltip } from "@/components/ui/tooltip";
import { StatusDot } from "@/components/ui/status-dot";
import { LoadingButton } from "@/components/admin/LoadingButton";
import { TableSkeleton } from "@/components/ui/skeleton";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import { rise, stagger } from "@/lib/ui/motion";

type CourseRef = { id: string; code: string; name: string };

type Attendant = {
  id: string;
  name: string;
  email: string;
  is_active: boolean;
  last_login_at: string | null;
  classCount: number;
  /** What they are qualified to teach — the only courses their classes may use. */
  courses: CourseRef[];
  created_at: string;
};

async function jsonOrThrow(res: Response) {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? "Request failed");
  return body;
}

export default function AttendantsPage() {
  const [attendants, setAttendants] = useState<Attendant[] | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [creating, setCreating] = useState(false);

  /** Sign-in details for the account just created, plus whether the e-mail sent. */
  const [issued, setIssued] = useState<
    { email: string; tempPassword: string; emailSent: boolean } | null
  >(null);
  const [copied, setCopied] = useState(false);

  const [toDeactivate, setToDeactivate] = useState<Attendant | null>(null);
  const [deactivating, setDeactivating] = useState(false);

  const [allCourses, setAllCourses] = useState<CourseRef[]>([]);
  /** Courses ticked on the create form, and in the edit dialog. */
  const [newCourseIds, setNewCourseIds] = useState<string[]>([]);
  const [editing, setEditing] = useState<Attendant | null>(null);
  const [editCourseIds, setEditCourseIds] = useState<string[]>([]);
  const [savingCourses, setSavingCourses] = useState(false);

  const toggle = (list: string[], id: string) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

  const load = useCallback(async () => {
    try {
      const [a, c] = await Promise.all([
        jsonOrThrow(await fetch("/api/admin/attendants")),
        jsonOrThrow(await fetch("/api/admin/courses")),
      ]);
      setAttendants(a.attendants ?? []);
      setAllCourses(c.courses ?? []);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load instructors");
      setAttendants([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      toast.error("Name and email are required");
      return;
    }
    setCreating(true);
    try {
      const body = await jsonOrThrow(
        await fetch("/api/admin/attendants", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            courseIds: newCourseIds,
          }),
        }),
      );
      setIssued({
        email: body.attendant.email,
        tempPassword: body.attendant.tempPassword,
        emailSent: body.attendant.emailSent,
      });
      setCopied(false);
      setName("");
      setEmail("");
      setNewCourseIds([]);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create attendant");
    } finally {
      setCreating(false);
    }
  }

  async function saveCourses() {
    if (!editing) return;
    setSavingCourses(true);
    try {
      const r = await jsonOrThrow(
        await fetch(`/api/admin/attendants/${editing.id}/courses`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ courseIds: editCourseIds }),
        }),
      );
      toast.success(
        r.keptInUse?.length
          ? `Saved. ${r.keptInUse.join(", ")} kept — currently being taught.`
          : "Courses updated",
      );
      setEditing(null);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save courses");
    } finally {
      setSavingCourses(false);
    }
  }

  async function confirmDeactivate() {
    if (!toDeactivate) return;
    setDeactivating(true);
    try {
      const body = await jsonOrThrow(
        await fetch(`/api/admin/attendants/${toDeactivate.id}`, { method: "DELETE" }),
      );
      toast.success(
        body.orphanedOfferings > 0
          ? `Deactivated. ${body.orphanedOfferings} class(es) now need a new instructor.`
          : "Attendant deactivated.",
      );
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to deactivate");
    } finally {
      setDeactivating(false);
      setToDeactivate(null);
    }
  }

  const reduce = useReducedMotion();

  return (
    <ErrorBoundary>
      <div className="max-w-4xl space-y-6">
        <PageHeader
          title="Instructors"
          description={
            <>
              Each attendant manages only the classes assigned to them — their students, tasks,
              attendance and requests. They cannot see another attendant&apos;s classes. Creating one
              emails them their sign-in details.
            </>
          }
        />

        {issued && (
          <Card className="border-[hsl(var(--accent-role)/0.45)] bg-[hsl(var(--accent-role)/0.06)]">
            <CardHeader className="pb-2">
              <CardTitle>
                {issued.emailSent
                  ? `Sign-in details sent to ${issued.email}`
                  : `Account created for ${issued.email}`}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="flex items-center gap-2">
                <code className="flex-1 rounded-lg bg-[hsl(var(--surface-3))] px-3 py-2 font-mono text-sm">
                  {issued.tempPassword}
                </code>
                <Tooltip label={copied ? "Copied" : "Copy password"}>
                  <Button
                    size="icon"
                    variant="outline"
                    onClick={() => {
                      void navigator.clipboard.writeText(issued.tempPassword);
                      setCopied(true);
                    }}
                    aria-label="Copy temporary password"
                  >
                    {copied ? (
                      <Check size={14} className="text-[hsl(var(--success))]" />
                    ) : (
                      <Copy size={14} />
                    )}
                  </Button>
                </Tooltip>
              </div>
              {issued.emailSent ? (
                <p className="t-caption">
                  Emailed to them with sign-in instructions. The password is the part of their
                  address before the <code>@</code>, so you can always repeat it — and they are
                  required to change it the first time they sign in.
                </p>
              ) : (
                <p className="text-xs text-[--color-destructive]">
                  The account was created, but the email could not be sent. Pass these details on
                  yourself. The password is the part of their address before the <code>@</code>.
                </p>
              )}
              <Button size="xs" variant="ghost" onClick={() => setIssued(null)}>
                Dismiss
              </Button>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2">
              <Plus size={16} className="text-[hsl(var(--accent-role))]" /> New instructor
            </CardTitle>
            <CardDescription>
              They can sign in straight away; what they can teach is set below.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={create} className="flex flex-col gap-3 sm:flex-row">
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="name">Name</Label>
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Sana Iqbal"
                  maxLength={120}
                />
              </div>
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="22021519-040@uog.edu.pk"
                  maxLength={200}
                />
                <p className="t-caption">
                  {email.includes("@") && email.split("@")[0]
                    ? <>Their password will be <code>{email.split("@")[0]}</code>, emailed to them.</>
                    : "Their password will be the part before the @, emailed to them."}
                </p>
              </div>
              <div className="sm:self-end">
                <LoadingButton type="submit" loading={creating} className="w-full sm:w-auto">
                  <UserPlus size={14} className="mr-1.5" />
                  Create
                </LoadingButton>
              </div>

              <div className="space-y-1.5 sm:col-span-full">
                <Label>Courses they can teach</Label>
                {allCourses.length === 0 ? (
                  <p className="text-xs text-[--color-destructive]">
                    No courses exist yet. Create one under Courses first — an instructor cannot be
                    given a class without one.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {allCourses.map((c) => {
                      const on = newCourseIds.includes(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() => setNewCourseIds((l) => toggle(l, c.id))}
                          className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                            on
                              ? "border-[hsl(var(--accent-role)/0.5)] bg-[hsl(var(--accent-role)/0.15)] text-[hsl(var(--accent-role))]"
                              : "border-[--color-border] text-[--color-muted-foreground] hover:bg-[hsl(var(--surface-2))]"
                          }`}
                        >
                          {c.code}
                        </button>
                      );
                    })}
                  </div>
                )}
                <p className="t-caption">
                  A class can only be set to a course its instructor teaches. Editable later.
                </p>
              </div>
            </form>
          </CardContent>
        </Card>

        {attendants === null ? (
          <TableSkeleton />
        ) : attendants.length === 0 ? (
          <EmptyState
            icon={<Users size={20} />}
            title="No lab attendants yet."
            hint="Create one above — they get their sign-in details by email and can then be given classes."
          />
        ) : (
          <section className="space-y-2">
            <SectionHeading count={attendants.length}>Instructors</SectionHeading>
            <motion.div
              className="space-y-2"
              variants={reduce ? undefined : stagger}
              initial={reduce ? undefined : "hidden"}
              animate={reduce ? undefined : "show"}
            >
              {attendants.map((a) => {
                /* No courses means they cannot be given a class at all, which is a
                 * state to fix rather than a failure — so it reads as a warning. */
                const blocked = a.courses.length === 0;
                return (
                  <motion.div key={a.id} variants={reduce ? undefined : rise}>
                    <Card className={blocked && a.is_active ? "group border-[hsl(var(--warning-border))]" : "group"}>
                      <CardContent className="flex items-start justify-between gap-3 py-3">
                        <div className="flex min-w-0 gap-3">
                          <Avatar name={a.name} className={a.is_active ? undefined : "opacity-50"} />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <StatusDot tone={a.is_active ? "success" : "neutral"} />
                              <span className="font-medium text-[--color-foreground]">{a.name}</span>
                              {!a.is_active && <Badge variant="destructive">deactivated</Badge>}
                            </div>
                            <p className="t-caption truncate">
                              {a.email} · {a.classCount} class{a.classCount === 1 ? "" : "es"} ·{" "}
                              {a.last_login_at
                                ? `last seen ${new Date(a.last_login_at).toLocaleDateString()}`
                                : "never signed in"}
                            </p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              {blocked ? (
                                <span className="text-xs text-[hsl(var(--warning))]">
                                  No courses — cannot be given a class yet
                                </span>
                              ) : (
                                a.courses.map((c) => (
                                  <Badge key={c.id} variant="secondary">{c.code}</Badge>
                                ))
                              )}
                              <Button
                                size="xs"
                                variant={blocked ? "outline" : "ghost"}
                                onClick={() => { setEditing(a); setEditCourseIds(a.courses.map((c) => c.id)); }}
                                aria-label={`Edit the courses ${a.name} can teach`}
                              >
                                <BookOpen size={11} /> Edit courses
                              </Button>
                            </div>
                          </div>
                        </div>
                        {a.is_active && (
                          <RowActions>
                            <Tooltip label="Deactivate">
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-[hsl(var(--destructive))]"
                                onClick={() => setToDeactivate(a)}
                                aria-label={`Deactivate ${a.name}`}
                              >
                                <ShieldOff size={15} />
                              </Button>
                            </Tooltip>
                          </RowActions>
                        )}
                      </CardContent>
                    </Card>
                  </motion.div>
                );
              })}
            </motion.div>
          </section>
        )}

        <Modal
          isOpen={editing !== null}
          onClose={() => setEditing(null)}
          title={`Courses — ${editing?.name ?? ""}`}
        >
          <div className="space-y-3">
            <p className="t-body text-[--color-muted-foreground]">
              Only these courses can be assigned to their classes. A course they are currently
              teaching stays selected — removing it would leave that class set to a subject they
              are no longer qualified for.
            </p>
            <div className="flex flex-wrap gap-2">
              {allCourses.map((c) => {
                const on = editCourseIds.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setEditCourseIds((l) => toggle(l, c.id))}
                    className={`rounded-lg border px-2.5 py-1 text-sm transition-colors ${
                      on
                        ? "border-[hsl(var(--accent-role)/0.5)] bg-[hsl(var(--accent-role)/0.15)] text-[hsl(var(--accent-role))]"
                        : "border-[--color-border] text-[--color-muted-foreground] hover:bg-[hsl(var(--surface-2))]"
                    }`}
                  >
                    {c.code} — {c.name}
                  </button>
                );
              })}
            </div>
            <LoadingButton onClick={saveCourses} loading={savingCourses} className="w-full">
              Save courses
            </LoadingButton>
          </div>
        </Modal>

        <AlertDialog
          isOpen={toDeactivate !== null}
          onClose={() => setToDeactivate(null)}
          onConfirm={confirmDeactivate}
          title={`Deactivate ${toDeactivate?.name}?`}
          description={
            (toDeactivate?.classCount ?? 0) > 0
              ? `They can no longer sign in. Their ${toDeactivate?.classCount} class(es) stay exactly as they are — reassign them to another instructor from the Classes page.`
              : "They can no longer sign in. This can be reversed by an admin."
          }
          confirmText="Deactivate"
          isDestructive
          isLoading={deactivating}
        />
      </div>
    </ErrorBoundary>
  );
}
