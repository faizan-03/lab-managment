"use client";

import { GradeDistributionChart } from "./GradeDistributionChart";
import { ChartWrapper } from "@/components/shared/ChartWrapper";

type GradeDistribution = {
    grade: "A" | "B" | "C" | "D" | "F";
    count: number;
    percentage: number;
};

// The grade distribution API wraps its payload under a `data` key
const selectData = (raw: unknown) =>
    (raw as { data: GradeDistribution[] }).data;

export function GradeDistributionChartWrapper() {
    return (
        <ChartWrapper<GradeDistribution[]>
            endpoint="/api/admin/charts/grade-distribution"
            dataSelector={selectData}
        >
            {(data) => <GradeDistributionChart data={data} />}
        </ChartWrapper>
    );
}
