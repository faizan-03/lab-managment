"use client";

import { useEffect, useState } from "react";
import { DeadlineCalendar } from "./DeadlineCalendar";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

type TaskDeadline = {
    id: string;
    title: string;
    deadline: string;
    sectionCount: number;
};

export function DeadlineCalendarWrapper() {
    const [tasks, setTasks] = useState<TaskDeadline[]>([]);
    const [loading, setLoading] = useState(true);
    const [currentMonth, setCurrentMonth] = useState(new Date());

    useEffect(() => {
        const fetchData = async () => {
            try {
                const year = currentMonth.getFullYear();
                const month = currentMonth.getMonth() + 1;
                const res = await fetch(
                    `/api/admin/calendar/deadlines?year=${year}&month=${month}`
                );
                if (res.ok) {
                    const deadlines = await res.json();
                    setTasks(deadlines);
                }
            } catch (error) {
                console.error("Failed to fetch calendar deadlines:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, [currentMonth]);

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
                            <p className="text-sm text-[--color-muted-foreground]">Loading calendar...</p>
                        </div>
                    </div>
                </CardContent>
            </Card>
        );
    }

    return <DeadlineCalendar tasks={tasks} />;
}
