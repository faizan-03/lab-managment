import * as React from "react";
import { cn } from "@/lib/utils";

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

/**
 * Input
 *
 * Recessed rather than raised — a field you type into should read as a well,
 * not a button. The inset shadow does that; the focus ring uses the portal's
 * accent so the active field is unmistakable on a dark surface.
 */
const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      className={cn(
        "flex h-9 w-full rounded-lg px-3 py-2 text-sm",
        "border border-[--color-input] bg-[hsl(var(--background))] text-[--color-foreground]",
        "shadow-[inset_0_1px_2px_hsl(220_20%_4%/0.45)]",
        "placeholder:text-[--color-muted-foreground]/70",
        "transition-[border-color,box-shadow,background-color] duration-150",
        "hover:border-[hsl(var(--accent-role)/0.35)]",
        "focus-visible:outline-none focus-visible:border-[hsl(var(--accent-role)/0.7)]",
        "focus-visible:ring-2 focus-visible:ring-[hsl(var(--accent-role)/0.25)]",
        "file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-[--color-foreground]",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      ref={ref}
      {...props}
    />
  ),
);
Input.displayName = "Input";

export { Input };
