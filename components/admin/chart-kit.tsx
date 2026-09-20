"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import { EASE_OUT } from "@/lib/ui/motion";

/**
 * chart-kit
 *
 * Shared theming for the dashboard charts.
 *
 * The charts used to hard-code their own palettes — cyan, violet and rose in
 * one, emerald, amber and red in the next — so they matched neither each other
 * nor the portal they were sitting in. An instructor's amber portal rendered
 * indigo-adjacent charts, which is most of why they read as "weird": nothing
 * on the page agreed about what colour it was.
 *
 * Here the palette is read from the CSS custom properties at runtime, off the
 * chart's own card. That means a chart inherits `--accent-role` from whichever
 * portal it is mounted in, with no prop to pass and nothing to keep in sync.
 */

/** An HSL triple as stored in the tokens, e.g. "245 73% 66%". */
type Hsl = string;

export type ChartPalette = {
  accent: Hsl;
  accentTo: Hsl;
  success: Hsl;
  successTo: Hsl;
  warning: Hsl;
  warningTo: Hsl;
  danger: Hsl;
  dangerTo: Hsl;
  info: Hsl;
  infoTo: Hsl;
  foreground: Hsl;
  muted: Hsl;
  border: Hsl;
  surface: Hsl;
};

/** Used for the first paint and if custom properties are unreadable. */
const FALLBACK: ChartPalette = {
  accent: "245 73% 66%",
  accentTo: "268 74% 63%",
  success: "152 58% 52%",
  successTo: "168 60% 45%",
  warning: "38 92% 58%",
  warningTo: "24 90% 56%",
  danger: "0 72% 58%",
  dangerTo: "348 72% 56%",
  info: "200 85% 60%",
  infoTo: "220 85% 62%",
  foreground: "213 31% 91%",
  muted: "215 20% 55%",
  border: "220 16% 20%",
  surface: "220 17% 15%",
};

const TOKEN: Record<keyof ChartPalette, string> = {
  accent: "--accent-role",
  accentTo: "--accent-to",
  success: "--success",
  successTo: "--success-to",
  warning: "--warning",
  warningTo: "--warning-to",
  danger: "--destructive",
  dangerTo: "--danger-to",
  info: "--info",
  infoTo: "--info-to",
  foreground: "--foreground",
  muted: "--muted-foreground",
  border: "--border",
  surface: "--surface-2",
};

/** `hsl(...)`, optionally with alpha. */
export const c = (hsl: Hsl, alpha = 1) =>
  alpha >= 1 ? `hsl(${hsl})` : `hsl(${hsl} / ${alpha})`;

/**
 * Resolves the palette from a mounted element.
 *
 * Returns the fallback on the server and for the first paint, then the real
 * values — charts re-render harmlessly, and never flash an unstyled canvas.
 */
export function usePalette(ref: React.RefObject<HTMLElement | null>): ChartPalette {
  const [palette, setPalette] = React.useState<ChartPalette>(FALLBACK);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const styles = getComputedStyle(el);
    const next = {} as ChartPalette;
    let changed = false;
    for (const key of Object.keys(TOKEN) as (keyof ChartPalette)[]) {
      const value = styles.getPropertyValue(TOKEN[key]).trim();
      next[key] = value || FALLBACK[key];
      if (next[key] !== FALLBACK[key]) changed = true;
    }
    if (changed) setPalette(next);
  }, [ref]);

  return palette;
}

/**
 * Canvas access, as little of it as a gradient needs.
 *
 * Typed structurally rather than as `ScriptableContext<"bar" | "line">`: a
 * union chart type makes the whole dataset generic resolve to that union, and
 * chart.js then refuses the dataset against a single-type chart. Depending on
 * the shape instead means one helper serves bar, line and anything later.
 */
type GradientCtx = {
  chart: {
    ctx: CanvasRenderingContext2D;
    chartArea?: { top: number; bottom: number; left: number; right: number };
  };
};

/**
 * A vertical gradient for a bar or area fill.
 *
 * chart.js calls a scriptable colour before the chart has been laid out, so
 * `chartArea` has to be guarded — returning a flat colour that one time is
 * invisible, because the chart immediately redraws.
 */
export function vGradient(from: string, to: string) {
  return (ctx: GradientCtx) => {
    const { ctx: canvas, chartArea } = ctx.chart;
    if (!chartArea) return from;
    const g = canvas.createLinearGradient(0, chartArea.bottom, 0, chartArea.top);
    g.addColorStop(0, from);
    g.addColorStop(1, to);
    return g;
  };
}

/** The same, left to right — for horizontal bars. */
export function hGradient(from: string, to: string) {
  return (ctx: GradientCtx) => {
    const { ctx: canvas, chartArea } = ctx.chart;
    if (!chartArea) return from;
    const g = canvas.createLinearGradient(chartArea.left, 0, chartArea.right, 0);
    g.addColorStop(0, from);
    g.addColorStop(1, to);
    return g;
  };
}

/**
 * Grid, ticks and tooltip, identical across the charts.
 *
 * The grid is deliberately near-invisible: a dark dashboard with bright
 * gridlines ends up looking like a spreadsheet, and the lines compete with the
 * data they are meant to support.
 */
