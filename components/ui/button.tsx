import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  [
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium",
    "transition-all duration-150 active:scale-[0.97]",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[--color-ring] focus-visible:ring-offset-2 focus-visible:ring-offset-[--color-background]",
    "disabled:pointer-events-none disabled:opacity-40 disabled:saturate-0",
    "cursor-pointer select-none",
  ].join(" "),
  {
    variants: {
      variant: {
        /* Vivid indigo — primary CTA */
        default:
          "bg-[--color-primary] text-white shadow-[0_0_16px_hsl(var(--primary)/0.45)] hover:brightness-110 hover:shadow-[0_0_22px_hsl(var(--primary)/0.6)]",

        /* Soft-glassed destructive */
        destructive:
          "bg-[hsl(0_72%_58%/0.15)] text-[hsl(0_72%_70%)] border border-[hsl(0_72%_58%/0.35)] hover:bg-[hsl(0_72%_58%/0.28)] hover:border-[hsl(0_72%_58%/0.55)]",

        /* Dark glass outline */
        outline:
          "border border-[--color-border] bg-transparent text-[--color-foreground] hover:bg-[--color-accent] hover:border-[--color-primary]/50",

        /* Raised muted surface */
        secondary:
          "bg-[--color-secondary] text-[--color-secondary-foreground] hover:bg-[--color-accent]",

        /* Transparent with hover fill */
        ghost:
          "text-[--color-muted-foreground] hover:bg-[--color-accent] hover:text-[--color-foreground]",

        /* Text link */
        link: "text-[--color-primary] underline-offset-4 hover:underline hover:text-[--color-primary]/80",

        /* Glow-success */
        success:
          "bg-[hsl(152_60%_40%/0.18)] text-[hsl(152_60%_65%)] border border-[hsl(152_60%_40%/0.4)] hover:bg-[hsl(152_60%_40%/0.30)] hover:border-[hsl(152_60%_40%/0.6)]",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8  rounded-md px-3 text-xs",
        lg: "h-11 rounded-lg px-8 text-base",
        icon: "h-10 w-10",
        xs: "h-7  rounded-md px-2 text-xs",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...(!asChild && { type: "button" })}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
