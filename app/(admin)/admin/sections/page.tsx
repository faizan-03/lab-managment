"use client";

/**
 * Admin → Classes
 *
 * One page for the whole lifecycle, because there is only one thing here: a
 * class. It has a name, a batch, students, and — once assigned — an instructor,
 * a course and a semester.
 *
 * Underneath, "assigned" means an open ClassOffering. That distinction matters
 * to the data model (it is what lets a promoted class reset grades while
 * keeping history) but not to the person using this screen, so it is not shown
 * as a separate concept.
 *
 * ADMIN sees every class and assigns instructors. An instructor sees only their
 * own, and any class they create is theirs automatically.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import {
  Plus, Users, ArrowRight, ArrowUpRight, UserCog,
  SlidersHorizontal, Archive, Trash2, Pencil, GraduationCap, AlertTriangle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select-dark";
import { Modal } from "@/components/ui/modal";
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
import { clearApiCache } from "@/hooks/useApi";

// ── Types ─────────────────────────────────────────────────────────────────────

type SectionRow = { id: string; name: string; batch: string };
type CourseRef = { id: string; code: string; name: string };

type Offering = {
  id: string;
  term: string;
  semester: number | null;
  is_active: boolean;
  section: { id: string; name: string; batch: string };
  section_label_snapshot: string;
  course: CourseRef;
  instructor: { id: string; name: string; email: string };
  memberCount: number;
  taskCount: number;
  sessionCount: number;
};

type Attendant = {
  id: string; name: string; email: string; is_active: boolean;
  courses: CourseRef[];
};

/** A class as this page thinks of it: the section plus its running term. */
type ClassRow = { section: SectionRow; offering: Offering | null };

const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8];

async function jsonOrThrow(res: Response) {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? "Request failed");
  return body;
}

const semesterLabel = (o: Offering | null) =>
  o ? (o.semester ? `Semester ${o.semester}` : o.term) : null;

// ── Page ──────────────────────────────────────────────────────────────────────

