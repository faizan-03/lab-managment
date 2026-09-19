"use client";

/**
 * Admin → Classes
 *
 * A class here is a ClassOffering: one term of one course, taught to one section
 * by one instructor. The two actions that matter are deliberately distinct:
 *
 *   Reassign  hands this term to another instructor — same tasks, same grades.
 *   Promote   ends this term and opens a new one. Students come along; their
 *             grades start from zero and the incoming instructor sees nothing
 *             of what came before.
 *
 * ADMIN sees every class. An attendant reaching this page sees only his own.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, GraduationCap, ArrowUpRight, UserCog, Archive, SlidersHorizontal } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select-dark";
import { Modal } from "@/components/ui/modal";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { LoadingButton } from "@/components/admin/LoadingButton";
import { TableSkeleton } from "@/components/ui/skeleton";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";

type Offering = {
  id: string;
  term: string;
  is_active: boolean;
  section: { id: string; name: string; batch: string };
  section_label_snapshot: string;
  course: { id: string; code: string; name: string };
  instructor: { id: string; name: string; email: string };
  memberCount: number;
  taskCount: number;
  sessionCount: number;
  started_at: string;
  ended_at: string | null;
};

type CourseOption = { id: string; code: string; name: string; marksOptions: number[] };
type SectionOption = { id: string; name: string; batch: string };
type AttendantOption = { id: string; name: string; email: string; is_active: boolean };

async function jsonOrThrow(res: Response) {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? "Request failed");
  return body;
}

export default function ClassesPage() {
  const [offerings, setOfferings] = useState<Offering[] | null>(null);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [attendants, setAttendants] = useState<AttendantOption[]>([]);
  /** Reassign and Promote are admin-only actions; an instructor never sees them. */
  const [isAdmin, setIsAdmin] = useState(false);
  const [sections, setSections] = useState<SectionOption[]>([]);
  /**
   * Starting a term on an EXISTING class is the normal case — the section is
   * already there with its students. Creating a section from here is the
   * exception, and the only option an instructor has.
   */
  const [mode, setMode] = useState<"existing" | "new">("existing");
  const [sectionId, setSectionId] = useState("");

  // New class
  const [name, setName] = useState("");
  const [batch, setBatch] = useState("");
  const [courseId, setCourseId] = useState("");
  const [instructorId, setInstructorId] = useState("");
  const [term, setTerm] = useState("");
  const [creating, setCreating] = useState(false);

  // Dialogs
  const [reassign, setReassign] = useState<Offering | null>(null);
  const [reassignTo, setReassignTo] = useState("");
  const [promote, setPromote] = useState<Offering | null>(null);
  const [pName, setPName] = useState("");
  const [pBatch, setPBatch] = useState("");
  const [pCourse, setPCourse] = useState("");
  const [pInstructor, setPInstructor] = useState("");
  const [pTerm, setPTerm] = useState("");
  const [busy, setBusy] = useState(false);
  const [toClose, setToClose] = useState<Offering | null>(null);

  // Grading configuration for one term.
  const [settingsFor, setSettingsFor] = useState<Offering | null>(null);
  const [sTerm, setSTerm] = useState("");
  const [sMaxPts, setSMaxPts] = useState("5");
  const [sAtt, setSAtt] = useState("20");
  const [sTask, setSTask] = useState("40");
  const [sQuiz, setSQuiz] = useState("40");
  const [sVisible, setSVisible] = useState(true);
  const [sPct, setSPct] = useState(true);
  const [sLetter, setSLetter] = useState(true);

  const load = useCallback(async () => {
    // Establish the role first: the instructor list is admin-only, and fetching
    // it regardless would 403 and — inside a Promise.all — take the whole page
    // down with it.
    let admin = false;
    try {
      const me = await fetch("/api/auth/me");
      if (me.ok) admin = (await me.json()).role === "ADMIN";
    } catch {
      /* fall through as non-admin; the lists below still load */
    }
    setIsAdmin(admin);

    try {
      const [o, c, sec] = await Promise.all([
        jsonOrThrow(await fetch("/api/admin/offerings")),
        jsonOrThrow(await fetch("/api/admin/courses")),
        jsonOrThrow(await fetch("/api/admin/sections")),
      ]);
      setOfferings(o.offerings ?? []);
      setCourses(c.courses ?? []);
      setSections(sec.sections ?? []);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load classes");
      setOfferings([]);
    }

    if (!admin) {
      setAttendants([]);
      return;
    }
    try {
      const a = await jsonOrThrow(await fetch("/api/admin/attendants"));
      setAttendants((a.attendants ?? []).filter((x: AttendantOption) => x.is_active));
    } catch {
      // Non-fatal: without it the instructor picker is empty, but the classes
      // themselves still render.
      setAttendants([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const active = useMemo(() => offerings?.filter((o) => o.is_active) ?? [], [offerings]);
  /**
   * A section already running a term cannot start another — one active offering
   * per class is enforced in the database, so offering it here would only
   * produce an error on submit.
   */
  const untaught = useMemo(() => {
    const busy = new Set(active.map((o) => o.section.id));
    return sections.filter((x) => !busy.has(x.id));
  }, [sections, active]);
  const past = useMemo(() => offerings?.filter((o) => !o.is_active) ?? [], [offerings]);

  async function createClass(e: React.FormEvent) {
    e.preventDefault();
    const useExisting = isAdmin && mode === "existing";

    if (!courseId || !term.trim()) {
      toast.error("Course and term are both required");
      return;
    }
    if (useExisting && !sectionId) {
      toast.error("Pick which class this term is for");
      return;
    }
    if (!useExisting && (!name.trim() || !batch.trim())) {
      toast.error("Name and batch are required for a new class");
      return;
    }

    setCreating(true);
    try {
      await jsonOrThrow(
        await fetch("/api/admin/offerings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(useExisting
              ? { sectionId }
              : { name: name.trim(), batch: batch.trim() }),
            courseId,
            term: term.trim(),
            ...(instructorId ? { instructorId } : {}),
          }),
        }),
      );
      toast.success(
        useExisting
          ? `Term started for ${sections.find((x) => x.id === sectionId)?.name ?? "class"}`
          : `${name.trim()} created`,
      );
      setName("");
      setBatch("");
      setTerm("");
      setSectionId("");
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create class");
    } finally {
      setCreating(false);
    }
  }

  async function doReassign() {
    if (!reassign || !reassignTo) {
      toast.error("Pick an instructor");
      return;
    }
    setBusy(true);
    try {
      await jsonOrThrow(
        await fetch(`/api/admin/offerings/${reassign.id}/instructor`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ instructorId: reassignTo }),
        }),
      );
      toast.success("Class reassigned");
      setReassign(null);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to reassign");
    } finally {
      setBusy(false);
    }
  }

  async function doPromote() {
    if (!promote || !pCourse || !pInstructor || !pTerm.trim()) {
      toast.error("Next course, instructor and term are all required");
      return;
    }
    setBusy(true);
    try {
      const r = await jsonOrThrow(
        await fetch(`/api/admin/sections/${promote.section.id}/promote`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            courseId: pCourse,
            instructorId: pInstructor,
            term: pTerm.trim(),
            ...(pName.trim() ? { name: pName.trim() } : {}),
            ...(pBatch.trim() ? { batch: pBatch.trim() } : {}),
          }),
        }),
      );
      toast.success(
        `Promoted — ${r.studentsCarried} student(s) carried over, ${r.classAdminsReset} class admin reset.`,
      );
      setPromote(null);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to promote");
    } finally {
      setBusy(false);
    }
  }

  async function doClose() {
    if (!toClose) return;
    setBusy(true);
    try {
      await jsonOrThrow(await fetch(`/api/admin/offerings/${toClose.id}`, { method: "DELETE" }));
      toast.success("Term ended");
      setToClose(null);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to end term");
    } finally {
      setBusy(false);
    }
  }

  /**
   * Weights are relative, so the meaningful number is each one's share of the
   * total. Showing that share stops "20 / 40 / 40" being read as percentages.
   */
  function weightShares() {
    const a = Number(sAtt) || 0;
    const t = Number(sTask) || 0;
    const q = Number(sQuiz) || 0;
    const sum = a + t + q;
    if (sum <= 0) return null;
    const pct = (n: number) => Math.round((n / sum) * 1000) / 10;
    return { attendance: pct(a), task: pct(t), quiz: pct(q) };
  }

  async function openSettings(o: Offering) {
    setSettingsFor(o);
    try {
      const body = await jsonOrThrow(await fetch(`/api/admin/offerings/${o.id}`));
      const d = body.offering;
      setSTerm(d.term);
      setSMaxPts(String(d.attendance_max_pts));
      setSAtt(String(d.attendance_weight));
      setSTask(String(d.task_weight));
      setSQuiz(String(d.quiz_weight));
      setSVisible(d.grades_visible);
      setSPct(d.show_percentage);
      setSLetter(d.show_letter_grade);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load settings");
      setSettingsFor(null);
    }
  }

  async function saveSettings() {
    if (!settingsFor) return;
    const shares = weightShares();
    if (!shares) {
      toast.error("At least one weight must be greater than zero");
      return;
    }
    setBusy(true);
    try {
      await jsonOrThrow(
        await fetch(`/api/admin/offerings/${settingsFor.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            term: sTerm.trim(),
            attendance_max_pts: Number(sMaxPts),
            attendance_weight: Number(sAtt),
            task_weight: Number(sTask),
            quiz_weight: Number(sQuiz),
            grades_visible: sVisible,
            show_percentage: sPct,
            show_letter_grade: sLetter,
          }),
        }),
      );
      toast.success("Grading settings saved");
      setSettingsFor(null);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save settings");
    } finally {
      setBusy(false);
    }
  }

  function openPromote(o: Offering) {
    setPromote(o);
    setPName(o.section.name);
    setPBatch(o.section.batch);
    setPCourse("");
    setPInstructor("");
    setPTerm("");
  }

  const row = (o: Offering) => (
    <Card key={o.id}>
      <CardContent className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-[--color-foreground]">
              {o.is_active ? o.section.name : o.section_label_snapshot}
            </span>
            <Badge>{o.course.code}</Badge>
            <Badge variant="secondary">{o.term}</Badge>
            {!o.is_active && <Badge variant="secondary">ended</Badge>}
          </div>
          <p className="mt-0.5 text-xs text-[--color-muted-foreground]">
            {o.instructor.name} · {o.memberCount} student{o.memberCount === 1 ? "" : "s"} ·{" "}
            {o.taskCount} task{o.taskCount === 1 ? "" : "s"} · {o.sessionCount} session
            {o.sessionCount === 1 ? "" : "s"}
          </p>
        </div>
        {o.is_active && (
          <div className="flex shrink-0 flex-wrap gap-1">
            {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setReassign(o);
                setReassignTo("");
              }}
              className="flex items-center gap-1 rounded px-2 py-1 text-xs text-[--color-primary] hover:bg-[--color-muted]"
            >
              <UserCog size={13} /> Reassign
            </button>
            )}
            <button
              type="button"
              onClick={() => openSettings(o)}
              className="flex items-center gap-1 rounded px-2 py-1 text-xs text-[--color-primary] hover:bg-[--color-muted]"
            >
              <SlidersHorizontal size={13} /> Grading
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => openPromote(o)}
                className="flex items-center gap-1 rounded px-2 py-1 text-xs text-[--color-primary] hover:bg-[--color-muted]"
              >
                <ArrowUpRight size={13} /> Promote
              </button>
            )}
            <button
              type="button"
              onClick={() => setToClose(o)}
              className="flex items-center gap-1 rounded px-2 py-1 text-xs text-[--color-destructive] hover:bg-[--color-muted]"
            >
              <Archive size={13} /> End
            </button>
          </div>
        )}
      </CardContent>
    </Card>
  );

  return (
    <ErrorBoundary>
      <div className="max-w-4xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[--color-foreground]">Classes</h1>
          <p className="mt-1 text-sm text-[--color-muted-foreground]">
            One class is one term of one course, taught by one instructor. Promoting a class ends
            its term and starts a fresh one — grades reset, history stays readable to the student.
          </p>
        </div>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Plus size={16} className="text-[--color-primary]" />
              {isAdmin && mode === "existing" ? "Start a Term" : "New Class"}
            </CardTitle>
            <p className="mt-0.5 text-xs text-[--color-muted-foreground]">
              {isAdmin ? (
                <>
                  A class is one term of one course. Usually the section already exists with its
                  students — pick it below. Create a new one only when the class itself is new;
                  you can then add students from the Students tab.
                </>
              ) : (
                <>
                  Starts a new class with you as its instructor. An admin can also assign you an
                  existing class, which will appear below with its students already in place.
                </>
              )}
            </p>
          </CardHeader>
          <CardContent>
            <form onSubmit={createClass} className="grid gap-3 sm:grid-cols-2">
              {isAdmin && (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="cmode">This term is for</Label>
                  <Select
                    id="cmode"
                    value={mode}
                    onChange={(e) => setMode(e.target.value as "existing" | "new")}
                  >
                    <option value="existing">
                      An existing class ({untaught.length} not currently being taught)
                    </option>
                    <option value="new">A brand-new class</option>
                  </Select>
                </div>
              )}

              {isAdmin && mode === "existing" ? (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="csection">Class</Label>
                  <Select id="csection" value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
                    <option value="">Select a class</option>
                    {untaught.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name} — {x.batch}
                      </option>
                    ))}
                  </Select>
                  {untaught.length === 0 && (
                    <p className="text-xs text-[--color-muted-foreground]">
                      Every class is already running a term. Promote or end one first, or create a
                      brand-new class.
                    </p>
                  )}
                </div>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="cname">Class name</Label>
                    <Input id="cname" value={name} onChange={(e) => setName(e.target.value)} placeholder="BSCS-3A" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="cbatch">Batch</Label>
                    <Input id="cbatch" value={batch} onChange={(e) => setBatch(e.target.value)} placeholder="2026" />
                  </div>
                </>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="ccourse">Course</Label>
                <Select id="ccourse" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
                  <option value="">Select a course</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </Select>
              </div>
              {isAdmin && (
                <div className="space-y-1.5">
                  <Label htmlFor="cinstr">Instructor</Label>
                  <Select id="cinstr" value={instructorId} onChange={(e) => setInstructorId(e.target.value)}>
                    <option value="">Me (admin)</option>
                    {attendants.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="cterm">Term</Label>
                <Input id="cterm" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Spring 2026" />
              </div>
              <div className="sm:self-end">
                <LoadingButton type="submit" loading={creating} className="w-full">
                  {isAdmin && mode === "existing" ? "Start term" : "Create class"}
                </LoadingButton>
              </div>
            </form>
          </CardContent>
        </Card>

        {offerings === null ? (
          <TableSkeleton />
        ) : offerings.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-[--color-muted-foreground]">
              <GraduationCap size={24} className="mx-auto mb-2 opacity-50" />
              {isAdmin ? (
                "No classes yet."
              ) : (
                <>
                  <p className="font-medium text-[--color-foreground]">No classes assigned yet</p>
                  <p className="mt-1">
                    Once an admin assigns you a class it appears here, along with its students,
                    tasks and attendance. You can also start one yourself above.
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="space-y-2">
              <h2 className="text-sm font-medium text-[--color-muted-foreground]">
                Running now ({active.length})
              </h2>
              {active.map(row)}
            </div>
            {past.length > 0 && (
              <div className="space-y-2">
                <h2 className="text-sm font-medium text-[--color-muted-foreground]">
                  Finished terms ({past.length})
                </h2>
                {past.map(row)}
              </div>
            )}
          </>
        )}

        {/* ── Reassign ─────────────────────────────────────────────────────── */}
        <Modal
          isOpen={reassign !== null}
          onClose={() => setReassign(null)}
          title={`Reassign ${reassign?.section.name ?? ""}`}
        >
          <div className="space-y-3">
            <p className="text-sm text-[--color-muted-foreground]">
              The new instructor takes over this term as it stands — its tasks, attendance and
              grades come with it. To give them a clean slate instead, promote the class.
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="rto">New instructor</Label>
              <Select id="rto" value={reassignTo} onChange={(e) => setReassignTo(e.target.value)}>
                <option value="">Select an instructor</option>
                {attendants.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.email})
                  </option>
                ))}
              </Select>
            </div>
            <LoadingButton onClick={doReassign} loading={busy} className="w-full">
              Reassign
            </LoadingButton>
          </div>
        </Modal>

        {/* ── Grading settings ─────────────────────────────────────────────── */}
        <Modal
          isOpen={settingsFor !== null}
          onClose={() => setSettingsFor(null)}
          title={`Grading — ${settingsFor?.section.name ?? ""}`}
        >
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sterm">Term label</Label>
                <Input id="sterm" value={sTerm} onChange={(e) => setSTerm(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="smax">Points per session</Label>
                <Input
                  id="smax"
                  type="number"
                  min={0.5}
                  step={0.5}
                  value={sMaxPts}
                  onChange={(e) => setSMaxPts(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Component weights</Label>
              <div className="grid grid-cols-3 gap-2">
                <Input type="number" min={0} value={sAtt} onChange={(e) => setSAtt(e.target.value)} aria-label="Attendance weight" />
                <Input type="number" min={0} value={sTask} onChange={(e) => setSTask(e.target.value)} aria-label="Task weight" />
                <Input type="number" min={0} value={sQuiz} onChange={(e) => setSQuiz(e.target.value)} aria-label="Quiz weight" />
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-xs text-[--color-muted-foreground]">
                <span>Attendance</span>
                <span>Tasks</span>
                <span>Quiz</span>
              </div>
              {(() => {
                const sh = weightShares();
                return sh ? (
                  <p className="text-xs text-[--color-muted-foreground]">
                    Effective split: {sh.attendance}% attendance · {sh.task}% tasks · {sh.quiz}% quiz.
                    Weights are relative — a component with no data is dropped and the rest rescale,
                    so a term with no quiz grades on attendance and tasks alone.
                  </p>
                ) : (
                  <p className="text-xs text-[--color-destructive]">
                    At least one weight must be greater than zero.
                  </p>
                );
              })()}
            </div>

            <div className="space-y-2">
              <Label>Visible to students</Label>
              <div className="space-y-1.5 text-sm">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={sVisible} onChange={(e) => setSVisible(e.target.checked)} />
                  Show grades at all
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={sPct} onChange={(e) => setSPct(e.target.checked)} disabled={!sVisible} />
                  Show percentage
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={sLetter} onChange={(e) => setSLetter(e.target.checked)} disabled={!sVisible} />
                  Show letter grade
                </label>
              </div>
            </div>

            <p className="rounded-md bg-[--color-muted]/40 p-2 text-xs text-[--color-muted-foreground]">
              Changing a weight is retroactive — every grade in this class moves as soon as you
              save. Each change is recorded in the audit log.
            </p>

            <LoadingButton onClick={saveSettings} loading={busy} className="w-full">
              Save grading settings
            </LoadingButton>
          </div>
        </Modal>

        {/* ── Promote ──────────────────────────────────────────────────────── */}
        <Modal
          isOpen={promote !== null}
          onClose={() => setPromote(null)}
          title={`Promote ${promote?.section.name ?? ""}`}
        >
          <div className="space-y-3">
            <p className="text-sm text-[--color-muted-foreground]">
              Ends <strong>{promote?.term}</strong> and starts a new term. All{" "}
              {promote?.memberCount} student(s) come along and their grades restart at zero. The
              class admin is reset, and the incoming instructor cannot see the previous term.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pname">New class name</Label>
                <Input id="pname" value={pName} onChange={(e) => setPName(e.target.value)} placeholder="BSCS-5A" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pbatch">Batch</Label>
                <Input id="pbatch" value={pBatch} onChange={(e) => setPBatch(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pcourse">Next course</Label>
              <Select id="pcourse" value={pCourse} onChange={(e) => setPCourse(e.target.value)}>
                <option value="">Select a course</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pinstr">Next instructor</Label>
              <Select id="pinstr" value={pInstructor} onChange={(e) => setPInstructor(e.target.value)}>
                <option value="">Select an instructor</option>
                {attendants.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pterm">New term</Label>
              <Input id="pterm" value={pTerm} onChange={(e) => setPTerm(e.target.value)} placeholder="Fall 2026" />
            </div>
            <LoadingButton onClick={doPromote} loading={busy} className="w-full">
              Promote class
            </LoadingButton>
          </div>
        </Modal>

        <AlertDialog
          isOpen={toClose !== null}
          onClose={() => setToClose(null)}
          onConfirm={doClose}
          title={`End ${toClose?.term} for ${toClose?.section.name}?`}
          description="The class stops being taught and becomes read-only. Its students stay attached to the section, so you can start the next term whenever you're ready. Use Promote instead to do both in one step."
          confirmText="End term"
          isDestructive
          isLoading={busy}
        />
      </div>
    </ErrorBoundary>
  );
}
