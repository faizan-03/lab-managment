"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import { EASE_OUT } from "@/lib/ui/motion";

/**
 * Progress
 *
 * One bar for the whole app. There were sixteen hand-rolled versions, each a
 * flat `<div>` with a width percentage, which is why a completion bar looked
 * like a solid block of colour rather than part of the interface.
 *
 * Three things make the difference:
 *  - a gradient, so the fill reads as a lit surface instead of a painted area
 *  - the fill growing from zero on mount, so the number is felt as well as read
 *  - a visible track, so 0% still reads as "a bar at zero" rather than a stray
 *    rule across the card, which is exactly how the old one failed
 */
export type ProgressTone = "accent" | "success" | "warning" | "danger" | "info";

const GRADIENT: Record<ProgressTone, string> = {
  accent: "grad-accent",
  success: "grad-success",
  warning: "grad-warning",
  danger: "grad-danger",
  info: "grad-info",
};

const SIZES = { sm: "h-1.5", md: "h-2", lg: "h-2.5" };

export function Progress({
  value,
  tone = "accent",
  size = "md",
  label,
  showSheen = false,
  className,
}: {
  /** 0–100. Clamped, so a bad computation cannot overflow the track. */
  value: number;
  tone?: ProgressTone;
  size?: keyof typeof SIZES;
  /** Accessible name. Falls back to the percentage alone. */
  label?: string;
  /** A travelling highlight. Reserve it for something genuinely in progress. */
  showSheen?: boolean;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const pct = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));

  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label ?? `${Math.round(pct)} percent`}
      className={cn(
        "relative w-full overflow-hidden rounded-full",
        "bg-[hsl(var(--surface-3))] ring-1 ring-inset ring-white/[0.04]",
        SIZES[size],
        className,
      )}
    >
      <motion.div
        className={cn("relative h-full rounded-full", GRADIENT[tone])}
        initial={reduce ? false : { width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={reduce ? { duration: 0 } : { duration: 0.75, ease: EASE_OUT }}
      >
        {showSheen && pct > 0 && !reduce && (
          <span className="pointer-events-none absolute inset-y-0 left-0 w-1/3 animate-sheen bg-linear-to-r from-transparent via-white/25 to-transparent" />
        )}
      </motion.div>
    </div>
  );
}

/**
 * A bar split into tone-coded segments — present / late / absent, or
 * complete / pending / incomplete.
 *
 * Segments below ~2% still render at 2% so a single student in a cohort of
 * sixty does not vanish, which would misreport the data as zero.
 */
export function SegmentedProgress({
  segments,
  size = "md",
  className,
}: {
  segments: { value: number; tone: ProgressTone; label: string }[];
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value), 0);

  return (
    <div
      className={cn(
        "flex w-full overflow-hidden rounded-full",
        "bg-[hsl(var(--surface-3))] ring-1 ring-inset ring-white/[0.04]",
        SIZES[size],
        className,
      )}
    >
      {total > 0 &&
        segments
          .filter((s) => s.value > 0)
          .map((s, i) => {
            const pct = Math.max(2, (s.value / total) * 100);
            return (
              <motion.div
                key={`${s.label}-${i}`}
                title={`${s.label}: ${s.value}`}
                className={cn("h-full first:rounded-l-full last:rounded-r-full", GRADIENT[s.tone])}
                initial={reduce ? false : { width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={
                  reduce ? { duration: 0 } : { duration: 0.6, ease: EASE_OUT, delay: i * 0.06 }
                }
              />
            );
          })}
    </div>
  );
}
