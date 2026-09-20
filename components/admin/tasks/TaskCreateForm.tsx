"use client";

import * as React from "react";
import { CheckSquare, Loader2, Square } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select-dark";
import { LoadingButton } from "@/components/admin/LoadingButton";
import type { Section } from "@/types/entities";
import type { CourseOption } from "./types";

/**
 * TaskCreateForm
 *
 * Presentational only — every field is a controlled input whose value and
 * setter live on the page, so the form has no opinion about what a task is.
 *
 * The order is the order of the decisions: what the task is, when it is due,
 * then what it is graded against, then who gets it. Course and marks sit
 * together because one decides the other, and the class picker is last because
 * it is disabled until a course is chosen.
 */

const TEXTAREA_CLASS = [
  "flex w-full rounded-lg px-3 py-2 text-sm",
  "border border-[--color-input] bg-[hsl(var(--background))] text-[--color-foreground]",
  "shadow-[inset_0_1px_2px_hsl(220_20%_4%/0.45)]",
  "placeholder:text-[--color-muted-foreground]/70",
  "transition-[border-color,box-shadow] duration-150",
  "hover:border-[hsl(var(--accent-role)/0.35)]",
  "focus-visible:outline-none focus-visible:border-[hsl(var(--accent-role)/0.7)]",
  "focus-visible:ring-2 focus-visible:ring-[hsl(var(--accent-role)/0.25)]",
].join(" ");

export type TaskCreateFormProps = {
  title: string;
  setTitle: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  deadline: string;
  setDeadline: (v: string) => void;
  guidelines: string;
  setGuidelines: (v: string) => void;
  setPdfFile: (f: File | null) => void;

  courses: CourseOption[];
  courseId: string;
  setCourseId: (v: string) => void;
  selectedCourse: CourseOption | null;
  totalMarks: number | "";
  setTotalMarks: (v: number) => void;

  sectionsLoading: boolean;
  eligibleSections: Section[];
  selected: string[];
  onToggleSection: (id: string) => void;

  submitting: boolean;
  onSubmit: (e: React.FormEvent) => void;
};

export function TaskCreateForm({
  title,
  setTitle,
  description,
  setDescription,
  deadline,
  setDeadline,
  guidelines,
  setGuidelines,
  setPdfFile,
  courses,
  courseId,
  setCourseId,
  selectedCourse,
  totalMarks,
  setTotalMarks,
  sectionsLoading,
  eligibleSections,
  selected,
  onToggleSection,
  submitting,
  onSubmit,
}: TaskCreateFormProps) {
  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>Task details</CardTitle>
        <CardDescription>
          A task is graded against its course rubric, so the course and the marks decide who
          can receive it.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-6">
          <div className="space-y-2">
            <Label htmlFor="title">Title</Label>
            <Input
              id="title"
              value={title}
              maxLength={200}
              required
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter task title"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <textarea
              id="description"
              className={`${TEXTAREA_CLASS} min-h-[100px]`}
              value={description}
              maxLength={5000}
              required
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the task..."
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="deadline">Deadline</Label>
              <Input
                id="deadline"
                type="datetime-local"
                value={deadline}
                required
                onChange={(e) => setDeadline(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pdf">PDF (optional, max 20 MB)</Label>
              <Input
                id="pdf"
                type="file"
                accept="application/pdf"
                onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="guidelines">Guidelines (optional)</Label>
            <textarea
              id="guidelines"
              className={`${TEXTAREA_CLASS} min-h-[80px]`}
              value={guidelines}
              maxLength={5000}
              onChange={(e) => setGuidelines(e.target.value)}
              placeholder="Include any specific instructions..."
            />
          </div>

          <div className="rule-fade" />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="taskCourse">Course</Label>
              <Select
                id="taskCourse"
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
                disabled={courses.length <= 1}
              >
                <option value="">Select a course</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </Select>
              {courses.length === 1 && (
                <p className="t-caption">
                  Picked automatically — the course your class is studying.
                </p>
              )}
              {courses.length === 0 && (
                <p className="text-xs text-[--color-destructive]">
                  No course available. You can only set tasks for a course one of your classes
                  is studying.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="taskMarks">Total marks</Label>
              <Select
                id="taskMarks"
                value={totalMarks === "" ? "" : String(totalMarks)}
                onChange={(e) => setTotalMarks(Number(e.target.value))}
                disabled={!selectedCourse}
              >
                {!selectedCourse && <option value="">Select a course first</option>}
                {selectedCourse?.marksOptions.map((m) => (
                  <option key={m} value={m}>
                    Out of {m}
                  </option>
                ))}
              </Select>
              {selectedCourse && selectedCourse.marksOptions.length === 0 && (
                <p className="text-xs text-[--color-destructive]">
                  {selectedCourse.code} has no rubric yet. An admin must add one before tasks
                  can be set for it.
                </p>
              )}
              {selectedCourse && selectedCourse.marksOptions.length > 0 && (
                <p className="t-caption">
                  Only marks with a rubric are offered. The AI grades against the{" "}
                  {selectedCourse.code} rubric for this scale.
                </p>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <Label>Assign to classes</Label>
              <span className="t-caption tabular-nums">{selected.length} selected</span>
            </div>

            {sectionsLoading ? (
              <div className="flex items-center text-sm text-[--color-muted-foreground]">
                <Loader2 size={14} className="mr-2 animate-spin" />
                Loading classes…
              </div>
            ) : !courseId ? (
              <p className="t-body text-[--color-muted-foreground]">
                Pick a course first — only classes studying it can be given this task.
              </p>
            ) : eligibleSections.length === 0 ? (
              <p className="text-sm text-[--color-destructive]">
                No class of yours is studying {selectedCourse?.code ?? "this course"}.
              </p>
            ) : (
              <div className="grid max-h-44 grid-cols-1 gap-1 overflow-y-auto rounded-lg border border-[--color-border] bg-[hsl(var(--surface-1))] p-1 sm:grid-cols-2">
                {eligibleSections.map((s) => {
                  const on = selected.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => onToggleSection(s.id)}
                      className={[
                        "flex items-center gap-2 rounded-md p-2 text-left transition-colors",
                        on
                          ? "bg-[hsl(var(--accent-role)/0.12)] text-[--color-foreground]"
                          : "text-[--color-muted-foreground] hover:bg-[hsl(var(--surface-2))]",
                      ].join(" ")}
                    >
                      {on ? (
                        <CheckSquare size={16} className="shrink-0 text-[hsl(var(--accent-role))]" />
                      ) : (
                        <Square size={16} className="shrink-0 text-[--color-muted-foreground]" />
                      )}
                      <span className="truncate text-sm font-medium">
                        {s.name}{" "}
                        <span className="text-[11px] text-[--color-muted-foreground]">
                          ({s.batch})
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            <p className="t-caption">
              {selected.length} class(es) selected. Evaluations will be created for all students
              in these sections.
            </p>
          </div>

          <LoadingButton
            type="submit"
            className="w-full"
            loading={submitting}
            loadingText="Creating & Assigning…"
            disabled={sectionsLoading}
          >
            Create &amp; deploy task
          </LoadingButton>
        </form>
      </CardContent>
    </Card>
  );
}
