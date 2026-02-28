"use client";

import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";

type TaskDeadline = {
    id: string;
    title: string;
    deadline: string;
    sectionCount: number;
};

type DeadlineCalendarProps = {
    tasks: TaskDeadline[];
    /** Controlled current month — the parent is responsible for tracking this */
    currentMonth: Date;
    /** Called when user navigates to a different month so the parent can re-fetch data */
    onMonthChange: (date: Date) => void;
    /** Shows a subtle loading overlay while new month data is being fetched */
    loading?: boolean;
};

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
];

export function DeadlineCalendar({ tasks, currentMonth, onMonthChange, loading = false }: DeadlineCalendarProps) {
    const [selectedDay, setSelectedDay] = useState<number | null>(null);

    const { year, month } = useMemo(
        () => ({
            year: currentMonth.getFullYear(),
            month: currentMonth.getMonth(),
        }),
        [currentMonth]
    );

    const calendarDays = useMemo(() => {
        const firstDay = new Date(year, month, 1);
        const lastDay = new Date(year, month + 1, 0);
        const daysInMonth = lastDay.getDate();
        const startingDayOfWeek = firstDay.getDay();

        const days: (number | null)[] = [];

        // Add empty cells for days before month starts
        for (let i = 0; i < startingDayOfWeek; i++) {
            days.push(null);
        }

        // Add days of the month
        for (let day = 1; day <= daysInMonth; day++) {
            days.push(day);
        }

        return days;
    }, [year, month]);

    // Group tasks by date
    const tasksByDate = useMemo(() => {
        const map = new Map<string, TaskDeadline[]>();

        tasks.forEach((task) => {
            const date = new Date(task.deadline);
            if (date.getFullYear() === year && date.getMonth() === month) {
                const day = date.getDate();
                const key = `${year}-${month}-${day}`;
                if (!map.has(key)) {
                    map.set(key, []);
                }
                map.get(key)!.push(task);
            }
        });

        return map;
    }, [tasks, year, month]);

    const goToPreviousMonth = () => {
        const prev = new Date(year, month - 1, 1);
        onMonthChange(prev);
        setSelectedDay(null);
    };

    const goToNextMonth = () => {
        const next = new Date(year, month + 1, 1);
        onMonthChange(next);
        setSelectedDay(null);
    };

    const goToToday = () => {
        const today = new Date();
        onMonthChange(today);
        setSelectedDay(null);
    };

    function activateDay(day: number) {
        setSelectedDay((prev) => (prev === day ? null : day));
    }

    const getTasksForDay = (day: number) => {
        const key = `${year}-${month}-${day}`;
        return tasksByDate.get(key) || [];
    };

    const getUrgencyColor = (deadline: string) => {
        const now = new Date();
        const deadlineDate = new Date(deadline);
        if (isNaN(deadlineDate.getTime())) return "bg-[hsl(220_16%_30%)]";
        const diffHours = (deadlineDate.getTime() - now.getTime()) / (1000 * 60 * 60);

        if (diffHours < 0) return "bg-[hsl(220_16%_30%)]"; // Past
        if (diffHours < 24) return "bg-[hsl(0_72%_58%)]"; // Today/tomorrow
        if (diffHours < 168) return "bg-[hsl(38_92%_55%)]"; // This week
        return "bg-[hsl(152_60%_50%)]"; // Future
    };

    const isToday = (day: number) => {
        const today = new Date();
        return (
            today.getDate() === day &&
            today.getMonth() === month &&
            today.getFullYear() === year
        );
    };

    return (
        <Card className="border-[--color-border] bg-gradient-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)] shadow-lg relative overflow-hidden">
            {/* Loading overlay — keeps the calendar mounted so navigation state is preserved */}
            {loading && (
                <div className="absolute inset-0 z-10 bg-[hsl(220_16%_11%/0.6)] backdrop-blur-[1px] flex items-center justify-center rounded-xl">
                    <div className="flex items-center gap-2 text-xs text-[--color-muted-foreground] bg-[hsl(220_16%_14%)] px-3 py-1.5 rounded-full border border-[--color-border] shadow">
                        <span className="animate-spin rounded-full h-3 w-3 border-2 border-[--color-border] border-t-[hsl(var(--primary))]" />
                        Loading…
                    </div>
                </div>
            )}
            <CardHeader className="border-b border-[--color-border]/50 bg-gradient-to-r from-transparent to-[hsl(var(--primary)/0.05)]">
                <div className="flex items-center justify-between">
                    <CardTitle className="text-base flex items-center gap-2 font-semibold">
                        <div className="p-2 rounded-lg bg-[hsl(var(--primary)/0.15)]">
                            <Calendar size={16} className="text-[hsl(var(--primary))]" />
                        </div>
                        Task Deadlines
                    </CardTitle>
                    <div className="flex items-center gap-2">{/* Navigation buttons */}
                        <Button size="sm" variant="outline" onClick={goToToday} disabled={loading}>
                            Today
                        </Button>
                        <Button size="sm" variant="ghost" onClick={goToPreviousMonth} disabled={loading}>
                            <ChevronLeft size={16} />
                        </Button>
                        <span className="text-sm font-medium min-w-[140px] text-center">
                            {MONTHS[month]} {year}
                        </span>
                        <Button size="sm" variant="ghost" onClick={goToNextMonth} disabled={loading}>
                            <ChevronRight size={16} />
                        </Button>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="pt-6">{/* Calendar content */}
                <div className="space-y-4">
                    {/* Calendar Grid */}
                    <div className="grid grid-cols-7 gap-1">
                        {/* Day headers */}
                        {DAYS.map((day) => (
                            <div
                                key={day}
                                className="text-center text-xs font-medium text-[--color-muted-foreground] py-2"
                            >
                                {day}
                            </div>
                        ))}

                        {/* Calendar days */}
                        {calendarDays.map((day, index) => {
                            if (day === null) {
                                return <div key={`empty-${index}`} className="aspect-square" />;
                            }

                            const dayTasks = getTasksForDay(day);
                            const hasDeadlines = dayTasks.length > 0;
                            const isTodayDate = isToday(day);

                            return (
                                <div
                                    key={day}
                                    className={`
                    aspect-square p-1 rounded-lg border transition-all
                    ${isTodayDate ? "border-[hsl(var(--primary))] bg-[hsl(var(--primary)/0.1)]" : "border-[--color-border]"}
                    ${hasDeadlines ? "hover:bg-[hsl(220_16%_14%)] cursor-pointer" : ""}
                    ${hasDeadlines && selectedDay === day ? "bg-[hsl(220_16%_14%)] ring-1 ring-[hsl(var(--primary)/0.5)]" : ""}
                  `}
                                    title={
                                        hasDeadlines
                                            ? dayTasks.map((t) => t.title).join("\n")
                                            : undefined
                                    }
                                    {...(hasDeadlines && {
                                        tabIndex: 0,
                                        role: "button",
                                        "aria-pressed": selectedDay === day,
                                        "aria-label": `${day} — ${dayTasks.length} deadline${dayTasks.length !== 1 ? "s" : ""}: ${dayTasks.map((t) => t.title).join(", ")}`,
                                        onClick: () => activateDay(day),
                                        onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => {
                                            if (e.key === "Enter") { activateDay(day); }
                                            if (e.key === " ") { e.preventDefault(); activateDay(day); }
                                        },
                                    })}
                                >
                                    <div className="flex flex-col h-full">
                                        <span
                                            className={`text-xs font-medium ${isTodayDate ? "text-[hsl(var(--primary))]" : ""}`}
                                        >
                                            {day}
                                        </span>
                                        {hasDeadlines && (
                                            <div className="flex-1 flex flex-col gap-0.5 mt-1">
                                                {dayTasks.slice(0, 3).map((task) => (
                                                    <div
                                                        key={task.id}
                                                        className={`h-1 rounded-full ${getUrgencyColor(task.deadline)}`}
                                                        title={task.title}
                                                    />
                                                ))}
                                                {dayTasks.length > 3 && (
                                                    <span className="text-[9px] text-[--color-muted-foreground] text-center">
                                                        +{dayTasks.length - 3}
                                                    </span>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Selected day detail */}
                    {selectedDay !== null && (() => {
                        const selected = getTasksForDay(selectedDay);
                        return selected.length > 0 ? (
                            <div className="pt-3 border-t border-[--color-border] space-y-2">
                                <p className="text-xs font-medium text-[--color-muted-foreground]">
                                    Deadlines on {MONTHS[month]} {selectedDay}
                                </p>
                                <ul className="space-y-1.5">
                                    {selected.map((t) => (
                                        <li key={t.id} className="flex items-center gap-2 text-xs">
                                            <div className={`h-2 w-2 rounded-full shrink-0 ${getUrgencyColor(t.deadline)}`} />
                                            <span className="flex-1 truncate">{t.title}</span>
                                            <span className="text-[--color-muted-foreground] shrink-0">
                                                {t.sectionCount} section{t.sectionCount !== 1 ? "s" : ""}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        ) : null;
                    })()}

                    {/* Legend */}
                    <div className="flex items-center justify-center gap-4 text-xs pt-3 border-t border-[--color-border]">
                        <div className="flex items-center gap-1.5">
                            <div className="h-3 w-3 rounded-full bg-[hsl(0_72%_58%)]" />
                            <span className="text-[--color-muted-foreground]">Today/Tomorrow</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <div className="h-3 w-3 rounded-full bg-[hsl(38_92%_55%)]" />
                            <span className="text-[--color-muted-foreground]">This Week</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <div className="h-3 w-3 rounded-full bg-[hsl(152_60%_50%)]" />
                            <span className="text-[--color-muted-foreground]">Future</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <div className="h-3 w-3 rounded-full bg-[hsl(220_16%_30%)]" />
                            <span className="text-[--color-muted-foreground]">Past</span>
                        </div>
                    </div>

                    {/* Upcoming deadlines list */}
                    {tasks.length > 0 && (
                        <div className="pt-3 border-t border-[--color-border]">
                            <h4 className="text-xs font-semibold text-[--color-muted-foreground] uppercase tracking-wide mb-2">
                                Upcoming Deadlines This Month
                            </h4>
                            <div className="space-y-2 max-h-40 overflow-y-auto">
                                {tasks
                                    .filter((task) => {
                                        const date = new Date(task.deadline);
                                        return (
                                            date.getFullYear() === year && date.getMonth() === month
                                        );
                                    })
                                    .sort(
                                        (a, b) =>
                                            new Date(a.deadline).getTime() -
                                            new Date(b.deadline).getTime()
                                    )
                                    .map((task) => (
                                        <div
                                            key={task.id}
                                            className="flex items-center justify-between p-2 rounded-lg bg-[hsl(220_16%_14%)] hover:bg-[hsl(220_16%_16%)] transition-colors"
                                        >
                                            <div className="flex-1 min-w-0">
                                                <p className="text-sm font-medium truncate">
                                                    {task.title}
                                                </p>
                                                <p className="text-xs text-[--color-muted-foreground]">
                                                    {new Date(task.deadline).toLocaleDateString("en-GB", {
                                                        day: "numeric",
                                                        month: "short",
                                                        hour: "2-digit",
                                                        minute: "2-digit",
                                                    })}
                                                </p>
                                            </div>
                                            <Badge variant="secondary" className="ml-2">
                                                {task.sectionCount} section{task.sectionCount !== 1 ? "s" : ""}
                                            </Badge>
                                        </div>
                                    ))}
                            </div>
                        </div>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}
