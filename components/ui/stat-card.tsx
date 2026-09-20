"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import { pop } from "@/lib/ui/motion";

/**
 * StatCard
 *
 * A single figure with its label. The value is the loudest thing on the card
 * and the label the quietest, because a dashboard is read by scanning numbers
 * and only then working out what they mean.
 *
 * `tone` tints the icon rather than the whole card: four differently-coloured
 * cards in a row compete with each other and none of them wins.
 */
export function StatCard({
  icon,
  label,
  value,
  hint,
  tone = "accent",
  className,
}: {
  icon?: React.ReactNode;
  label: React.ReactNode;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: "accent" | "success" | "warning" | "info" | "neutral";
  className?: string;
}) {
  const reduce = useReducedMotion();

  const toneClass = {
    accent: "bg-[hsl(var(--accent-role)/0.12)] text-[hsl(var(--accent-role))]",
    success: "bg-[hsl(var(--success-surface))] text-[hsl(var(--success))]",
    warning: "bg-[hsl(var(--warning-surface))] text-[hsl(var(--warning))]",
    info: "bg-[hsl(var(--info-surface))] text-[hsl(var(--info))]",
    neutral: "bg-[hsl(var(--surface-3))] text-[--color-muted-foreground]",
  }[tone];

  return (
    <div
      className={cn(
        "elev-1 flex items-start gap-3 rounded-xl border border-[--color-border] p-4",
        className,
      )}
    >
      {icon && (
        <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", toneClass)}>
          {icon}
        </div>
      )}
      <div className="min-w-0">
        <p className="t-caption truncate">{label}</p>
        <motion.p
          variants={reduce ? undefined : pop}
          initial={reduce ? undefined : "hidden"}
          animate={reduce ? undefined : "show"}
          className="mt-0.5 text-2xl font-semibold leading-none tabular-nums text-[--color-foreground]"
        >
          {value}
        </motion.p>
        {hint && <p className="t-caption mt-1 truncate">{hint}</p>}
      </div>
    </div>
  );
}
