"use client";

import { TaskCompletionChart } from "./TaskCompletionChart";
import { ChartWrapper } from "@/components/shared/ChartWrapper";

type TaskCompletionData = {
    date: string;
    completed: number;
    pending: number;
    incomplete: number;
};

export function TaskCompletionChartWrapper() {
    return (
        <ChartWrapper<TaskCompletionData[]> endpoint="/api/admin/charts/task-completion">
            {(data) => <TaskCompletionChart data={data} />}
        </ChartWrapper>
    );
}

