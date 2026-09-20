"use client";

import { useMemo } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { CheckCircle2, Circle } from "lucide-react";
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
        <Card>
            <CardContent className="space-y-5 py-5">
                {/* Headline figure — the month rows explain it, they do not repeat it */}
                <div className="flex items-end justify-between gap-4">
                    <div>
                        <p className="text-3xl font-semibold leading-none tabular-nums text-[--color-foreground]">
                            {overallStats.percentage}%
                        </p>
                        <p className="t-caption mt-1.5">
                            {overallStats.completed} of {overallStats.total} tasks complete
                        </p>
                    </div>
                    {overallStats.percentage === 100 && (
                        <Badge variant="success" className="gap-1.5">
                            <CheckCircle2 size={11} />
                            All done
                        </Badge>
                    )}
                </div>

                <Progress
                    value={overallStats.percentage}
                    tone={overallStats.percentage === 100 ? "success" : "accent"}
                    size="lg"
                    showSheen={overallStats.percentage > 0 && overallStats.percentage < 100}
                    label={`${overallStats.completed} of ${overallStats.total} tasks complete`}
                />

                {progressData.length === 0 ? (
                    <div className="py-6 text-center">
                        <Circle
                            size={28}
                            className="mx-auto mb-2 text-[--color-muted-foreground] opacity-30"
                        />
                        <p className="t-caption">No tasks yet</p>
                    </div>
                ) : (
                    <div className="space-y-3 border-t border-[--color-border] pt-4">
                        {progressData.map((data) => {
                            const isComplete = data.percentage === 100;
                            return (
                                <div key={data.monthKey} className="space-y-1.5">
                                    <div className="flex items-center justify-between gap-3 text-xs">
                                        <span className="font-medium text-[--color-foreground]">
                                            {data.month}
                                        </span>
                                        <span className="flex items-center gap-2.5 tabular-nums">
                                            <span className="text-[--color-muted-foreground]">
                                                {data.completed}/{data.total}
                                            </span>
                                            <span
                                                className={
                                                    isComplete
                                                        ? "font-semibold text-[hsl(var(--success))]"
                                                        : "font-semibold text-[--color-foreground]"
                                                }
                                            >
                                                {data.percentage}%
                                            </span>
                                        </span>
                                    </div>

                                    <Progress
                                        value={data.percentage}
                                        tone={isComplete ? "success" : "accent"}
                                        size="sm"
                                        label={`${data.month}: ${data.completed} of ${data.total} complete`}
                                    />
                                </div>
                            );
                        })}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
