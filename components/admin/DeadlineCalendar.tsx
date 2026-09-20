"use client";

import { useMemo, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, CalendarCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ChartCard, ChartEmpty } from "./chart-kit";
import { cn } from "@/lib/utils";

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

const DAYS = ["S", "M", "T", "W", "T", "F", "S"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** Urgency bands, in the semantic tokens rather than four invented colours. */
const URGENCY = {
  past: { dot: "bg-[hsl(var(--muted-foreground)/0.5)]", label: "Past" },
  now: { dot: "grad-danger", label: "Within a day" },
  week: { dot: "grad-warning", label: "This week" },
  later: { dot: "grad-success", label: "Later" },
} as const;

function urgencyOf(deadline: string): keyof typeof URGENCY {
  const date = new Date(deadline);
  if (isNaN(date.getTime())) return "past";
  const hours = (date.getTime() - Date.now()) / 3_600_000;
  if (hours < 0) return "past";
  if (hours < 24) return "now";
  if (hours < 168) return "week";
  return "later";
}

/**
 * Task deadlines for a month.
 *
 * Every date used to be drawn as a bordered square, so an empty month rendered
 * thirty-five identical empty boxes — a wireframe of a calendar rather than a
 * calendar. Only days that carry something are given a surface now; the rest
 * are just a number, and the grid reads as dates instead of cells.
 */
export function DeadlineCalendar({
  tasks,
  currentMonth,
  onMonthChange,
  loading = false,
}: DeadlineCalendarProps) {
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  const { year, month } = useMemo(
    () => ({ year: currentMonth.getFullYear(), month: currentMonth.getMonth() }),
    [currentMonth],
  );

  const calendarDays = useMemo(() => {
    const lastDay = new Date(year, month + 1, 0);
    const startingDayOfWeek = new Date(year, month, 1).getDay();
    const days: (number | null)[] = [];
    for (let i = 0; i < startingDayOfWeek; i++) days.push(null);
    for (let day = 1; day <= lastDay.getDate(); day++) days.push(day);
    return days;
  }, [year, month]);

  const tasksByDate = useMemo(() => {
    const map = new Map<number, TaskDeadline[]>();
    tasks.forEach((task) => {
      const date = new Date(task.deadline);
      if (date.getFullYear() === year && date.getMonth() === month) {
        const day = date.getDate();
        if (!map.has(day)) map.set(day, []);
        map.get(day)!.push(task);
      }
    });
    return map;
  }, [tasks, year, month]);

  const monthTasks = useMemo(
    () =>
      [...tasksByDate.values()]
        .flat()
        .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime()),
    [tasksByDate],
  );

  const goToPreviousMonth = () => {
    onMonthChange(new Date(year, month - 1, 1));
    setSelectedDay(null);
  };

  const goToNextMonth = () => {
    onMonthChange(new Date(year, month + 1, 1));
    setSelectedDay(null);
  };

  const goToToday = () => {
    onMonthChange(new Date());
    setSelectedDay(null);
  };

  const activateDay = (day: number) => setSelectedDay((prev) => (prev === day ? null : day));

  const isToday = (day: number) => {
    const today = new Date();
    return today.getDate() === day && today.getMonth() === month && today.getFullYear() === year;
  };

  const selected = selectedDay === null ? [] : (tasksByDate.get(selectedDay) ?? []);
  /** Which urgency bands actually occur — no point explaining colours not shown. */
  const usedBands = [...new Set(monthTasks.map((t) => urgencyOf(t.deadline)))];

  return (
    <ChartCard
      icon={<Calendar size={15} />}
      title="Task Deadlines"
      action={
        <div className="flex items-center gap-1">
          <Button size="sm" variant="outline" onClick={goToToday} disabled={loading}>
            Today
          </Button>
          <Button
            size="icon"
            variant="ghost"
            onClick={goToPreviousMonth}
            disabled={loading}
            aria-label="Previous month"
          >
            <ChevronLeft size={16} />
          </Button>
          <span className="min-w-[132px] text-center text-sm font-medium text-[--color-foreground]">
            {MONTHS[month]} {year}
          </span>
          <Button
            size="icon"
            variant="ghost"
            onClick={goToNextMonth}
            disabled={loading}
            aria-label="Next month"
          >
            <ChevronRight size={16} />
          </Button>
        </div>
      }
    >
      <div className="relative space-y-4">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-[hsl(var(--surface-1)/0.6)] backdrop-blur-[1px]">
            <span className="flex items-center gap-2 rounded-full border border-[--color-border] bg-[hsl(var(--surface-2))] px-3 py-1.5 text-xs text-[--color-muted-foreground]">
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-[--color-border] border-t-[hsl(var(--accent-role))]" />
              Loading…
            </span>
          </div>
        )}

        <div className="grid grid-cols-7 gap-1">
          {DAYS.map((day, i) => (
            <div
              key={`${day}-${i}`}
              className="py-1.5 text-center text-[10px] font-semibold uppercase tracking-wider text-[--color-muted-foreground]"
              aria-label={DAY_NAMES[i]}
            >
              {day}
            </div>
          ))}

          {calendarDays.map((day, index) => {
            if (day === null) return <div key={`empty-${index}`} className="aspect-square" />;

            const dayTasks = tasksByDate.get(day) ?? [];
            const hasDeadlines = dayTasks.length > 0;
            const today = isToday(day);
            const isSelected = selectedDay === day;

            const cell = (
              <div className="flex h-full flex-col items-center justify-center gap-1">
                <span
                  className={cn(
                    "text-xs tabular-nums",
                    today
                      ? "font-bold text-[hsl(var(--accent-role))]"
                      : hasDeadlines
                        ? "font-semibold text-[--color-foreground]"
                        : "text-[--color-muted-foreground]",
                  )}
                >
                  {day}
                </span>
                {hasDeadlines && (
                  <span className="flex items-center gap-0.5">
                    {dayTasks.slice(0, 3).map((task) => (
                      <span
                        key={task.id}
                        className={cn("h-1.5 w-1.5 rounded-full", URGENCY[urgencyOf(task.deadline)].dot)}
                      />
                    ))}
                    {dayTasks.length > 3 && (
                      <span className="text-[9px] leading-none text-[--color-muted-foreground]">
                        +{dayTasks.length - 3}
                      </span>
                    )}
                  </span>
                )}
              </div>
            );

            // A day with nothing on it is not a control, so it is not a button.
            if (!hasDeadlines) {
              return (
                <div
                  key={day}
                  className={cn(
                    "aspect-square rounded-lg p-1",
                    today && "ring-1 ring-inset ring-[hsl(var(--accent-role)/0.6)]",
                  )}
                >
                  {cell}
                </div>
              );
            }

            return (
              <button
                key={day}
                type="button"
                onClick={() => activateDay(day)}
                aria-pressed={isSelected}
                aria-label={`${day} ${MONTHS[month]} — ${dayTasks.length} deadline${
                  dayTasks.length !== 1 ? "s" : ""
                }: ${dayTasks.map((t) => t.title).join(", ")}`}
                title={dayTasks.map((t) => t.title).join("\n")}
                className={cn(
                  "aspect-square rounded-lg p-1 transition-colors",
                  "bg-[hsl(var(--surface-2))] hover:bg-[hsl(var(--surface-3))]",
                  today && "ring-1 ring-inset ring-[hsl(var(--accent-role)/0.6)]",
                  isSelected && "bg-[hsl(var(--accent-role)/0.16)] ring-1 ring-[hsl(var(--accent-role))]",
                )}
              >
                {cell}
              </button>
            );
          })}
        </div>

        {monthTasks.length === 0 ? (
          <ChartEmpty
            icon={<CalendarCheck size={18} />}
            title="No deadlines this month"
            hint="Tasks you set with a due date in this month appear on the grid above."
            height={120}
          />
        ) : (
          <>
            {/* Only the bands actually present are explained. */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[--color-border] pt-3">
              {usedBands.map((band) => (
                <span
                  key={band}
                  className="flex items-center gap-1.5 text-xs text-[--color-muted-foreground]"
                >
                  <span className={cn("h-2 w-2 rounded-full", URGENCY[band].dot)} />
                  {URGENCY[band].label}
                </span>
              ))}
            </div>

            <div className="border-t border-[--color-border] pt-3">
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[--color-muted-foreground]">
                {selectedDay !== null && selected.length > 0
                  ? `${MONTHS[month]} ${selectedDay}`
                  : "This month"}
              </h4>
              <ul className="max-h-44 space-y-1.5 overflow-y-auto">
                {(selectedDay !== null && selected.length > 0 ? selected : monthTasks).map((task) => (
                  <li
                    key={task.id}
                    className="flex items-center gap-3 rounded-lg bg-[hsl(var(--surface-2))] px-3 py-2 transition-colors hover:bg-[hsl(var(--surface-3))]"
                  >
                    <span
                      className={cn(
                        "h-2 w-2 shrink-0 rounded-full",
                        URGENCY[urgencyOf(task.deadline)].dot,
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[--color-foreground]">
                        {task.title}
                      </p>
                      <p className="t-caption">
                        {new Date(task.deadline).toLocaleDateString("en-GB", {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                    <Badge variant="secondary" className="shrink-0">
                      {task.sectionCount} section{task.sectionCount !== 1 ? "s" : ""}
                    </Badge>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </div>
    </ChartCard>
  );
}
