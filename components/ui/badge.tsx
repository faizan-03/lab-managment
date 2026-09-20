import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * Badge
 *
 * Status, at a glance. Each variant draws from the semantic tokens rather than
 * a hand-picked colour, so "complete" reads as complete in every place it
 * appears — and changing what success looks like is one edit, not forty.
 */
const badgeVariants = cva(
  [
    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5",
    "text-[11px] font-medium leading-5 tracking-wide",
    "transition-colors",
  ].join(" "),
  {
    variants: {
      variant: {
        default:
          "border-[hsl(var(--accent-role)/0.35)] bg-[hsl(var(--accent-role)/0.14)] text-[hsl(var(--accent-role))]",
        secondary:
          "border-[--color-border] bg-[hsl(var(--surface-3))] text-[--color-muted-foreground]",
        destructive:
          "border-[hsl(var(--danger-border))] bg-[hsl(var(--danger-surface))] text-[hsl(var(--destructive))]",
        outline: "border-[--color-border] bg-transparent text-[--color-foreground]",
        success:
          "border-[hsl(var(--success-border))] bg-[hsl(var(--success-surface))] text-[hsl(var(--success))]",
        warning:
          "border-[hsl(var(--warning-border))] bg-[hsl(var(--warning-surface))] text-[hsl(var(--warning))]",
        info:
          "border-[hsl(var(--info-border))] bg-[hsl(var(--info-surface))] text-[hsl(var(--info))]",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
