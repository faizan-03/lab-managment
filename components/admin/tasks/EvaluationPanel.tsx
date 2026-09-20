"use client";

import * as React from "react";
import {
  AlertTriangle,
  Bot,
  CheckCheck,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Save,
  Search,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select-dark";
import { Toolbar } from "@/components/ui/toolbar";
import { Tooltip } from "@/components/ui/tooltip";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingButton } from "@/components/admin/LoadingButton";
import type { EvaluationProgress } from "@/types/entities";
import { EVAL_STATUSES, QUEUE_STATUS_VARIANT, type EvalRow, type EvalStatus } from "./types";

/**
 * EvaluationPanel
 *
 * The marking surface for one class on one task. It is the densest thing in the
 * product, so it is banded: what the AI is doing, then what you are doing to
 * the whole class, then the students themselves.
 *
 * Every value here is owned by the Tasks page — this renders rows and calls
 * back.
 */

export type EvaluationPanelProps = {
  loading: boolean;
  rows: EvalRow[];
  visibleRows: EvalRow[];
  search: string;
  onSearchChange: (v: string) => void;
  debouncedSearch: string;
  savingRowIds: ReadonlySet<string>;
  saving: boolean;

  aiRunning: boolean;
  aiProgress: EvaluationProgress | null;
  limitReached: boolean;
  approvingAll: boolean;
  pdfDownloading: boolean;

  onRunAi: () => void;
  onApproveAll: () => void;
  onDownloadPdf: () => void;
  onMarkAll: (status: EvalStatus) => void;
  onSaveAll: () => void;
  onUpdateRow: (evalId: string, patch: Partial<EvalRow>) => void;
  onSaveRow: (row: EvalRow) => void;
  onViewPdf: (studentId: string) => void;
  onViewReport: (report: { name: string; report: string }) => void;
};

const FEEDBACK_CLASS = [
  "w-full resize-none rounded-lg px-2.5 py-1.5 text-sm leading-relaxed",
  "border border-[--color-input] bg-[hsl(var(--background))] text-[--color-foreground]",
  "shadow-[inset_0_1px_2px_hsl(220_20%_4%/0.45)]",
  "placeholder:text-[--color-muted-foreground]/70",
  "focus-visible:outline-none focus-visible:border-[hsl(var(--accent-role)/0.7)]",
  "focus-visible:ring-2 focus-visible:ring-[hsl(var(--accent-role)/0.25)]",
].join(" ");

