"use client";

import { useEffect, useState } from "react";
import { GradeDistributionChart } from "./GradeDistributionChart";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

type GradeDistribution = {
    grade: "A" | "B" | "C" | "D" | "F";
    count: number;
    percentage: number;
};

export function GradeDistributionChartWrapper() {
    const [data, setData] = useState<GradeDistribution[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchData = async () => {
            try {
                const res = await fetch("/api/admin/charts/grade-distribution");
                if (res.ok) {
                    const response = await res.json();
                    setData(response.data);
                }
            } catch (error) {
                console.error("Failed to fetch grade distribution data:", error);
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

    return <GradeDistributionChart data={data} />;
}
