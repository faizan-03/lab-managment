"use client";

import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TrendingUp, CheckCircle2, Circle } from "lucide-react";
import type { Task } from "@/hooks/useStudentData";

type ProgressVisualizationProps = {
    tasks: Task[];
};

export function ProgressVisualization({ tasks }: ProgressVisualizationProps) {
    const progressData = useMemo(() => {
        // Group tasks by month
        const byMonth = tasks.reduce(
            (acc, task) => {
                const date = new Date(task.created_at);
                const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

                if (!acc[monthKey]) {
                    acc[monthKey] = { completed: 0, total: 0 };
                }

                acc[monthKey].total++;
                if (task.status === "COMPLETE") {
                    acc[monthKey].completed++;
                }

                return acc;
            },
            {} as Record<string, { completed: number; total: number }>
        );

        return Object.entries(byMonth)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([monthKey, data]) => ({
                monthKey,
                month: new Date(monthKey + "-01").toLocaleDateString("en-GB", {
                    month: "short",
                    year: "numeric",
                }),
                ...data,
                percentage: Math.round((data.completed / data.total) * 100),
            }));
    }, [tasks]);

    const overallStats = useMemo(() => {
        const total = tasks.length;
        const completed = tasks.filter((t) => t.status === "COMPLETE").length;
        const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;
        return { total, completed, percentage };
    }, [tasks]);

    return (
        <Card className="overflow-hidden border-[--color-border] bg-gradient-to-br from-[hsl(220_16%_11%)] to-[hsl(220_16%_14%)]">
            <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                    <CardTitle className="text-sm flex items-center gap-2">
                        <div className="p-1.5 rounded-lg bg-gradient-to-br from-emerald-500/20 to-emerald-600/10 border border-emerald-500/20">
                            <TrendingUp size={14} className="text-emerald-400" />
                        </div>
                        Task Completion Progress
                    </CardTitle>
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gradient-to-r from-emerald-500/15 to-emerald-600/10 border border-emerald-500/20">
                        <CheckCircle2 size={12} className="text-emerald-400" />
                        <span className="text-xs font-bold text-emerald-400">
                            {overallStats.percentage}%
                        </span>
                    </div>
                </div>
                <p className="text-[10px] text-[--color-muted-foreground] mt-1.5">
                    {overallStats.completed} of {overallStats.total} tasks completed
                </p>
            </CardHeader>
            <CardContent className="space-y-3">
                {progressData.length === 0 ? (
                    <div className="py-8 text-center">
                        <Circle size={32} className="mx-auto mb-2 text-[--color-muted-foreground] opacity-30" />
                        <p className="text-xs text-[--color-muted-foreground]">
                            No tasks yet
                        </p>
                    </div>
                ) : (
                    progressData.map((data) => {
                        const isComplete = data.percentage === 100;
                        const isHigh = data.percentage >= 80;
                        const isMedium = data.percentage >= 50;

                        return (
                            <div
                                key={data.monthKey}
                                className="group space-y-2 p-3 rounded-xl bg-[hsl(220_16%_16%)] border border-[--color-border] hover:border-emerald-500/30 hover:bg-[hsl(220_16%_18%)] transition-all duration-300"
                            >
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-semibold text-[--color-foreground]">
                                            {data.month}
                                        </span>
                                        {isComplete && (
                                            <div className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/20">
                                                <CheckCircle2 size={10} className="text-emerald-400" />
                                                <span className="text-[9px] font-bold text-emerald-400">
                                                    Complete
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="text-[10px] text-[--color-muted-foreground] font-medium">
                                            {data.completed}/{data.total}
                                        </span>
                                        <span className={[
                                            "text-xs font-bold tabular-nums",
                                            isComplete ? "text-emerald-400" :
                                                isHigh ? "text-blue-400" :
                                                    isMedium ? "text-amber-400" :
                                                        "text-[--color-muted-foreground]"
                                        ].join(" ")}>
                                            {data.percentage}%
                                        </span>
                                    </div>
                                </div>

                                <div className="relative h-2 w-full rounded-full bg-[hsl(220_16%_12%)] overflow-hidden shadow-inner">
                                    {/* Background glow effect */}
                                    <div
                                        className={[
                                            "absolute inset-0 blur-sm opacity-50 transition-all duration-700",
                                            isComplete ? "bg-emerald-500/40" :
                                                isHigh ? "bg-blue-500/40" :
                                                    isMedium ? "bg-amber-500/40" :
                                                        "bg-slate-500/40"
                                        ].join(" ")}
                                        style={{ width: `${data.percentage}%` }}
                                    />

                                    {/* Progress bar */}
                                    <div
                                        className={[
                                            "absolute inset-y-0 left-0 rounded-full transition-all duration-700 ease-out",
                                            isComplete ? "bg-gradient-to-r from-emerald-500 via-emerald-400 to-emerald-500" :
                                                isHigh ? "bg-gradient-to-r from-blue-500 via-blue-400 to-blue-500" :
                                                    isMedium ? "bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500" :
                                                        "bg-gradient-to-r from-slate-500 via-slate-400 to-slate-500"
                                        ].join(" ")}
                                        style={{ width: `${data.percentage}%` }}
                                    >
                                        {/* Shimmer effect */}
                                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-shimmer" />
                                    </div>
                                </div>
                            </div>
                        );
                    })
                )}
            </CardContent>
        </Card>
    );
}
