"use client";

import { useEffect, useRef, useState } from "react";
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
//
// IMPORTANT: we never unmount <DeadlineCalendar> after the first successful
// render. Instead we pass a `loading` prop so it shows an overlay while
// fetching new month data. This preserves navigation state and fixes the
// bug where pressing Next/Prev would reset the calendar back to today.
export function DeadlineCalendarWrapper() {
    const [tasks, setTasks] = useState<TaskDeadline[] | null>(null); // null = not yet loaded
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [currentMonth, setCurrentMonth] = useState(new Date());
    const initialLoadDone = useRef(false);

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
                    initialLoadDone.current = true;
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

    // Show skeleton only on the very first load (calendar not yet mounted)
    if (!initialLoadDone.current && loading) {
        return <ChartLoadingSkeleton text="Loading calendar..." />;
    }

    if (!initialLoadDone.current && error) {
        return <ChartLoadingSkeleton text={error} />;
    }

    // After first load: keep <DeadlineCalendar> mounted at all times.
    // Navigation fetches show an overlay via the `loading` prop instead
    // of unmounting/remounting the component (which would reset currentDate).
    return (
        <DeadlineCalendar
            tasks={tasks ?? []}
            currentMonth={currentMonth}
            onMonthChange={setCurrentMonth}
            loading={loading}
        />
    );
}
