"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Calendar, ChevronDown, ChevronUp, Clock, History, Trash2, Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RowActions } from "@/components/ui/toolbar";
import { Tooltip } from "@/components/ui/tooltip";
import { rise } from "@/lib/ui/motion";
import type { TaskWithSections } from "@/types/entities";
import { fmtDateTime } from "./types";

/**
 * TaskCard
 *
 * One task, its classes, and — for whichever class is open — the evaluation
 * panel, handed in as `panel` so the card does not have to know anything about
 * marking.
 *
 * The class buttons are the primary thing on the card: they are how you get to
 * the work. Deleting and the late-submission switch are secondary and only
 * come forward on hover.
 */

export type TaskCardProps = {
  task: TaskWithSections;
  isPast: boolean;
  openKey: string | null;
  onOpenSection: (taskId: string, sectionId: string) => void;
  onToggleLate: (taskId: string, currentValue: boolean) => void;
  onDelete: (task: { id: string; title: string }) => void;
  panel: React.ReactNode;
};

export function TaskCard({
  task,
  isPast,
  openKey,
  onOpenSection,
  onToggleLate,
  onDelete,
  panel,
}: TaskCardProps) {
  const reduce = useReducedMotion();
  const panelOpen = task.sections.some((sec) => openKey === `${task.id}:${sec.sectionId}`);

  return (
    <motion.div variants={reduce ? undefined : rise}>
      <Card className="group overflow-hidden">
        <CardHeader className="gap-2 pb-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <CardTitle className="leading-snug">{task.title}</CardTitle>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="t-caption flex items-center gap-1">
                  <Clock size={11} />
                  Created {fmtDateTime(task.created_at)}
                </span>
                <span
                  className={[
                    "flex items-center gap-1 text-xs",
                    isPast
                      ? "text-[hsl(var(--warning))]"
                      : "text-[--color-muted-foreground]",
                  ].join(" ")}
                >
                  <Calendar size={11} />
                  {isPast ? "Expired" : "Due"} {fmtDateTime(task.deadline)}
                </span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <Badge variant={isPast ? "warning" : "info"}>{isPast ? "Expired" : "Active"}</Badge>
              <RowActions>
                <Tooltip
                  label={
                    task.allow_late_submission
                      ? "Late submission is on — click to disable"
                      : "Allow late submission"
                  }
                >
                  <Button
                    size="xs"
                    variant={task.allow_late_submission ? "default" : "secondary"}
                    onClick={() => onToggleLate(task.id, task.allow_late_submission)}
                    aria-label={
                      task.allow_late_submission
                        ? `Disable late submission for ${task.title}`
                        : `Allow late submission for ${task.title}`
                    }
                  >
                    <History size={12} />
                    {task.allow_late_submission ? "Late on" : "Late off"}
                  </Button>
                </Tooltip>
                <Tooltip label="Delete task">
                  <Button
                    size="xs"
                    variant="destructive"
                    onClick={() => onDelete({ id: task.id, title: task.title })}
                    aria-label={`Delete ${task.title}`}
                  >
                    <Trash2 size={12} />
                  </Button>
                </Tooltip>
              </RowActions>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-3 pb-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-[--color-muted-foreground]">
            Assigned classes — open one to mark it
          </p>

          <div className="flex flex-wrap gap-2">
            {task.sections.map((sec) => {
              const key = `${task.id}:${sec.sectionId}`;
              const isOpen = openKey === key;
              return (
                <button
                  key={sec.sectionId}
                  type="button"
                  onClick={() => onOpenSection(task.id, sec.sectionId)}
                  aria-expanded={isOpen}
                  className={[
                    "flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                    isOpen
                      ? "border-[hsl(var(--accent-role)/0.55)] bg-[hsl(var(--accent-role)/0.1)]"
                      : "border-[--color-border] bg-[hsl(var(--surface-1))] hover:border-[hsl(var(--accent-role)/0.4)] hover:bg-[hsl(var(--surface-2))]",
                  ].join(" ")}
                >
                  <Users size={14} className="shrink-0 text-[--color-muted-foreground]" />
                  <span className="leading-tight">
                    <span className="block font-medium">{sec.name}</span>
                    <span className="t-caption block">{sec.batch}</span>
                  </span>
                  <span className="ml-1 flex items-center gap-1">
                    <span
                      className="rounded-full bg-[hsl(var(--success-surface))] px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-[hsl(var(--success))]"
                      title={`${sec.complete} complete`}
                    >
                      {sec.complete} done
                    </span>
                    {sec.incomplete > 0 && (
                      <span
                        className="rounded-full bg-[hsl(var(--danger-surface))] px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-[hsl(var(--destructive))]"
                        title={`${sec.incomplete} incomplete`}
                      >
                        {sec.incomplete} not
                      </span>
                    )}
                    {sec.pending > 0 && (
                      <span
                        className="rounded-full bg-[hsl(var(--warning-surface))] px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-[hsl(var(--warning))]"
                        title={`${sec.pending} pending`}
                      >
                        {sec.pending} left
                      </span>
                    )}
                  </span>
                  {isOpen ? (
                    <ChevronUp size={14} className="shrink-0 text-[--color-muted-foreground]" />
                  ) : (
                    <ChevronDown size={14} className="shrink-0 text-[--color-muted-foreground]" />
                  )}
                </button>
              );
            })}
          </div>

          {panelOpen && panel}
        </CardContent>
      </Card>
    </motion.div>
  );
}
