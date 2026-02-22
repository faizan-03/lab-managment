import * as React from "react";
import { cn } from "@/lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          // Layout
          "flex h-10 w-full rounded-lg px-3 py-2 text-sm",
          // Surface — slightly raised dark glass
          "border border-[--color-input] bg-[hsl(220_18%_14%)] text-[--color-foreground]",
          // Inner shadow for depth
          "shadow-[inset_0_1px_3px_hsl(220_20%_4%/0.5)]",
          // Placeholder
          "placeholder:text-[--color-muted-foreground]",
          // Focus
          "transition-[border-color,box-shadow] duration-150",
          "focus-visible:outline-none focus-visible:border-[--color-primary]/70",
          "focus-visible:ring-2 focus-visible:ring-[--color-ring]/40 focus-visible:ring-offset-0",
          // File inputs
          "file:border-0 file:bg-transparent file:text-sm file:font-medium",
          // Disabled
          "disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";

export { Input };
