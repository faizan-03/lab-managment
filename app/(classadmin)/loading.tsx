import { TableSkeleton } from "@/components/ui/skeleton";

/**
 * The route-level fallback. It mirrors the shape every class admin page now
 * settles into — a header, then a list — so the layout does not jump when the
 * real content arrives.
 */
export default function ClassAdminLoading() {
  return (
    <div className="max-w-4xl space-y-6 animate-in fade-in duration-300">
      <div className="space-y-2">
        <div className="h-7 w-48 animate-pulse rounded-lg bg-[hsl(var(--surface-3))]" />
        <div className="h-4 w-72 animate-pulse rounded-md bg-[hsl(var(--surface-2))]" />
      </div>
      <TableSkeleton cols={4} rows={6} />
    </div>
  );
}
