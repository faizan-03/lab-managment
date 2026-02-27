"use client";

import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TrendingUp } from "lucide-react";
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
                monthKey, // Keep original key for React key
                month: new Date(monthKey + "-01").toLocaleDateString("en-GB", {
                    month: "short",
                    year: "numeric",
                }),
                ...data,
                percentage: Math.round((data.completed / data.total) * 100),
            }));
    }, [tasks]);

    const maxTotal = Math.max(...progressData.map((d) => d.total), 1);

    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2">
                    <TrendingUp size={14} className="text-[hsl(152,60%,60%)]" />
                    Task Completion Progress
                </CardTitle>
            </CardHeader>
            <CardContent>
                <div className="space-y-3">
                    {progressData.map((data) => (
                        <div key={data.monthKey} className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                                <span className="text-[--color-muted-foreground] font-medium">
                                    {data.month}
                                </span>
                                <span className="text-[--color-foreground] font-semibold">
                                    {data.completed}/{data.total}
                                </span>
                            </div>

                            <div className="relative h-8 w-full rounded-lg bg-[hsl(220_16%_16%)] overflow-hidden">
                                <div
                                    className="absolute inset-y-0 left-0 bg-gradient-to-r from-[hsl(152_60%_50%)] to-[hsl(152_60%_40%)] transition-all duration-700 ease-out"
                                    style={{
                                        width: `${(data.completed / maxTotal) * 100}%`,
                                    }}
                                />
                                <div className="absolute inset-0 flex items-center justify-center">
                                    <span className="text-[10px] font-bold text-white mix-blend-difference">
                                        {data.percentage}%
                                    </span>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </CardContent>
        </Card>
    );
}
