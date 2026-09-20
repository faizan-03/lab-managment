"use client";

import * as React from "react";
import { Check, Clock, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * AttendanceStatusToggle
 *
 * Marking a section is this portal's highest-traffic act: fifty-odd students,
 * usually on a phone, standing in a lab. A dropdown costs two taps and a
 * scroll per student and hides the current answer behind a closed menu, so the
 * three states are laid out as one segmented control instead — present state
 * visible without reading, one tap to change.
 *
 * The 44px minimum is not decoration: below that the segments are within a
 * thumb's error margin of each other, and a mis-tap here is a student marked
 * absent. Gaps between segments buy a little more margin again.
 */
export type AttendanceStatus = "PRESENT" | "ABSENT" | "LATE";

const OPTIONS: {
  value: AttendanceStatus;
  label: string;
  icon: React.ReactNode;
  /** Selected styling, drawn from the semantic tokens. */
  on: string;
}[] = [
  {
    value: "PRESENT",
    label: "Present",
    icon: <Check size={14} strokeWidth={2.5} />,
    on: "border-[hsl(var(--success-border))] bg-[hsl(var(--success-surface))] text-[hsl(var(--success))]",
  },
  {
    value: "LATE",
    label: "Late",
    icon: <Clock size={14} strokeWidth={2.5} />,
    on: "border-[hsl(var(--warning-border))] bg-[hsl(var(--warning-surface))] text-[hsl(var(--warning))]",
  },
  {
    value: "ABSENT",
    label: "Absent",
    icon: <X size={14} strokeWidth={2.5} />,
    on: "border-[hsl(var(--danger-border))] bg-[hsl(var(--danger-surface))] text-[hsl(var(--destructive))]",
  },
];

export function AttendanceStatusToggle({
  value,
  onChange,
  label,
  disabled,
  className,
}: {
  value: AttendanceStatus;
  onChange: (next: AttendanceStatus) => void;
  /** Who this control is for — read out as the group's name. */
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={`Attendance for ${label}`}
      className={cn("flex items-stretch gap-1.5", className)}
    >
      {OPTIONS.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={`${opt.label} — ${label}`}
            disabled={disabled}
            onClick={() => onChange(opt.value)}
            className={cn(
              "flex min-h-11 min-w-11 flex-1 touch-manipulation select-none items-center justify-center gap-1.5",
              "rounded-lg border text-[11px] font-semibold leading-none transition-colors duration-150 sm:text-xs",
              "disabled:pointer-events-none disabled:opacity-40",
              selected
                ? opt.on
                : "border-[--color-border] bg-transparent text-[--color-muted-foreground] hover:bg-[hsl(var(--surface-2))] hover:text-[--color-foreground]",
            )}
          >
            <span aria-hidden className={selected ? "opacity-100" : "opacity-60"}>
              {opt.icon}
            </span>
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/** Tone used for a status shown as a `Badge` — locked sessions, read-only rows. */
export function statusBadgeVariant(
  s: AttendanceStatus,
): "success" | "warning" | "destructive" {
  return s === "PRESENT" ? "success" : s === "LATE" ? "warning" : "destructive";
}
