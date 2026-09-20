import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Toolbar
 *
 * The strip above a list: search on the left, filters and actions on the right.
 *
 * It exists because rows were carrying five or six buttons each, which is what
 * makes a screen feel complex — the same action repeated on every row reads as
 * clutter, while one at the top reads as a control.
 */
export function Toolbar({
  children,
  end,
  className,
}: {
  children?: React.ReactNode;
  end?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between", className)}>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{children}</div>
      {end && <div className="flex shrink-0 flex-wrap items-center gap-2">{end}</div>}
    </div>
  );
}

/**
 * A row's actions, revealed on hover at desktop width and always visible on
 * touch — where there is no hover and a hidden control is simply missing.
 */
export function RowActions({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center gap-1",
        "opacity-100 transition-opacity duration-150",
        "sm:opacity-60 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100",
        className,
      )}
    >
      {children}
    </div>
  );
}
