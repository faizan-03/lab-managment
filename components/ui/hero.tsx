"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import { EASE_OUT } from "@/lib/ui/motion";

/**
 * Hero
 *
 * The band at the top of a dashboard. A dashboard that opens with a bare
 * heading on a flat field has no focal point — the eye lands nowhere and every
 * card below competes equally. A wash gives the page a light source and an
 * obvious place to start reading.
 *
 * Deliberately restrained: one soft radial in the role's own accent, a slow
 * drift, and a hairline along the bottom. It is a backdrop for the content, not
 * an illustration competing with it.
 */
export function Hero({
  eyebrow,
  title,
  description,
  actions,
  children,
  className,
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  /** Figures or chips that belong inside the band rather than below it. */
  children?: React.ReactNode;
  className?: string;
}) {
  const reduce = useReducedMotion();

  return (
    <section
      data-tour="hero"
      className={cn(
        "relative overflow-hidden rounded-2xl border border-[--color-border]",
        "bg-[hsl(var(--surface-1))] px-5 py-6 sm:px-7 sm:py-8",
        className,
      )}
    >
      {/* Backdrop. aria-hidden and pointer-events-none — it is pure decoration
          and must never intercept a click or be announced. */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="wash-accent absolute inset-0" />
        {!reduce && (
          <motion.div
            className="absolute -right-24 -top-28 h-72 w-72 rounded-full opacity-[0.10] blur-3xl grad-accent"
            animate={{ x: [0, 22, 0], y: [0, 14, 0] }}
            transition={{ duration: 16, repeat: Infinity, ease: "easeInOut" }}
          />
        )}
        <div className="absolute inset-x-0 bottom-0 h-px bg-linear-to-r from-transparent via-[hsl(var(--accent-role)/0.35)] to-transparent" />
      </div>

      <motion.div
        initial={reduce ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={reduce ? { duration: 0 } : { duration: 0.35, ease: EASE_OUT }}
        className="relative flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"
      >
        <div className="min-w-0">
          {eyebrow && (
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[hsl(var(--accent-role))]">
              {eyebrow}
            </p>
          )}
          <h1 className="t-display text-[--color-foreground]">{title}</h1>
          {description && (
            <p className="t-body mt-2 max-w-2xl text-[--color-muted-foreground]">{description}</p>
          )}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </motion.div>

      {children && <div className="relative mt-6">{children}</div>}
    </section>
  );
}
