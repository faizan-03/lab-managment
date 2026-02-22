import { TableSkeleton } from "@/components/ui/skeleton";

export default function ClassAdminLoading() {
  return (
    <div className="space-y-6 max-w-4xl animate-in fade-in duration-300">
      <div className="h-8 w-48 rounded-lg bg-[hsl(220_16%_18%)] animate-pulse" />
      <TableSkeleton cols={4} rows={6} />
    </div>
  );
}
