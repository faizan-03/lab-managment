"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, ClipboardList, History } from "lucide-react";
import { CardSkeleton, Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { stagger } from "@/lib/ui/motion";
import type { TaskWithSections } from "@/types/entities";
import { TaskCard } from "./TaskCard";

/**
 * The two task lists.
 *
 * They are the same list with a different tone — one is work in progress, the
 * other is the record — so they share a body and differ only in what they say
 * when there is nothing to show.
 */

export type TaskListControls = {
  openKey: string | null;
  onOpenSection: (taskId: string, sectionId: string) => void;
  onToggleLate: (taskId: string, currentValue: boolean) => void;
  onDelete: (task: { id: string; title: string }) => void;
  /** The evaluation panel for whichever class is currently open. */
  panel: React.ReactNode;
};

function ListSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-5 w-44" />
      <CardSkeleton rows={3} />
    </div>
  );
}

function LoadFailed({ error }: { error: string }) {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-[hsl(var(--danger-border))] bg-[hsl(var(--danger-surface))] px-4 py-3 text-sm text-[hsl(var(--destructive))]">
      <AlertTriangle size={15} className="mt-0.5 shrink-0" />
      <span>Failed to load tasks — {error}</span>
    </div>
  );
}

function TaskCards({
  tasks,
  isPast,
  controls,
}: {
  tasks: TaskWithSections[];
  isPast: boolean;
  controls: TaskListControls;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className="space-y-4"
      variants={reduce ? undefined : stagger}
      initial={reduce ? undefined : "hidden"}
      animate={reduce ? undefined : "show"}
    >
      {tasks.map((task) => (
        <TaskCard
          key={task.id}
          task={task}
          isPast={isPast}
          openKey={controls.openKey}
          onOpenSection={controls.onOpenSection}
          onToggleLate={controls.onToggleLate}
          onDelete={controls.onDelete}
          panel={controls.panel}
        />
      ))}
    </motion.div>
  );
}

export function OngoingTaskList({
  tasks,
  loading,
  error,
  controls,
  onCreateTask,
}: {
  tasks: TaskWithSections[];
  loading: boolean;
  error?: string | null;
  controls: TaskListControls;
  onCreateTask: () => void;
}) {
  if (loading) return <ListSkeleton />;
  if (error) return <LoadFailed error={error} />;

  if (tasks.length === 0)
    return (
      <EmptyState
        icon={<ClipboardList size={18} />}
        title="No active tasks"
        hint={'All assigned tasks have passed their deadline — check "Previous Tasks".'}
        action={<Button onClick={onCreateTask}>Create a task</Button>}
      />
    );

  return <TaskCards tasks={tasks} isPast={false} controls={controls} />;
}

export function PreviousTaskList({
  tasks,
  loading,
  error,
  controls,
}: {
  tasks: TaskWithSections[];
  loading: boolean;
  error?: string | null;
  controls: TaskListControls;
}) {
  if (loading) return <ListSkeleton />;
  if (error) return <LoadFailed error={error} />;

  if (tasks.length === 0)
    return (
      <EmptyState
        icon={<History size={18} />}
        title="No previous tasks yet"
        hint="Tasks will appear here once their deadline passes."
      />
    );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 rounded-xl border border-[hsl(var(--warning-border))] bg-[hsl(var(--warning-surface))] px-4 py-2.5 text-sm text-[hsl(var(--warning))]">
        <History size={14} className="shrink-0" />
        Showing {tasks.length} expired task{tasks.length !== 1 ? "s" : ""}. You can still change
        student statuses and add feedback.
      </div>
      <TaskCards tasks={tasks} isPast controls={controls} />
    </div>
  );
}
