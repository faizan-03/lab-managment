import { CardSkeleton, StatSkeleton, Skeleton } from "@/components/ui/skeleton";

export default function StudentLoading() {
  return (
    <div className="max-w-3xl space-y-6 animate-in fade-in duration-300">
      <div className="space-y-2">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-4 w-60" />
      </div>
      <StatSkeleton count={3} />
      <CardSkeleton rows={5} />
    </div>
  );
}
