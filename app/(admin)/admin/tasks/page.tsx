"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { toast } from "sonner";
import {
  Loader2,
  CheckSquare,
  Square,
  Calendar,
  Clock,
  ChevronDown,
  ChevronUp,
  Users,
  ClipboardCheck,
  Trash2,
  History,
  Save,
  Search,
  Bot,
  FileText,
  ExternalLink,
  AlertTriangle,
  CheckCheck,
  Download,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select-dark";
import { CardSkeleton } from "@/components/ui/skeleton";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { compareRollNumbers } from "@/lib/utils";
import {
  useSections,
  useTasks,
  type Section,
  type TaskWithSections,
} from "@/hooks/useAdminData";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { LoadingButton } from "@/components/admin/LoadingButton";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import type { EvaluationProgress } from "@/types/entities";

// ── Simple Markdown renderer (no extra dependency) ──────────────────────────

function renderInline(text: string): React.ReactNode[] {
  // Split on **bold** and *italic*
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**"))
      return <strong key={i} className="text-[--color-foreground] font-semibold">{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2)
      return <em key={i}>{part.slice(1, -1)}</em>;
    return part;
  });
}

function SimpleMarkdown({ text }: { text: string }) {
  const lines = text.split("\n");
  const nodes: React.ReactNode[] = [];
  let listItems: React.ReactNode[] = [];

  const flushList = () => {
    if (listItems.length === 0) return;
    nodes.push(
      <ul key={`ul-${nodes.length}`} className="my-2 space-y-1 pl-4">
        {listItems}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((line, i) => {
    // ## Heading
    if (line.startsWith("## ")) {
      flushList();
      nodes.push(
        <h2 key={i} className="mt-5 mb-2 text-sm font-bold text-[--color-foreground] uppercase tracking-wide border-b border-[hsl(220_16%_22%)] pb-1">
          {line.slice(3)}
        </h2>
      );
      return;
    }
    // ### Heading
    if (line.startsWith("### ")) {
      flushList();
      nodes.push(
        <h3 key={i} className="mt-3 mb-1 text-sm font-semibold text-[--color-foreground]">
          {line.slice(4)}
        </h3>
      );
      return;
    }
    // Bullet: * or -
    const bulletMatch = line.match(/^[\s]*[\*\-]\s+(.+)$/);
    if (bulletMatch) {
      listItems.push(
        <li key={i} className="flex gap-2 text-sm text-[--color-muted-foreground] leading-relaxed">
          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
          <span>{renderInline(bulletMatch[1])}</span>
        </li>
      );
      return;
    }
    // Empty line
    if (line.trim() === "") {
      flushList();
      return;
    }
    // Normal paragraph
    flushList();
    nodes.push(
      <p key={i} className="text-sm text-[--color-muted-foreground] leading-relaxed mb-1">
        {renderInline(line)}
      </p>
    );
  });
  flushList();
  return <div className="py-1">{nodes}</div>;
}

// ── Types ──────────────────────────────────────────────────────────────────────

type EvalStatus = "COMPLETE" | "INCOMPLETE" | "PENDING" | "REVIEW1" | "REVIEW2";
type QueueStatus = "PENDING" | "PROCESSING" | "DONE" | "FAILED" | null;

type EvalRow = {
  evalId: string;
  studentId: string;
  name: string;
  rollNumber: string | null;
  status: EvalStatus;
  score: string;
  feedback: string;
  // AI fields
  aiSuggestedStatus: EvalStatus | null;
  aiSuggestedScore: string;
  aiFeedback: string | null;
  aiReport: string | null;
  aiEvaluatedAt: string | null;
  queueStatus: QueueStatus;
  queueError: string | null;
  submissionPath: string | null;
};

type TabKey = "create" | "ongoing" | "previous";

// ── Constants ─────────────────────────────────────────────────────────────────

const EVAL_STATUSES: { value: EvalStatus; label: string }[] = [
  { value: "PENDING", label: "Pending" },
  { value: "REVIEW1", label: "Submitted" },
  { value: "REVIEW2", label: "Under Review" },
  { value: "COMPLETE", label: "Complete" },
  { value: "INCOMPLETE", label: "Incomplete" },
];

const QUEUE_STATUS_COLORS: Record<NonNullable<QueueStatus>, string> = {
  PENDING: "bg-[hsl(38_92%_50%/0.15)] text-[hsl(38_92%_68%)]",
  PROCESSING: "bg-[hsl(210_80%_50%/0.15)] text-[hsl(210_80%_70%)]",
  DONE: "bg-[hsl(152_60%_40%/0.15)] text-[hsl(152_60%_65%)]",
  FAILED: "bg-[hsl(0_72%_50%/0.15)] text-[hsl(0_72%_70%)]",
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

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
  const [courses, setCourses] = useState<{ id: string; code: string; name: string; marksOptions: number[] }[]>([]);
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
    const [taskId, sectionId] = (openKey ?? ":").split(":");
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

  // ── Shared task card renderer ──────────────────────────────────────────────
  function renderTaskCard(task: TaskWithSections, isPast: boolean) {
    void task.sections; // sections counts shown in pill badges

    return (
      <Card key={task.id} className="overflow-hidden">
        <div
          className={
            isPast
              ? "h-1 bg-[hsl(38_92%_50%/0.55)]"
              : "h-1 bg-[hsl(var(--primary)/0.65)]"
          }
        />

        <CardHeader className="pb-2 pt-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <CardTitle className="text-base leading-snug">
                {task.title}
              </CardTitle>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5">
                <span className="flex items-center gap-1 text-xs text-[--color-muted-foreground]">
                  <Clock size={11} />
                  Created {fmtDateTime(task.created_at)}
                </span>
                <span
                  className={[
                    "flex items-center gap-1 text-xs",
                    isPast
                      ? "text-[hsl(38_92%_68%)]"
                      : "text-[--color-muted-foreground]",
                  ].join(" ")}
                >
                  <Calendar size={11} />
                  {isPast ? "Expired" : "Due"} {fmtDateTime(task.deadline)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Badge variant={isPast ? "warning" : "info"}>
                {isPast ? "Expired" : "Active"}
              </Badge>
              <Button
                size="xs"
                variant={task.allow_late_submission ? "default" : "secondary"}
                onClick={() => handleToggleLateSubmission(task.id, task.allow_late_submission)}
                title={task.allow_late_submission ? "Late submission is ON — click to disable" : "Allow late submission"}
              >
                <History size={12} />
                {task.allow_late_submission ? "Late ON" : "Late OFF"}
              </Button>
              <Button
                size="xs"
                variant="destructive"
                onClick={() =>
                  setDeleteTask({ id: task.id, title: task.title })
                }
                title="Delete task"
              >
                <Trash2 size={12} />
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pb-4 space-y-3">
          <p className="text-xs font-semibold text-[--color-muted-foreground] uppercase tracking-wide">
            Assigned Sections — click to manage evaluations
          </p>

          <div className="flex flex-wrap gap-2">
            {task.sections.map((sec) => {
              const key = `${task.id}:${sec.sectionId}`;
              const isOpen = openKey === key;
              return (
                <button
                  key={sec.sectionId}
                  onClick={() => handleOpenSection(task.id, sec.sectionId)}
                  className={[
                    "flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm transition-all",
                    isOpen
                      ? "border-[hsl(var(--primary)/0.55)] bg-[hsl(var(--primary)/0.09)]"
                      : "border-[--color-border] bg-[hsl(220_16%_11%)] hover:border-[hsl(var(--primary)/0.4)] hover:bg-[hsl(var(--primary)/0.05)]",
                  ].join(" ")}
                >
                  <Users
                    size={14}
                    className="text-[--color-muted-foreground] shrink-0"
                  />
                  <div className="leading-none">
                    <p className="font-medium">{sec.name}</p>
                    <p className="text-[10px] text-[--color-muted-foreground] mt-0.5">
                      {sec.batch}
                    </p>
                  </div>
                  <div className="flex gap-1 ml-1">
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[hsl(152_60%_40%/0.15)] text-[hsl(152_60%_65%)] font-medium">
                      {sec.complete}✓
                    </span>
                    {sec.incomplete > 0 && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[hsl(0_72%_58%/0.15)] text-[hsl(0_72%_70%)] font-medium">
                        {sec.incomplete}✗
                      </span>
                    )}
                    {sec.pending > 0 && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[hsl(38_92%_50%/0.13)] text-[hsl(38_92%_68%)] font-medium">
                        {sec.pending}⏳
                      </span>
                    )}
                  </div>
                  {isOpen ? (
                    <ChevronUp
                      size={14}
                      className="text-[--color-muted-foreground] shrink-0"
                    />
                  ) : (
                    <ChevronDown
                      size={14}
                      className="text-[--color-muted-foreground] shrink-0"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Evaluation panel (lazy loaded) */}
          {task.sections.some(
            (sec) => openKey === `${task.id}:${sec.sectionId}`,
          ) && (
            <div className="mt-1 rounded-lg border border-[--color-border] overflow-hidden">
              {panelLoading ? (
                <div className="flex items-center gap-2 p-4 text-sm text-[--color-muted-foreground]">
                  <Loader2 size={14} className="animate-spin" />
                  Loading students…
                </div>
              ) : panelEvals.length === 0 ? (
                <p className="p-4 text-sm text-[--color-muted-foreground]">
                  No students found in this section for this task.
                </p>
              ) : (
                <>
                  {/* AI toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[--color-border] bg-[hsl(220_16%_9%)]">
                    <div className="flex items-center gap-2">
                      <Bot
                        size={14}
                        className="text-[--color-muted-foreground]"
                      />
                      <span className="text-xs font-semibold text-[--color-muted-foreground] uppercase tracking-wide">
                        AI Evaluation
                      </span>
                      {limitReached && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-[hsl(38_92%_50%/0.15)] text-[hsl(38_92%_68%)]">
                          Daily limit reached — resumes tomorrow
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {/* Approve All */}
                      {panelEvals.some(
                        (r) => r.aiEvaluatedAt && r.queueStatus !== "FAILED",
                      ) && (
                        <LoadingButton
                          size="xs"
                          variant="outline"
                          onClick={() => setApproveConfirm(true)}
                          loading={approvingAll}
                          loadingText="Approving…"
                          icon={<CheckCheck size={11} />}
                        >
                          Approve All AI
                        </LoadingButton>
                      )}
                      <LoadingButton
                        size="xs"
                        onClick={handleRunAiEvaluation}
                        loading={aiRunning}
                        loadingText="Running…"
                        icon={<Bot size={11} />}
                      >
                        Run AI Evaluation
                      </LoadingButton>
                    </div>
                  </div>

                  {/* Progress bar */}
                  {aiProgress && aiProgress.total > 0 && (
                    <div className="px-4 py-2 border-b border-[--color-border] bg-[hsl(220_16%_9%)]">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs text-[--color-muted-foreground]">
                          {aiProgress.done} / {aiProgress.total} evaluated
                          {aiProgress.failed > 0 &&
                            ` · ${aiProgress.failed} failed`}
                          {aiProgress.processing > 0 &&
                            ` · ${aiProgress.processing} processing`}
                        </span>
                        <span className="text-xs text-[--color-muted-foreground]">
                          {Math.round(
                            (aiProgress.done / aiProgress.total) * 100,
                          )}
                          %
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[hsl(220_16%_18%)]">
                        <div
                          className="h-1.5 rounded-full bg-[hsl(var(--primary))] transition-all duration-700"
                          style={{
                            width: `${(aiProgress.done / aiProgress.total) * 100}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Header row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[--color-border] bg-[hsl(220_16%_11%)]">
                    <div className="flex items-center gap-2">
                      <ClipboardCheck
                        size={14}
                        className="text-[--color-muted-foreground]"
                      />
                      <span className="text-xs font-semibold text-[--color-muted-foreground] uppercase tracking-wide">
                        Student Evaluations —{" "}
                        {debouncedPanelSearch
                          ? `${visibleEvals.length} / ${panelEvals.length}`
                          : panelEvals.length}{" "}
                        student{panelEvals.length !== 1 ? "s" : ""}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={handleDownloadTaskReport}
                        disabled={panelEvals.length === 0 || pdfDownloading}
                        title="Download task report as PDF"
                      >
                        <Download size={12} /> PDF
                      </Button>
                      {EVAL_STATUSES.map(({ value, label }) => (
                        <Button
                          key={value}
                          size="xs"
                          variant="outline"
                          type="button"
                          onClick={() => markAllPanel(value)}
                        >
                          All {label}
                        </Button>
                      ))}
                      <LoadingButton
                        size="sm"
                        onClick={saveAllEvals}
                        loading={panelSaving}
                        loadingText="Saving…"
                        disabled={panelEvals.length === 0}
                      >
                        Save All
                      </LoadingButton>
                    </div>
                  </div>

                  {/* Search row */}
                  <div className="px-4 py-2 border-b border-[--color-border] bg-[hsl(220_16%_11%)]">
                    <div className="relative">
                      <Search
                        size={13}
                        className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[--color-muted-foreground]"
                      />
                      <Input
                        placeholder="Search students by name or roll number…"
                        value={panelSearch}
                        onChange={(e) => setPanelSearch(e.target.value)}
                        className="h-8 pl-7 text-sm"
                      />
                    </div>
                  </div>

                  {/* Student evaluation cards */}
                  <div className="divide-y divide-[--color-border]">
                    {visibleEvals.length === 0 ? (
                      <div className="px-4 py-6 text-center text-sm text-[--color-muted-foreground]">
                        No students match &ldquo;{panelSearch}&rdquo;
                      </div>
                    ) : (
                      visibleEvals.map((row) => (
                        <div
                          key={row.evalId}
                          className={[
                            "px-4 py-3 hover:bg-[hsl(220_16%_12%)] transition-colors space-y-2",
                            row.queueStatus === "FAILED"
                              ? "bg-[hsl(0_72%_50%/0.04)]"
                              : "",
                          ].join(" ")}
                        >
                          {/* Row 1: Student info + Status + Score + Actions */}
                          <div className="flex items-center gap-3 flex-wrap">
                            {/* Name + Roll */}
                            <div className="min-w-0 flex-1">
                              <span className="font-medium text-sm block truncate">
                                {row.name}
                              </span>
                              <span className="text-xs text-[--color-muted-foreground]">
                                {row.rollNumber ?? "—"}
                              </span>
                            </div>

                            {/* AI badge */}
                            <div className="flex flex-col items-center gap-0.5 w-16 shrink-0">
                              {row.queueStatus ? (
                                <>
                                  <span
                                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${QUEUE_STATUS_COLORS[row.queueStatus]}`}
                                  >
                                    {row.queueStatus}
                                  </span>
                                  {row.queueStatus === "FAILED" &&
                                    row.queueError && (
                                      <span
                                        className="text-[10px] text-[hsl(38_92%_68%)]"
                                        title={row.queueError}
                                      >
                                        <AlertTriangle size={9} />
                                      </span>
                                    )}
                                  {row.aiEvaluatedAt && (
                                    <span className="text-[10px] text-[--color-muted-foreground]">
                                      AI ✓
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="text-[10px] text-[--color-muted-foreground]">
                                  —
                                </span>
                              )}
                            </div>

                            {/* Status dropdown */}
                            <div className="w-32 shrink-0">
                              <Select
                                value={row.status}
                                onChange={(e) =>
                                  updateRow(row.evalId, {
                                    status: e.target.value as EvalStatus,
                                  })
                                }
                              >
                                {EVAL_STATUSES.map(({ value, label }) => (
                                  <option key={value} value={value}>
                                    {label}
                                  </option>
                                ))}
                              </Select>
                            </div>

                            {/* Score */}
                            <input
                              type="number"
                              min="0"
                              max="5"
                              step="0.5"
                              className="w-16 shrink-0 rounded-md border border-[--color-input] bg-[hsl(220_16%_10%)] px-2 py-1.5 text-sm text-[--color-foreground] placeholder:text-[--color-muted-foreground] focus:outline-none focus:ring-1 focus:ring-[--color-ring]"
                              value={row.score}
                              onChange={(e) =>
                                updateRow(row.evalId, {
                                  score: e.target.value,
                                })
                              }
                              placeholder="—"
                            />

                            {/* Action buttons */}
                            <div className="flex items-center gap-1 shrink-0">
                              <LoadingButton
                                size="xs"
                                variant="outline"
                                loading={savingRowIds.has(row.evalId)}
                                onClick={() => saveSingleEval(row)}
                                title={`Save ${row.name}`}
                                icon={<Save size={11} />}
                              >
                                {savingRowIds.has(row.evalId) ? "" : "Save"}
                              </LoadingButton>
                              {row.submissionPath && (
                                <Button
                                  size="xs"
                                  variant="ghost"
                                  title="View student PDF"
                                  onClick={() =>
                                    handleViewPdf(row.studentId)
                                  }
                                >
                                  <ExternalLink size={11} />
                                </Button>
                              )}
                              {row.aiReport && (
                                <Button
                                  size="xs"
                                  variant="ghost"
                                  title="View AI report"
                                  onClick={() =>
                                    setAiReport({
                                      name: row.name,
                                      report: row.aiReport!,
                                    })
                                  }
                                >
                                  <FileText size={11} />
                                </Button>
                              )}
                            </div>
                          </div>

                          {/* Row 2: Feedback (full width) */}
                          <textarea
                            className="w-full rounded-md border border-[--color-input] bg-[hsl(220_16%_10%)] px-2.5 py-1.5 text-sm text-[--color-foreground] placeholder:text-[--color-muted-foreground] focus:outline-none focus:ring-1 focus:ring-[--color-ring] resize-none leading-relaxed"
                            value={row.feedback}
                            onChange={(e) =>
                              updateRow(row.evalId, {
                                feedback: e.target.value,
                              })
                            }
                            placeholder="Add feedback…"
                            maxLength={2000}
                            rows={2}
                          />
                        </div>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  // ── Shared task list renderer ──────────────────────────────────────────────
  function renderTaskList(
    tasks: TaskWithSections[],
    isPast: boolean,
    emptyMsg: string,
    loading: boolean,
    error?: string | null,
  ) {
    if (loading)
      return (
        <div className="space-y-4 animate-in fade-in duration-300">
          <div className="h-5 w-44 rounded bg-[hsl(220_16%_18%)] animate-pulse" />
          <CardSkeleton rows={3} />
        </div>
      );

    if (error)
      return (
        <div className="rounded-lg border border-[hsl(0_72%_50%/0.4)] bg-[hsl(0_72%_50%/0.07)] px-4 py-3 text-sm text-[hsl(0_72%_70%)]">
          Failed to load tasks — {error}
        </div>
      );

    if (tasks.length === 0)
      return (
        <p className="text-sm text-[--color-muted-foreground]">{emptyMsg}</p>
      );

    return (
      <div className="space-y-4">
        {tasks.map((task) => renderTaskCard(task, isPast))}
      </div>
    );
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="max-w-4xl pb-10">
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

      {/* AI Report modal */}
      {aiReport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={() => setAiReport(null)}
        >
          <div
            className="relative w-full max-w-2xl max-h-[80vh] overflow-y-auto rounded-xl border border-[--color-border] bg-[hsl(220_16%_10%)] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-base">
                AI Report — {aiReport.name}
              </h3>
              <Button
                size="xs"
                variant="ghost"
                onClick={() => setAiReport(null)}
              >
                ✕
              </Button>
            </div>
            <SimpleMarkdown text={aiReport.report} />
          </div>
        </div>
      )}

      <h1 className="text-2xl font-semibold mb-5">Tasks</h1>

      {/* Tab strip */}
      <div className="overflow-x-auto -mx-3 sm:mx-0">
        <div className="flex gap-0 mb-6 border-b border-[--color-border] min-w-max sm:min-w-0 px-3 sm:px-0">
          {(
            [
              {
                key: "create",
                label: "Create Task",
                count: null as number | null,
                icon: null as React.ReactNode,
              },
              {
                key: "ongoing",
                label: "Ongoing Tasks",
                count: activeLoading ? null : activeTasks.length,
                icon: null as React.ReactNode,
              },
              {
                key: "previous",
                label: "Previous Tasks",
                count: expiredLoading ? null : expiredTasks.length,
                icon: (<History size={13} />) as React.ReactNode,
              },
            ] as const
          ).map(({ key, label, count, icon }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={[
                "flex items-center gap-1.5 px-5 py-2.5 text-sm font-medium transition-all border-b-2 -mb-px",
                tab === key
                  ? "border-[hsl(var(--primary))] text-[hsl(var(--primary))]"
                  : "border-transparent text-[--color-muted-foreground] hover:text-[--color-foreground]",
              ].join(" ")}
            >
              {icon}
              {label}
              {count !== undefined && count !== null && count > 0 && (
                <span
                  className={[
                    "ml-0.5 text-[10px] px-1.5 py-0.5 rounded-full font-semibold",
                    tab === key
                      ? "bg-[hsl(var(--primary)/0.2)] text-[hsl(var(--primary))]"
                      : "bg-[--color-secondary] text-[--color-secondary-foreground]",
                  ].join(" ")}
                >
                  {count}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* ── Create Task ───────────────────────────────────────────────────────── */}
      {tab === "create" && (
        <Card className="max-w-2xl">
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
                  className="flex min-h-[100px] w-full rounded-md border border-[--color-input] bg-[--color-background] px-3 py-2 text-sm placeholder:text-[--color-muted-foreground] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  value={description}
                  maxLength={5000}
                  required
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the task..."
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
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
                  className="flex min-h-[80px] w-full rounded-md border border-[--color-input] bg-[--color-background] px-3 py-2 text-sm placeholder:text-[--color-muted-foreground] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  value={guidelines}
                  maxLength={5000}
                  onChange={(e) => setGuidelines(e.target.value)}
                  placeholder="Include any specific instructions..."
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="taskCourse">Course</Label>
                  <select
                    id="taskCourse"
                    value={courseId}
                    onChange={(e) => setCourseId(e.target.value)}
                    disabled={courses.length <= 1}
                    className="h-9 w-full appearance-none rounded-md border border-[--color-input] bg-[hsl(220_16%_10%)] px-3 text-sm text-[--color-foreground] focus:outline-none focus:ring-1 focus:ring-[--color-ring] disabled:opacity-60"
                    style={{ colorScheme: "dark" }}
                  >
                    <option value="">Select a course</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>{c.code} — {c.name}</option>
                    ))}
                  </select>
                  {courses.length === 1 && (
                    <p className="text-xs text-[--color-muted-foreground]">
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
                  <select
                    id="taskMarks"
                    value={totalMarks === "" ? "" : String(totalMarks)}
                    onChange={(e) => setTotalMarks(Number(e.target.value))}
                    disabled={!selectedCourse}
                    className="h-9 w-full appearance-none rounded-md border border-[--color-input] bg-[hsl(220_16%_10%)] px-3 text-sm text-[--color-foreground] focus:outline-none focus:ring-1 focus:ring-[--color-ring] disabled:opacity-60"
                    style={{ colorScheme: "dark" }}
                  >
                    {!selectedCourse && <option value="">Select a course first</option>}
                    {selectedCourse?.marksOptions.map((m) => (
                      <option key={m} value={m}>Out of {m}</option>
                    ))}
                  </select>
                  {selectedCourse && selectedCourse.marksOptions.length === 0 && (
                    <p className="text-xs text-[--color-destructive]">
                      {selectedCourse.code} has no rubric yet. An admin must add one before tasks
                      can be set for it.
                    </p>
                  )}
                  {selectedCourse && selectedCourse.marksOptions.length > 0 && (
                    <p className="text-xs text-[--color-muted-foreground]">
                      Only marks with a rubric are offered. The AI grades against the{" "}
                      {selectedCourse.code} rubric for this scale.
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <Label>Assign to classes</Label>
                {sectionsLoading ? (
                  <div className="flex items-center text-sm text-[--color-muted-foreground]">
                    <Loader2 size={14} className="animate-spin mr-2" />
                    Loading classes…
                  </div>
                ) : !courseId ? (
                  <p className="text-sm text-[--color-muted-foreground]">
                    Pick a course first — only classes studying it can be given this task.
                  </p>
                ) : eligibleSections.length === 0 ? (
                  <p className="text-sm text-[--color-destructive]">
                    No class of yours is studying {selectedCourse?.code ?? "this course"}.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto p-1 border border-[--color-border] rounded-md bg-[--color-muted]/10">
                    {eligibleSections.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() =>
                          setSelected((prev) =>
                            prev.includes(s.id)
                              ? prev.filter((x) => x !== s.id)
                              : [...prev, s.id],
                          )
                        }
                        className="flex items-center gap-2 p-2 rounded-md hover:bg-[--color-muted]/20 text-left transition-colors"
                      >
                        {selected.includes(s.id) ? (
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
                  {selected.length} class(es) selected. Evaluations will be
                  created for all students in these sections.
                </p>
              </div>

              <LoadingButton
                type="submit"
                className="w-full"
                loading={submitting}
                loadingText="Creating & Assigning…"
                disabled={sectionsLoading}
              >
                Create & Deploy Task
              </LoadingButton>
            </form>
          </CardContent>
        </Card>
      )}

      {/* ── Ongoing Tasks ─────────────────────────────────────────────────────── */}
      {tab === "ongoing" &&
        renderTaskList(
          activeTasks,
          false,
          'No active tasks. All assigned tasks have passed their deadline — check "Previous Tasks".',
          activeLoading,
          activeError,
        )}

      {/* ── Previous Tasks ────────────────────────────────────────────────────── */}
      {tab === "previous" && (
        <div className="space-y-4">
          {!expiredLoading && expiredTasks.length > 0 && (
            <div className="flex items-center gap-2 rounded-lg border border-[hsl(38_92%_50%/0.3)] bg-[hsl(38_92%_50%/0.07)] px-4 py-2.5 text-sm text-[hsl(38_92%_68%)]">
              <History size={14} className="shrink-0" />
              Showing {expiredTasks.length} expired task
              {expiredTasks.length !== 1 ? "s" : ""}. You can still change
              student statuses and add feedback.
            </div>
          )}
          {renderTaskList(
            expiredTasks,
            true,
            "No previous tasks yet. Tasks will appear here once their deadline passes.",
            expiredLoading,
            expiredError,
          )}
        </div>
      )}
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
