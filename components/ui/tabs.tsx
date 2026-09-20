"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * Tabs
 *
 * Controlled, so pages keep owning their own state — several already track the
 * active tab and use it for other things, and taking that away would be a
 * behaviour change rather than a restyle.
 *
 * The active indicator is a shared layout animation: it slides between tabs
 * instead of blinking, which makes the relationship between them legible.
 */
export interface TabItem {
  value: string;
  label: React.ReactNode;
  /** Rendered as a small count beside the label. */
  badge?: React.ReactNode;
  icon?: React.ReactNode;
}

export function Tabs({
  items,
  value,
  onChange,
  className,
}: {
  items: TabItem[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const id = React.useId();

  return (
    <div
      role="tablist"
      className={cn("flex items-center gap-1 overflow-x-auto border-b border-[--color-border]", className)}
    >
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={cn(
              "relative flex items-center gap-1.5 whitespace-nowrap px-3 py-2.5 text-sm transition-colors",
              active
                ? "text-[--color-foreground]"
                : "text-[--color-muted-foreground] hover:text-[--color-foreground]",
            )}
          >
            {item.icon}
            {item.label}
            {item.badge !== undefined && item.badge !== null && (
              <span className="rounded-full bg-[hsl(var(--surface-3))] px-1.5 text-[10px] leading-4 tabular-nums">
                {item.badge}
              </span>
            )}
            {active &&
              (reduce ? (
                <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-[hsl(var(--accent-role))]" />
              ) : (
                <motion.span
                  layoutId={`tab-indicator-${id}`}
                  className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-[hsl(var(--accent-role))]"
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                />
              ))}
          </button>
        );
      })}
    </div>
  );
}
