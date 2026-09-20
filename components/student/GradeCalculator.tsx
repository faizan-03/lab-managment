"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Target } from "lucide-react";
import type { GradeData } from "@/hooks/useStudentData";

type GradeCalculatorProps = {
    grade: GradeData;
};

const GRADE_THRESHOLDS = [
    { letter: "A", min: 90, color: "hsl(var(--success))" },
    { letter: "B", min: 80, color: "hsl(var(--info))" },
    { letter: "C", min: 70, color: "hsl(var(--warning))" },
    { letter: "D", min: 60, color: "hsl(var(--warning))" },
    { letter: "F", min: 0, color: "hsl(var(--destructive))" },
];

export function GradeCalculator({ grade }: GradeCalculatorProps) {
    const unscoredTasks = grade.totalTasks - grade.scoredTasks;

    // Guard against invalid data
    if (grade.scoredTasks > grade.totalTasks) {
        console.warn("GradeCalculator: scoredTasks exceeds totalTasks", {
            scoredTasks: grade.scoredTasks,
            totalTasks: grade.totalTasks,
        });
        return null;
    }

    if (unscoredTasks <= 0 || grade.totalTasks === 0) {
        return null;
    }

    const calculations = GRADE_THRESHOLDS.filter(
        (threshold) => threshold.min > grade.overallPct
    ).map((threshold) => {
        const targetTaskPct = (threshold.min - grade.attendancePct * 0.4) / 0.6;
        const currentTaskTotal = (grade.taskPct / 100) * grade.totalTasks * 5;
        const neededTotal = (targetTaskPct / 100) * grade.totalTasks * 5;
        const neededPerTask = (neededTotal - currentTaskTotal) / unscoredTasks;

        return {
            ...threshold,
            neededPerTask,
            achievable: neededPerTask > 0 && neededPerTask <= 5,
        };
    });

    const achievableGrades = calculations.filter((c) => c.achievable);

    if (achievableGrades.length === 0) {
        return null;
    }

    return (
        <Card>
            <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2">
                    <Target size={15} className="text-[hsl(var(--accent-role))]" />
                    Still within reach
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
                {achievableGrades.map((calc) => (
                    <div
                        key={calc.letter}
                        className="flex items-center justify-between gap-3 rounded-lg border border-[--color-border] bg-[hsl(var(--surface-2))] p-3.5"
                    >
                        <div className="flex items-center gap-3.5">
                            <span
                                className="w-5 text-xl font-bold leading-none"
                                style={{ color: calc.color }}
                            >
                                {calc.letter}
                            </span>
                            <div>
                                <p className="text-sm font-medium text-[--color-foreground]">
                                    Average {calc.neededPerTask.toFixed(1)}/5 per task
                                </p>
                                <p className="t-caption mt-0.5">
                                    across the {unscoredTasks} still to be marked
                                </p>
                            </div>
                        </div>
                        <span
                            className="shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums"
                            style={{
                                backgroundColor: `color-mix(in srgb, ${calc.color} 14%, transparent)`,
                                color: calc.color,
                            }}
                        >
                            {calc.min}%+
                        </span>
                    </div>
                ))}

                <p className="t-caption pt-1 text-center">
                    Assuming your attendance holds at {grade.attendancePct}%.
                </p>
            </CardContent>
        </Card>
    );
}
