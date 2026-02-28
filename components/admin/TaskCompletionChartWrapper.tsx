"use client";

import { useEffect, useState } from "react";
import { TaskCompletionChart } from "./TaskCompletionChart";
import { ChartLoadingSkeleton } from "@/components/shared/ChartWrapper";

type TaskCompletionData = {
    date: string;
    completed: number;
    pending: number;
    incomplete: number;
};

type ApiResponse = {
    days: number;
    data: TaskCompletionData[];
    totals: { completed: number; pending: number; incomplete: number };
};

const RANGE_OPTIONS = [
    { label: "7D", value: 7 },
    { label: "30D", value: 30 },
    { label: "90D", value: 90 },
] as const;

export function TaskCompletionChartWrapper() {
    const [range, setRange] = useState<7 | 30 | 90>(30);
    const [result, setResult] = useState<ApiResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError(null);

        fetch(`/api/admin/charts/task-completion?days=${range}`)
            .then((res) => {
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                return res.json() as Promise<ApiResponse>;
            })
            .then((data) => { if (!cancelled) setResult(data); })
            .catch((err) => { if (!cancelled) setError(err.message ?? "Failed to load"); })
            .finally(() => { if (!cancelled) setLoading(false); });

        return () => { cancelled = true; };
    }, [range]);

    if (loading && !result) return <ChartLoadingSkeleton text="Loading chart…" />;
    if (error && !result) return <ChartLoadingSkeleton text={error} />;

    return (
        <TaskCompletionChart
            data={result?.data ?? []}
            totals={result?.totals}
            rangeLabel={`Last ${range} Days`}
            range={range}
            onRangeChange={setRange}
            rangeOptions={RANGE_OPTIONS}
            loading={loading}
        />
    );
}

