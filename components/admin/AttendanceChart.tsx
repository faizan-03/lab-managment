"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users } from "lucide-react";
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

type AttendanceData = {
    sectionName: string;
    present: number;
    late: number;
    absent: number;
    total: number;
    percentage: number;
};

type AttendanceChartProps = {
    data: AttendanceData[];
};

export function AttendanceChart({ data }: AttendanceChartProps) {
    const chartData = {
        labels: data.map((d) => d.sectionName),
        datasets: [
            {
                label: "Present",
                data: data.map((d) => d.present),
                backgroundColor: "rgba(52, 211, 153, 0.8)",
                borderColor: "rgb(52, 211, 153)",
                borderWidth: 1,
            },
            {
                label: "Late",
                data: data.map((d) => d.late),
                backgroundColor: "rgba(251, 191, 36, 0.8)",
                borderColor: "rgb(251, 191, 36)",
                borderWidth: 1,
            },
            {
                label: "Absent",
                data: data.map((d) => d.absent),
                backgroundColor: "rgba(239, 68, 68, 0.8)",
                borderColor: "rgb(239, 68, 68)",
                borderWidth: 1,
            },
        ],
    };

    const options: ChartOptions<"bar"> = {
        indexAxis: "y" as const,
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
                        const dataIndex = context.dataIndex;
                        if (dataIndex === null || dataIndex === undefined) return "";
                        const total = data[dataIndex]?.total || 0;
                        const value = context.parsed.x || 0;
                        const percentage = total > 0 ? Math.round((value / total) * 100) : 0;
                        return `${context.dataset.label}: ${value} (${percentage}%)`;
                    },
                },
            },
        },
        scales: {
            x: {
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
            y: {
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
        },
    };

    return (
        <Card className="border-[--color-border] bg-gradient-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)] shadow-lg">
            <CardHeader className="border-b border-[--color-border]/50 bg-gradient-to-r from-transparent to-[hsl(var(--primary)/0.05)]">
                <CardTitle className="text-base flex items-center gap-2 font-semibold">
                    <div className="p-2 rounded-lg bg-[hsl(var(--primary)/0.15)]">
                        <Users size={16} className="text-[hsl(var(--primary))]" />
                    </div>
                    Attendance Overview
                    <span className="text-xs text-[--color-muted-foreground] font-normal ml-auto">
                        By Section
                    </span>
                </CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
                {data.length === 0 ? (
                    <p className="text-sm text-[--color-muted-foreground] text-center py-8">
                        No attendance data available
                    </p>
                ) : (
                    <div className="space-y-4">
                        <div className="h-[280px]">
                            <Bar data={chartData} options={options} />
                        </div>

                        {/* Summary */}
                        <div className="pt-3 border-t border-[--color-border]">
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                                {data.map((section, i) => (
                                    <div key={`${section.sectionName}-${i}`} className="space-y-1">
                                        <p className="text-xs font-medium text-[--color-foreground]">
                                            {section.sectionName}
                                        </p>
                                        <p className="text-lg font-bold text-[rgb(52,211,153)]">
                                            {section.percentage}%
                                        </p>
                                        <p className="text-[10px] text-[--color-muted-foreground]">
                                            {section.total} total
                                        </p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
