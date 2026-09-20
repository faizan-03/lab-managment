"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { pop } from "@/lib/ui/motion";
import { cn } from "@/lib/utils";
import type { AttendanceStatus } from "./AttendanceStatusToggle";

/**
 * AttendanceTally
 *
 * A running count of what the section currently looks like. Marking fifty
 * students is a long scroll, and without this the only way to answer "have I
 * actually gone through everyone?" is to scroll back up and count.
 *
 * The bar underneath is the same three numbers as proportion — an all-green
 * bar with one red notch is read before any of the digits are.
 */
export type Tally = Record<AttendanceStatus, number>;

export function tallyOf(statuses: AttendanceStatus[]): Tally {
  const t: Tally = { PRESENT: 0, LATE: 0, ABSENT: 0 };
  statuses.forEach((s) => {
    t[s] += 1;
  });
  return t;
}

const PARTS: {
  key: AttendanceStatus;
  label: string;
  dot: string;
  text: string;
}[] = [
  {
    key: "PRESENT",
    label: "Present",
    dot: "bg-[hsl(var(--success))]",
    text: "text-[hsl(var(--success))]",
  },
  {
    key: "LATE",
    label: "Late",
    dot: "bg-[hsl(var(--warning))]",
    text: "text-[hsl(var(--warning))]",
  },
  {
    key: "ABSENT",
    label: "Absent",
    dot: "bg-[hsl(var(--destructive))]",
    text: "text-[hsl(var(--destructive))]",
  },
];

export function AttendanceTally({
  tally,
  total,
  className,
}: {
  tally: Tally;
  total: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const counted = tally.PRESENT + tally.LATE + tally.ABSENT;
  const pct = (n: number) => (total > 0 ? (n / total) * 100 : 0);

  return (
    <div className={cn("min-w-0 flex-1", className)}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="t-caption tabular-nums text-[--color-foreground]">
          <span className="font-semibold">{counted}</span> of {total} marked
        </span>
        {PARTS.map((p) => (
          <span
            key={p.key}
            className="flex items-center gap-1.5 text-[11px] tabular-nums text-[--color-muted-foreground]"
          >
            <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full", p.dot)} />
            <motion.span
              key={`${p.key}-${tally[p.key]}`}
              variants={reduce ? undefined : pop}
              initial={reduce ? undefined : "hidden"}
              animate={reduce ? undefined : "show"}
              className={cn("font-semibold", p.text)}
            >
              {tally[p.key]}
            </motion.span>
            {p.label}
          </span>
        ))}
      </div>

      <div
        aria-hidden
        className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-[hsl(var(--surface-3))]"
      >
        {PARTS.map((p) => (
          <span
            key={p.key}
            className={cn("h-full transition-[width] duration-200", p.dot)}
            style={{ width: `${pct(tally[p.key])}%` }}
          />
        ))}
      </div>
    </div>
  );
}
