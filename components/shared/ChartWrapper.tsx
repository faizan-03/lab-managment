"use client";

import { useEffect, useRef, useState } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

// ─── Shared loading skeleton used by all chart wrappers ──────────────────────

export function ChartLoadingSkeleton({ text = "Loading chart data..." }: { text?: string }) {
    return (
        <Card className="border-[--color-border] bg-gradient-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)] shadow-lg">
            <CardHeader className="border-b border-[--color-border]/50">
                <div className="h-6 w-48 rounded bg-[hsl(220_16%_18%)] animate-pulse" />
            </CardHeader>
            <CardContent className="pt-6">
                <div className="h-[300px] flex items-center justify-center">
                    <div className="space-y-3 text-center">
                        <div className="h-12 w-12 rounded-full border-4 border-[hsl(var(--primary)/0.3)] border-t-[hsl(var(--primary))] animate-spin mx-auto" />
                        <p className="text-sm text-[--color-muted-foreground]">{text}</p>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}

// ─── Generic chart wrapper ────────────────────────────────────────────────────

type ChartWrapperProps<T> = {
    /** API endpoint to fetch data from */
    endpoint: string;
    /**
     * Optional selector to extract data from the raw JSON response.
     * Defaults to returning the full response.
     * @example (raw) => raw.data
     */
    dataSelector?: (raw: unknown) => T;
    /** Render the chart using the fetched data */
    children: (data: T) => React.ReactNode;
    /** Text shown inside the loading skeleton */
    loadingText?: string;
};

/**
 * Generic chart wrapper that handles data fetching, loading skeleton, and
 * cancellation on unmount. Suitable for charts that fetch from a static endpoint.
 *
 * @example
 * <ChartWrapper<AttendanceData[]> endpoint="/api/admin/charts/attendance">
 *   {(data) => <AttendanceChart data={data} />}
 * </ChartWrapper>
 */
export function ChartWrapper<T>({
    endpoint,
    dataSelector,
    children,
    loadingText,
}: ChartWrapperProps<T>) {
    const [data, setData] = useState<T | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    // Keep selector in a ref so changing it doesn't trigger a re-fetch
    const selectorRef = useRef(dataSelector);
    selectorRef.current = dataSelector;

    useEffect(() => {
        let cancelled = false;

        const fetchData = async () => {
            setLoading(true);
            setError(null);
            try {
                const res = await fetch(endpoint);
                if (!res.ok) {
                    if (!cancelled) setError(`Failed to load data (${res.status})`);
                    return;
                }
                if (!cancelled) {
                    const raw = await res.json();
                    const value = selectorRef.current ? selectorRef.current(raw) : (raw as T);
                    setData(value);
                }
            } catch (err) {
                if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load data");
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        fetchData();
        return () => {
            cancelled = true;
        };
    }, [endpoint]);

    if (loading) {
        return <ChartLoadingSkeleton text={loadingText} />;
    }

    if (error) {
        return (
            <Card className="border-[--color-border] bg-gradient-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)] shadow-lg">
                <CardContent className="py-8">
                    <p className="text-sm text-[hsl(0_72%_58%)] text-center">{error}</p>
                </CardContent>
            </Card>
        );
    }

    if (data === null) return null;

    return <>{children(data)}</>;
}