export function EvaluationPanel(props: EvaluationPanelProps) {
  const {
    loading,
    rows,
    visibleRows,
    search,
    onSearchChange,
    debouncedSearch,
    savingRowIds,
    saving,
    aiRunning,
    aiProgress,
    limitReached,
    approvingAll,
    pdfDownloading,
    onRunAi,
    onApproveAll,
    onDownloadPdf,
    onMarkAll,
    onSaveAll,
    onUpdateRow,
    onSaveRow,
    onViewPdf,
    onViewReport,
  } = props;

  if (loading) {
    return (
      <div className="mt-1 flex items-center gap-2 rounded-xl border border-[--color-border] p-4 text-sm text-[--color-muted-foreground]">
        <Loader2 size={14} className="animate-spin" />
        Loading students…
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="mt-1">
        <EmptyState
          icon={<ClipboardCheck size={18} />}
          title="No students found in this section for this task."
          hint="Add students to the class from the Students page, then reopen this task."
        />
      </div>
    );
  }

  const hasAiToApprove = rows.some((r) => r.aiEvaluatedAt && r.queueStatus !== "FAILED");
  const pct = aiProgress && aiProgress.total > 0
    ? Math.round((aiProgress.done / aiProgress.total) * 100)
    : 0;

  return (
    <div className="mt-1 overflow-hidden rounded-xl border border-[--color-border]">
      {/* ── AI band ──────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[--color-border] bg-[hsl(var(--surface-1))] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Bot size={14} className="text-[--color-muted-foreground]" />
          <span className="text-xs font-semibold uppercase tracking-wider text-[--color-muted-foreground]">
            AI evaluation
          </span>
          {limitReached && (
            <Badge variant="warning">Daily limit reached — resumes tomorrow</Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          {hasAiToApprove && (
            <LoadingButton
              size="xs"
              variant="outline"
              onClick={onApproveAll}
              loading={approvingAll}
              loadingText="Approving…"
              icon={<CheckCheck size={11} />}
            >
              Approve all AI
            </LoadingButton>
          )}
          <LoadingButton
            size="xs"
            onClick={onRunAi}
            loading={aiRunning}
            loadingText="Running…"
            icon={<Bot size={11} />}
          >
            Run AI evaluation
          </LoadingButton>
        </div>
      </div>

      {/* Progress */}
      {aiProgress && aiProgress.total > 0 && (
        <div className="border-b border-[--color-border] bg-[hsl(var(--surface-1))] px-4 py-2">
          <div className="mb-1 flex items-center justify-between">
            <span className="t-caption">
              {aiProgress.done} / {aiProgress.total} evaluated
              {aiProgress.failed > 0 && ` · ${aiProgress.failed} failed`}
              {aiProgress.processing > 0 && ` · ${aiProgress.processing} processing`}
            </span>
            <span className="t-caption tabular-nums">{pct}%</span>
          </div>
          <div
            className="h-1.5 w-full overflow-hidden rounded-full bg-[hsl(var(--surface-3))]"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="AI evaluation progress"
          >
            <div
              className="h-1.5 rounded-full bg-[hsl(var(--accent-role))] transition-all duration-700"
              style={{ width: `${(aiProgress.done / aiProgress.total) * 100}%` }}
            />
          </div>
        </div>
      )}

      {/* ── Class-wide band ──────────────────────────────────────────────── */}
      <div className="space-y-2 border-b border-[--color-border] bg-[hsl(var(--surface-2))] px-4 py-2.5">
        <Toolbar
          end={
            <>
              <Tooltip label="Download this class's marks as a PDF">
                <Button
                  size="xs"
                  variant="outline"
                  onClick={onDownloadPdf}
                  disabled={rows.length === 0 || pdfDownloading}
                  aria-label="Download task report as PDF"
                >
                  <Download size={12} /> PDF
                </Button>
              </Tooltip>
              <LoadingButton
                size="sm"
                onClick={onSaveAll}
                loading={saving}
                loadingText="Saving…"
                disabled={rows.length === 0}
              >
                Save all
              </LoadingButton>
            </>
          }
        >
          <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[--color-muted-foreground]">
            <ClipboardCheck size={14} />
            {debouncedSearch ? `${visibleRows.length} / ${rows.length}` : rows.length} student
            {rows.length !== 1 ? "s" : ""}
          </span>
        </Toolbar>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="t-caption mr-0.5">Set everyone to</span>
          {EVAL_STATUSES.map(({ value, label }) => (
            <Button
              key={value}
              size="xs"
              variant="outline"
              type="button"
              onClick={() => onMarkAll(value)}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>

      {/* Search */}
      <div className="border-b border-[--color-border] bg-[hsl(var(--surface-2))] px-4 py-2">
        <div className="relative">
          <Search
            size={13}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[--color-muted-foreground]"
          />
          <Input
            placeholder="Search students by name or roll number…"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="h-8 pl-7 text-sm"
            aria-label="Search students by name or roll number"
          />
        </div>
      </div>

      {/* ── Students ─────────────────────────────────────────────────────── */}
      <div className="divide-y divide-[--color-border]">
        {visibleRows.length === 0 ? (
          <div className="px-4 py-6 text-center text-sm text-[--color-muted-foreground]">
            No students match &ldquo;{search}&rdquo;
          </div>
        ) : (
          visibleRows.map((row) => {
            const rowSaving = savingRowIds.has(row.evalId);
            return (
              <div
                key={row.evalId}
                className={[
                  "group space-y-2 px-4 py-3 transition-colors hover:bg-[hsl(var(--surface-2))]",
                  row.queueStatus === "FAILED"
                    ? "bg-[hsl(var(--danger-surface)/0.35)]"
                    : "",
                ].join(" ")}
              >
                {/* Student, state, mark, actions */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <div className="min-w-0 flex-1 basis-40">
                    <span className="block truncate text-sm font-medium">{row.name}</span>
                    <span className="t-caption font-mono">{row.rollNumber ?? "—"}</span>
                  </div>

                  {/* Where the AI got to */}
                  <div className="flex shrink-0 items-center gap-1.5">
                    {row.queueStatus ? (
                      <>
                        <Badge variant={QUEUE_STATUS_VARIANT[row.queueStatus]}>
                          {row.queueStatus}
                        </Badge>
                        {row.queueStatus === "FAILED" && row.queueError && (
                          <Tooltip label={row.queueError}>
                            <span
                              className="text-[hsl(var(--warning))]"
                              role="img"
                              aria-label={`AI evaluation failed: ${row.queueError}`}
                            >
                              <AlertTriangle size={12} />
                            </span>
                          </Tooltip>
                        )}
                        {row.aiEvaluatedAt && (
                          <span className="t-caption whitespace-nowrap">AI ✓</span>
                        )}
                      </>
                    ) : (
                      <span className="t-caption">—</span>
                    )}
                  </div>

                  <div className="w-36 shrink-0">
                    <Select
                      value={row.status}
                      aria-label={`Status for ${row.name}`}
                      onChange={(e) =>
                        onUpdateRow(row.evalId, { status: e.target.value as EvalStatus })
                      }
                    >
                      {EVAL_STATUSES.map(({ value, label }) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <Input
                    type="number"
                    min="0"
                    max="5"
                    step="0.5"
                    className="w-20 shrink-0 tabular-nums"
                    value={row.score}
                    aria-label={`Score for ${row.name}`}
                    onChange={(e) => onUpdateRow(row.evalId, { score: e.target.value })}
                    placeholder="—"
                  />

                  <div className="flex shrink-0 items-center gap-1">
                    <LoadingButton
                      size="xs"
                      variant="outline"
                      loading={rowSaving}
                      onClick={() => onSaveRow(row)}
                      aria-label={`Save ${row.name}`}
                      icon={<Save size={11} />}
                    >
                      {rowSaving ? "" : "Save"}
                    </LoadingButton>
                    {row.submissionPath && (
                      <Tooltip label="View student PDF">
                        <Button
                          size="xs"
                          variant="ghost"
                          aria-label={`View the PDF ${row.name} submitted`}
                          onClick={() => onViewPdf(row.studentId)}
                        >
                          <ExternalLink size={11} />
                        </Button>
                      </Tooltip>
                    )}
                    {row.aiReport && (
                      <Tooltip label="View AI report">
                        <Button
                          size="xs"
                          variant="ghost"
                          aria-label={`View the AI report for ${row.name}`}
                          onClick={() =>
                            onViewReport({ name: row.name, report: row.aiReport! })
                          }
                        >
                          <FileText size={11} />
                        </Button>
                      </Tooltip>
                    )}
                  </div>
                </div>

                <textarea
                  className={FEEDBACK_CLASS}
                  value={row.feedback}
                  aria-label={`Feedback for ${row.name}`}
                  onChange={(e) => onUpdateRow(row.evalId, { feedback: e.target.value })}
                  placeholder="Add feedback…"
                  maxLength={2000}
                  rows={2}
                />
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
