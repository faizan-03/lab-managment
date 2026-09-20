import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * EmptyState
 *
 * An empty screen is a question — "is this broken, or is there just nothing
 * here?" — and most of ours answered it with a bare "No sections found."
 *
 * So `action` is not decorative. If a state is empty and the user can do
 * something about it, the thing to do belongs here; if they cannot, `hint`
 * should say who can. Either way they leave knowing what happens next.
 */
export function EmptyState({
  icon,
  title,
  hint,
  action,
  tone = "neutral",
  className,
}: {
  icon?: React.ReactNode;
  title: React.ReactNode;
  hint?: React.ReactNode;
  action?: React.ReactNode;
  /** `blocked` when the user cannot resolve it themselves — reads as a state, not a failure. */
  tone?: "neutral" | "blocked";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-12 text-center",
        tone === "blocked"
          ? "border-[hsl(var(--warning-border))] bg-[hsl(var(--warning-surface)/0.35)]"
          : "border-[--color-border] bg-[hsl(var(--surface-1)/0.5)]",
        className,
      )}
    >
      {icon && (
        <div
          className={cn(
            "mb-3 flex h-11 w-11 items-center justify-center rounded-full",
            tone === "blocked"
              ? "bg-[hsl(var(--warning-surface))] text-[hsl(var(--warning))]"
              : "bg-[hsl(var(--surface-3))] text-[--color-muted-foreground]",
          )}
        >
          {icon}
        </div>
      )}
      <p className="t-h2 text-[--color-foreground]">{title}</p>
      {hint && <p className="t-body mt-1.5 max-w-sm text-[--color-muted-foreground]">{hint}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
