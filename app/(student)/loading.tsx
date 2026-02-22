import { CardSkeleton } from "@/components/ui/skeleton";
import { StatSkeleton } from "@/components/ui/skeleton";

export default function StudentLoading() {
  return (
    <div className="space-y-6 max-w-3xl animate-in fade-in duration-300">
      <div className="h-8 w-40 rounded-lg bg-[hsl(220_16%_18%)] animate-pulse" />
      <StatSkeleton count={3} />
      <CardSkeleton rows={5} />
    </div>
  );
}
