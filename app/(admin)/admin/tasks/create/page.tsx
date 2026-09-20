"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, CheckSquare, Square } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select-dark";
import type { Section } from "@/hooks/useAdminData";

/**
 * A course plus the marks schemes it can grade. `marksOptions` comes straight
 * from the course's rubrics, so the marks dropdown can only ever offer values
 * the AI evaluator actually has a scale for.
 */
type CourseOption = {
  id: string;
  code: string;
  name: string;
  marksOptions: number[];
};

export default function CreateTaskPage() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [deadline, setDeadline] = useState("");
  const [guidelines, setGuidelines] = useState("");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [selectedSections, setSelectedSections] = useState<string[]>([]);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [courseId, setCourseId] = useState("");
  /** Which course each class is currently studying — a task only fits its own. */
  const [courseBySection, setCourseBySection] = useState<Record<string, string>>({});
  const [totalMarks, setTotalMarks] = useState<number | "">("");
  const [loading, setLoading] = useState(false);
  const [fetchingSections, setFetchingSections] = useState(true);

  // Both lists are needed before the form is usable, so fetch them in parallel
  // and clear the loading flag once — one render instead of two.
  useEffect(() => {
    let cancelled = false;

    type OfferingLite = {
      is_active: boolean;
      section: { id: string };
      course: { id: string };
    };

    Promise.all([
      fetch("/api/admin/sections").then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return (await r.json()) as { sections?: Section[] };
      }),
      fetch("/api/admin/courses").then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return (await r.json()) as { courses?: CourseOption[] };
      }),
      fetch("/api/admin/offerings?activeOnly=true").then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return (await r.json()) as { offerings?: OfferingLite[] };
      }),
    ])
      .then(([sectionsRes, coursesRes, offeringsRes]) => {
        if (cancelled) return;
        setSections(sectionsRes.sections ?? []);

        const mine = (offeringsRes.offerings ?? []).filter((o) => o.is_active);
        setCourseBySection(
          Object.fromEntries(mine.map((o) => [o.section.id, o.course.id])),
        );

        // Only courses actually being taught in one of the caller's classes are
        // offered. For an admin that is still most of them; for an instructor it
        // is usually exactly one, which is then selected automatically.
        const taught = new Set(mine.map((o) => o.course.id));
        const all = coursesRes.courses ?? [];
        const usable = all.filter((c) => taught.has(c.id));
        setCourses(usable.length > 0 ? usable : all);
        if (usable.length === 1) setCourseId(usable[0].id);
      })
      .catch(() => {
        if (!cancelled) toast.error("Failed to load sections and courses");
      })
      .finally(() => {
        if (!cancelled) setFetchingSections(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === courseId) ?? null,
    [courses, courseId],
  );

  /**
   * Switching course invalidates the chosen marks — a 10-mark scheme on OOP says
   * nothing about whether OS has one. Keep it only if the new course also offers
   * it; otherwise fall back to that course's first (and usually only) option.
   */
  useEffect(() => {
    if (!selectedCourse) {
      setTotalMarks("");
      return;
    }
    setTotalMarks((current) =>
      typeof current === "number" && selectedCourse.marksOptions.includes(current)
        ? current
        : selectedCourse.marksOptions[0] ?? "",
    );
  }, [selectedCourse]);

  /**
   * A task is graded by its course's rubric, so it can only go to classes
   * studying that course. Filtering here means the server's matching check
   * should never actually fire.
   */
  const eligibleSections = useMemo(
    () => (courseId ? sections.filter((s) => courseBySection[s.id] === courseId) : []),
    [sections, courseBySection, courseId],
  );

  // Dropping a course deselects any class that no longer qualifies.
  useEffect(() => {
    setSelectedSections((prev) => prev.filter((id) => courseBySection[id] === courseId));
  }, [courseId, courseBySection]);

  const toggleSection = (id: string) => {
    setSelectedSections((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id],
    );
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();
    const trimmedGuidelines = guidelines.trim();

    if (!courseId) {
      toast.error("Select a course — it determines how the AI grades this task");
      return;
    }

    if (typeof totalMarks !== "number") {
      toast.error("Select the marks this task is out of");
      return;
    }

    if (!trimmedTitle || !trimmedDescription || !deadline) {
      toast.error("Title, description, and deadline are required");
      return;
    }

    if (trimmedTitle.length < 3) {
      toast.error("Title must be at least 3 characters");
      return;
    }

    if (trimmedDescription.length < 10) {
      toast.error("Description must be at least 10 characters");
      return;
    }

    if (selectedSections.length === 0) {
      toast.error("Select at least one section");
      return;
    }

    const deadlineDate = new Date(deadline);
    if (deadlineDate <= new Date()) {
      toast.error("Deadline must be in the future");
      return;
    }

    setLoading(true);

    try {
      const formData = new FormData();
      formData.append("title", trimmedTitle);
      formData.append("description", trimmedDescription);
      formData.append("deadline", deadlineDate.toISOString());
      if (trimmedGuidelines) formData.append("guidelines", trimmedGuidelines);
      formData.append("courseId", courseId);
      formData.append("totalMarks", String(totalMarks));
      if (pdfFile) formData.append("pdf", pdfFile);

      // Add selected sections
      selectedSections.forEach((id) => {
        formData.append("sectionIds", id);
      });

      const res = await fetch("/api/admin/tasks", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({ error: undefined }))) as {
          error?: string;
          task?: { id: string };
        };
        toast.error(data.error ?? "Failed to create task");
        return;
      }

      const data = (await res.json()) as {
        error?: string;
        task?: { id: string };
      };
      toast.success("Task created and assigned");
      router.push("/admin/dashboard");
    } catch {
      toast.error("Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl pb-10">
      <h1 className="text-2xl font-semibold mb-4">Create Task</h1>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Task Details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="title">Title</Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                minLength={3}
                maxLength={200}
                placeholder="Enter task title"
                aria-required="true"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <textarea
                id="description"
                className="flex min-h-[100px] w-full rounded-md border border-[--color-input] bg-[--color-background] px-3 py-2 text-sm placeholder:text-[--color-muted-foreground] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
                minLength={10}
                maxLength={5000}
                placeholder="Describe the task..."
                aria-required="true"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="course">Course</Label>
                <Select
                  id="course"
                  value={courseId}
                  onChange={(e) => setCourseId(e.target.value)}
                  required
                  disabled={fetchingSections || courses.length <= 1}
                  aria-label="Course this task belongs to"
                >
                  <option value="">
                    {fetchingSections ? "Loading…" : "Select a course"}
                  </option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </Select>
                {!fetchingSections && courses.length === 0 && (
                  <p className="text-xs text-[--color-destructive]">
                    No courses available. You can only set tasks for a course one of your classes
                    is studying.
                  </p>
                )}
                {!fetchingSections && courses.length === 1 && (
                  <p className="text-xs text-[--color-muted-foreground]">
                    Picked automatically — it is the course your class is studying.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="totalMarks">Total marks</Label>
                <Select
                  id="totalMarks"
                  value={totalMarks === "" ? "" : String(totalMarks)}
                  onChange={(e) => setTotalMarks(Number(e.target.value))}
                  required
                  disabled={!selectedCourse}
                  aria-label="Marks this task is out of"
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
                    This course has no rubric yet — add one before creating tasks for it.
                  </p>
                )}
                {selectedCourse && selectedCourse.marksOptions.length > 0 && (
                  <p className="text-xs text-[--color-muted-foreground]">
                    Only marks the admin has written a rubric for are offered. The{" "}
                    {selectedCourse.code} rubric for this scale is what the AI grades against.
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="deadline">Deadline</Label>
                <Input
                  id="deadline"
                  type="datetime-local"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  required
                  aria-required="true"
                  aria-label="Task deadline"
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
                className="flex min-h-[80px] w-full rounded-md border border-[--color-input] bg-[--color-background] px-3 py-2 text-sm placeholder:text-[--color-muted-foreground] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                value={guidelines}
                onChange={(e) => setGuidelines(e.target.value)}
                maxLength={5000}
                placeholder="Include any specific instructions"
              />
            </div>

            <div className="space-y-3">
              <Label>Assign to classes</Label>
              {fetchingSections ? (
                <div className="flex items-center text-sm text-[--color-muted-foreground]">
                  <Loader2 size={14} className="animate-spin mr-2" />
                  Loading classes...
                </div>
              ) : !courseId ? (
                <p className="text-sm text-[--color-muted-foreground]">
                  Pick a course first — only classes studying it can be given this task.
                </p>
              ) : eligibleSections.length === 0 ? (
                <p className="text-sm text-[--color-destructive]">
                  No class is currently studying{" "}
                  {courses.find((c) => c.id === courseId)?.code ?? "this course"}. Assign the
                  course to a class before setting tasks for it.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto p-1 border border-[--color-border] rounded-md bg-[--color-muted]/10">
                  {eligibleSections.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleSection(s.id)}
                      className="flex items-center gap-2 p-2 rounded-md hover:bg-[--color-muted]/20 text-left transition-colors"
                    >
                      {selectedSections.includes(s.id) ? (
                        <CheckSquare
                          size={16}
                          className="text-[--color-primary]"
                        />
                      ) : (
                        <Square
                          size={16}
                          className="text-[--color-muted-foreground]"
                        />
                      )}
                      <span className="text-sm font-medium">
                        {s.name}{" "}
                        <span className="text-[10px] text-[--color-muted-foreground]">
                          ({s.batch})
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <p className="text-[10px] text-[--color-muted-foreground]">
                {selectedSections.length} section(s) selected. Evaluations will
                be automatically created for all students in these sections.
              </p>
            </div>

            <Button
              type="submit"
              className="w-full"
              disabled={loading || fetchingSections}
            >
              {loading && <Loader2 className="animate-spin mr-2" size={16} />}
              {loading ? "Creating & Assigning…" : "Create & Deploy Task"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
