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
import { toast } from "sonner";
import { Plus, BookOpen, ChevronDown, ChevronRight, Trash2, Save, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { LoadingButton } from "@/components/admin/LoadingButton";
import { TableSkeleton } from "@/components/ui/skeleton";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";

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
    <div className="border-t border-[--color-border] px-4 py-4 space-y-4">
      {rubrics === null ? (
        <div className="flex items-center text-sm text-[--color-muted-foreground]">
          <Loader2 size={14} className="animate-spin mr-2" /> Loading rubrics…
        </div>
      ) : rubrics.length === 0 ? (
        <p className="text-sm text-[--color-muted-foreground]">
          No rubrics yet. Until one exists, no task can be created for this course —
          the marks dropdown is built from this list.
        </p>
      ) : (
        <div className="space-y-2">
          {rubrics.map((r) => (
            <div
              key={r.id}
              className="flex items-start justify-between gap-3 rounded-md border border-[--color-border] px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Badge>Out of {r.total_marks}</Badge>
                  {!r.is_active && <Badge variant="secondary">inactive</Badge>}
                </div>
                <p className="mt-1 truncate text-xs text-[--color-muted-foreground]">
                  {r.system_prompt.slice(0, 120)}…
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                <button
                  type="button"
                  onClick={() => edit(r)}
                  className="rounded px-2 py-1 text-xs text-[--color-primary] hover:bg-[--color-muted]"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setToDelete(r.total_marks)}
                  aria-label={`Remove the ${r.total_marks} mark rubric`}
                  className="rounded px-2 py-1 text-[--color-destructive] hover:bg-[--color-muted]"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-3 rounded-md bg-[--color-muted]/30 p-3">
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
            className="flex min-h-[180px] w-full rounded-md border border-[--color-input] bg-[--color-background] px-3 py-2 font-mono text-xs placeholder:text-[--color-muted-foreground] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
          <p className="text-xs text-[--color-muted-foreground]">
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

  return (
    <ErrorBoundary>
      <div className="max-w-4xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[--color-foreground]">Courses</h1>
          <p className="mt-1 text-sm text-[--color-muted-foreground]">
            Subjects that can be taught, and the rubric the AI grades each marks scheme
            against. A course with no rubric cannot have tasks.
          </p>
        </div>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Plus size={16} className="text-[--color-primary]" /> New Course
            </CardTitle>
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
          <p className="text-sm text-[--color-destructive]">{error}</p>
        ) : courses.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-[--color-muted-foreground]">
              <BookOpen size={24} className="mx-auto mb-2 opacity-50" />
              No courses yet.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {courses.map((c) => {
              const open = expanded === c.id;
              return (
                <Card key={c.id} className="overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setExpanded(open ? null : c.id)}
                    aria-expanded={open}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[--color-muted]/40"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-[--color-foreground]">{c.code}</span>
                          <span className="truncate text-sm text-[--color-muted-foreground]">
                            {c.name}
                          </span>
                          {!c.is_active && <Badge variant="secondary">inactive</Badge>}
                        </div>
                        <p className="mt-0.5 text-xs text-[--color-muted-foreground]">
                          {c.offeringCount} class{c.offeringCount === 1 ? "" : "es"} · {c.taskCount}{" "}
                          task{c.taskCount === 1 ? "" : "s"}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      {c.marksOptions.length === 0 ? (
                        <Badge variant="destructive">no rubric</Badge>
                      ) : (
                        c.marksOptions.map((m) => <Badge key={m}>/{m}</Badge>)
                      )}
                    </div>
                  </button>
                  {open && <RubricPanel course={c} onChanged={load} />}
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}
