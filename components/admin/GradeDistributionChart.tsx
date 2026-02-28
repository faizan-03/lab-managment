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

const GRADE_LABELS: Record<string, string> = {
    A: "Excellent",
    B: "Good",
    C: "Average",
    D: "Below Avg",
    F: "Failing",
};

export function GradeDistributionChart({ data }: GradeDistributionChartProps) {
    const total = data.reduce((sum, d) => sum + d.count, 0);
    const percentages = data.map((d) => d.percentage);

    const chartData = {
        labels: data.map((d) => `Grade ${d.grade}`),
        datasets: [
            {
                data: data.map((d) => d.count),
                backgroundColor: data.map((d) => GRADE_COLORS[d.grade]),
                borderColor: data.map((d) =>
                    GRADE_COLORS[d.grade].replace("rgb", "rgba").replace(")", ", 0.8)")
                ),
                borderWidth: 2,
                hoverOffset: 10,
            },
        ],
    };

    const options: ChartOptions<"doughnut"> = {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "68%",
        animation: { duration: 500, easing: "easeInOutQuart" },
        plugins: {
            legend: { display: false },
            tooltip: {
                backgroundColor: "rgba(17, 24, 39, 0.95)",
                titleColor: "rgb(243, 244, 246)",
                bodyColor: "rgb(209, 213, 219)",
                borderColor: "rgba(75, 85, 99, 0.5)",
                borderWidth: 1,
                padding: 12,
                displayColors: true,
                callbacks: {
                    label: (context) => {
                        const label = context.label || "";
                        const value = context.parsed;
                        const pct = percentages[context.dataIndex] ?? 0;
                        return ` ${label}: ${value} students (${pct}%)`;
                    },
                },
            },
        },
    };

    // GPA computation
    const gradePoints: Record<string, number> = { A: 4, B: 3, C: 2, D: 1, F: 0 };
    const totalPoints = data.reduce((sum, d) => sum + gradePoints[d.grade] * d.count, 0);
    const gpa = total > 0 ? (totalPoints / total).toFixed(2) : "0.00";
    const gpaNum = parseFloat(gpa);
    const avgLetter =
        gpaNum >= 3.5 ? "A" : gpaNum >= 2.5 ? "B" : gpaNum >= 1.5 ? "C" : gpaNum >= 0.5 ? "D" : "F";

    // Pass / fail split (A B C D are pass)
    const passCount = data.filter((d) => d.grade !== "F").reduce((s, d) => s + d.count, 0);
    const failCount = data.find((d) => d.grade === "F")?.count ?? 0;
    const passRate = total > 0 ? Math.round((passCount / total) * 100) : 0;

    // Top grade (most students excluding F)
    const topGrade = [...data]
        .filter((d) => d.grade !== "F")
        .sort((a, b) => b.count - a.count)[0];

    return (
        <Card className="border-[--color-border] bg-gradient-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)] shadow-lg">
            <CardHeader className="border-b border-[--color-border]/50 bg-gradient-to-r from-transparent to-[hsl(var(--primary)/0.05)]">
                <CardTitle className="text-base flex items-center gap-2 font-semibold flex-wrap">
                    <div className="p-2 rounded-lg bg-[hsl(var(--primary)/0.15)]">
                        <Award size={16} className="text-[hsl(var(--primary))]" />
                    </div>
                    Grade Distribution
                    {/* Pass rate badge */}
                    {total > 0 && (
                        <span
                            className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                                passRate >= 80
                                    ? "bg-emerald-500/15 text-emerald-400"
                                    : passRate >= 60
                                        ? "bg-amber-500/15 text-amber-400"
                                        : "bg-red-500/15 text-red-400"
                            }`}
                        >
                            {passRate}% pass rate
                        </span>
                    )}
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
                    <div className="space-y-5">
                        {/* Chart with GPA in center */}
                        <div className="relative h-[200px] flex items-center justify-center">
                            <Doughnut data={chartData} options={options} />
                            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                <p className="text-3xl font-bold text-[--color-foreground]">{gpa}</p>
                                <p className="text-xs text-[--color-muted-foreground]">Avg GPA</p>
                                <p className="text-xs font-semibold mt-0.5" style={{ color: GRADE_COLORS[avgLetter as keyof typeof GRADE_COLORS] }}>
                                    Grade {avgLetter}
                                </p>
                            </div>
                        </div>

                        {/* Grade rows with progress bars */}
                        <div className="space-y-1.5">
                            {data.map((item) => (
                                <div key={item.grade} className="group">
                                    <div className="flex items-center justify-between mb-0.5">
                                        <div className="flex items-center gap-2">
                                            <div
                                                className="h-2.5 w-2.5 rounded-full"
                                                style={{ backgroundColor: GRADE_COLORS[item.grade] }}
                                            />
                                            <span className="text-sm font-medium">
                                                Grade {item.grade}
                                            </span>
                                            <span className="text-xs text-[--color-muted-foreground]">
                                                {GRADE_LABELS[item.grade]}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2 text-xs">
                                            <span className="text-[--color-muted-foreground]">
                                                {item.count} students
                                            </span>
                                            <span className="font-semibold w-10 text-right">
                                                {item.percentage}%
                                            </span>
                                        </div>
                                    </div>
                                    <div className="h-1.5 w-full rounded-full bg-[hsl(220_16%_18%)] overflow-hidden">
                                        <div
                                            className="h-1.5 rounded-full transition-all duration-500"
                                            style={{
                                                width: `${item.percentage}%`,
                                                backgroundColor: GRADE_COLORS[item.grade],
                                            }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Summary footer */}
                        <div className="pt-3 border-t border-[--color-border] grid grid-cols-3 gap-2 text-center">
                            <div className="bg-[hsl(220_16%_12%)] rounded-lg p-2">
                                <p className="text-sm font-bold text-emerald-400">{passCount}</p>
                                <p className="text-[10px] text-[--color-muted-foreground]">Passed</p>
                            </div>
                            <div className="bg-[hsl(220_16%_12%)] rounded-lg p-2">
                                <p className="text-sm font-bold text-red-400">{failCount}</p>
                                <p className="text-[10px] text-[--color-muted-foreground]">Failed</p>
                            </div>
                            <div className="bg-[hsl(220_16%_12%)] rounded-lg p-2">
                                <p
                                    className="text-sm font-bold"
                                    style={{ color: topGrade ? GRADE_COLORS[topGrade.grade] : "inherit" }}
                                >
                                    {topGrade ? `Grade ${topGrade.grade}` : "—"}
                                </p>
                                <p className="text-[10px] text-[--color-muted-foreground]">Top Grade</p>
                            </div>
                        </div>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
