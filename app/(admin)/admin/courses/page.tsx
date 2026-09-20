"use client";

/**
 * Admin → Courses
 *
 * A course is a subject that can be taught, plus one AI rubric per marks scheme.
 * The rubrics are the reason this page exists: the set of rubrics on a course is
 * exactly the set of marks options an attendant may choose when creating a task
 * for it, so adding a "10 marks" rubric here is what makes "out of 10" appear on
 * the task form.
 *
 * ADMIN-only. Attendants consume courses; they never author them.
 */

import { useCallback, useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import { Plus, BookOpen, ChevronDown, ChevronRight, Trash2, Save, Loader2, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { PageHeader, SectionHeading } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { RowActions } from "@/components/ui/toolbar";
import { Tooltip } from "@/components/ui/tooltip";
import { LoadingButton } from "@/components/admin/LoadingButton";
import { TableSkeleton } from "@/components/ui/skeleton";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import { rise, stagger } from "@/lib/ui/motion";

type Course = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  is_active: boolean;
  marksOptions: number[];
  offeringCount: number;
  taskCount: number;
  created_at: string;
};

type Rubric = {
  id: string;
  total_marks: number;
  system_prompt: string;
  is_active: boolean;
  updated_at: string;
};

async function jsonOrThrow(res: Response) {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? "Request failed");
  return body;
}

// ── Rubric editor ─────────────────────────────────────────────────────────────