export function baseOptions(p: ChartPalette, reduce: boolean) {
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: reduce ? false : { duration: 700, easing: "easeOutQuart" },
    interaction: { mode: "index", intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: c(p.surface, 0.97),
        titleColor: c(p.foreground),
        bodyColor: c(p.muted),
        borderColor: c(p.border),
        borderWidth: 1,
        padding: 12,
        cornerRadius: 10,
        boxPadding: 5,
        usePointStyle: true,
        titleFont: { size: 12, weight: 600 },
        bodyFont: { size: 12 },
      },
    },
  };
}

/** Ticks and gridlines for a value axis. */
export const valueAxis = (p: ChartPalette) => ({
  beginAtZero: true,
  grid: { color: c(p.border, 0.55), drawTicks: false },
  border: { display: false, dash: [3, 4] },
  ticks: { color: c(p.muted), font: { size: 11 }, precision: 0, padding: 8 },
});

/** Ticks for a label axis — no gridlines; the value axis already gives rhythm. */
export const labelAxis = (p: ChartPalette) => ({
  grid: { display: false },
  border: { display: false },
  ticks: { color: c(p.muted), font: { size: 11 }, padding: 6, maxRotation: 0, autoSkipPadding: 12 },
});

// ── Card shell ────────────────────────────────────────────────────────────────

/**
 * One card for every chart.
 *
 * Each chart previously carried its own header markup and its own card
 * gradient, written before the design system existed, so the three of them sat
 * side by side at three slightly different weights.
 */
export function ChartCard({
  icon,
  title,
  badge,
  action,
  children,
  className,
}: {
  icon: React.ReactNode;
  title: string;
  /** A headline figure — the one number worth reading before the chart. */
  badge?: React.ReactNode;
  /** Range switch or a quiet caption, pinned right. */
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  return (
    <motion.div
      ref={ref}
      initial={reduce ? false : { opacity: 0, y: 8 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={reduce ? { duration: 0 } : { duration: 0.35, ease: EASE_OUT }}
      className={cn(
        "elev-1 relative overflow-hidden rounded-2xl border border-[--color-border] bg-[hsl(var(--surface-1))]",
        className,
      )}
    >
      {/* The wash ties the chart to the portal's accent without tinting the
          plotting area, where a colour cast would misrepresent the data. */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-28 wash-accent opacity-60" />

      <header className="relative flex flex-wrap items-center gap-x-3 gap-y-2 px-5 pt-5">
        <span className="grad-accent flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white shadow-[0_2px_8px_-2px_rgb(0_0_0/0.5)]">
          {icon}
        </span>
        <h3 className="t-h2 text-[--color-foreground]">{title}</h3>
        {badge}
        {action && <div className="ml-auto">{action}</div>}
      </header>

      <div className="relative px-5 pb-5 pt-4">{children}</div>
    </motion.div>
  );
}

/**
 * Shown when there is nothing to plot.
 *
 * The previous charts only checked whether the array was empty, not whether it
 * summed to anything — so thirty days of zeroes drew a full set of axes around
 * a void, with a y-axis running 0 to 1. An empty chart is worse than no chart:
 * it looks broken rather than new.
 */
export function ChartEmpty({
  icon,
  title,
  hint,
  height = 240,
}: {
  icon: React.ReactNode;
  title: string;
  hint: string;
  height?: number;
}) {
  return (
    <div
      className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[--color-border] px-6 text-center"
      style={{ height }}
    >
      <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[hsl(var(--surface-3))] text-[--color-muted-foreground]">
        {icon}
      </span>
      <p className="text-sm font-medium text-[--color-foreground]">{title}</p>
      <p className="t-caption mt-1 max-w-[34ch]">{hint}</p>
    </div>
  );
}

/** A headline figure for the card header, tinted by how good the number is. */
export function ChartBadge({
  value,
  tone,
}: {
  value: string;
  tone: "success" | "warning" | "danger" | "neutral";
}) {
  const cls = {
    success: "bg-[hsl(var(--success-surface))] text-[hsl(var(--success))] border-[hsl(var(--success-border))]",
    warning: "bg-[hsl(var(--warning-surface))] text-[hsl(var(--warning))] border-[hsl(var(--warning-border))]",
    danger: "bg-[hsl(var(--danger-surface))] text-[hsl(var(--destructive))] border-[hsl(var(--danger-border))]",
    neutral: "bg-[hsl(var(--surface-3))] text-[--color-muted-foreground] border-[--color-border]",
  }[tone];

  return (
    <span className={cn("rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums", cls)}>
      {value}
    </span>
  );
}

/** Rate → tone, in one place rather than re-inventing the thresholds per chart. */
export function rateTone(pct: number): "success" | "warning" | "danger" {
  if (pct >= 85) return "success";
  if (pct >= 70) return "warning";
  return "danger";
}

/** A legend that matches the design system rather than chart.js's default. */
export function ChartLegend({
  items,
}: {
  items: { label: string; from: string; to: string; value?: number }[];
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      {items.map((it) => (
        <span key={it.label} className="flex items-center gap-2 text-xs text-[--color-muted-foreground]">
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ background: `linear-gradient(135deg, ${it.from}, ${it.to})` }}
          />
          {it.label}
          {it.value !== undefined && (
            <span className="font-semibold tabular-nums text-[--color-foreground]">{it.value}</span>
          )}
        </span>
      ))}
    </div>
  );
}
