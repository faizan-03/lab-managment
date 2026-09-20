"use client";

import * as React from "react";
import { Users, CalendarX, AlertTriangle } from "lucide-react";
import { Bar } from "react-chartjs-2";
import { useReducedMotion } from "framer-motion";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  Legend,
  type ChartOptions,
} from "chart.js";
import { Progress } from "@/components/ui/progress";
import {
  ChartCard,
  ChartEmpty,
  ChartBadge,
  ChartLegend,
  usePalette,
  baseOptions,
  valueAxis,
  labelAxis,
  hGradient,
  rateTone,
  c,
} from "./chart-kit";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

type AttendanceData = {
  sectionName: string;
  present: number;
  late: number;
  absent: number;
  total: number;
  percentage: number;
};

/**
 * Attendance by section.
 *
 * The bug this fixes was not subtle: the plot area was a fixed 280px and the
 * bars were sized as a percentage of it, so a department with one section drew
 * a single bar nearly three hundred pixels tall — a slab of green across the
 * card that looked like a rendering fault rather than a statistic.
 *
 * Bars now have a fixed maximum thickness and the canvas grows with the number
 * of sections, so one section and twelve both look deliberate.
 */

/** Bar thickness and the row pitch the canvas is sized from. */
const BAR = 22;
const ROW = 46;

export function AttendanceChart({ data }: { data: AttendanceData[] }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const p = usePalette(ref);
  const reduce = useReducedMotion();

  const sorted = [...data].sort((a, b) => b.percentage - a.percentage);
  // Only sections with records can be plotted. A section with none drew an
  // empty row, so six sections with three unused read as a broken chart; the
  // summary cards below still list them, where "0 records" is said in words.
  const plotted = sorted.filter((d) => d.total > 0);

  const overallTotal = data.reduce((s, d) => s + d.total, 0);
  const overallPresent = data.reduce((s, d) => s + d.present, 0);
  const overallRate = overallTotal > 0 ? Math.round((overallPresent / overallTotal) * 100) : 0;
  const atRisk = data.filter((d) => d.total > 0 && d.percentage < 75).length;

  /**
   * Each bar is that section's own hundred percent.
   *
   * Plotted as raw counts, a section with two records sat invisibly beside one
   * with a thousand — the axis ran to 1,200 and the small section rendered as a
   * hairline. Attendance is a rate, and sections of different sizes are only
   * comparable as rates. The absolute numbers are in the cards underneath,
   * which is where a total belongs.
   */
  const share = (value: number, total: number) => (total > 0 ? (value / total) * 100 : 0);

  const series = [
    {
      label: "Present",
      values: plotted.map((d) => share(d.present, d.total)),
      from: p.success,
      to: p.successTo,
    },
    {
      label: "Late",
      values: plotted.map((d) => share(d.late, d.total)),
      from: p.warning,
      to: p.warningTo,
    },
    {
      label: "Absent",
      values: plotted.map((d) => share(d.absent, d.total)),
      from: p.danger,
      to: p.dangerTo,
    },
  ];

  const chartData = {
    labels: plotted.map((d) => d.sectionName),
    datasets: series.map((s) => ({
      label: s.label,
      data: s.values,
      backgroundColor: hGradient(c(s.from, 0.85), c(s.to)),
      hoverBackgroundColor: c(s.from),
      borderWidth: 0,
      borderRadius: 5,
      borderSkipped: false as const,
      maxBarThickness: BAR,
      // Keeps the row pitch honest when there are only one or two sections.
      categoryPercentage: 0.7,
      barPercentage: 0.9,
    })),
  };

  const base = baseOptions(p, Boolean(reduce));
  const options: ChartOptions<"bar"> = {
    ...base,
    indexAxis: "y" as const,
    plugins: {
      ...base.plugins,
      tooltip: {
        ...base.plugins?.tooltip,
        callbacks: {
          label: (ctx) => {
            const section = plotted[ctx.dataIndex];
            if (!section) return "";
            const count =
              ctx.dataset.label === "Present"
                ? section.present
                : ctx.dataset.label === "Late"
                  ? section.late
                  : section.absent;
            return ` ${ctx.dataset.label}: ${count} (${Math.round(ctx.parsed.x || 0)}%)`;
          },
          footer: (ctx) => {
            const section = plotted[ctx[0]?.dataIndex ?? 0];
            return section ? `${section.percentage}% attendance · ${section.total} records` : "";
          },
        },
      },
    },
    scales: {
      x: {
        ...valueAxis(p),
        stacked: true,
        max: 100,
        ticks: { ...valueAxis(p).ticks, callback: (v) => `${v}%` },
      },
      y: { ...labelAxis(p), stacked: true },
    },
  } as ChartOptions<"bar">;

  return (
    <ChartCard
      icon={<Users size={15} />}
      title="Attendance"
      badge={
        overallTotal > 0 ? (
          <>
            <ChartBadge value={`${overallRate}% overall`} tone={rateTone(overallRate)} />
            {atRisk > 0 && (
              <span className="flex items-center gap-1 rounded-full border border-[hsl(var(--danger-border))] bg-[hsl(var(--danger-surface))] px-2 py-0.5 text-[11px] font-semibold text-[hsl(var(--destructive))]">
                <AlertTriangle size={10} />
                {atRisk} at risk
              </span>
            )}
          </>
        ) : undefined
      }
      action={<span className="t-caption">By section</span>}
    >
      <div ref={ref}>
        {overallTotal === 0 ? (
          <ChartEmpty
            icon={<CalendarX size={18} />}
            title="No attendance recorded"
            hint="Sessions marked by your class admins appear here, split by section."
          />
        ) : (
          <div className="space-y-5">
            {/* Height follows the data. A fixed canvas is what turned one
                section into a slab. */}
            <div style={{ height: Math.max(120, plotted.length * ROW + 34) }}>
              <Bar data={chartData} options={options} />
            </div>

            <ChartLegend
              items={series.map((s) => ({ label: s.label, from: c(s.from), to: c(s.to) }))}
            />

            <div className="grid grid-cols-1 gap-2 border-t border-[--color-border] pt-4 sm:grid-cols-2">
              {sorted.map((section, i) => (
                <div
                  key={`${section.sectionName}-${i}`}
                  className="rounded-lg border border-[--color-border] bg-[hsl(var(--surface-2))] p-3"
                >
                  <div className="mb-2 flex items-baseline justify-between gap-2">
                    <p className="truncate text-xs font-semibold text-[--color-foreground]">
                      {section.sectionName}
                    </p>
                    <p className="shrink-0 text-lg font-semibold leading-none tabular-nums text-[--color-foreground]">
                      {section.percentage}%
                    </p>
                  </div>
                  <Progress
                    value={section.percentage}
                    tone={rateTone(section.percentage)}
                    size="sm"
                    label={`${section.sectionName} attendance`}
                  />
                  <p className="t-caption mt-1.5">
                    {section.present} present · {section.total} records
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ChartCard>
  );
}
