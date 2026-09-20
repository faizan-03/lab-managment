"use client";

import { useCallback, useEffect, useState } from "react";
import { ClipboardList, RefreshCw } from "lucide-react";
import { StatCard } from "@/components/ui/stat-card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip } from "@/components/ui/tooltip";

/**
 * The one figure on the dashboard that is a queue rather than a total, so it
 * carries a refresh of its own and turns warning-coloured while anything is
 * waiting — a number that means "somebody is blocked" should not look like a
 * number that means "we have 300 users".
 */
export function PendingRequestsCard() {
    const [count, setCount] = useState<number | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const fetchCount = useCallback(async (isRefresh = false) => {
        if (isRefresh) setRefreshing(true);
        try {
            const res = await fetch("/api/admin/pending-count");
            if (res.ok) {
                const data = await res.json();
                setCount(data.total);
            }
        } catch {
            // silently fail — count stays at last known value
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        fetchCount();
    }, [fetchCount]);

    const highlight = (count ?? 0) > 0;

    return (
        <div className="relative">
            <StatCard
                icon={<ClipboardList size={18} />}
                label="Pending Requests"
                tone={highlight ? "warning" : "neutral"}
                value={
                    loading ? (
                        <Skeleton className="h-7 w-12" />
                    ) : (
                        <span className={highlight ? "text-[hsl(var(--warning))]" : undefined}>
                            {(count ?? 0).toLocaleString()}
                        </span>
                    )
                }
                hint={highlight ? "Waiting on a decision" : "Nothing waiting"}
            />
            <Tooltip label="Refresh" side="bottom" className="absolute right-2 top-2">
                <button
                    type="button"
                    onClick={() => fetchCount(true)}
                    disabled={refreshing || loading}
                    className="rounded-md p-1.5 transition-colors hover:bg-[hsl(var(--surface-3))] disabled:cursor-not-allowed disabled:opacity-50"
                    aria-label="Refresh pending requests count"
                >
                    <RefreshCw
                        size={13}
                        className={`text-[--color-muted-foreground] ${refreshing ? "animate-spin" : ""}`}
                    />
                </button>
            </Tooltip>
        </div>
    );
}
