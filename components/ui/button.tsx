import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * Button
 *
 * The primary variant uses the portal's accent rather than a fixed indigo, so
 * the main action carries the colour of the role you are signed in as.
 *
 * Press feedback is a 1.5% scale — enough to feel physical, small enough not to
 * read as a bounce. Destructive and success draw from the semantic tokens so a
 * dangerous action looks dangerous everywhere.
 */
const buttonVariants = cva(
  [
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg",
    "text-sm font-medium",
    "transition-[background-color,border-color,color,box-shadow,transform] duration-150",
    "active:scale-[0.985]",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--accent-role)/0.5)] focus-visible:ring-offset-2 focus-visible:ring-offset-[--color-background]",
    "disabled:pointer-events-none disabled:opacity-40",
    "cursor-pointer select-none",
  ].join(" "),
  {
    variants: {
      variant: {
        default: [
          "bg-[hsl(var(--accent-role))] text-white",
          "shadow-[0_1px_2px_hsl(220_20%_4%/0.4),0_0_0_1px_hsl(var(--accent-role)/0.5)_inset]",
          "hover:brightness-110",
        ].join(" "),

        destructive: [
          "border border-[hsl(var(--danger-border))] bg-[hsl(var(--danger-surface))]",
          "text-[hsl(var(--destructive))]",
          "hover:bg-[hsl(0_50%_20%)] hover:border-[hsl(0_45%_38%)]",
        ].join(" "),

        outline: [
          "border border-[--color-border] bg-transparent text-[--color-foreground]",
          "hover:bg-[hsl(var(--surface-2))] hover:border-[hsl(var(--accent-role)/0.45)]",
        ].join(" "),

        secondary: [
          "bg-[hsl(var(--surface-2))] text-[--color-secondary-foreground]",
          "border border-[--color-border]",
          "hover:bg-[hsl(var(--surface-3))]",
        ].join(" "),

        ghost:
          "text-[--color-muted-foreground] hover:bg-[hsl(var(--surface-2))] hover:text-[--color-foreground]",

        link: "text-[hsl(var(--accent-role))] underline-offset-4 hover:underline",

        success: [
          "border border-[hsl(var(--success-border))] bg-[hsl(var(--success-surface))]",
          "text-[hsl(var(--success))]",
          "hover:bg-[hsl(152_45%_19%)]",
        ].join(" "),
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-10 rounded-lg px-6 text-sm",
        icon: "h-9 w-9",
        xs: "h-7 rounded-md px-2 text-xs",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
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
