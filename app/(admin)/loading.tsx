import { TableSkeleton } from "@/components/ui/skeleton";
import { StatSkeleton } from "@/components/ui/skeleton";

export default function AdminLoading() {
  return (
    <div className="space-y-6 max-w-5xl animate-in fade-in duration-300">
      {/* Page title placeholder */}
      <div className="h-8 w-48 rounded-lg bg-[hsl(220_16%_18%)] animate-pulse" />
      <StatSkeleton count={4} />
      <TableSkeleton cols={4} rows={5} />
    </div>
  );
}
