import { cn } from "@/lib/utils";

/** Animated shimmer placeholder for loading states */
export function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-lg bg-[hsl(220_16%_18%)]",
        className,
      )}
      {...props}
    />
  );
}

/** Full-page card skeleton with configurable rows */
export function CardSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="rounded-xl border border-[--color-border] bg-[--color-card] p-6 space-y-4 shadow-[0_4px_24px_-4px_hsl(220_20%_4%/0.7)]">
      <Skeleton className="h-5 w-40" />
      <div className="space-y-3 pt-2">
        {Array.from({ length: rows }).map((_, i) => (
          <Skeleton
            key={i}
            className="h-10 w-full"
            style={{ opacity: 1 - i * 0.12 }}
          />
        ))}
      </div>
    </div>
  );
}

/** Stat-card grid skeleton (dashboard) */
export function StatSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className={`grid gap-4 sm:grid-cols-${count}`}>
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-xl border border-[--color-border] bg-[--color-card] p-6"
        >
          <div className="flex items-center gap-3">
            <Skeleton className="h-8 w-8 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-6 w-16" />
              <Skeleton className="h-3 w-24" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Table skeleton */
export function TableSkeleton({
  cols = 4,
  rows = 5,
}: {
  cols?: number;
  rows?: number;
}) {
  return (
    <div className="rounded-xl border border-[--color-border] bg-[--color-card] overflow-hidden">
      {/* header */}
      <div className="border-b border-[--color-border] px-6 py-4">
        <Skeleton className="h-5 w-40" />
      </div>
      {/* rows */}
      {Array.from({ length: rows }).map((_, r) => (
        <div
          key={r}
          className="flex gap-4 px-6 py-4 border-b border-[--color-border] last:border-0"
        >
          {Array.from({ length: cols }).map((_, c) => (
            <Skeleton
              key={c}
              className="h-4"
              style={{ flex: c === 0 ? 2 : 1, opacity: 1 - r * 0.1 }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
