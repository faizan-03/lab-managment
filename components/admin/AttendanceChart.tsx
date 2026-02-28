"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertTriangle, Users } from "lucide-react";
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

function rateColor(pct: number) {
    if (pct >= 85) return "text-emerald-400";
    if (pct >= 70) return "text-amber-400";
    return "text-red-400";
}

function rateBg(pct: number) {
    if (pct >= 85) return "bg-emerald-500/15";
    if (pct >= 70) return "bg-amber-500/15";
    return "bg-red-500/15";
}

export function AttendanceChart({ data }: AttendanceChartProps) {
    // Sort sections by attendance percentage descending for easier comparison
    const sorted = [...data].sort((a, b) => b.percentage - a.percentage);

    // Overall rate across all sections
    const overallTotal = data.reduce((s, d) => s + d.total, 0);
    const overallPresent = data.reduce((s, d) => s + d.present, 0);
    const overallRate = overallTotal > 0 ? Math.round((overallPresent / overallTotal) * 100) : 0;

    const atRiskCount = data.filter((d) => d.total > 0 && d.percentage < 75).length;

    const chartData = {
        labels: sorted.map((d) => d.sectionName),
        datasets: [
            {
                label: "Present",
                data: sorted.map((d) => d.present),
                backgroundColor: "rgba(74, 222, 128, 0.9)",    // green-400
                hoverBackgroundColor: "rgb(74, 222, 128)",
                borderWidth: 0,
                borderRadius: 6,
                borderSkipped: false as const,
                barPercentage: 0.82,
                categoryPercentage: 0.75,
            },
            {
                label: "Late",
                data: sorted.map((d) => d.late),
                backgroundColor: "rgba(250, 204, 21, 0.9)",    // yellow-400
                hoverBackgroundColor: "rgb(250, 204, 21)",
                borderWidth: 0,
                borderRadius: 6,
                borderSkipped: false as const,
                barPercentage: 0.82,
                categoryPercentage: 0.75,
            },
            {
                label: "Absent",
                data: sorted.map((d) => d.absent),
                backgroundColor: "rgba(248, 113, 113, 0.9)",   // red-400
                hoverBackgroundColor: "rgb(248, 113, 113)",
                borderWidth: 0,
                borderRadius: 6,
                borderSkipped: false as const,
                barPercentage: 0.82,
                categoryPercentage: 0.75,
            },
        ],
    };

    const options: ChartOptions<"bar"> = {
        indexAxis: "y" as const,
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
                        const dataIndex = context.dataIndex;
                        const section = sorted[dataIndex];
                        if (!section) return "";
                        const total = section.total;
                        const value = context.parsed.x || 0;
                        const pct = total > 0 ? Math.round((value / total) * 100) : 0;
                        return ` ${context.dataset.label}: ${value} (${pct}%)`;
                    },
                    footer: (ctx) => {
                        const section = sorted[ctx[0]?.dataIndex ?? 0];
                        if (!section) return "";
                        return `Attendance rate: ${section.percentage}% of ${section.total} records`;
                    },
                },
            },
        },
        scales: {
            x: {
                stacked: true,
                beginAtZero: true,
                grid: { color: "rgba(75, 85, 99, 0.2)" },
                ticks: { color: "rgb(156, 163, 175)", font: { size: 11 }, precision: 0 },
                border: { display: false },
            },
            y: {
                stacked: true,
                grid: { display: false },
                ticks: { color: "rgb(156, 163, 175)", font: { size: 11 } },
                border: { color: "rgba(75, 85, 99, 0.3)" },
            },
        },
    };

    return (
        <Card className="border-[--color-border] bg-gradient-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)] shadow-lg">
            <CardHeader className="border-b border-[--color-border]/50 bg-gradient-to-r from-transparent to-[hsl(var(--primary)/0.05)]">
                <CardTitle className="text-base flex items-center gap-2 font-semibold flex-wrap">
                    <div className="p-2 rounded-lg bg-[hsl(var(--primary)/0.15)]">
                        <Users size={16} className="text-[hsl(var(--primary))]" />
                    </div>
                    Attendance Overview
                    {/* Overall rate badge */}
                    {overallTotal > 0 && (
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${rateBg(overallRate)} ${rateColor(overallRate)}`}>
                            {overallRate}% overall
                        </span>
                    )}
                    {/* At-risk warning */}
                    {atRiskCount > 0 && (
                        <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-red-500/15 text-red-400 flex items-center gap-1">
                            <AlertTriangle size={11} />
                            {atRiskCount} section{atRiskCount > 1 ? "s" : ""} at risk
                        </span>
                    )}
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

                        {/* Per-section summary with color-coded rates */}
                        <div className="pt-3 border-t border-[--color-border]">
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                                {sorted.map((section, i) => (
                                    <div
                                        key={`${section.sectionName}-${i}`}
                                        className={`space-y-1 rounded-lg p-2 ${rateBg(section.percentage)}`}
                                    >
                                        <p className="text-xs font-semibold text-[--color-foreground] truncate">
                                            {section.sectionName}
                                        </p>
                                        <p className={`text-xl font-bold ${rateColor(section.percentage)}`}>
                                            {section.percentage}%
                                        </p>
                                        {/* Mini progress bar */}
                                        <div className="h-1 w-full rounded-full bg-[hsl(220_16%_20%)] overflow-hidden">
                                            <div
                                                className={`h-1 rounded-full ${
                                                    section.percentage >= 85
                                                        ? "bg-emerald-400"
                                                        : section.percentage >= 70
                                                            ? "bg-amber-400"
                                                            : "bg-red-400"
                                                }`}
                                                style={{ width: `${section.percentage}%` }}
                                            />
                                        </div>
                                        <p className="text-[10px] text-[--color-muted-foreground]">
                                            {section.total} records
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
