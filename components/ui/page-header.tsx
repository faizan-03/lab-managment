import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * PageHeader
 *
 * Every page currently rolls its own title block, so headings sit at different
 * sizes and the actions land in different places. One component means a user
 * moving between screens does not have to re-find the same things.
 *
 * `actions` sits on the right at desktop width and wraps underneath on mobile,
 * where a title and three buttons on one line become unreadable.
 */
export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <header data-tour="page-header" className={cn("flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between", className)}>
      <div className="min-w-0">
        <h1 className="t-h1 text-[--color-foreground]">{title}</h1>
        {description && (
          <p className="t-body mt-1 max-w-2xl text-[--color-muted-foreground]">{description}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/**
 * A labelled band within a page. Used where a screen has genuinely distinct
 * regions — it gives them a boundary without another nested card.
 */
export function SectionHeading({
  children,
  count,
  action,
  className,
}: {
  children: React.ReactNode;
  count?: number;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-3", className)}>
      <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[--color-muted-foreground]">
        {children}
        {count !== undefined && (
          <span className="rounded-full bg-[hsl(var(--surface-3))] px-1.5 py-0.5 text-[10px] tabular-nums">
            {count}
          </span>
        )}
      </h2>
      {action}
    </div>
  );
}
