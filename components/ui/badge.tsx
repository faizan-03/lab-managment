import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[--color-ring] focus:ring-offset-2",
  {
    variants: {
      variant: {
        /* Indigo — primary */
        default:
          "border-[hsl(var(--primary)/0.4)] bg-[hsl(var(--primary)/0.15)] text-[hsl(var(--primary)/1)] shadow-[0_0_8px_hsl(var(--primary)/0.2)]",

        /* Neutral */
        secondary:
          "border-[--color-border] bg-[--color-secondary] text-[--color-secondary-foreground]",

        /* Danger */
        destructive:
          "border-[hsl(0_72%_58%/0.4)] bg-[hsl(0_72%_58%/0.15)] text-[hsl(0_72%_70%)]",

        /* Outlined only */
        outline:
          "border-[--color-border] text-[--color-foreground] bg-transparent",

        /* Success / green */
        success:
          "border-[hsl(152_60%_40%/0.45)] bg-[hsl(152_60%_40%/0.15)] text-[hsl(152_60%_65%)]",

        /* Warning / amber */
        warning:
          "border-[hsl(38_92%_50%/0.4)] bg-[hsl(38_92%_50%/0.13)] text-[hsl(38_92%_68%)]",

        /* Info / sky */
        info: "border-[hsl(200_80%_50%/0.4)] bg-[hsl(200_80%_50%/0.13)] text-[hsl(200_80%_70%)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends
    React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
