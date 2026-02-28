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

type TaskCompletionChartProps = {
    data: TaskCompletionData[];
    /** Optional label describing the time range shown, e.g. "Last 30 Days" */
    rangeLabel?: string;
};

export function TaskCompletionChart({ data, rangeLabel }: TaskCompletionChartProps) {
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
                backgroundColor: "rgba(52, 211, 153, 0.8)",
                borderColor: "rgb(52, 211, 153)",
                borderWidth: 1,
            },
            {
                label: "Pending",
                data: data.map((d) => d.pending),
                backgroundColor: "rgba(251, 191, 36, 0.8)",
                borderColor: "rgb(251, 191, 36)",
                borderWidth: 1,
            },
            {
                label: "Incomplete",
                data: data.map((d) => d.incomplete),
                backgroundColor: "rgba(239, 68, 68, 0.8)",
                borderColor: "rgb(239, 68, 68)",
                borderWidth: 1,
            },
        ],
    };

    const options: ChartOptions<"bar"> = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                position: "bottom" as const,
                labels: {
                    color: "rgb(156, 163, 175)",
                    padding: 15,
                    font: {
                        size: 12,
                    },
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
                    label: function (context) {
                        return `${context.dataset.label}: ${context.parsed.y}`;
                    },
                },
            },
        },
        scales: {
            x: {
                stacked: true,
                grid: {
                    display: false,
                },
                ticks: {
                    color: "rgb(156, 163, 175)",
                    font: {
                        size: 11,
                    },
                },
                border: {
                    color: "rgba(75, 85, 99, 0.3)",
                },
            },
            y: {
                stacked: true,
                beginAtZero: true,
                grid: {
                    color: "rgba(75, 85, 99, 0.2)",
                },
                ticks: {
                    color: "rgb(156, 163, 175)",
                    font: {
                        size: 11,
                    },
                    precision: 0,
                },
                border: {
                    display: false,
                },
            },
        },
    };

    const avgCompleted = data.length > 0
        ? Math.round(data.reduce((sum, d) => sum + d.completed, 0) / data.length)
        : 0;
    const avgPending = data.length > 0
        ? Math.round(data.reduce((sum, d) => sum + d.pending, 0) / data.length)
        : 0;
    const avgIncomplete = data.length > 0
        ? Math.round(data.reduce((sum, d) => sum + d.incomplete, 0) / data.length)
        : 0;

    return (
        <Card className="border-[--color-border] bg-gradient-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)] shadow-lg">
            <CardHeader className="border-b border-[--color-border]/50 bg-gradient-to-r from-transparent to-[hsl(var(--primary)/0.05)]">
                <CardTitle className="text-base flex items-center gap-2 font-semibold">
                    <div className="p-2 rounded-lg bg-[hsl(var(--primary)/0.15)]">
                        <TrendingUp size={16} className="text-[hsl(var(--primary))]" />
                    </div>
                    Task Completion Trend
                    <span className="text-xs text-[--color-muted-foreground] font-normal ml-auto">
                        {rangeLabel ?? "Last 30 Days"}
                    </span>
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

                        {/* Summary stats */}
                        <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[--color-border]">
                            <div className="text-center">
                                <p className="text-lg font-bold text-[rgb(52,211,153)]">
                                    {avgCompleted}
                                </p>
                                <p className="text-[10px] text-[--color-muted-foreground]">
                                    Avg Completed
                                </p>
                            </div>
                            <div className="text-center">
                                <p className="text-lg font-bold text-[rgb(251,191,36)]">
                                    {avgPending}
                                </p>
                                <p className="text-[10px] text-[--color-muted-foreground]">
                                    Avg Pending
                                </p>
                            </div>
                            <div className="text-center">
                                <p className="text-lg font-bold text-[rgb(239,68,68)]">
                                    {avgIncomplete}
                                </p>
                                <p className="text-[10px] text-[--color-muted-foreground]">
                                    Avg Incomplete
                                </p>
                            </div>
                        </div>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
