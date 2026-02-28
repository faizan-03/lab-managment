"use client";

import { useEffect, useState } from "react";
import { DeadlineCalendar } from "./DeadlineCalendar";
import { ChartLoadingSkeleton } from "@/components/shared/ChartWrapper";

type TaskDeadline = {
    id: string;
    title: string;
    deadline: string;
    sectionCount: number;
};

// DeadlineCalendarWrapper keeps its own state because the endpoint changes
// dynamically with the selected month. All other wrappers use the generic
// <ChartWrapper> component from components/shared/ChartWrapper.tsx.
export function DeadlineCalendarWrapper() {
    const [tasks, setTasks] = useState<TaskDeadline[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [currentMonth, setCurrentMonth] = useState(new Date());

    useEffect(() => {
        let cancelled = false;

        const fetchData = async () => {
            setLoading(true);
            setError(null);
            try {
                const year = currentMonth.getFullYear();
                const month = currentMonth.getMonth() + 1;
                const res = await fetch(
                    `/api/admin/calendar/deadlines?year=${year}&month=${month}`
                );
                if (!res.ok) {
                    throw new Error(`Failed to load calendar deadlines (${res.status} ${res.statusText})`);
                }
                if (!cancelled) {
                    const deadlines = await res.json();
                    setTasks(deadlines);
                }
            } catch (err) {
                if (!cancelled) {
                    console.error("Failed to fetch calendar deadlines:", err);
                    setError("Failed to load calendar deadlines");
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        fetchData();
        return () => { cancelled = true; };
    }, [currentMonth]);

    if (loading) {
        return <ChartLoadingSkeleton text="Loading calendar..." />;
    }

    if (error) {
        return (
            <ChartLoadingSkeleton text={error} />
        );
    }

    return <DeadlineCalendar tasks={tasks} onMonthChange={setCurrentMonth} />;
}
