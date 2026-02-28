import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCountUp } from "@/hooks/useCountUp";
import type { GradeData } from "@/hooks/useStudentData";

const RINGS = [
    {
        r: 52,
        sw: 7,
        label: "Overall",
        colorFill: "hsl(221,83%,65%)",
        colorBg: "hsl(220,16%,18%)",
    },
    {
        r: 40,
        sw: 6.5,
        label: "Tasks",
        colorFill: "hsl(152,60%,50%)",
        colorBg: "hsl(220,16%,18%)",
    },
    {
        r: 28,
        sw: 6,
        label: "Attendance",
        colorFill: "hsl(38,92%,55%)",
        colorBg: "hsl(220,16%,18%)",
    },
] as const;

type RingGradeProps = {
    g: GradeData;
    showPercentage: boolean;
    showLetterGrade: boolean;
};

export function RingGrade({ g, showPercentage, showLetterGrade }: RingGradeProps) {
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        const t = setTimeout(() => setMounted(true), 80);
        return () => clearTimeout(t);
    }, []);

    const overallCount = useCountUp(g.overallPct, 1200, mounted);
    const taskCount = useCountUp(g.taskPct, 1100, mounted);
    const attendCount = useCountUp(g.attendancePct, 1000, mounted);

    const pcts = [g.overallPct, g.taskPct, g.attendancePct];
    const counts = [overallCount, taskCount, attendCount];

    const letterColor =
        g.letter === "A"
            ? "hsl(152,60%,60%)"
            : g.letter === "B"
                ? "hsl(200,80%,65%)"
                : g.letter === "C"
                    ? "hsl(38,92%,68%)"
                    : g.letter === "D"
                        ? "hsl(25,85%,65%)"
                        : "hsl(0,72%,70%)";

    return (
        <Card>
            <CardHeader className="pb-1 pt-4">
                <CardTitle className="text-sm text-[--color-muted-foreground] font-medium uppercase tracking-wide">
                    Lab Grade
                </CardTitle>
            </CardHeader>
            <CardContent className="pb-5">
                <div className="flex flex-col sm:flex-row items-center gap-6">
                    {/* SVG rings */}
                    <div className="relative shrink-0">
                        <svg width="140" height="140" viewBox="0 0 120 120">
                            {RINGS.map(({ r, sw, colorFill, colorBg }, i) => {
                                const circ = 2 * Math.PI * r;
                                const offset = mounted
                                    ? circ * (1 - Math.min(pcts[i]!, 100) / 100)
                                    : circ;
                                return (
                                    <g key={i}>
                                        <circle
                                            cx="60"
                                            cy="60"
                                            r={r}
                                            fill="none"
                                            stroke={colorBg}
                                            strokeWidth={sw}
                                        />
                                        <circle
                                            cx="60"
                                            cy="60"
                                            r={r}
                                            fill="none"
                                            stroke={colorFill}
                                            strokeWidth={sw}
                                            strokeLinecap="round"
                                            strokeDasharray={circ}
                                            strokeDashoffset={offset}
                                            transform="rotate(-90 60 60)"
                                            style={{
                                                transition:
                                                    "stroke-dashoffset 1.2s cubic-bezier(0.4,0,0.2,1)",
                                            }}
                                        />
                                    </g>
                                );
                            })}
                            <text x="60" y="60" textAnchor="middle" dominantBaseline="middle">
                                {showLetterGrade && (
                                    <tspan
                                        x="60"
                                        dy={showPercentage ? "-8" : "0"}
                                        fontSize="20"
                                        fontWeight="700"
                                        fill={letterColor}
                                    >
                                        {g.letter}
                                    </tspan>
                                )}
                                {showPercentage && (
                                    <tspan
                                        x="60"
                                        dy={showLetterGrade ? "16" : "0"}
                                        fontSize={showLetterGrade ? "10" : "16"}
                                        fontWeight="600"
                                        fill="hsl(215,20%,75%)"
                                    >
                                        {overallCount.toFixed(Math.abs(overallCount - Math.round(overallCount)) < 0.05 ? 0 : 1)}%
                                    </tspan>
                                )}
                            </text>
                        </svg>
                    </div>

                    {/* Legend */}
                    <div className="flex-1 w-full space-y-3">
                        {RINGS.map(({ label, colorFill }, i) => (
                            <div key={i} className="space-y-1">
                                <div className="flex items-center justify-between text-xs">
                                    <span className="flex items-center gap-1.5 text-[--color-muted-foreground]">
                                        <span
                                            className="inline-block h-2 w-2 rounded-full"
                                            style={{ background: colorFill }}
                                        />
                                        {label}
                                    </span>
                                    <span
                                        className="font-semibold tabular-nums"
                                        style={{ color: colorFill }}
                                    >
                                        {counts[i]!.toFixed(counts[i]! % 1 === 0 ? 0 : 1)}%
                                    </span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-[hsl(220_16%_18%)] overflow-hidden">
                                    <div
                                        className="h-full rounded-full"
                                        style={{
                                            background: colorFill,
                                            width: `${mounted ? Math.min(pcts[i]!, 100) : 0}%`,
                                            transition: "width 1.2s cubic-bezier(0.4,0,0.2,1)",
                                        }}
                                    />
                                </div>
                            </div>
                        ))}
                        <p className="text-[10px] text-[--color-muted-foreground] pt-1">
                            {g.scoredTasks}/{g.totalTasks} tasks scored · {g.totalSessions}{" "}
                            sessions
                        </p>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
