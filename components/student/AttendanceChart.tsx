"use client";

import { useMemo } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatusDot } from "@/components/ui/status-dot";
import type { AttendanceRecord } from "@/hooks/useStudentData";

type AttendanceChartProps = {
    records: AttendanceRecord[];
};

export function AttendanceChart({ records }: AttendanceChartProps) {
    const chartData = useMemo(() => {
        // Group by month
        const byMonth = records.reduce(
            (acc, record) => {
                const date = new Date(record.lab_session.session_date);
                const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

                if (!acc[monthKey]) {
                    acc[monthKey] = { present: 0, absent: 0, late: 0, total: 0 };
                }

                acc[monthKey].total++;
                if (record.status === "PRESENT") acc[monthKey].present++;
                else if (record.status === "ABSENT") acc[monthKey].absent++;
                else if (record.status === "LATE") acc[monthKey].late++;

                return acc;
            },
            {} as Record<string, { present: number; absent: number; late: number; total: number }>
        );

        return Object.entries(byMonth)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([month, data]) => ({
                month: new Date(month + "-01").toLocaleDateString("en-GB", {
                    month: "short",
                    year: "numeric",
                }),
                ...data,
                percentage: Math.round(((data.present + data.late) / data.total) * 100),
            }));
    }, [records]);

    const maxTotal = Math.max(...chartData.map((d) => d.total), 1);

    return (
        <Card>
            <CardContent className="py-5">
                <div className="space-y-5">
                    {chartData.map((data) => (
                        <div key={data.month} className="space-y-2">
                            <div className="flex items-center justify-between gap-3 text-xs">
                                <span className="font-medium text-[--color-foreground]">
                                    {data.month}
                                </span>
                                <div className="flex items-center gap-2.5">
                                    <span className="tabular-nums text-[--color-muted-foreground]">
                                        {data.present + data.late}/{data.total}
                                    </span>
                                    <Badge
                                        variant={data.percentage >= 75 ? "success" : "destructive"}
                                        className="tabular-nums"
                                    >
                                        {data.percentage}%
                                    </Badge>
                                </div>
                            </div>

                            {/* Stacked bar — width is relative to the busiest month */}
                            <div className="flex h-5 w-full overflow-hidden rounded-full bg-[hsl(var(--surface-3))]">
                                {data.present > 0 && (
                                    <div
                                        className="bg-[hsl(var(--success))] transition-[width] duration-500"
                                        style={{ width: `${(data.present / maxTotal) * 100}%` }}
                                        title={`Present: ${data.present}`}
                                    />
                                )}
                                {data.late > 0 && (
                                    <div
                                        className="bg-[hsl(var(--warning))] transition-[width] duration-500"
                                        style={{ width: `${(data.late / maxTotal) * 100}%` }}
                                        title={`Late: ${data.late}`}
                                    />
                                )}
                                {data.absent > 0 && (
                                    <div
                                        className="bg-[hsl(var(--destructive))] transition-[width] duration-500"
                                        style={{ width: `${(data.absent / maxTotal) * 100}%` }}
                                        title={`Absent: ${data.absent}`}
                                    />
                                )}
                            </div>
                        </div>
                    ))}
                </div>

                {/* Legend */}
                <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-[--color-border] pt-4">
                    <span className="t-caption flex items-center gap-1.5">
                        <StatusDot tone="success" />
                        Present
                    </span>
                    <span className="t-caption flex items-center gap-1.5">
                        <StatusDot tone="warning" />
                        Late
                    </span>
                    <span className="t-caption flex items-center gap-1.5">
                        <StatusDot tone="danger" />
                        Absent
                    </span>
                </div>
            </CardContent>
        </Card>
    );
}
