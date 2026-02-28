"use client";

import { useEffect, useState } from "react";
import { AttendanceChart } from "./AttendanceChart";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

type AttendanceData = {
    sectionName: string;
    present: number;
    late: number;
    absent: number;
    total: number;
    percentage: number;
};

export function AttendanceChartWrapper() {
    const [data, setData] = useState<AttendanceData[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchData = async () => {
            try {
                const res = await fetch("/api/admin/charts/attendance");
                if (res.ok) {
                    const chartData = await res.json();
                    setData(chartData);
                }
            } catch (error) {
                console.error("Failed to fetch attendance data:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, []);

    if (loading) {
        return (
            <Card className="border-[--color-border] bg-gradient-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)] shadow-lg">
                <CardHeader className="border-b border-[--color-border]/50">
                    <div className="h-6 w-48 rounded bg-[hsl(220_16%_18%)] animate-pulse" />
                </CardHeader>
                <CardContent className="pt-6">
                    <div className="h-[300px] flex items-center justify-center">
                        <div className="space-y-3 text-center">
                            <div className="h-12 w-12 rounded-full border-4 border-[hsl(var(--primary)/0.3)] border-t-[hsl(var(--primary))] animate-spin mx-auto" />
                            <p className="text-sm text-[--color-muted-foreground]">Loading chart data...</p>
                        </div>
                    </div>
                </CardContent>
            </Card>
        );
    }

    return <AttendanceChart data={data} />;
}
