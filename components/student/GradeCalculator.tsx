"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TrendingUp } from "lucide-react";
import type { GradeData } from "@/hooks/useStudentData";

type GradeCalculatorProps = {
    grade: GradeData;
};

const GRADE_THRESHOLDS = [
    { letter: "A", min: 90, color: "hsl(152,60%,60%)" },
    { letter: "B", min: 80, color: "hsl(200,80%,65%)" },
    { letter: "C", min: 70, color: "hsl(38,92%,68%)" },
    { letter: "D", min: 60, color: "hsl(25,85%,65%)" },
    { letter: "F", min: 0, color: "hsl(0,72%,70%)" },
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
        <Card className="border-[hsl(221,83%,40%/0.3)] bg-[hsl(221,30%,13%)]">
            <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center gap-2">
                    <TrendingUp size={14} className="text-[hsl(221,83%,70%)]" />
                    Grade Targets
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
                {achievableGrades.map((calc) => (
                    <div
                        key={calc.letter}
                        className="flex items-center justify-between p-3 rounded-lg bg-[hsl(220_16%_11%)] border border-[hsl(220_16%_22%)]"
                    >
                        <div className="flex items-center gap-3">
                            <div
                                className="text-xl font-bold"
                                style={{ color: calc.color }}
                            >
                                {calc.letter}
                            </div>
                            <div className="text-xs">
                                <p className="text-[--color-foreground] font-medium">
                                    Avg {calc.neededPerTask.toFixed(1)}/5 per task
                                </p>
                                <p className="text-[--color-muted-foreground]">
                                    on {unscoredTasks} remaining
                                </p>
                            </div>
                        </div>
                        <div
                            className="text-xs font-semibold px-2 py-1 rounded"
                            style={{
                                backgroundColor: `${calc.color}20`,
                                color: calc.color,
                            }}
                        >
                            {calc.min}%+
                        </div>
                    </div>
                ))}

                <p className="text-[10px] text-[--color-muted-foreground] text-center pt-2">
                    Based on current attendance: {grade.attendancePct}%
                </p>
            </CardContent>
        </Card>
    );
}
