"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Award } from "lucide-react";
import { Doughnut } from "react-chartjs-2";
import {
    Chart as ChartJS,
    ArcElement,
    Tooltip,
    Legend,
    ChartOptions,
} from "chart.js";

ChartJS.register(ArcElement, Tooltip, Legend);

type GradeDistribution = {
    grade: "A" | "B" | "C" | "D" | "F";
    count: number;
    percentage: number;
};

type GradeDistributionChartProps = {
    data: GradeDistribution[];
};

const GRADE_COLORS = {
    A: "rgb(52, 211, 153)",
    B: "rgb(59, 130, 246)",
    C: "rgb(251, 191, 36)",
    D: "rgb(249, 115, 22)",
    F: "rgb(239, 68, 68)",
};

export function GradeDistributionChart({ data }: GradeDistributionChartProps) {
    const total = data.reduce((sum, d) => sum + d.count, 0);
    // Use the pre-computed percentages from the API; avoid recalculating inside the tooltip callback
    const percentages = data.map((d) => d.percentage);

    const chartData = {
        labels: data.map((d) => `Grade ${d.grade}`),
        datasets: [
            {
                data: data.map((d) => d.count),
                backgroundColor: data.map((d) => GRADE_COLORS[d.grade]),
                borderColor: data.map((d) => GRADE_COLORS[d.grade].replace("rgb", "rgba").replace(")", ", 0.8)")),
                borderWidth: 2,
                hoverOffset: 8,
            },
        ],
    };

    const options: ChartOptions<"doughnut"> = {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "65%",
        plugins: {
            legend: {
                display: false,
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
                        const label = context.label || "";
                        const value = context.parsed;
                        const percentage = percentages[context.dataIndex] ?? 0;
                        return `${label}: ${value} students (${percentage}%)`;
                    },
                },
            },
        },
    };

    // Calculate GPA
    const gradePoints = { A: 4, B: 3, C: 2, D: 1, F: 0 };
    const totalPoints = data.reduce(
        (sum, d) => sum + gradePoints[d.grade] * d.count,
        0
    );
    const gpa = total > 0 ? (totalPoints / total).toFixed(2) : "0.00";
    const avgLetter =
        parseFloat(gpa) >= 3.5
            ? "A"
            : parseFloat(gpa) >= 2.5
                ? "B"
                : parseFloat(gpa) >= 1.5
                    ? "C"
                    : parseFloat(gpa) >= 0.5
                        ? "D"
                        : "F";

    return (
        <Card className="border-[--color-border] bg-gradient-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)] shadow-lg">
            <CardHeader className="border-b border-[--color-border]/50 bg-gradient-to-r from-transparent to-[hsl(var(--primary)/0.05)]">
                <CardTitle className="text-base flex items-center gap-2 font-semibold">
                    <div className="p-2 rounded-lg bg-[hsl(var(--primary)/0.15)]">
                        <Award size={16} className="text-[hsl(var(--primary))]" />
                    </div>
                    Grade Distribution
                    <span className="text-xs text-[--color-muted-foreground] font-normal ml-auto">
                        All Students
                    </span>
                </CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
                {total === 0 ? (
                    <p className="text-sm text-[--color-muted-foreground] text-center py-8">
                        No grade data available
                    </p>
                ) : (
                    <div className="space-y-6">
                        {/* Chart with center text */}
                        <div className="relative h-[220px] flex items-center justify-center">
                            <Doughnut data={chartData} options={options} />
                            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                <p className="text-3xl font-bold text-[--color-foreground]">
                                    {total}
                                </p>
                                <p className="text-xs text-[--color-muted-foreground]">
                                    Students
                                </p>
                            </div>
                        </div>

                        {/* Legend with stats */}
                        <div className="space-y-2">
                            {data.map((item) => (
                                <div
                                    key={item.grade}
                                    className="flex items-center justify-between p-2.5 rounded-lg bg-[hsl(220_16%_14%)] hover:bg-[hsl(220_16%_16%)] transition-colors"
                                >
                                    <div className="flex items-center gap-2.5">
                                        <div
                                            className="h-3 w-3 rounded-full"
                                            style={{ backgroundColor: GRADE_COLORS[item.grade] }}
                                        />
                                        <span className="text-sm font-medium">Grade {item.grade}</span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <span className="text-sm text-[--color-muted-foreground]">
                                            {item.count} {item.count === 1 ? "student" : "students"}
                                        </span>
                                        <span className="text-sm font-semibold min-w-[3rem] text-right">
                                            {item.percentage}%
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Summary */}
                        <div className="pt-3 border-t border-[--color-border] text-center">
                            <p className="text-xs text-[--color-muted-foreground]">
                                Average Grade:{" "}
                                <span className="font-semibold text-[--color-foreground]">
                                    {avgLetter} ({gpa} GPA)
                                </span>
                            </p>
                        </div>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
