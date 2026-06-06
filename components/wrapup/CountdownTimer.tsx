"use client";

/**
 * components/wrapup/CountdownTimer.tsx
 *
 * A "vibe" countdown — segmented Days / Hours / Mins / Secs blocks that tick
 * every second, with each digit popping on change. Reused by the Hall of Fame
 * (final-leaderboard lock) and anywhere else a prominent countdown helps.
 */

import { Fragment, useEffect, useState } from "react";
import { cn } from "@/lib/utils";

type Accent = "gold" | "primary";

const ACCENT: Record<Accent, { card: string; num: string; sep: string; label: string }> = {
  gold: {
    card: "border-amber-400/35 bg-gradient-to-b from-amber-500/[0.14] to-amber-500/[0.03] shadow-[0_6px_24px_-12px_rgba(251,191,36,0.4)]",
    num: "text-amber-100",
    sep: "text-amber-300/70",
    label: "text-amber-300/80",
  },
  primary: {
    card: "border-[hsl(var(--primary)/0.35)] bg-gradient-to-b from-[hsl(var(--primary)/0.14)] to-[hsl(var(--primary)/0.03)]",
    num: "text-[--color-foreground]",
    sep: "text-[--color-muted-foreground]",
    label: "text-[--color-muted-foreground]",
  },
};

const pad = (n: number) => String(n).padStart(2, "0");

export function CountdownTimer({
  targetIso,
  doneLabel = "Time's up",
  accent = "gold",
  className,
}: {
  targetIso: string;
  doneLabel?: string;
  accent?: Accent;
  className?: string;
}) {
  const [left, setLeft] = useState(() => new Date(targetIso).getTime() - Date.now());
  useEffect(() => {
    const id = setInterval(() => setLeft(new Date(targetIso).getTime() - Date.now()), 1000);
    return () => clearInterval(id);
  }, [targetIso]);

  const a = ACCENT[accent];

  if (left <= 0) {
    return <p className={cn("text-center text-sm font-semibold text-emerald-300", className)}>{doneLabel}</p>;
  }

  const segs = [
    { v: Math.floor(left / 86_400_000), l: "Days" },
    { v: Math.floor((left % 86_400_000) / 3_600_000), l: "Hours" },
    { v: Math.floor((left % 3_600_000) / 60_000), l: "Mins" },
    { v: Math.floor((left % 60_000) / 1000), l: "Secs" },
  ];

  return (
    <div className={cn("flex items-start justify-center gap-1.5 sm:gap-2", className)}>
      {segs.map((seg, i) => (
        <Fragment key={seg.l}>
          <div className="flex flex-col items-center">
            <div className={cn("grid min-w-[3.25rem] place-items-center rounded-xl border px-2.5 py-2 sm:min-w-[3.75rem] sm:py-2.5", a.card)}>
              {/* key on value → re-mounts and pops the digit each time it changes */}
              <span key={seg.v} className={cn("text-2xl font-extrabold tabular-nums leading-none sm:text-4xl animate-in fade-in zoom-in-95 duration-300", a.num)}>
                {pad(seg.v)}
              </span>
            </div>
            <span className={cn("mt-1.5 text-[9px] font-semibold uppercase tracking-[0.15em] sm:text-[10px]", a.label)}>{seg.l}</span>
          </div>
          {i < segs.length - 1 && (
            <span className={cn("pt-2 text-xl font-bold sm:pt-3 sm:text-2xl", a.sep)}>:</span>
          )}
        </Fragment>
      ))}
    </div>
  );
}
