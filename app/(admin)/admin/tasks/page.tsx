"use client";

/**
 * Admin / Instructor → Tasks
 *
 * Three jobs on one screen — set a task, mark the ones running, revisit the
 * ones that have closed — so it is three tabs, and this file owns the state
 * they share. The rendering lives in components/admin/tasks: the page decides
 * what is true, those components decide what it looks like.
 */

import { useState, useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";
import { History } from "lucide-react";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { compareRollNumbers } from "@/lib/utils";
import {
  useSections,
  useTasks,
  type TaskWithSections,
} from "@/hooks/useAdminData";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import { AiReportModal } from "@/components/admin/tasks/AiReportModal";
import { EvaluationPanel } from "@/components/admin/tasks/EvaluationPanel";
import { TaskCreateForm } from "@/components/admin/tasks/TaskCreateForm";
import { OngoingTaskList, PreviousTaskList } from "@/components/admin/tasks/TaskLists";
import type {
  CourseOption,
  EvalRow,
  EvalStatus,
  QueueStatus,
  TabKey,
} from "@/components/admin/tasks/types";
import type { EvaluationProgress } from "@/types/entities";

// ── Page ──────────────────────────────────────────────────────────────────────

function AdminTasksPageContent() {
  const [tab, setTab] = useState<TabKey>("create");

  // ── Create-form state ──────────────────────────────────────────────────────
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [deadline, setDeadline] = useState("");
  const [guidelines, setGuidelines] = useState("");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [selected, setSelected] = useState<string[]>([]);

  /**
   * A task is graded by its course's rubric for its marks scheme, so both are
   * required. The marks options are exactly the rubrics the admin has written —
   * no rubric, no option, so a task can never exist the evaluator cannot grade.
   */
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [courseBySection, setCourseBySection] = useState<Record<string, string>>({});
  const [courseId, setCourseId] = useState("");
  const [totalMarks, setTotalMarks] = useState<number | "">("");
  const [submitting, setSubmitting] = useState(false);

  // ── Data loading with caching (lazy load per tab) ──────────────────────────
  const { data: sectionsData, loading: sectionsLoading } = useSections();
  const {
    data: activeTasksData,
    loading: activeLoading,
    error: activeError,
    refetch: refetchActive,
  } = useTasks("active");
  const {
    data: expiredTasksData,
    loading: expiredLoading,
    error: expiredError,
    refetch: refetchExpired,
  } = useTasks("expired");

  const sections = sectionsData?.sections ?? [];

  // Courses come from the classes the caller actually teaches — for an
  // instructor that is usually one, which is then chosen for them.
  useEffect(() => {
    let cancelled = false;
    type OfferingLite = { is_active: boolean; section: { id: string }; course: { id: string } };
    Promise.all([
      fetch("/api/admin/courses").then((r) => (r.ok ? r.json() : { courses: [] })),
      fetch("/api/admin/offerings?activeOnly=true").then((r) => (r.ok ? r.json() : { offerings: [] })),
    ])
      .then(([c, o]: [{ courses?: typeof courses }, { offerings?: OfferingLite[] }]) => {
        if (cancelled) return;
        const mine = (o.offerings ?? []).filter((x) => x.is_active);
        setCourseBySection(Object.fromEntries(mine.map((x) => [x.section.id, x.course.id])));
        const taught = new Set(mine.map((x) => x.course.id));
        const all = c.courses ?? [];
        const usable = all.filter((x) => taught.has(x.id));
        setCourses(usable.length > 0 ? usable : all);
        if (usable.length === 1) setCourseId(usable[0].id);
      })
      .catch(() => {
        if (!cancelled) toast.error("Failed to load courses");
      });
    return () => { cancelled = true; };
  }, []);

  const selectedCourse = courses.find((c) => c.id === courseId) ?? null;

  /** Only classes studying the chosen course can receive this task. */
  const eligibleSections = courseId
    ? sections.filter((s) => courseBySection[s.id] === courseId)
    : [];

  // Changing course invalidates both the marks and any class that no longer fits.
  useEffect(() => {
    setTotalMarks((cur) =>
      selectedCourse && typeof cur === "number" && selectedCourse.marksOptions.includes(cur)
        ? cur
        : selectedCourse?.marksOptions[0] ?? "",
    );
    setSelected((prev) => prev.filter((id) => courseBySection[id] === courseId));
  }, [courseId, selectedCourse, courseBySection]);
  const activeTasks = activeTasksData?.tasks ?? [];
  const expiredTasks = expiredTasksData?.tasks ?? [];

  // Show a single toast if task loading fails (only fire when activeError changes to avoid duplicates)
  useEffect(() => {
    if (activeError) toast.error(`Failed to load tasks: ${activeError}`);
  }, [activeError]);

  // ── Eval panel state ───────────────────────────────────────────────────────
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [panelEvals, setPanelEvals] = useState<EvalRow[]>([]);
  const [panelSearch, setPanelSearch] = useState("");
  const [panelLoading, setPanelLoading] = useState(false);
  const [panelSaving, setPanelSaving] = useState(false);
  const [savingRowIds, setSavingRowIds] = useState<ReadonlySet<string>>(
    new Set(),
  );

  // ── AI evaluation state ────────────────────────────────────────────────────
  const [aiRunning, setAiRunning] = useState(false);
  const [aiProgress, setAiProgress] = useState<EvaluationProgress | null>(null);
  const [limitReached, setLimitReached] = useState(false);
  const [aiReport, setAiReport] = useState<{
    name: string;
    report: string;
  } | null>(null);
  const [approvingAll, setApprovingAll] = useState(false);
  const [approveConfirm, setApproveConfirm] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Debounced search for eval panel
  const debouncedPanelSearch = useDebouncedValue(panelSearch, 300);

  // ── Delete task state ──────────────────────────────────────────────────────
  const [deleteTask, setDeleteTask] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  // ── Derived: panel rows visible under current search query ────────────────
  const visibleEvals = useMemo(() => {
    const q = debouncedPanelSearch.trim().toLowerCase();
    if (!q) return panelEvals;
    return panelEvals.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.rollNumber ?? "").toLowerCase().includes(q),
    );
  }, [panelEvals, debouncedPanelSearch]);

  // ── Eval row helpers ───────────────────────────────────────────────────────
  function updateRow(evalId: string, patch: Partial<EvalRow>) {
    setPanelEvals((prev) =>
      prev.map((r) => (r.evalId === evalId ? { ...r, ...patch } : r)),
    );
  }

  function markAllPanel(status: EvalStatus) {
    setPanelEvals((prev) => prev.map((r) => ({ ...r, status })));
  }

  /** Ticking a class on the create form. */
  function toggleSection(sectionId: string) {
    setSelected((prev) =>
      prev.includes(sectionId)
        ? prev.filter((x) => x !== sectionId)
        : [...prev, sectionId],
    );
  }

  // ── Open / close section eval panel (lazy load) ───────────────────────────
  async function handleOpenSection(taskId: string, sectionId: string) {
    const key = `${taskId}:${sectionId}`;
    if (openKey === key) {
      setOpenKey(null);
      stopPoll();
      return;
    }

    setOpenKey(key);
    setPanelLoading(true);
    setPanelEvals([]);
    setPanelSearch("");
    setSavingRowIds(new Set());
    setAiProgress(null);
    setLimitReached(false);
    stopPoll();

    try {
      const res = await fetch(
        `/api/admin/tasks/${taskId}/evaluate/${sectionId}`,
      );

      if (!res.ok) {
        toast.error("Failed to load evaluations");
        setOpenKey(null);
        return;
      }

      const data = (await res.json()) as {
        evaluations?: {
          id: string;
          status: EvalStatus;
          score: number | null;
          feedback: string | null;
          student: { id: string; name: string; rollNumber: string | null };
          ai_suggested_status: EvalStatus | null;
          ai_suggested_score: number | null;
          ai_feedback: string | null;
          ai_report: string | null;
          ai_evaluated_at: string | null;
          queue_status: QueueStatus;
          queue_error: string | null;
          submission_storage_path: string | null;
        }[];
      };

      setPanelEvals(
        [...(data.evaluations ?? [])]
          .sort((a, b) =>
            compareRollNumbers(a.student.rollNumber, b.student.rollNumber),
          )
          .map((e) => ({
            evalId: e.id,
            studentId: e.student.id,
            name: e.student.name,
            rollNumber: e.student.rollNumber,
            status: e.status,
            score:
              e.ai_suggested_score !== null && e.status === "REVIEW2"
                ? String(e.ai_suggested_score)
                : e.score !== null
                  ? String(e.score)
                  : "",
            feedback:
              e.ai_feedback && e.status === "REVIEW2"
                ? e.ai_feedback
                : (e.feedback ?? ""),
            aiSuggestedStatus: e.ai_suggested_status,
            aiSuggestedScore:
              e.ai_suggested_score !== null ? String(e.ai_suggested_score) : "",
            aiFeedback: e.ai_feedback,
            aiReport: e.ai_report,
            aiEvaluatedAt: e.ai_evaluated_at,
            queueStatus: e.queue_status,
            queueError: e.queue_error,
            submissionPath: e.submission_storage_path,
          })),
      );

      // Auto-fetch progress if there are queue entries
      const progRes = await fetch(
        `/api/admin/tasks/${taskId}/evaluation-progress`,
      );
      if (progRes.ok) {
        const pd = (await progRes.json()) as { progress: EvaluationProgress };
        setAiProgress(pd.progress);
      }
    } catch {
      toast.error("Failed to load evaluations");
      setOpenKey(null);
    } finally {
      setPanelLoading(false);
    }
  }

  // ── AI polling helpers ─────────────────────────────────────────────────────
  function stopPoll() {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }

  useEffect(() => () => stopPoll(), []);

  async function processNext(taskId: string) {
    try {
      const res = await fetch("/api/ai/process-next", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId }),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        console.error("[process-next] poll error", res.status, errData.error);
        if (res.status === 401 || res.status === 403) {
          stopPoll();
          setAiRunning(false);
          toast.error("Session expired — please reload");
        }
        return;
      }
      const d = (await res.json()) as {
        progress?: EvaluationProgress;
        done?: boolean;
        limitReached?: boolean;
      };
      if (d.progress) setAiProgress(d.progress);
      if (d.limitReached) {
        setLimitReached(true);
        stopPoll();
        setAiRunning(false);
      }
      if (d.done) {
        stopPoll();
        setAiRunning(false);
      }
    } catch {
      // Silent — poll continues
    }
  }

  async function handleRunAiEvaluation() {
    const [taskId] = (openKey ?? ":").split(":");
    if (!taskId) return;
    setAiRunning(true);
    setLimitReached(false);
    setAiProgress(null);
    try {
      const res = await fetch(`/api/admin/tasks/${taskId}/run-evaluation`, {
        method: "POST",
      });
      const d = (await res.json()) as {
        queued?: number;
        resumed?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        toast.error(d.error ?? "Failed to start evaluation");
        setAiRunning(false);
        return;
      }
      if (d.resumed) {
        toast.info(d.message ?? `Resuming evaluation — ${d.queued} student(s) still queued`);
      } else {
        toast.success(d.message ?? `AI evaluation started — ${d.queued} student(s) queued`);
      }
      // Start polling every 12 seconds
      stopPoll();
      pollRef.current = setInterval(() => processNext(taskId), 12_000);
      processNext(taskId); // immediate first tick
    } catch {
      toast.error("Network error");
      setAiRunning(false);
    }
  }

  // ── View student PDF ───────────────────────────────────────────────────────
  async function handleViewPdf(studentId: string) {
    const [taskId] = (openKey ?? ":").split(":");
    if (!taskId) return;
    try {
      const res = await fetch(
        `/api/admin/tasks/${taskId}/submission/${studentId}`,
      );
      const d = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !d.url) {
        toast.error(d.error ?? "Could not get PDF URL");
        return;
      }
      window.open(d.url, "_blank", "noopener,noreferrer");
    } catch {
      toast.error("Network error");
    }
  }

  // ── Bulk approve AI suggestions ────────────────────────────────────────────
  async function handleBulkApprove() {
    const [taskId, sectionId] = (openKey ?? ":").split(":");
    if (!taskId || !sectionId) return;
    setApprovingAll(true);
    try {
      const res = await fetch(
        `/api/admin/tasks/${taskId}/evaluate/${sectionId}`,
        { method: "POST" },
      );
      const d = (await res.json()) as { approved?: number; error?: string };
      if (!res.ok) {
        toast.error(d.error ?? "Bulk approve failed");
        return;
      }
      toast.success(`${d.approved} student(s) approved`);
      // Reload panel
      await handleOpenSection(taskId, sectionId);
      refetchActive();
      refetchExpired();
    } catch {
      toast.error("Network error");
    } finally {
      setApprovingAll(false);
      setApproveConfirm(false);
    }
  }

  // ── Save ALL evaluations in the open panel ─────────────────────────────────
  async function saveAllEvals() {
    const [taskId, sectionId] = (openKey ?? ":").split(":");
    if (!taskId || !sectionId) return;
    setPanelSaving(true);
    try {
      const res = await fetch(
        `/api/admin/tasks/${taskId}/evaluate/${sectionId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            evaluations: panelEvals.map((r) => {
              const parsed = parseFloat(r.score);
              return {
                studentId: r.studentId,
                status: r.status,
                score:
                  r.score !== "" && Number.isFinite(parsed)
                    ? parsed
                    : undefined,
                feedback: r.feedback || undefined,
              };
            }),
          }),
        },
      );

      if (!res.ok) {
        const d = (await res.json().catch(() => ({ error: undefined }))) as {
          error?: string;
        };
        toast.error(d.error ?? "Failed to save");
        return;
      }

      const d = (await res.json()) as { graded?: number };
      if (!d.graded) {
        toast.error("No evaluations were saved");
        return;
      }
      toast.success(`Saved evaluations for ${d.graded} student(s)`);

      // Refresh task summary counts
      refetchActive();
      refetchExpired();
    } catch {
      toast.error("Network error");
    } finally {
      setPanelSaving(false);
    }
  }

  // ── Save a SINGLE student evaluation ──────────────────────────────────────
  async function saveSingleEval(row: EvalRow) {
    const [taskId, sectionId] = (openKey ?? ":").split(":");
    if (!taskId || !sectionId) return;

    setSavingRowIds((prev) => new Set([...prev, row.evalId]));
    try {
      const res = await fetch(
        `/api/admin/tasks/${taskId}/evaluate/${sectionId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            evaluations: [
              {
                studentId: row.studentId,
                status: row.status,
                score: (() => {
                  const p = parseFloat(row.score);
                  return row.score !== "" && Number.isFinite(p) ? p : undefined;
                })(),
                feedback: row.feedback || undefined,
              },
            ],
          }),
        },
      );

      const d = (await res.json().catch(() => ({ error: undefined }))) as {
        error?: string;
        graded?: number;
      };

      if (!res.ok) {
        toast.error(d.error ?? "Failed to save");
        return;
      }

      if (!d.graded) {
        toast.error(
          `Cannot save ${row.name} — status must be set to Complete or Incomplete`,
        );
        return;
      }

      toast.success(`Saved ${row.name}`);
      refetchActive();
      refetchExpired();
    } catch {
      toast.error("Network error");
    } finally {
      setSavingRowIds((prev) => {
        const next = new Set(prev);
        next.delete(row.evalId);
        return next;
      });
    }
  }

  // ── Delete task ────────────────────────────────────────────────────────────
  async function handleDeleteTask() {
    if (!deleteTask) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/tasks/${deleteTask.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success(`"${deleteTask.title}" deleted`);
        if (openKey?.startsWith(deleteTask.id + ":")) setOpenKey(null);
        refetchActive();
        refetchExpired();
        setDeleteTask(null);
      } else {
        const d = (await res.json().catch(() => ({ error: undefined }))) as {
          error?: string;
        };
        toast.error(d.error ?? "Failed to delete task");
      }
    } catch {
      toast.error("Network error");
    } finally {
      setDeleting(false);
    }
  }

  // ── Toggle late submission ─────────────────────────────────────────────────
  async function handleToggleLateSubmission(taskId: string, currentValue: boolean) {
    try {
      const res = await fetch(`/api/admin/tasks/${taskId}`, {
        method:  "PATCH",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ allow_late_submission: !currentValue }),
      });
      if (res.ok) {
        toast.success(!currentValue ? "Late submission enabled" : "Late submission disabled");
        refetchActive();
        refetchExpired();
      } else {
        const d = (await res.json().catch(() => ({ error: undefined }))) as {
          error?: string;
        };
        toast.error(d.error ?? "Failed to update");
      }
    } catch {
      toast.error("Network error");
    }
  }

  // ── Download task report PDF ──────────────────────────────────────────────
  const [pdfDownloading, setPdfDownloading] = useState(false);

  async function handleDownloadTaskReport() {
    if (!openKey || panelEvals.length === 0) return;
    const [taskId, sectionId] = openKey.split(":");
    const task = [...activeTasks, ...expiredTasks].find((t) => t.id === taskId);
    const section = sections.find((s) => s.id === sectionId);
    if (!task || !section) return;

    setPdfDownloading(true);
    try {
      const { generateTaskReport } = await import("@/lib/pdf/reports");
      const { compareRollNumbers } = await import("@/lib/utils");

      const students = [...panelEvals]
        .sort((a, b) => compareRollNumbers(a.rollNumber, b.rollNumber))
        .map((row) => ({
          name: row.name,
          rollNumber: row.rollNumber,
          obtainedMarks: row.score ? parseFloat(row.score) : null,
          status: row.status,
        }));

      generateTaskReport({
        taskTitle: task.title,
        sectionName: section.name,
        batch: section.batch,
        generatedAt: new Date(),
        students,
      });
    } catch {
      toast.error("Failed to generate PDF");
    } finally {
      setPdfDownloading(false);
    }
  }

  // ── Create task ────────────────────────────────────────────────────────────
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();
    const trimmedGuidelines = guidelines.trim();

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

    if (!courseId) {
      toast.error("Select a course — it decides how the AI grades this task");
      return;
    }
    if (typeof totalMarks !== "number") {
      toast.error("Select the marks this task is out of");
      return;
    }
    if (selected.length === 0) {
      toast.error("Select at least one class");
      return;
    }

    const deadlineDate = new Date(deadline);
    if (deadlineDate <= new Date()) {
      toast.error("Deadline must be in the future");
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("title", trimmedTitle);
      fd.append("description", trimmedDescription);
      fd.append("deadline", deadlineDate.toISOString());
      if (trimmedGuidelines) fd.append("guidelines", trimmedGuidelines);
      fd.append("courseId", courseId);
      fd.append("totalMarks", String(totalMarks));
      if (pdfFile) fd.append("pdf", pdfFile);
      selected.forEach((id) => fd.append("sectionIds", id));

      const res = await fetch("/api/admin/tasks", { method: "POST", body: fd });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({ error: undefined }))) as {
          error?: string;
        };
        toast.error(data.error ?? "Failed to create task");
        return;
      }

      toast.success("Task created and assigned");
      setTitle("");
      setDescription("");
      setDeadline("");
      setGuidelines("");
      setPdfFile(null);
      setSelected([]);
      setOpenKey(null);
      setTab("ongoing");
      refetchActive();
    } catch {
      toast.error("Network error");
    } finally {
      setSubmitting(false);
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  /** One panel instance, rendered by whichever card has a class open. */
  const evaluationPanel = (
    <EvaluationPanel
      loading={panelLoading}
      rows={panelEvals}
      visibleRows={visibleEvals}
      search={panelSearch}
      onSearchChange={setPanelSearch}
      debouncedSearch={debouncedPanelSearch}
      savingRowIds={savingRowIds}
      saving={panelSaving}
      aiRunning={aiRunning}
      aiProgress={aiProgress}
      limitReached={limitReached}
      approvingAll={approvingAll}
      pdfDownloading={pdfDownloading}
      onRunAi={handleRunAiEvaluation}
      onApproveAll={() => setApproveConfirm(true)}
      onDownloadPdf={handleDownloadTaskReport}
      onMarkAll={markAllPanel}
      onSaveAll={saveAllEvals}
      onUpdateRow={updateRow}
      onSaveRow={saveSingleEval}
      onViewPdf={handleViewPdf}
      onViewReport={setAiReport}
    />
  );

  const listControls = {
    openKey,
    onOpenSection: handleOpenSection,
    onToggleLate: handleToggleLateSubmission,
    onDelete: (t: { id: string; title: string }) => setDeleteTask(t),
    panel: evaluationPanel,
  };

  return (
    <div className="max-w-5xl space-y-6 pb-10">
      <PageHeader
        title="Tasks"
        description="Set work for your classes, then mark it — on your own or after the AI's first pass."
      />

      <Tabs
        value={tab}
        onChange={(v) => setTab(v as TabKey)}
        items={[
          { value: "create", label: "Create task" },
          {
            value: "ongoing",
            label: "Ongoing tasks",
            badge: !activeLoading && activeTasks.length > 0 ? activeTasks.length : undefined,
          },
          {
            value: "previous",
            label: "Previous tasks",
            icon: <History size={13} />,
            badge: !expiredLoading && expiredTasks.length > 0 ? expiredTasks.length : undefined,
          },
        ]}
      />

      {tab === "create" && (
        <TaskCreateForm
          title={title}
          setTitle={setTitle}
          description={description}
          setDescription={setDescription}
          deadline={deadline}
          setDeadline={setDeadline}
          guidelines={guidelines}
          setGuidelines={setGuidelines}
          setPdfFile={setPdfFile}
          courses={courses}
          courseId={courseId}
          setCourseId={setCourseId}
          selectedCourse={selectedCourse}
          totalMarks={totalMarks}
          setTotalMarks={setTotalMarks}
          sectionsLoading={sectionsLoading}
          eligibleSections={eligibleSections}
          selected={selected}
          onToggleSection={toggleSection}
          submitting={submitting}
          onSubmit={handleSubmit}
        />
      )}

      {tab === "ongoing" && (
        <OngoingTaskList
          tasks={activeTasks as TaskWithSections[]}
          loading={activeLoading}
          error={activeError}
          controls={listControls}
          onCreateTask={() => setTab("create")}
        />
      )}

      {tab === "previous" && (
        <PreviousTaskList
          tasks={expiredTasks as TaskWithSections[]}
          loading={expiredLoading}
          error={expiredError}
          controls={listControls}
        />
      )}

      {/* Delete task confirmation */}
      <AlertDialog
        isOpen={!!deleteTask}
        onClose={() => !deleting && setDeleteTask(null)}
        onConfirm={handleDeleteTask}
        isLoading={deleting}
        isDestructive
        title="Delete Task"
        description={`Delete "${deleteTask?.title}"? This will permanently remove the task and all student evaluations. This cannot be undone.`}
        confirmText="Delete Task"
      />

      {/* Approve All AI confirmation */}
      <AlertDialog
        isOpen={approveConfirm}
        onClose={() => !approvingAll && setApproveConfirm(false)}
        onConfirm={handleBulkApprove}
        isLoading={approvingAll}
        title="Approve All AI Evaluations"
        description={`This will finalize grades for ${panelEvals.filter((r) => r.aiEvaluatedAt && r.queueStatus !== "FAILED").length} student(s) using AI suggestions. Students with failed AI evaluations are excluded and must be graded manually. Continue?`}
        confirmText="Approve All"
      />

      <AiReportModal report={aiReport} onClose={() => setAiReport(null)} />
    </div>
  );
}

export default function AdminTasksPage() {
  return (
    <ErrorBoundary>
      <AdminTasksPageContent />
    </ErrorBoundary>
  );
}
