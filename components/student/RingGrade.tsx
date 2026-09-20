import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCountUp } from "@/hooks/useCountUp";
import type { GradeData } from "@/hooks/useStudentData";

/**
 * Three rings, one per component of the grade. The colours are the portal
 * accent and the semantic tokens rather than hand-picked hues, so the ring, its
 * legend row and its bar always agree — and so the whole chart re-tints with
 * the role accent instead of staying indigo in an emerald portal.
 */
const RINGS = [
    {
        r: 52,
        sw: 7,
        label: "Overall",
        colorFill: "hsl(var(--accent-role))",
    },
    {
        r: 40,
        sw: 6.5,
        label: "Tasks",
        colorFill: "hsl(var(--info))",
    },
    {
        r: 28,
        sw: 6,
        label: "Attendance",
        colorFill: "hsl(var(--warning))",
    },
] as const;

const RING_TRACK = "hsl(var(--surface-3))";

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
            ? "hsl(var(--success))"
            : g.letter === "B"
                ? "hsl(var(--info))"
                : g.letter === "C" || g.letter === "D"
                    ? "hsl(var(--warning))"
                    : "hsl(var(--destructive))";

    return (
        <Card>
            <CardHeader className="pb-1 pt-5">
                <CardTitle className="text-sm font-medium uppercase tracking-wide text-[--color-muted-foreground]">
                    Lab Grade
                </CardTitle>
            </CardHeader>
            <CardContent className="pb-6">
                <div className="flex flex-col items-center gap-7 sm:flex-row">
                    {/* SVG rings */}
                    <div className="relative shrink-0">
                        <svg width="140" height="140" viewBox="0 0 120 120" aria-hidden="true">
                            {RINGS.map(({ r, sw, colorFill }, i) => {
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
                                            style={{ stroke: RING_TRACK }}
                                            strokeWidth={sw}
                                        />
                                        <circle
                                            cx="60"
                                            cy="60"
                                            r={r}
                                            fill="none"
                                            strokeWidth={sw}
                                            strokeLinecap="round"
                                            strokeDasharray={circ}
                                            strokeDashoffset={offset}
                                            transform="rotate(-90 60 60)"
                                            style={{
                                                stroke: colorFill,
                                                transition:
                                                    "stroke-dashoffset 1.2s var(--ease-out)",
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
                                        fontSize="22"
                                        fontWeight="700"
                                        style={{ fill: letterColor }}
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
                                        style={{ fill: "hsl(var(--foreground))" }}
                                    >
                                        {overallCount.toFixed(Math.abs(overallCount - Math.round(overallCount)) < 0.05 ? 0 : 1)}%
                                    </tspan>
                                )}
                            </text>
                        </svg>
                    </div>

                    {/* Legend */}
                    <div className="w-full flex-1 space-y-3.5">
                        {RINGS.map(({ label, colorFill }, i) => (
                            <div key={i} className="space-y-1.5">
                                <div className="flex items-center justify-between text-xs">
                                    <span className="flex items-center gap-2 text-[--color-muted-foreground]">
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
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[hsl(var(--surface-3))]">
                                    <div
                                        className="h-full rounded-full"
                                        style={{
                                            background: colorFill,
                                            width: `${mounted ? Math.min(pcts[i]!, 100) : 0}%`,
                                            transition: "width 1.2s var(--ease-out)",
                                        }}
                                    />
                                </div>
                            </div>
                        ))}
                        <p className="t-caption pt-1">
                            {g.scoredTasks}/{g.totalTasks} tasks scored · {g.totalSessions}{" "}
                            sessions
                        </p>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
