"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TrendingUp } from "lucide-react";
import { Bar } from "react-chartjs-2";
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    BarElement,
    Title,
    Tooltip,
    Legend,
    ChartOptions,
} from "chart.js";

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

type TaskCompletionData = {
    date: string;
    completed: number;
    pending: number;
    incomplete: number;
};

type RangeOption = { label: string; value: 7 | 30 | 90 };

type TaskCompletionChartProps = {
    data: TaskCompletionData[];
    totals?: { completed: number; pending: number; incomplete: number };
    /** Label describing the time range shown, e.g. "Last 30 Days" */
    rangeLabel?: string;
    range?: 7 | 30 | 90;
    onRangeChange?: (r: 7 | 30 | 90) => void;
    rangeOptions?: readonly RangeOption[];
    /** Shows a subtle loading overlay while re-fetching */
    loading?: boolean;
};

export function TaskCompletionChart({
    data,
    totals,
    rangeLabel,
    range,
    onRangeChange,
    rangeOptions,
    loading = false,
}: TaskCompletionChartProps) {
    const chartData = {
        labels: data.map((d) => {
            const date = new Date(d.date);
            return isNaN(date.getTime())
                ? d.date
                : date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
        }),
        datasets: [
            {
                label: "Completed",
                data: data.map((d) => d.completed),
                backgroundColor: "rgba(34, 211, 238, 0.9)",   // cyan-400
                hoverBackgroundColor: "rgb(34, 211, 238)",
                borderWidth: 0,
                borderRadius: 6,
                borderSkipped: false as const,
                barPercentage: 0.82,
                categoryPercentage: 0.75,
            },
            {
                label: "Pending",
                data: data.map((d) => d.pending),
                backgroundColor: "rgba(168, 85, 247, 0.9)",   // violet-500
                hoverBackgroundColor: "rgb(168, 85, 247)",
                borderWidth: 0,
                borderRadius: 6,
                borderSkipped: false as const,
                barPercentage: 0.82,
                categoryPercentage: 0.75,
            },
            {
                label: "Incomplete",
                data: data.map((d) => d.incomplete),
                backgroundColor: "rgba(251, 113, 133, 0.9)",  // rose-400
                hoverBackgroundColor: "rgb(251, 113, 133)",
                borderWidth: 0,
                borderRadius: 6,
                borderSkipped: false as const,
                barPercentage: 0.82,
                categoryPercentage: 0.75,
            },
        ],
    };

    const options: ChartOptions<"bar"> = {
        responsive: true,
        maintainAspectRatio: false,
        animation: {
            duration: 400,
            easing: "easeInOutQuart",
        },
        plugins: {
            legend: {
                position: "bottom" as const,
                labels: {
                    color: "rgb(156, 163, 175)",
                    padding: 15,
                    font: { size: 12 },
                    usePointStyle: true,
                    pointStyle: "circle",
                },
            },
            tooltip: {
                backgroundColor: "rgba(17, 24, 39, 0.95)",
                titleColor: "rgb(243, 244, 246)",
                bodyColor: "rgb(209, 213, 219)",
                borderColor: "rgba(75, 85, 99, 0.5)",
                borderWidth: 1,
                padding: 12,
                displayColors: true,
                callbacks: {
                    title: (ctx) => ctx[0]?.label ?? "",
                    label: (context) => {
                        const value = context.parsed.y ?? 0;
                        const dayTotal =
                            (data[context.dataIndex]?.completed ?? 0) +
                            (data[context.dataIndex]?.pending ?? 0) +
                            (data[context.dataIndex]?.incomplete ?? 0);
                        const pct = dayTotal > 0
                            ? Math.round((value / dayTotal) * 100)
                            : 0;
                        return ` ${context.dataset.label}: ${value} (${pct}%)`;
                    },
                    footer: (ctx) => {
                        const d = data[ctx[0]?.dataIndex ?? 0];
                        if (!d) return "";
                        const t = d.completed + d.pending + d.incomplete;
                        return `Total: ${t}`;
                    },
                },
            },
        },
        scales: {
            x: {
                stacked: true,
                grid: { display: false },
                ticks: { color: "rgb(156, 163, 175)", font: { size: 11 }, maxRotation: 45 },
                border: { color: "rgba(75, 85, 99, 0.3)" },
            },
            y: {
                stacked: true,
                beginAtZero: true,
                grid: { color: "rgba(75, 85, 99, 0.2)" },
                ticks: { color: "rgb(156, 163, 175)", font: { size: 11 }, precision: 0 },
                border: { display: false },
            },
        },
    };

    // Use API-provided totals when available, fall back to summing data
    const totalCompleted = totals?.completed ?? data.reduce((s, d) => s + d.completed, 0);
    const totalPending = totals?.pending ?? data.reduce((s, d) => s + d.pending, 0);
    const totalIncomplete = totals?.incomplete ?? data.reduce((s, d) => s + d.incomplete, 0);
    const grandTotal = totalCompleted + totalPending + totalIncomplete;
    const completionRate = grandTotal > 0 ? Math.round((totalCompleted / grandTotal) * 100) : 0;

    const avgCompleted = data.length > 0 ? Math.round(totalCompleted / data.length) : 0;
    const avgPending = data.length > 0 ? Math.round(totalPending / data.length) : 0;
    const avgIncomplete = data.length > 0 ? Math.round(totalIncomplete / data.length) : 0;

    return (
        <Card className="border-[--color-border] bg-gradient-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)] shadow-lg relative overflow-hidden">
            {loading && (
                <div className="absolute inset-0 z-10 bg-[hsl(220_16%_11%/0.5)] backdrop-blur-[1px] flex items-center justify-center rounded-xl pointer-events-none">
                    <span className="animate-spin rounded-full h-4 w-4 border-2 border-[--color-border] border-t-[hsl(var(--primary))]" />
                </div>
            )}
            <CardHeader className="border-b border-[--color-border]/50 bg-gradient-to-r from-transparent to-[hsl(var(--primary)/0.05)]">
                <CardTitle className="text-base flex items-center gap-2 font-semibold flex-wrap">
                    <div className="p-2 rounded-lg bg-[hsl(var(--primary)/0.15)]">
                        <TrendingUp size={16} className="text-[hsl(var(--primary))]" />
                    </div>
                    Task Completion Trend
                    {/* Completion rate badge */}
                    {grandTotal > 0 && (
                        <span
                            className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                                completionRate >= 70
                                    ? "bg-emerald-500/15 text-emerald-400"
                                    : completionRate >= 40
                                        ? "bg-amber-500/15 text-amber-400"
                                        : "bg-red-500/15 text-red-400"
                            }`}
                        >
                            {completionRate}% done
                        </span>
                    )}
                    {/* Range selector */}
                    {rangeOptions && onRangeChange && (
                        <div className="ml-auto flex items-center gap-1 bg-[hsl(220_16%_10%)] border border-[--color-border] rounded-lg p-0.5">
                            {rangeOptions.map((opt) => (
                                <button
                                    key={opt.value}
                                    onClick={() => onRangeChange(opt.value)}
                                    className={`text-xs px-2.5 py-1 rounded-md transition-all ${
                                        range === opt.value
                                            ? "bg-[hsl(var(--primary))] text-white font-semibold shadow"
                                            : "text-[--color-muted-foreground] hover:text-[--color-foreground] hover:bg-[hsl(220_16%_18%)]"
                                    }`}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    )}
                    {!rangeOptions && (
                        <span className="text-xs text-[--color-muted-foreground] font-normal ml-auto">
                            {rangeLabel ?? "Last 30 Days"}
                        </span>
                    )}
                </CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
                {data.length === 0 ? (
                    <p className="text-sm text-[--color-muted-foreground] text-center py-8">
                        No data available
                    </p>
                ) : (
                    <div className="space-y-4">
                        <div className="h-[280px]">
                            <Bar data={chartData} options={options} />
                        </div>

                        {/* Totals row */}
                        <div className="grid grid-cols-4 gap-2 pt-3 border-t border-[--color-border]">
                            <div className="text-center">
                                <p className="text-lg font-bold text-cyan-400">{totalCompleted}</p>
                                <p className="text-[10px] text-[--color-muted-foreground]">Completed</p>
                            </div>
                            <div className="text-center">
                                <p className="text-lg font-bold text-violet-400">{totalPending}</p>
                                <p className="text-[10px] text-[--color-muted-foreground]">Pending</p>
                            </div>
                            <div className="text-center">
                                <p className="text-lg font-bold text-rose-400">{totalIncomplete}</p>
                                <p className="text-[10px] text-[--color-muted-foreground]">Incomplete</p>
                            </div>
                            <div className="text-center border-l border-[--color-border]">
                                <p className="text-lg font-bold text-[--color-foreground]">{grandTotal}</p>
                                <p className="text-[10px] text-[--color-muted-foreground]">Total</p>
                            </div>
                        </div>

                        {/* Daily averages row */}
                        <div className="grid grid-cols-3 gap-3 pt-2">
                            <div className="text-center bg-[hsl(220_16%_12%)] rounded-lg p-2">
                                <p className="text-base font-bold text-cyan-400">{avgCompleted}</p>
                                <p className="text-[10px] text-[--color-muted-foreground]">Avg/Day Completed</p>
                            </div>
                            <div className="text-center bg-[hsl(220_16%_12%)] rounded-lg p-2">
                                <p className="text-base font-bold text-violet-400">{avgPending}</p>
                                <p className="text-[10px] text-[--color-muted-foreground]">Avg/Day Pending</p>
                            </div>
                            <div className="text-center bg-[hsl(220_16%_12%)] rounded-lg p-2">
                                <p className="text-base font-bold text-rose-400">{avgIncomplete}</p>
                                <p className="text-[10px] text-[--color-muted-foreground]">Avg/Day Incomplete</p>
                            </div>
                        </div>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
