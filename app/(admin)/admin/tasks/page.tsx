"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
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
import { useSections, useTasks, type Section, type TaskWithSections } from "@/hooks/useAdminData";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { LoadingButton } from "@/components/admin/LoadingButton";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";

// ── Types ──────────────────────────────────────────────────────────────────────

type EvalStatus = "COMPLETE" | "INCOMPLETE" | "PENDING";

type EvalRow = {
    evalId: string;
    studentId: string;
    name: string;
    rollNumber: string | null;
    status: EvalStatus;
    score: string;
    feedback: string;
};

type TabKey = "create" | "ongoing" | "previous";

// ── Constants ─────────────────────────────────────────────────────────────────

const EVAL_STATUSES: { value: EvalStatus; label: string }[] = [
    { value: "PENDING", label: "Pending" },
    { value: "COMPLETE", label: "Complete" },
    { value: "INCOMPLETE", label: "Incomplete" },
];

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtDateTime(iso: string) {
    return new Date(iso).toLocaleString("en-GB", {
        day: "numeric", month: "short", year: "numeric",
        hour: "2-digit", minute: "2-digit",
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
    const [submitting, setSubmitting] = useState(false);

    // ── Data loading with caching (lazy load per tab) ──────────────────────────
    const { data: sectionsData, loading: sectionsLoading } = useSections();
    const { data: activeTasksData, loading: activeLoading, error: activeError, refetch: refetchActive } = useTasks("active");
    const { data: expiredTasksData, loading: expiredLoading, error: expiredError, refetch: refetchExpired } = useTasks("expired");

    const sections = sectionsData?.sections ?? [];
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
    const [savingRowIds, setSavingRowIds] = useState<ReadonlySet<string>>(new Set());

    // Debounced search for eval panel
    const debouncedPanelSearch = useDebouncedValue(panelSearch, 300);

    // ── Delete task state ──────────────────────────────────────────────────────
    const [deleteTask, setDeleteTask] = useState<{ id: string; title: string } | null>(null);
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
        if (openKey === key) { setOpenKey(null); return; }

        setOpenKey(key);
        setPanelLoading(true);
        setPanelEvals([]);
        setPanelSearch("");
        setSavingRowIds(new Set());

        try {
            const res = await fetch(`/api/admin/tasks/${taskId}/evaluate/${sectionId}`);

            if (!res.ok) {
                toast.error("Failed to load evaluations");
                setOpenKey(null);
                return;
            }

            const data = (await res.json()) as {
                evaluations?: {
                    id: string; status: EvalStatus; score: number | null; feedback: string | null;
                    student: { id: string; name: string; rollNumber: string | null };
                }[];
            };

            setPanelEvals(
                [...(data.evaluations ?? [])]
                    .sort((a, b) => compareRollNumbers(a.student.rollNumber, b.student.rollNumber))
                    .map((e) => ({
                        evalId: e.id,
                        studentId: e.student.id,
                        name: e.student.name,
                        rollNumber: e.student.rollNumber,
                        status: e.status,
                        score: e.score !== null ? String(e.score) : "",
                        feedback: e.feedback ?? "",
                    })),
            );
        } catch {
            toast.error("Failed to load evaluations");
            setOpenKey(null);
        } finally {
            setPanelLoading(false);
        }
    }

    // ── Save ALL evaluations in the open panel ─────────────────────────────────
    async function saveAllEvals() {
        const [taskId, sectionId] = (openKey ?? ":").split(":");
        if (!taskId || !sectionId) return;
        setPanelSaving(true);
        try {
            const res = await fetch(`/api/admin/tasks/${taskId}/evaluate/${sectionId}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    evaluations: panelEvals.map((r) => {
                        const parsed = parseFloat(r.score);
                        return {
                            studentId: r.studentId,
                            status: r.status,
                            score: r.score !== "" && Number.isFinite(parsed) ? parsed : undefined,
                            feedback: r.feedback || undefined,
                        };
                    }),
                }),
            });

            if (!res.ok) {
                const d = (await res.json().catch(() => ({ error: undefined }))) as { error?: string };
                toast.error(d.error ?? "Failed to save");
                return;
            }

            const d = (await res.json()) as { graded?: number };
            toast.success(`Saved evaluations for ${d.graded ?? panelEvals.length} student(s)`);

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
            const res = await fetch(`/api/admin/tasks/${taskId}/evaluate/${sectionId}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    evaluations: [{
                        studentId: row.studentId,
                        status: row.status,
                        score: (() => { const p = parseFloat(row.score); return row.score !== "" && Number.isFinite(p) ? p : undefined; })(),
                        feedback: row.feedback || undefined,
                    }],
                }),
            });

            if (!res.ok) {
                const d = (await res.json().catch(() => ({ error: undefined }))) as { error?: string };
                toast.error(d.error ?? "Failed to save");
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
            const res = await fetch(`/api/admin/tasks/${deleteTask.id}`, { method: "DELETE" });
            if (res.ok) {
                toast.success(`"${deleteTask.title}" deleted`);
                if (openKey?.startsWith(deleteTask.id + ":")) setOpenKey(null);
                refetchActive();
                refetchExpired();
                setDeleteTask(null);
            } else {
                const d = (await res.json().catch(() => ({ error: undefined }))) as { error?: string };
                toast.error(d.error ?? "Failed to delete task");
            }
        } catch {
            toast.error("Network error");
        } finally {
            setDeleting(false);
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

        if (selected.length === 0) {
            toast.error("Select at least one section");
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
            if (pdfFile) fd.append("pdf", pdfFile);
            selected.forEach((id) => fd.append("sectionIds", id));

            const res = await fetch("/api/admin/tasks", { method: "POST", body: fd });

            if (!res.ok) {
                const data = (await res.json().catch(() => ({ error: undefined }))) as { error?: string };
                toast.error(data.error ?? "Failed to create task");
                return;
            }

            toast.success("Task created and assigned");
            setTitle(""); setDescription(""); setDeadline("");
            setGuidelines(""); setPdfFile(null); setSelected([]);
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
        return (
            <Card key={task.id} className="overflow-hidden">
                <div className={isPast
                    ? "h-1 bg-[hsl(38_92%_50%/0.55)]"
                    : "h-1 bg-[hsl(var(--primary)/0.65)]"}
                />

                <CardHeader className="pb-2 pt-4">
                    <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                            <CardTitle className="text-base leading-snug">{task.title}</CardTitle>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5">
                                <span className="flex items-center gap-1 text-xs text-[--color-muted-foreground]">
                                    <Clock size={11} />
                                    Created {fmtDateTime(task.created_at)}
                                </span>
                                <span className={[
                                    "flex items-center gap-1 text-xs",
                                    isPast ? "text-[hsl(38_92%_68%)]" : "text-[--color-muted-foreground]",
                                ].join(" ")}>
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
                                variant="destructive"
                                onClick={() => setDeleteTask({ id: task.id, title: task.title })}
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
                                    <Users size={14} className="text-[--color-muted-foreground] shrink-0" />
                                    <div className="leading-none">
                                        <p className="font-medium">{sec.name}</p>
                                        <p className="text-[10px] text-[--color-muted-foreground] mt-0.5">{sec.batch}</p>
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
                                    {isOpen
                                        ? <ChevronUp size={14} className="text-[--color-muted-foreground] shrink-0" />
                                        : <ChevronDown size={14} className="text-[--color-muted-foreground] shrink-0" />}
                                </button>
                            );
                        })}
                    </div>

                    {/* Evaluation panel (lazy loaded) */}
                    {task.sections.some((sec) => openKey === `${task.id}:${sec.sectionId}`) && (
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
                                    {/* Header row */}
                                    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[--color-border] bg-[hsl(220_16%_11%)]">
                                        <div className="flex items-center gap-2">
                                            <ClipboardCheck size={14} className="text-[--color-muted-foreground]" />
                                            <span className="text-xs font-semibold text-[--color-muted-foreground] uppercase tracking-wide">
                                                Student Evaluations —{" "}
                                                {debouncedPanelSearch
                                                    ? `${visibleEvals.length} / ${panelEvals.length}`
                                                    : panelEvals.length}{" "}
                                                student{panelEvals.length !== 1 ? "s" : ""}
                                            </span>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2">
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
                                            <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[--color-muted-foreground]" />
                                            <Input
                                                placeholder="Search students by name or roll number…"
                                                value={panelSearch}
                                                onChange={(e) => setPanelSearch(e.target.value)}
                                                className="h-8 pl-7 text-sm"
                                            />
                                        </div>
                                    </div>

                                    {/* Table */}
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-sm">
                                            <thead>
                                                <tr className="border-b border-[--color-border] bg-[hsl(220_16%_10%)]">
                                                    {["Student", "Roll No.", "Status", "Score", "Feedback", ""].map((h, i) => (
                                                        <th
                                                            key={i}
                                                            className={[
                                                                "px-4 py-2.5 text-xs font-medium text-[--color-muted-foreground] uppercase tracking-wide text-left",
                                                                i === 1 ? "w-20" : i === 2 ? "w-36" : i === 3 ? "w-24" : i === 5 ? "w-16" : "",
                                                            ].join(" ")}
                                                        >
                                                            {h}
                                                        </th>
                                                    ))}
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-[--color-border]">
                                                {visibleEvals.length === 0 ? (
                                                    <tr>
                                                        <td colSpan={6} className="px-4 py-6 text-center text-sm text-[--color-muted-foreground]">
                                                            No students match &ldquo;{panelSearch}&rdquo;
                                                        </td>
                                                    </tr>
                                                ) : visibleEvals.map((row) => {
                                                    return (
                                                        <tr key={row.evalId} className="hover:bg-[hsl(220_16%_12%)] transition-colors">
                                                            <td className="px-4 py-3 font-medium whitespace-nowrap">{row.name}</td>
                                                            <td className="px-4 py-3 text-[--color-muted-foreground] text-xs whitespace-nowrap">
                                                                {row.rollNumber ?? "—"}
                                                            </td>
                                                            <td className="px-4 py-3">
                                                                <Select
                                                                    value={row.status}
                                                                    onChange={(e) => updateRow(row.evalId, { status: e.target.value as EvalStatus })}
                                                                >
                                                                    {EVAL_STATUSES.map(({ value, label }) => (
                                                                        <option key={value} value={value}>{label}</option>
                                                                    ))}
                                                                </Select>
                                                            </td>
                                                            <td className="px-4 py-3">
                                                                <input
                                                                    type="number"
                                                                    min="0" max="5" step="0.5"
                                                                    className="w-20 rounded-md border border-[--color-input] bg-[hsl(220_16%_10%)] px-2 py-1.5 text-sm text-[--color-foreground] placeholder:text-[--color-muted-foreground] focus:outline-none focus:ring-1 focus:ring-[--color-ring]"
                                                                    value={row.score}
                                                                    onChange={(e) => updateRow(row.evalId, { score: e.target.value })}
                                                                    placeholder="—"
                                                                />
                                                            </td>
                                                            <td className="px-4 py-3">
                                                                <input
                                                                    className="w-full rounded-md border border-[--color-input] bg-[hsl(220_16%_10%)] px-2.5 py-1.5 text-sm text-[--color-foreground] placeholder:text-[--color-muted-foreground] focus:outline-none focus:ring-1 focus:ring-[--color-ring]"
                                                                    value={row.feedback}
                                                                    onChange={(e) => updateRow(row.evalId, { feedback: e.target.value })}
                                                                    placeholder="Add feedback…"
                                                                    maxLength={2000}
                                                                />
                                                            </td>
                                                            <td className="px-4 py-3">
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
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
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
    function renderTaskList(tasks: TaskWithSections[], isPast: boolean, emptyMsg: string, loading: boolean, error?: string | null) {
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
            return <p className="text-sm text-[--color-muted-foreground]">{emptyMsg}</p>;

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

            <h1 className="text-2xl font-semibold mb-5">Tasks</h1>

            {/* Tab strip */}
            <div className="overflow-x-auto -mx-3 sm:mx-0">
                <div className="flex gap-0 mb-6 border-b border-[--color-border] min-w-max sm:min-w-0 px-3 sm:px-0">
                    {([
                        { key: "create", label: "Create Task", count: null as number | null, icon: null as React.ReactNode },
                        { key: "ongoing", label: "Ongoing Tasks", count: activeLoading ? null : activeTasks.length, icon: null as React.ReactNode },
                        { key: "previous", label: "Previous Tasks", count: expiredLoading ? null : expiredTasks.length, icon: <History size={13} /> as React.ReactNode },
                    ] as const).map(({ key, label, count, icon }) => (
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
                                <span className={[
                                    "ml-0.5 text-[10px] px-1.5 py-0.5 rounded-full font-semibold",
                                    tab === key
                                        ? "bg-[hsl(var(--primary)/0.2)] text-[hsl(var(--primary))]"
                                        : "bg-[--color-secondary] text-[--color-secondary-foreground]",
                                ].join(" ")}>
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
                                    id="title" value={title} maxLength={200} required
                                    onChange={(e) => setTitle(e.target.value)}
                                    placeholder="Enter task title"
                                />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="description">Description</Label>
                                <textarea
                                    id="description"
                                    className="flex min-h-[100px] w-full rounded-md border border-[--color-input] bg-[--color-background] px-3 py-2 text-sm placeholder:text-[--color-muted-foreground] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                                    value={description} maxLength={5000} required
                                    onChange={(e) => setDescription(e.target.value)}
                                    placeholder="Describe the task..."
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor="deadline">Deadline</Label>
                                    <Input
                                        id="deadline" type="datetime-local"
                                        value={deadline} required
                                        onChange={(e) => setDeadline(e.target.value)}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="pdf">PDF (optional, max 20 MB)</Label>
                                    <Input
                                        id="pdf" type="file" accept="application/pdf"
                                        onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="guidelines">Guidelines (optional)</Label>
                                <textarea
                                    id="guidelines"
                                    className="flex min-h-[80px] w-full rounded-md border border-[--color-input] bg-[--color-background] px-3 py-2 text-sm placeholder:text-[--color-muted-foreground] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                                    value={guidelines} maxLength={5000}
                                    onChange={(e) => setGuidelines(e.target.value)}
                                    placeholder="Include any specific instructions..."
                                />
                            </div>

                            <div className="space-y-3">
                                <Label>Assign to Sections</Label>
                                {sectionsLoading ? (
                                    <div className="flex items-center text-sm text-[--color-muted-foreground]">
                                        <Loader2 size={14} className="animate-spin mr-2" />
                                        Loading sections…
                                    </div>
                                ) : sections.length === 0 ? (
                                    <p className="text-sm text-[--color-destructive]">
                                        No sections found. Create sections first.
                                    </p>
                                ) : (
                                    <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto p-1 border border-[--color-border] rounded-md bg-[--color-muted]/10">
                                        {sections.map((s) => (
                                            <button
                                                key={s.id} type="button"
                                                onClick={() =>
                                                    setSelected((prev) =>
                                                        prev.includes(s.id) ? prev.filter((x) => x !== s.id) : [...prev, s.id],
                                                    )
                                                }
                                                className="flex items-center gap-2 p-2 rounded-md hover:bg-[--color-muted]/20 text-left transition-colors"
                                            >
                                                {selected.includes(s.id)
                                                    ? <CheckSquare size={16} className="text-[--color-primary]" />
                                                    : <Square size={16} className="text-[--color-muted-foreground]" />}
                                                <span className="text-sm font-medium">
                                                    {s.name}{" "}
                                                    <span className="text-[10px] text-[--color-muted-foreground]">({s.batch})</span>
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                )}
                                <p className="text-[10px] text-[--color-muted-foreground]">
                                    {selected.length} section(s) selected. Evaluations will be created for all students in these sections.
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
            {tab === "ongoing" && renderTaskList(
                activeTasks,
                false,
                "No active tasks. All assigned tasks have passed their deadline — check \"Previous Tasks\".",
                activeLoading,
                activeError,
            )}

            {/* ── Previous Tasks ────────────────────────────────────────────────────── */}
            {tab === "previous" && (
                <div className="space-y-4">
                    {!expiredLoading && expiredTasks.length > 0 && (
                        <div className="flex items-center gap-2 rounded-lg border border-[hsl(38_92%_50%/0.3)] bg-[hsl(38_92%_50%/0.07)] px-4 py-2.5 text-sm text-[hsl(38_92%_68%)]">
                            <History size={14} className="shrink-0" />
                            Showing {expiredTasks.length} expired task{expiredTasks.length !== 1 ? "s" : ""}.
                            You can still change student statuses and add feedback.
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
