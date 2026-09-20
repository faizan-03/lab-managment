"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import { EASE_OUT } from "@/lib/ui/motion";

/**
 * StatCard
 *
 * A single figure with its label. The value is the loudest thing on the card
 * and the label the quietest, because a dashboard is read by scanning numbers
 * and only then working out what they mean.
 *
 * Colour is carried by the icon tile and a hairline along the top edge, never
 * by the card body. Four fully-tinted cards in a row compete with each other
 * and none of them wins — the tint should say "this figure is about attendance",
 * not "look at me".
 */
export type StatTone = "accent" | "success" | "warning" | "info" | "neutral" | "danger";

const TILE: Record<StatTone, string> = {
  accent: "grad-accent text-white",
  success: "grad-success text-white",
  warning: "grad-warning text-[hsl(38_90%_12%)]",
  info: "grad-info text-white",
  danger: "grad-danger text-white",
  neutral: "bg-[hsl(var(--surface-3))] text-[--color-muted-foreground]",
};

const EDGE: Record<StatTone, string> = {
  accent: "grad-accent",
  success: "grad-success",
  warning: "grad-warning",
  info: "grad-info",
  danger: "grad-danger",
  neutral: "bg-[hsl(var(--border))]",
};

/**
 * Counts up to the value on mount.
 *
 * Only for integers — animating a percentage with a decimal produces a blur of
 * meaningless digits. Falls back to the plain value under reduced motion, and
 * for anything that is not a clean number.
 */
function CountUp({ value }: { value: React.ReactNode }) {
  const reduce = useReducedMotion();
  const numeric = typeof value === "number" ? value : Number(String(value).replace(/,/g, ""));
  const animatable = Number.isInteger(numeric) && numeric >= 0 && numeric < 100000;

  const [shown, setShown] = React.useState(animatable && !reduce ? 0 : numeric);

  React.useEffect(() => {
    if (!animatable || reduce) return;
    let raf = 0;
    const start = performance.now();
    const duration = 650;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // Ease-out so it decelerates into the final figure rather than stopping dead.
      setShown(Math.round(numeric * (1 - Math.pow(1 - t, 3))));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [numeric, animatable, reduce]);

  if (!animatable) return <>{value}</>;
  return <>{shown.toLocaleString()}</>;
}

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
  tone?: StatTone;
  className?: string;
}) {
  const reduce = useReducedMotion();

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : { duration: 0.3, ease: EASE_OUT }}
      className={cn(
        "elev-1 elev-hover group relative overflow-hidden rounded-xl border border-[--color-border] p-4",
        className,
      )}
    >
      {/* Top hairline: the only place the card body carries its tone. */}
      <span className={cn("absolute inset-x-0 top-0 h-0.5 opacity-70", EDGE[tone])} />

      <div className="flex items-start gap-3">
        {icon && (
          <div
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
              "shadow-[0_2px_8px_-2px_rgb(0_0_0/0.5)]",
              "transition-transform duration-200 group-hover:scale-105",
              TILE[tone],
            )}
          >
            {icon}
          </div>
        )}
        <div className="min-w-0">
          <p className="t-caption truncate">{label}</p>
          {/* A div, not a p: callers legitimately pass an element as the value
              (a Skeleton while the figure loads), and a div inside a p is
              invalid HTML — React bails out and re-renders the whole tree. */}
          <div className="mt-0.5 text-2xl font-semibold leading-none tabular-nums text-[--color-foreground]">
            <CountUp value={value} />
          </div>
          {hint && <p className="t-caption mt-1 truncate">{hint}</p>}
        </div>
      </div>
    </motion.div>
  );
}
