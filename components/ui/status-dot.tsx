import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * StatusDot
 *
 * A small coloured dot beside a label. Cheaper than a badge where the text
 * already says what the state is — a row of badges turns a list into a
 * patchwork, while dots keep the text scannable.
 */
export function StatusDot({
  tone,
  pulse,
  className,
}: {
  tone: "success" | "warning" | "danger" | "info" | "neutral" | "accent";
  /** Only for something genuinely live, such as an in-flight evaluation. */
  pulse?: boolean;
  className?: string;
}) {
  const colour = {
    success: "bg-[hsl(var(--success))]",
    warning: "bg-[hsl(var(--warning))]",
    danger: "bg-[hsl(var(--destructive))]",
    info: "bg-[hsl(var(--info))]",
    neutral: "bg-[--color-muted-foreground]",
    accent: "bg-[hsl(var(--accent-role))]",
  }[tone];

  return (
    <span className={cn("relative inline-flex h-2 w-2 shrink-0", className)}>
      {pulse && (
        <span className={cn("absolute inline-flex h-full w-full animate-ping rounded-full opacity-60", colour)} />
      )}
      <span className={cn("relative inline-flex h-2 w-2 rounded-full", colour)} />
    </span>
  );
}
