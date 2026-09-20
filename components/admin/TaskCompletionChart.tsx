"use client";

import * as React from "react";
import { TrendingUp, Activity } from "lucide-react";
import { Line } from "react-chartjs-2";
import { useReducedMotion } from "framer-motion";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  LineElement,
  PointElement,
  Filler,
  Tooltip,
  Legend,
  type ChartOptions,
} from "chart.js";
import {
  ChartCard,
  ChartEmpty,
  ChartBadge,
  ChartLegend,
  usePalette,
  baseOptions,
  valueAxis,
  labelAxis,
  vGradient,
  c,
} from "./chart-kit";

ChartJS.register(CategoryScale, LinearScale, LineElement, PointElement, Filler, Tooltip, Legend);

type TaskCompletionData = {
  date: string;
  completed: number;
  pending: number;
  incomplete: number;
};

type RangeOption = { label: string; value: 7 | 30 | 90 };

type TaskCompletionChartProps = {
  data: TaskCompletionData[];
  totals?: { completed: number; pending: number; incomplete: number };
  /** Label describing the time range shown, e.g. "Last 30 Days" */
  rangeLabel?: string;
  range?: 7 | 30 | 90;
  onRangeChange?: (r: 7 | 30 | 90) => void;
  rangeOptions?: readonly RangeOption[];
  /** Shows a subtle loading overlay while re-fetching */
  loading?: boolean;
};

/**
 * Task completion over time.
 *
 * Drawn as a stacked area rather than the stacked bars it used to be. Thirty
 * days of bars means thirty pairs of skinny columns and a row of labels turned
 * on their side to fit; the shape of the term — which is the only thing this
 * chart is for — disappears into the gaps. An area reads as a trend at a
 * glance and degrades gracefully when the counts are small.
 */
export function TaskCompletionChart({
  data,
  totals,
  rangeLabel,
  range,
  onRangeChange,
  rangeOptions,
  loading = false,
}: TaskCompletionChartProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const p = usePalette(ref);
  const reduce = useReducedMotion();

  const totalCompleted = totals?.completed ?? data.reduce((s, d) => s + d.completed, 0);
  const totalPending = totals?.pending ?? data.reduce((s, d) => s + d.pending, 0);
  const totalIncomplete = totals?.incomplete ?? data.reduce((s, d) => s + d.incomplete, 0);
  const grandTotal = totalCompleted + totalPending + totalIncomplete;
  const completionRate = grandTotal > 0 ? Math.round((totalCompleted / grandTotal) * 100) : 0;

  const labels = data.map((d) => {
    const date = new Date(d.date);
    return isNaN(date.getTime())
      ? d.date
      : date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  });

  const series = [
    { label: "Completed", values: data.map((d) => d.completed), from: p.success, to: p.successTo },
    { label: "Pending", values: data.map((d) => d.pending), from: p.warning, to: p.warningTo },
    { label: "Incomplete", values: data.map((d) => d.incomplete), from: p.danger, to: p.dangerTo },
  ];

  const chartData = {
    labels,
    datasets: series.map((s) => ({
      label: s.label,
      data: s.values,
      borderColor: c(s.from),
      backgroundColor: vGradient(c(s.from, 0.04), c(s.from, 0.38)),
      fill: true,
      tension: 0.38,
      borderWidth: 2,
      pointRadius: 0,
      pointHoverRadius: 4,
      pointBackgroundColor: c(s.from),
      pointBorderColor: c(p.surface),
      pointBorderWidth: 2,
      pointHitRadius: 14,
    })),
  };

  const base = baseOptions(p, Boolean(reduce));
  const options: ChartOptions<"line"> = {
    ...base,
    plugins: {
      ...base.plugins,
      tooltip: {
        ...base.plugins?.tooltip,
        callbacks: {
          label: (ctx) => {
            const value = ctx.parsed.y ?? 0;
            const d = data[ctx.dataIndex];
            const dayTotal = d ? d.completed + d.pending + d.incomplete : 0;
            const pct = dayTotal > 0 ? Math.round((value / dayTotal) * 100) : 0;
            return ` ${ctx.dataset.label}: ${value}${dayTotal > 0 ? ` (${pct}%)` : ""}`;
          },
          footer: (ctx) => {
            const d = data[ctx[0]?.dataIndex ?? 0];
            return d ? `Total: ${d.completed + d.pending + d.incomplete}` : "";
          },
        },
      },
    },
    scales: {
      x: { ...labelAxis(p), stacked: true },
      y: { ...valueAxis(p), stacked: true },
    },
  } as ChartOptions<"line">;

  const legend = series.map((s, i) => ({
    label: s.label,
    from: c(s.from),
    to: c(s.to),
    value: [totalCompleted, totalPending, totalIncomplete][i],
  }));

  return (
    <ChartCard
      icon={<TrendingUp size={15} />}
      title="Task Completion"
      badge={
        grandTotal > 0 ? (
          <ChartBadge
            value={`${completionRate}% done`}
            tone={completionRate >= 70 ? "success" : completionRate >= 40 ? "warning" : "danger"}
          />
        ) : undefined
      }
      action={
        rangeOptions && onRangeChange ? (
          <div
            role="group"
            aria-label="Time range"
            className="flex items-center gap-0.5 rounded-lg border border-[--color-border] bg-[hsl(var(--surface-1))] p-0.5"
          >
            {rangeOptions.map((opt) => (
              <button
                key={opt.value}
                onClick={() => onRangeChange(opt.value)}
                aria-pressed={range === opt.value}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  range === opt.value
                    ? "grad-accent text-white shadow-[0_2px_6px_-2px_rgb(0_0_0/0.6)]"
                    : "text-[--color-muted-foreground] hover:bg-[hsl(var(--surface-3))] hover:text-[--color-foreground]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        ) : (
          <span className="t-caption">{rangeLabel ?? "Last 30 days"}</span>
        )
      }
    >
      <div ref={ref} className="relative">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-[hsl(var(--surface-1)/0.55)] backdrop-blur-[1px]">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[--color-border] border-t-[hsl(var(--accent-role))]" />
          </div>
        )}

        {grandTotal === 0 ? (
          <ChartEmpty
            icon={<Activity size={18} />}
            title="Nothing marked yet"
            hint={
              data.length === 0
                ? "This fills in once tasks are assigned and evaluated."
                : `No task activity in the ${rangeLabel?.toLowerCase() ?? "selected range"}. Try a wider range.`
            }
          />
        ) : (
          <>
            <div className="h-[260px]">
              <Line data={chartData} options={options} />
            </div>
            <div className="mt-4 border-t border-[--color-border] pt-4">
              <ChartLegend items={legend} />
            </div>
          </>
        )}
      </div>
    </ChartCard>
  );
}
