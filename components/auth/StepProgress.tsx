import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * StepProgress
 *
 * Three screens in a row with no sense of where you are in them is the fastest
 * way to make a first-run flow feel like an error. A bar per step plus a plain
 * "Step 2 of 3" answers "how much of this is left?" before anything is read.
 *
 * Purely presentational: it is told which step it is on, it does not work it
 * out and it does not navigate.
 */
export function StepProgress({
  steps,
  current,
  showLabels = false,
  label = "Setup progress",
  className,
}: {
  steps: readonly string[];
  /** 1-based. */
  current: number;
  showLabels?: boolean;
  /** Accessible name for the progress region. */
  label?: string;
  className?: string;
}) {
  return (
    <nav aria-label={label} className={cn("w-full", className)}>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-[--color-muted-foreground]">
        Step {current} of {steps.length}
        {!showLabels && steps[current - 1] ? (
          <span className="text-[--color-foreground]"> · {steps[current - 1]}</span>
        ) : null}
      </p>

      <ol className="mt-2 flex items-start gap-2">
        {steps.map((label, i) => {
          const position = i + 1;
          const state =
            position < current ? "done" : position === current ? "current" : "upcoming";

          return (
            <li
              key={label}
              className="flex min-w-0 flex-1 flex-col gap-1.5"
              aria-current={state === "current" ? "step" : undefined}
            >
              <span
                aria-hidden
                className={cn(
                  "block h-1 rounded-full transition-colors duration-200",
                  state === "upcoming" && "bg-[hsl(var(--surface-3))]",
                  state === "current" && "bg-[hsl(var(--accent-role))]",
                  state === "done" && "bg-[hsl(var(--accent-role)/0.4)]",
                )}
              />
              {showLabels && (
                <span
                  className={cn(
                    "truncate text-[11px] leading-none",
                    state === "current"
                      ? "font-medium text-[--color-foreground]"
                      : "text-[--color-muted-foreground]",
                  )}
                >
                  {label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/**
 * The first-run sequence, in the order the app actually walks a new account
 * through it: temporary password → profile details → email verification.
 * Kept here so the three pages cannot drift out of step with one another.
 */
export const SETUP_STEPS = ["Password", "Profile", "Verify"] as const;

export function SetupProgress({
  current,
  className,
}: {
  current: 1 | 2 | 3;
  className?: string;
}) {
  return (
    <StepProgress steps={SETUP_STEPS} current={current} showLabels className={className} />
  );
}
