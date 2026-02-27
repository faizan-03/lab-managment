"use client";

import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
            <CardHeader>
                <CardTitle className="text-base">Attendance Trend</CardTitle>
            </CardHeader>
            <CardContent>
                <div className="space-y-4">
                    {chartData.map((data) => (
                        <div key={data.month} className="space-y-2">
                            <div className="flex items-center justify-between text-xs">
                                <span className="text-[--color-muted-foreground] font-medium">
                                    {data.month}
                                </span>
                                <div className="flex items-center gap-2">
                                    <span className="text-[--color-muted-foreground]">
                                        {data.present + data.late}/{data.total}
                                    </span>
                                    <Badge
                                        variant={data.percentage >= 75 ? "success" : "destructive"}
                                        className="text-[10px] px-1.5 py-0"
                                    >
                                        {data.percentage}%
                                    </Badge>
                                </div>
                            </div>

                            {/* Stacked bar */}
                            <div className="h-6 w-full rounded-full bg-[hsl(220_16%_16%)] overflow-hidden flex">
                                {data.present > 0 && (
                                    <div
                                        className="bg-[hsl(152_60%_50%)] transition-all duration-500"
                                        style={{ width: `${(data.present / maxTotal) * 100}%` }}
                                        title={`Present: ${data.present}`}
                                    />
                                )}
                                {data.late > 0 && (
                                    <div
                                        className="bg-[hsl(38_92%_55%)] transition-all duration-500"
                                        style={{ width: `${(data.late / maxTotal) * 100}%` }}
                                        title={`Late: ${data.late}`}
                                    />
                                )}
                                {data.absent > 0 && (
                                    <div
                                        className="bg-[hsl(0_72%_55%)] transition-all duration-500"
                                        style={{ width: `${(data.absent / maxTotal) * 100}%` }}
                                        title={`Absent: ${data.absent}`}
                                    />
                                )}
                            </div>
                        </div>
                    ))}
                </div>

                {/* Legend */}
                <div className="flex items-center justify-center gap-4 mt-6 pt-4 border-t border-[--color-border]">
                    <div className="flex items-center gap-1.5 text-xs">
                        <div className="h-2 w-2 rounded-full bg-[hsl(152_60%_50%)]" />
                        <span className="text-[--color-muted-foreground]">Present</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs">
                        <div className="h-2 w-2 rounded-full bg-[hsl(38_92%_55%)]" />
                        <span className="text-[--color-muted-foreground]">Late</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs">
                        <div className="h-2 w-2 rounded-full bg-[hsl(0_72%_55%)]" />
                        <span className="text-[--color-muted-foreground]">Absent</span>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