export default function ClassesPage() {
  const router = useRouter();

  const [sections, setSections] = useState<SectionRow[] | null>(null);
  const [offerings, setOfferings] = useState<Offering[]>([]);
  const [attendants, setAttendants] = useState<Attendant[]>([]);
  const [myCourses, setMyCourses] = useState<CourseRef[]>([]);
  const [me, setMe] = useState<{ id: string; role: string } | null>(null);
  const isAdmin = me?.role === "ADMIN";

  // Create
  const [name, setName] = useState("");
  const [batch, setBatch] = useState("");
  const [newCourse, setNewCourse] = useState("");
  const [newSemester, setNewSemester] = useState("1");
  /** Admin may assign while creating, or leave it and assign later. */
  const [newInstructor, setNewInstructor] = useState("");
  const [creating, setCreating] = useState(false);

  // Dialogs
  const [assign, setAssign] = useState<ClassRow | null>(null);
  const [promote, setPromote] = useState<ClassRow | null>(null);
  const [grading, setGrading] = useState<Offering | null>(null);
  const [rename, setRename] = useState<SectionRow | null>(null);
  const [toDelete, setToDelete] = useState<SectionRow | null>(null);
  const [toEnd, setToEnd] = useState<Offering | null>(null);
  const [busy, setBusy] = useState(false);

  // Shared dialog fields
  const [dInstructor, setDInstructor] = useState("");
  const [dCourse, setDCourse] = useState("");
  const [dSemester, setDSemester] = useState("1");
  const [dName, setDName] = useState("");
  const [dBatch, setDBatch] = useState("");

  // Grading fields
  const [gMaxPts, setGMaxPts] = useState("5");
  const [gAtt, setGAtt] = useState("20");
  const [gTask, setGTask] = useState("40");
  const [gQuiz, setGQuiz] = useState("40");
  const [gVisible, setGVisible] = useState(true);
  const [gPct, setGPct] = useState(true);
  const [gLetter, setGLetter] = useState(true);

  // ── Load ────────────────────────────────────────────────────────────────────
  /**
   * Other screens read the section list through useSections(), which caches it
   * under "admin-sections". This page writes to that list, so it has to drop
   * the cache — otherwise a class created here never appears in the Students
   * tab and there is no way to add anyone to it.
   */
  const load = useCallback(async () => {
    clearApiCache("admin-sections");

    let who: { id: string; role: string } | null = null;
    try {
      const r = await fetch("/api/auth/me");
      if (r.ok) {
        const d = await r.json();
        who = { id: d.id, role: d.role };
      }
    } catch {
      /* the lists below still load; admin-only extras are skipped */
    }
    setMe(who);

    try {
      const [sec, off] = await Promise.all([
        jsonOrThrow(await fetch("/api/admin/sections")),
        jsonOrThrow(await fetch("/api/admin/offerings")),
      ]);
      setSections(sec.sections ?? []);
      setOfferings(off.offerings ?? []);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load classes");
      setSections([]);
    }

    if (who?.role === "ADMIN") {
      try {
        const a = await jsonOrThrow(await fetch("/api/admin/attendants"));
        setAttendants((a.attendants ?? []).filter((x: Attendant) => x.is_active));
      } catch {
        setAttendants([]);
      }
    } else if (who) {
      // An instructor picks from the courses assigned to them.
      try {
        const c = await jsonOrThrow(await fetch(`/api/admin/attendants/${who.id}/courses`));
        setMyCourses(c.courses ?? []);
      } catch {
        setMyCourses([]);
      }
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // ── Derived ─────────────────────────────────────────────────────────────────
  const activeBySection = useMemo(() => {
    const m = new Map<string, Offering>();
    for (const o of offerings) if (o.is_active) m.set(o.section.id, o);
    return m;
  }, [offerings]);

  const rows: ClassRow[] = useMemo(
    () => (sections ?? []).map((s) => ({ section: s, offering: activeBySection.get(s.id) ?? null })),
    [sections, activeBySection],
  );

  const past = useMemo(() => offerings.filter((o) => !o.is_active), [offerings]);

  /** Courses the chosen instructor may be given. Admin has no restriction. */
  const coursesFor = useCallback(
    (instructorId: string): CourseRef[] => {
      if (!instructorId || instructorId === me?.id) return myCourses;
      return attendants.find((a) => a.id === instructorId)?.courses ?? [];
    },
    [attendants, myCourses, me],
  );

  // ── Create ──────────────────────────────────────────────────────────────────
  async function createClass(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !batch.trim()) {
      toast.error("Name and batch are required");
      return;
    }
    // An instructor's class is theirs immediately, so it needs a course now.
    // An admin may assign at the same time or leave it for later — both forms
    // offer the same fields so the two sides do not behave differently.
    if (!isAdmin && !newCourse) {
      toast.error("Pick the course you will teach");
      return;
    }
    const assignNow = isAdmin ? Boolean(newInstructor && newCourse) : true;
    if (isAdmin && newInstructor && !newCourse) {
      toast.error("Pick a course as well, or clear the instructor to assign later");
      return;
    }

    setCreating(true);
    try {
      if (assignNow) {
        await jsonOrThrow(
          await fetch("/api/admin/offerings", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: name.trim(),
              batch: batch.trim(),
              courseId: newCourse,
              semester: Number(newSemester),
              ...(isAdmin && newInstructor ? { instructorId: newInstructor } : {}),
            }),
          }),
        );
        toast.success(
          isAdmin
            ? `${name.trim()} created and assigned`
            : `${name.trim()} created and assigned to you`,
        );
      } else {
        await jsonOrThrow(
          await fetch("/api/admin/sections", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: name.trim(), batch: batch.trim() }),
          }),
        );
        toast.success(`${name.trim()} created — add students, then assign an instructor`);
      }
      setName("");
      setBatch("");
      setNewCourse("");
      setNewInstructor("");
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create");
    } finally {
      setCreating(false);
    }
  }

  // ── Assign ──────────────────────────────────────────────────────────────────
  function openAssign(r: ClassRow) {
    setAssign(r);
    setDInstructor("");
    setDCourse("");
    setDSemester("1");
  }

  async function doAssign() {
    if (!assign || !dInstructor || !dCourse) {
      toast.error("Instructor and course are both required");
      return;
    }
    setBusy(true);
    try {
      await jsonOrThrow(
        await fetch("/api/admin/offerings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sectionId: assign.section.id,
            courseId: dCourse,
            instructorId: dInstructor,
            semester: Number(dSemester),
          }),
        }),
      );
      toast.success(`${assign.section.name} assigned`);
      setAssign(null);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to assign");
    } finally {
      setBusy(false);
    }
  }

  // ── Reassign an already-running class ───────────────────────────────────────
  async function doReassign() {
    if (!assign?.offering || !dInstructor) {
      toast.error("Pick an instructor");
      return;
    }
    setBusy(true);
    try {
      await jsonOrThrow(
        await fetch(`/api/admin/offerings/${assign.offering.id}/instructor`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ instructorId: dInstructor }),
        }),
      );
      toast.success("Instructor changed");
      setAssign(null);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to change instructor");
    } finally {
      setBusy(false);
    }
  }

  // ── Promote ─────────────────────────────────────────────────────────────────
  function openPromote(r: ClassRow) {
    setPromote(r);
    setDName(r.section.name);
    setDBatch(r.section.batch);
    setDInstructor(r.offering?.instructor.id ?? "");
    setDCourse("");
    // Default to the next semester — the whole point of the action.
    const cur = r.offering?.semester ?? 0;
    setDSemester(String(Math.min(8, cur + 1)));
  }

  async function doPromote() {
    if (!promote || !dInstructor || !dCourse) {
      toast.error("Next instructor and course are both required");
      return;
    }
    setBusy(true);
    try {
      const r = await jsonOrThrow(
        await fetch(`/api/admin/sections/${promote.section.id}/promote`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            courseId: dCourse,
            instructorId: dInstructor,
            semester: Number(dSemester),
            ...(dName.trim() ? { name: dName.trim() } : {}),
            ...(dBatch.trim() ? { batch: dBatch.trim() } : {}),
          }),
        }),
      );
      toast.success(
        `Moved to semester ${dSemester} — ${r.studentsCarried} student(s) carried over, ${r.classAdminsReset} class admin reset.`,
      );
      setPromote(null);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to promote");
    } finally {
      setBusy(false);
    }
  }

  // ── Grading ─────────────────────────────────────────────────────────────────
  async function openGrading(o: Offering) {
    setGrading(o);
    try {
      const d = (await jsonOrThrow(await fetch(`/api/admin/offerings/${o.id}`))).offering;
      setDSemester(String(d.semester ?? 1));
      setGMaxPts(String(d.attendance_max_pts));
      setGAtt(String(d.attendance_weight));
      setGTask(String(d.task_weight));
      setGQuiz(String(d.quiz_weight));
      setGVisible(d.grades_visible);
      setGPct(d.show_percentage);
      setGLetter(d.show_letter_grade);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load settings");
      setGrading(null);
    }
  }

  function shares() {
    const a = Number(gAtt) || 0, t = Number(gTask) || 0, q = Number(gQuiz) || 0;
    const sum = a + t + q;
    if (sum <= 0) return null;
    const pct = (n: number) => Math.round((n / sum) * 1000) / 10;
    return { a: pct(a), t: pct(t), q: pct(q) };
  }

  async function saveGrading() {
    if (!grading) return;
    if (!shares()) {
      toast.error("At least one weight must be greater than zero");
      return;
    }
    setBusy(true);
    try {
      await jsonOrThrow(
        await fetch(`/api/admin/offerings/${grading.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            semester: Number(dSemester),
            attendance_max_pts: Number(gMaxPts),
            attendance_weight: Number(gAtt),
            task_weight: Number(gTask),
            quiz_weight: Number(gQuiz),
            grades_visible: gVisible,
            show_percentage: gPct,
            show_letter_grade: gLetter,
          }),
        }),
      );
      toast.success("Saved");
      setGrading(null);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setBusy(false);
    }
  }

  // ── Section rename / delete / end term ──────────────────────────────────────
  async function doRename() {
    if (!rename || !dName.trim() || !dBatch.trim()) {
      toast.error("Name and batch are required");
      return;
    }
    setBusy(true);
    try {
      await jsonOrThrow(
        await fetch(`/api/admin/sections/${rename.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: dName.trim(), batch: dBatch.trim() }),
        }),
      );
      toast.success("Renamed");
      setRename(null);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to rename");
    } finally {
      setBusy(false);
    }
  }

  async function doDelete() {
    if (!toDelete) return;
    setBusy(true);
    try {
      await jsonOrThrow(await fetch(`/api/admin/sections/${toDelete.id}`, { method: "DELETE" }));
      toast.success(`${toDelete.name} deleted`);
      setToDelete(null);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete");
    } finally {
      setBusy(false);
    }
  }

  async function doEndTerm() {
    if (!toEnd) return;
    setBusy(true);
    try {
      await jsonOrThrow(await fetch(`/api/admin/offerings/${toEnd.id}`, { method: "DELETE" }));
      toast.success("Term ended");
      setToEnd(null);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to end term");
    } finally {
      setBusy(false);
    }
  }

  // ── Render ──────────────────────────────────────────────────────────────────
  const assignedCourses = coursesFor(dInstructor);
  const reduce = useReducedMotion();

  return (
    <ErrorBoundary>
      <div className="max-w-5xl space-y-6">
        <PageHeader
          title="Classes"
          description={
            isAdmin
              ? "Create a class, add its students, then assign an instructor, a course and a semester. Promoting moves it to the next semester and starts the marks fresh."
              : "The classes you teach. Anything you create here is yours; an admin can also assign you one, and it arrives with its students already in place."
          }
        />

        {/* ── Create ─────────────────────────────────────────────────────── */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2">
              <Plus size={16} className="text-[hsl(var(--accent-role))]" /> New class
            </CardTitle>
            <CardDescription>
              A class needs a name and a batch; the instructor, course and semester can follow.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={createClass} className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cname">Class name</Label>
                <Input id="cname" value={name} onChange={(e) => setName(e.target.value)} placeholder="BSCS-3A" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cbatch">Batch</Label>
                <Input id="cbatch" value={batch} onChange={(e) => setBatch(e.target.value)} placeholder="2026" />
              </div>

              {isAdmin && (
                <div className="space-y-1.5">
                  <Label htmlFor="cinstr">Instructor (optional)</Label>
                  <Select
                    id="cinstr"
                    value={newInstructor}
                    onChange={(e) => { setNewInstructor(e.target.value); setNewCourse(""); }}
                  >
                    <option value="">Assign later</option>
                    {attendants.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.courses.length} course{a.courses.length === 1 ? "" : "s"})
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="ccourse">Course{isAdmin ? " (optional)" : ""}</Label>
                <Select
                  id="ccourse"
                  value={newCourse}
                  onChange={(e) => setNewCourse(e.target.value)}
                  disabled={isAdmin && !newInstructor}
                >
                  <option value="">
                    {isAdmin && !newInstructor ? "Pick an instructor first" : "Select a course"}
                  </option>
                  {(isAdmin ? coursesFor(newInstructor) : myCourses).map((c) => (
                    <option key={c.id} value={c.id}>{c.code} — {c.name}</option>
                  ))}
                </Select>
                {!isAdmin && myCourses.length === 0 && (
                  <p className="text-xs text-[--color-destructive]">
                    No courses assigned to you yet. Ask an admin to add one.
                  </p>
                )}
                {isAdmin && newInstructor && coursesFor(newInstructor).length === 0 && (
                  <p className="text-xs text-[--color-destructive]">
                    This instructor has no courses. Add some on the Instructors page first.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="csem">Semester</Label>
                <Select id="csem" value={newSemester} onChange={(e) => setNewSemester(e.target.value)}>
                  {SEMESTERS.map((n) => <option key={n} value={n}>Semester {n}</option>)}
                </Select>
              </div>

              <div className="sm:col-span-2">
                <LoadingButton type="submit" loading={creating} className="w-full sm:w-auto">
                  Create class
                </LoadingButton>
                {isAdmin && (
                  <p className="mt-2 text-xs text-[--color-muted-foreground]">
                    Leave the instructor blank to create it now and assign later — it will appear in
                    the Students tab either way so you can add students to it.
                  </p>
                )}
              </div>
            </form>
          </CardContent>
        </Card>

        {/* ── List ───────────────────────────────────────────────────────── */}
        {sections === null ? (
          <TableSkeleton />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<GraduationCap size={20} />}
            title="No classes yet"
            hint={
              isAdmin
                ? "Create one with the form above, then add its students and assign an instructor."
                : "One will appear here when an admin assigns you a class, or you can start one above."
            }
          />
        ) : (
          <section className="space-y-2">
            <SectionHeading count={rows.length}>Classes</SectionHeading>
            <motion.div
              className="space-y-2"
              variants={reduce ? undefined : stagger}
              initial={reduce ? undefined : "hidden"}
              animate={reduce ? undefined : "show"}
            >
              {rows.map(({ section, offering }) => {
                /* An unassigned class cannot be taught, so it reads as unfinished
                 * business rather than as another row: warning edge, and the
                 * action that fixes it is the one that stays visible. */
                const unassigned = !offering;
                const assignIsPrimary = isAdmin && unassigned;

                const goToStudents = () => router.push(`/admin/sections/${section.id}`);
                const openAssignDialog = () => {
                  openAssign({ section, offering });
                  if (offering) setDInstructor(offering.instructor.id);
                };

                return (
                  <motion.div key={section.id} variants={reduce ? undefined : rise}>
                    <Card
                      className={
                        unassigned
                          ? "group border-[hsl(var(--warning-border))] bg-[hsl(var(--warning-surface)/0.25)]"
                          : "group"
                      }
                    >
                      <CardContent className="flex flex-col gap-3 py-3 lg:flex-row lg:items-center lg:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusDot tone={unassigned ? "warning" : "success"} />
                            <span className="font-medium text-[--color-foreground]">
                              {section.name}
                            </span>
                            <Badge variant="secondary">{section.batch}</Badge>
                            {offering ? (
                              <>
                                <Badge>{offering.course.code}</Badge>
                                <Badge variant="secondary">{semesterLabel(offering)}</Badge>
                              </>
                            ) : (
                              <Badge variant="warning">Not assigned</Badge>
                            )}
                          </div>
                          <p className="t-caption mt-1">
                            {offering ? (
                              <>
                                {offering.instructor.name} · {offering.memberCount} student
                                {offering.memberCount === 1 ? "" : "s"} · {offering.taskCount} task
                                {offering.taskCount === 1 ? "" : "s"} · {offering.sessionCount} session
                                {offering.sessionCount === 1 ? "" : "s"}
                              </>
                            ) : (
                              "No instructor, course or semester set — tasks and attendance are unavailable until it is assigned."
                            )}
                          </p>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                          {/* One action stays out in the open; the rest come forward on hover. */}
                          {assignIsPrimary ? (
                            <Button size="sm" onClick={openAssignDialog}>
                              <UserCog size={13} /> Assign
                            </Button>
                          ) : (
                            <Button size="sm" variant="outline" onClick={goToStudents}>
                              <Users size={13} /> Students <ArrowRight size={11} />
                            </Button>
                          )}

                          <RowActions>
                            {assignIsPrimary && (
                              <Button size="xs" variant="ghost" onClick={goToStudents}>
                                <Users size={13} /> Students
                              </Button>
                            )}

                            {isAdmin && !assignIsPrimary && (
                              <Button size="xs" variant="ghost" onClick={openAssignDialog}>
                                <UserCog size={13} /> Change instructor
                              </Button>
                            )}

                            {offering && (
                              <Button
                                size="xs"
                                variant="ghost"
                                onClick={() => void openGrading(offering)}
                              >
                                <SlidersHorizontal size={13} /> Grading
                              </Button>
                            )}

                            {isAdmin && offering && (
                              <Button
                                size="xs"
                                variant="ghost"
                                onClick={() => openPromote({ section, offering })}
                              >
                                <ArrowUpRight size={13} /> Promote
                              </Button>
                            )}

                            {offering && (
                              <Button
                                size="xs"
                                variant="ghost"
                                className="text-[hsl(var(--destructive))]"
                                onClick={() => setToEnd(offering)}
                              >
                                <Archive size={13} /> End term
                              </Button>
                            )}

                            {isAdmin && (
                              <>
                                <Tooltip label="Rename">
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="h-7 w-7"
                                    onClick={() => {
                                      setRename(section);
                                      setDName(section.name);
                                      setDBatch(section.batch);
                                    }}
                                    aria-label={`Rename ${section.name}`}
                                  >
                                    <Pencil size={13} />
                                  </Button>
                                </Tooltip>
                                <Tooltip label="Delete">
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="h-7 w-7 text-[hsl(var(--destructive))]"
                                    onClick={() => setToDelete(section)}
                                    aria-label={`Delete ${section.name}`}
                                  >
                                    <Trash2 size={13} />
                                  </Button>
                                </Tooltip>
                              </>
                            )}
                          </RowActions>
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                );
              })}
            </motion.div>
          </section>
        )}

        {/* ── Finished terms ─────────────────────────────────────────────── */}
        {past.length > 0 && (
          <section className="space-y-2">
            <SectionHeading count={past.length}>Finished terms</SectionHeading>
            {past.map((o) => (
              <Card key={o.id} className="bg-transparent">
                <CardContent className="py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusDot tone="neutral" />
                    <span className="text-[--color-muted-foreground]">
                      {o.section_label_snapshot}
                    </span>
                    <Badge variant="secondary">{o.course.code}</Badge>
                    <Badge variant="secondary">{semesterLabel(o)}</Badge>
                    <Badge variant="secondary">ended</Badge>
                  </div>
                  <p className="t-caption mt-1">
                    {o.instructor.name} · {o.memberCount} student{o.memberCount === 1 ? "" : "s"} ·{" "}
                    kept for the record; students still see it under My Record.
                  </p>
                </CardContent>
              </Card>
            ))}
          </section>
        )}

        {/* ── Assign / change instructor ─────────────────────────────────── */}
        <Modal
          isOpen={assign !== null}
          onClose={() => setAssign(null)}
          title={assign?.offering ? `Change instructor — ${assign.section.name}` : `Assign ${assign?.section.name ?? ""}`}
        >
          <div className="space-y-3">
            <p className="text-sm text-[--color-muted-foreground]">
              {assign?.offering
                ? "The new instructor takes over this class as it stands — its tasks, attendance and marks come with it. To give them a clean start instead, promote the class."
                : "Sets who teaches this class, which course, and which semester. Its students are already in place."}
            </p>

            <div className="space-y-1.5">
              <Label htmlFor="ainstr">Instructor</Label>
              <Select id="ainstr" value={dInstructor} onChange={(e) => { setDInstructor(e.target.value); setDCourse(""); }}>
                <option value="">Select an instructor</option>
                {attendants.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.courses.length} course{a.courses.length === 1 ? "" : "s"})
                  </option>
                ))}
              </Select>
            </div>

            {!assign?.offering && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="acourse">Course</Label>
                  <Select id="acourse" value={dCourse} onChange={(e) => setDCourse(e.target.value)} disabled={!dInstructor}>
                    <option value="">{dInstructor ? "Select a course" : "Pick an instructor first"}</option>
                    {assignedCourses.map((c) => (
                      <option key={c.id} value={c.id}>{c.code} — {c.name}</option>
                    ))}
                  </Select>
                  {dInstructor && assignedCourses.length === 0 && (
                    <p className="text-xs text-[--color-destructive]">
                      This instructor has no courses assigned. Add some on the Instructors page first.
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="asem">Semester</Label>
                  <Select id="asem" value={dSemester} onChange={(e) => setDSemester(e.target.value)}>
                    {SEMESTERS.map((n) => <option key={n} value={n}>Semester {n}</option>)}
                  </Select>
                </div>
              </>
            )}

            <LoadingButton onClick={assign?.offering ? doReassign : doAssign} loading={busy} className="w-full">
              {assign?.offering ? "Change instructor" : "Assign class"}
            </LoadingButton>
          </div>
        </Modal>

        {/* ── Promote ────────────────────────────────────────────────────── */}
        <Modal
          isOpen={promote !== null}
          onClose={() => setPromote(null)}
          title={`Promote ${promote?.section.name ?? ""}`}
        >
          <div className="space-y-3">
            <p className="text-sm text-[--color-muted-foreground]">
              Ends <strong>{semesterLabel(promote?.offering ?? null)}</strong> and starts the next one.
              All {promote?.offering?.memberCount} student(s) come along and their marks restart at
              zero — the finished semester stays on their record. The class admin is reset, and the
              incoming instructor cannot see the previous semester.
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pname">Class name</Label>
                <Input id="pname" value={dName} onChange={(e) => setDName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pbatch">Batch</Label>
                <Input id="pbatch" value={dBatch} onChange={(e) => setDBatch(e.target.value)} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="psem">Moving into</Label>
              <Select id="psem" value={dSemester} onChange={(e) => setDSemester(e.target.value)}>
                {SEMESTERS.map((n) => <option key={n} value={n}>Semester {n}</option>)}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pinstr">Instructor</Label>
              <Select id="pinstr" value={dInstructor} onChange={(e) => { setDInstructor(e.target.value); setDCourse(""); }}>
                <option value="">Select an instructor</option>
                {attendants.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pcourse">Course</Label>
              <Select id="pcourse" value={dCourse} onChange={(e) => setDCourse(e.target.value)} disabled={!dInstructor}>
                <option value="">{dInstructor ? "Select a course" : "Pick an instructor first"}</option>
                {assignedCourses.map((c) => (
                  <option key={c.id} value={c.id}>{c.code} — {c.name}</option>
                ))}
              </Select>
            </div>

            <LoadingButton onClick={doPromote} loading={busy} className="w-full">
              Promote class
            </LoadingButton>
          </div>
        </Modal>

        {/* ── Grading ────────────────────────────────────────────────────── */}
        <Modal
          isOpen={grading !== null}
          onClose={() => setGrading(null)}
          title={`Grading — ${grading?.section.name ?? ""}`}
        >
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="gsem">Semester</Label>
                <Select id="gsem" value={dSemester} onChange={(e) => setDSemester(e.target.value)}>
                  {SEMESTERS.map((n) => <option key={n} value={n}>Semester {n}</option>)}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="gmax">Points per session</Label>
                <Input id="gmax" type="number" min={0.5} step={0.5} value={gMaxPts} onChange={(e) => setGMaxPts(e.target.value)} />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Component weights</Label>
              <div className="grid grid-cols-3 gap-2">
                <Input type="number" min={0} value={gAtt} onChange={(e) => setGAtt(e.target.value)} aria-label="Attendance weight" />
                <Input type="number" min={0} value={gTask} onChange={(e) => setGTask(e.target.value)} aria-label="Task weight" />
                <Input type="number" min={0} value={gQuiz} onChange={(e) => setGQuiz(e.target.value)} aria-label="Quiz weight" />
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-xs text-[--color-muted-foreground]">
                <span>Attendance</span><span>Tasks</span><span>Quiz</span>
              </div>
              {(() => {
                const sh = shares();
                return sh ? (
                  <p className="text-xs text-[--color-muted-foreground]">
                    Effective split: {sh.a}% attendance · {sh.t}% tasks · {sh.q}% quiz. Weights are
                    relative — a component with no data is dropped and the rest rescale.
                  </p>
                ) : (
                  <p className="text-xs text-[--color-destructive]">At least one weight must be above zero.</p>
                );
              })()}
            </div>

            <div className="space-y-2">
              <Label>Visible to students</Label>
              <div className="space-y-1.5 text-sm">
                <label className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-0.5 hover:bg-[hsl(var(--surface-2))]">
                  <input type="checkbox" className="accent-[hsl(var(--accent-role))]" checked={gVisible} onChange={(e) => setGVisible(e.target.checked)} /> Show grades at all
                </label>
                <label className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-0.5 hover:bg-[hsl(var(--surface-2))]">
                  <input type="checkbox" className="accent-[hsl(var(--accent-role))]" checked={gPct} onChange={(e) => setGPct(e.target.checked)} disabled={!gVisible} /> Show percentage
                </label>
                <label className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-0.5 hover:bg-[hsl(var(--surface-2))]">
                  <input type="checkbox" className="accent-[hsl(var(--accent-role))]" checked={gLetter} onChange={(e) => setGLetter(e.target.checked)} disabled={!gVisible} /> Show letter grade
                </label>
              </div>
            </div>

            <p className="flex gap-2 rounded-lg border border-[hsl(var(--warning-border))] bg-[hsl(var(--warning-surface))] p-2.5 text-xs text-[hsl(var(--warning))]">
              <AlertTriangle size={14} className="mt-px shrink-0" />
              <span>
                Changing a weight is retroactive — every mark in this class moves as soon as you
                save. Each change is recorded in the audit log.
              </span>
            </p>

            <LoadingButton onClick={saveGrading} loading={busy} className="w-full">Save</LoadingButton>
          </div>
        </Modal>

        {/* ── Rename ─────────────────────────────────────────────────────── */}
        <Modal isOpen={rename !== null} onClose={() => setRename(null)} title={`Rename ${rename?.name ?? ""}`}>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="rname">Class name</Label>
              <Input id="rname" value={dName} onChange={(e) => setDName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rbatch">Batch</Label>
              <Input id="rbatch" value={dBatch} onChange={(e) => setDBatch(e.target.value)} />
            </div>
            <p className="text-xs text-[--color-muted-foreground]">
              Finished semesters keep the name the class had at the time, so the record stays accurate.
            </p>
            <LoadingButton onClick={doRename} loading={busy} className="w-full">Save</LoadingButton>
          </div>
        </Modal>

        <AlertDialog
          isOpen={toEnd !== null}
          onClose={() => setToEnd(null)}
          onConfirm={doEndTerm}
          title={`End ${semesterLabel(toEnd)} for ${toEnd?.section.name ?? ""}?`}
          description="The class stops being taught and becomes read-only. Students stay attached, so you can assign the next semester whenever you're ready. Use Promote instead to do both in one step."
          confirmText="End term"
          isDestructive
          isLoading={busy}
        />

        <AlertDialog
          isOpen={toDelete !== null}
          onClose={() => setToDelete(null)}
          onConfirm={doDelete}
          title={`Delete ${toDelete?.name ?? ""}?`}
          description="Removes the class and every term it has ever had, including marks and attendance. This cannot be undone."
          confirmText="Delete"
          isDestructive
          isLoading={busy}
        />
      </div>
    </ErrorBoundary>
  );
}
