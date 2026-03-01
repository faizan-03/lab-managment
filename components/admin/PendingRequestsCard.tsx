"use client";

import { useCallback, useEffect, useState } from "react";
import { ClipboardList, RefreshCw } from "lucide-react";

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
        <div
            className={`
                relative overflow-hidden rounded-xl border border-[--color-border]
                bg-gradient-to-br from-amber-500/10 to-amber-600/5
                p-6 transition-all duration-300 hover:shadow-lg hover:shadow-black/20
                hover:border-[hsl(var(--primary)/0.5)] group
            `}
        >
            {/* Background decoration */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-white/5 to-transparent rounded-full blur-2xl -translate-y-1/2 translate-x-1/2 group-hover:scale-150 transition-transform duration-500" />

            <div className="relative">
                <div className="flex items-start justify-between mb-4">
                    <div className="p-3 rounded-lg bg-gradient-to-br from-white/10 to-white/5 backdrop-blur-sm border border-white/10 text-amber-500 group-hover:scale-110 transition-transform duration-300">
                        <ClipboardList size={22} />
                    </div>
                    <button
                        onClick={() => fetchCount(true)}
                        disabled={refreshing || loading}
                        className="p-1.5 rounded-md hover:bg-[hsl(220_16%_18%)] transition-colors disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                        aria-label="Refresh pending requests count"
                    >
                        <RefreshCw
                            size={13}
                            className={`text-[--color-muted-foreground] ${refreshing ? "animate-spin" : ""}`}
                        />
                    </button>
                </div>

                <div className="space-y-1">
                    {loading ? (
                        <div className="h-9 w-16 rounded-lg bg-[hsl(220_16%_18%)] animate-pulse" />
                    ) : (
                        <p
                            className={`text-3xl font-bold tracking-tight ${highlight ? "text-amber-400" : "text-[--color-foreground]"}`}
                        >
                            {(count ?? 0).toLocaleString()}
                        </p>
                    )}
                    <p className="text-sm text-[--color-muted-foreground] font-medium">
                        Pending Requests
                    </p>
                </div>
            </div>

            {/* Highlight pulse when there are pending items */}
            {highlight && !loading && (
                <div className="absolute inset-0 bg-amber-500/5 animate-pulse pointer-events-none" />
            )}
        </div>
    );
}
