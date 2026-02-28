"use client";

import { AttendanceChart } from "./AttendanceChart";
import { ChartWrapper } from "@/components/shared/ChartWrapper";

type AttendanceData = {
    sectionName: string;
    present: number;
    late: number;
    absent: number;
    total: number;
    percentage: number;
};

export function AttendanceChartWrapper() {
    return (
        <ChartWrapper<AttendanceData[]> endpoint="/api/admin/charts/attendance">
            {(data) => <AttendanceChart data={data} />}
        </ChartWrapper>
    );
}