function RubricPanel({ course, onChanged }: { course: Course; onChanged: () => void }) {
  const [rubrics, setRubrics] = useState<Rubric[] | null>(null);
  const [marks, setMarks] = useState("");
  const [prompt, setPrompt] = useState("");
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const body = await jsonOrThrow(await fetch(`/api/admin/courses/${course.id}`));
      setRubrics(body.course.prompts ?? []);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load rubrics");
      setRubrics([]);
    }
  }, [course.id]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Loading an existing rubric into the editor turns "add" into "replace". */
  function edit(r: Rubric) {
    setMarks(String(r.total_marks));
    setPrompt(r.system_prompt);
  }

  async function save() {
    const n = Number(marks);
    if (!Number.isInteger(n) || n < 1 || n > 100) {
      toast.error("Total marks must be a whole number between 1 and 100");
      return;
    }
    if (prompt.trim().length < 40) {
      toast.error("A rubric needs enough detail for the evaluator to apply it");
      return;
    }

    setSaving(true);
    try {
      await jsonOrThrow(
        await fetch(`/api/admin/courses/${course.id}/prompts`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ total_marks: n, system_prompt: prompt }),
        }),
      );
      toast.success(`Rubric for ${n} marks saved`);
      setMarks("");
      setPrompt("");
      await load();
      onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save rubric");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (toDelete === null) return;
    setDeleting(true);
    try {
      await jsonOrThrow(
        await fetch(`/api/admin/courses/${course.id}/prompts?marks=${toDelete}`, { method: "DELETE" }),
      );
      toast.success(`Rubric for ${toDelete} marks removed`);
      await load();
      onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to remove rubric");
    } finally {
      setDeleting(false);
      setToDelete(null);
    }
  }

  return (
    <div className="space-y-4 border-t border-[--color-border] bg-[hsl(var(--surface-1))] px-4 py-4">
      {rubrics === null ? (
        <div className="flex items-center text-sm text-[--color-muted-foreground]">
          <Loader2 size={14} className="animate-spin mr-2" /> Loading rubrics…
        </div>
      ) : rubrics.length === 0 ? (
        <EmptyState
          tone="blocked"
          icon={<AlertTriangle size={18} />}
          title="No rubrics yet"
          hint="Until one exists, no task can be created for this course — the marks dropdown is built from this list."
        />
      ) : (
        <div className="space-y-2">
          {rubrics.map((r) => (
            <div
              key={r.id}
              className="group flex items-start justify-between gap-3 rounded-lg border border-[--color-border] bg-[hsl(var(--surface-2))] px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Badge>Out of {r.total_marks}</Badge>
                  {!r.is_active && <Badge variant="secondary">inactive</Badge>}
                </div>
                <p className="t-caption mt-1 truncate">{r.system_prompt.slice(0, 120)}…</p>
              </div>
              <RowActions>
                <Button size="xs" variant="ghost" onClick={() => edit(r)}>
                  Edit
                </Button>
                <Tooltip label="Remove rubric">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-[hsl(var(--destructive))]"
                    onClick={() => setToDelete(r.total_marks)}
                    aria-label={`Remove the ${r.total_marks} mark rubric`}
                  >
                    <Trash2 size={14} />
                  </Button>
                </Tooltip>
              </RowActions>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-3 rounded-lg border border-[--color-border] bg-[hsl(var(--surface-2))] p-3">
        <SectionHeading>{rubrics && rubrics.length > 0 ? "Add or replace a rubric" : "Write the first rubric"}</SectionHeading>
        <div className="w-40 space-y-1.5">
          <Label htmlFor={`marks-${course.id}`}>Total marks</Label>
          <Input
            id={`marks-${course.id}`}
            type="number"
            min={1}
            max={100}
            value={marks}
            onChange={(e) => setMarks(e.target.value)}
            placeholder="5"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`prompt-${course.id}`}>Rubric</Label>
          <textarea
            id={`prompt-${course.id}`}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            maxLength={20000}
            placeholder={"Scoring scale, status rules and edge cases for this marks scheme."}
            className="flex min-h-[180px] w-full rounded-lg border border-[--color-input] bg-[hsl(var(--background))] px-3 py-2 font-mono text-xs shadow-[inset_0_1px_2px_hsl(220_20%_4%/0.45)] placeholder:text-[--color-muted-foreground]/70 focus-visible:border-[hsl(var(--accent-role)/0.7)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--accent-role)/0.25)]"
          />
          <p className="t-caption">
            Describe the scale, what counts as complete, and the edge cases. The evaluator
            persona, the injection guards and the JSON output contract are handled in code —
            write only the marking criteria here.
          </p>
        </div>
        <LoadingButton onClick={save} loading={saving} className="w-full sm:w-auto">
          <Save size={14} className="mr-1.5" />
          Save rubric
        </LoadingButton>
      </div>

      <AlertDialog
        isOpen={toDelete !== null}
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
        title={`Remove the ${toDelete}-mark rubric?`}
        description="Tasks already worth this many marks will block the removal — re-point them first. Otherwise this marks option disappears from the task form."
        confirmText="Remove"
        isDestructive
        isLoading={deleting}
      />
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function CoursesPage() {
  const [courses, setCourses] = useState<Course[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      const body = await jsonOrThrow(await fetch("/api/admin/courses?includeInactive=true"));
      setCourses(body.courses ?? []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load courses");
      setCourses([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim() || !name.trim()) {
      toast.error("Code and name are required");
      return;
    }
    setCreating(true);
    try {
      await jsonOrThrow(
        await fetch("/api/admin/courses", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: code.trim(), name: name.trim() }),
        }),
      );
      toast.success(`${code.trim()} created — add a rubric to make it usable`);
      setCode("");
      setName("");
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create course");
    } finally {
      setCreating(false);
    }
  }

  const reduce = useReducedMotion();

  return (
    <ErrorBoundary>
      <div className="max-w-4xl space-y-6">
        <PageHeader
          title="Courses"
          description="Subjects that can be taught, and the rubric the AI grades each marks scheme against. A course with no rubric cannot have tasks."
        />

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2">
              <Plus size={16} className="text-[hsl(var(--accent-role))]" /> New course
            </CardTitle>
            <CardDescription>
              The code is what instructors pick from; the rubric comes next.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={create} className="flex flex-col gap-3 sm:flex-row">
              <div className="space-y-1.5 sm:w-40">
                <Label htmlFor="code">Code</Label>
                <Input
                  id="code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="CS-201"
                  maxLength={32}
                />
              </div>
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="name">Name</Label>
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Operating Systems"
                  maxLength={200}
                />
              </div>
              <div className="sm:self-end">
                <LoadingButton type="submit" loading={creating} className="w-full sm:w-auto">
                  Create
                </LoadingButton>
              </div>
            </form>
          </CardContent>
        </Card>

        {courses === null ? (
          <TableSkeleton />
        ) : error ? (
          <EmptyState
            tone="blocked"
            icon={<AlertTriangle size={20} />}
            title="Couldn’t load courses"
            hint={error}
            action={<Button onClick={() => void load()}>Retry</Button>}
          />
        ) : courses.length === 0 ? (
          <EmptyState
            icon={<BookOpen size={20} />}
            title="No courses yet."
            hint="Create the first one above — a course is what a class studies and what the AI grades against."
          />
        ) : (
          <section className="space-y-3">
            <SectionHeading count={courses.length}>Courses</SectionHeading>
            <motion.div
              className="space-y-3"
              variants={reduce ? undefined : stagger}
              initial={reduce ? undefined : "hidden"}
              animate={reduce ? undefined : "show"}
            >
              {courses.map((c) => {
                const open = expanded === c.id;
                const noRubric = c.marksOptions.length === 0;
                return (
                  <motion.div key={c.id} variants={reduce ? undefined : rise}>
                    <Card
                      className={
                        noRubric
                          ? "overflow-hidden border-[hsl(var(--warning-border))]"
                          : "overflow-hidden"
                      }
                    >
                      <button
                        type="button"
                        onClick={() => setExpanded(open ? null : c.id)}
                        aria-expanded={open}
                        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[hsl(var(--surface-2))]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="text-[--color-muted-foreground]">
                            {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-[--color-foreground]">{c.code}</span>
                              <span className="truncate text-sm text-[--color-muted-foreground]">
                                {c.name}
                              </span>
                              {!c.is_active && <Badge variant="secondary">inactive</Badge>}
                            </div>
                            <p className="t-caption mt-0.5">
                              {c.offeringCount} class{c.offeringCount === 1 ? "" : "es"} ·{" "}
                              {c.taskCount} task{c.taskCount === 1 ? "" : "s"}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-wrap justify-end gap-1">
                          {noRubric ? (
                            <Badge variant="warning">no rubric</Badge>
                          ) : (
                            c.marksOptions.map((m) => <Badge key={m}>/{m}</Badge>)
                          )}
                        </div>
                      </button>
                      {open && <RubricPanel course={c} onChanged={load} />}
                    </Card>
                  </motion.div>
                );
              })}
            </motion.div>
          </section>
        )}
      </div>
    </ErrorBoundary>
  );
}
