/**
 * A styled <select> that respects the app's dark theme.
 * Browser-native dropdowns ignore most CSS on their option list,
 * so we force the bg/text colors via the appearance-none approach
 * combined with a wrapper that draws a custom chevron.
 */
import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = React.SelectHTMLAttributes<HTMLSelectElement> & {
  className?: string;
};

export function Select({ className, children, ...props }: Props) {
  return (
    <div className="relative w-full">
      <select
        {...props}
        className={cn(
          "h-9 w-full appearance-none rounded-lg border border-[--color-input]",
          "bg-[hsl(var(--background))] text-[--color-foreground]",
          "pl-3 pr-8 text-sm transition-[border-color,box-shadow] duration-150",
          "hover:border-[hsl(var(--accent-role)/0.35)]",
          "focus:outline-none focus:border-[hsl(var(--accent-role)/0.7)] focus:ring-2 focus:ring-[hsl(var(--accent-role)/0.25)]",
          "disabled:opacity-50 disabled:cursor-not-allowed",
          className,
        )}
        style={{ colorScheme: "dark" }}
      >
        {children}
      </select>
      <ChevronDown
        size={14}
        className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[--color-muted-foreground]"
      />
    </div>
  );
}
