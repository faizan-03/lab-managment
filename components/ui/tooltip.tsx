"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Tooltip
 *
 * CSS-only, triggered by hover and focus. Deliberately not a portal-based
 * library: the only thing needed here is a label for an icon button, and
 * pulling in a positioning engine for that is weight without benefit.
 *
 * Focus matters as much as hover — an icon-only button that explains itself
 * solely on hover is unusable by keyboard and invisible on touch, so anything
 * wrapped here should still carry a real aria-label.
 */
export function Tooltip({
  label,
  side = "top",
  children,
  className,
}: {
  label: React.ReactNode;
  side?: "top" | "bottom";
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("group/tip relative inline-flex", className)}>
      {children}
      <span
        role="tooltip"
        className={cn(
          "pointer-events-none absolute left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-md px-2 py-1",
          "elev-4 border border-[--color-border] text-[11px] text-[--color-foreground]",
          "opacity-0 transition-opacity duration-150",
          "group-hover/tip:opacity-100 group-focus-within/tip:opacity-100",
          side === "top" ? "bottom-full mb-1.5" : "top-full mt-1.5",
        )}
      >
        {label}
      </span>
    </span>
  );
}
