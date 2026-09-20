"use client";

import * as React from "react";
import { Award, GraduationCap } from "lucide-react";
import { Doughnut } from "react-chartjs-2";
import { useReducedMotion } from "framer-motion";
import { Chart as ChartJS, ArcElement, Tooltip, Legend, type ChartOptions } from "chart.js";
import { Progress, type ProgressTone } from "@/components/ui/progress";
import { ChartCard, ChartEmpty, ChartBadge, usePalette, c, type ChartPalette } from "./chart-kit";

ChartJS.register(ArcElement, Tooltip, Legend);

type Grade = "A" | "B" | "C" | "D" | "F";

type GradeDistribution = {
  grade: Grade;
  count: number;
  percentage: number;
};

const GRADE_LABEL: Record<Grade, string> = {
  A: "Excellent",
  B: "Good",
  C: "Average",
  D: "Below average",
  F: "Failing",
};

const GRADE_TONE: Record<Grade, ProgressTone> = {
  A: "success",
  B: "info",
  C: "warning",
  D: "warning",
  F: "danger",
};

/** Each grade's gradient, taken from the semantic tokens rather than invented. */
function gradeGradient(p: ChartPalette): Record<Grade, [string, string]> {
  return {
    A: [p.success, p.successTo],
    B: [p.info, p.infoTo],
    C: [p.warning, p.warningTo],
    D: [p.warningTo, p.danger],
    F: [p.danger, p.dangerTo],
  };
}

const POINTS: Record<Grade, number> = { A: 4, B: 3, C: 2, D: 1, F: 0 };

/**
 * The spread of grades, with the mean in the middle.
 *
 * The arcs are gradient-filled and separated by a gap in the card's own
 * background colour, which matters most in the case this chart used to handle
 * worst: when every student has the same grade, a flat single-colour ring is
 * indistinguishable from a loading state.
 */
export function GradeDistributionChart({ data }: { data: GradeDistribution[] }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const p = usePalette(ref);
  const reduce = useReducedMotion();

  const total = data.reduce((sum, d) => sum + d.count, 0);
  const present = data.filter((d) => d.count > 0);
  const gradients = gradeGradient(p);

  const totalPoints = data.reduce((sum, d) => sum + POINTS[d.grade] * d.count, 0);
  const gpa = total > 0 ? totalPoints / total : 0;
  const avgLetter: Grade = gpa >= 3.5 ? "A" : gpa >= 2.5 ? "B" : gpa >= 1.5 ? "C" : gpa >= 0.5 ? "D" : "F";

  const passCount = data.filter((d) => d.grade !== "F").reduce((s, d) => s + d.count, 0);
  const failCount = data.find((d) => d.grade === "F")?.count ?? 0;
  const passRate = total > 0 ? Math.round((passCount / total) * 100) : 0;

  const chartData = {
    labels: present.map((d) => `Grade ${d.grade}`),
    datasets: [
      {
        data: present.map((d) => d.count),
        backgroundColor: present.map((d) => c(gradients[d.grade][0], 0.92)),
        hoverBackgroundColor: present.map((d) => c(gradients[d.grade][1])),
        // The gap is drawn in the card's surface, so arcs read as separate
        // pieces rather than one continuous ring.
        borderColor: c(p.surface),
        borderWidth: 3,
        hoverOffset: 8,
        spacing: present.length > 1 ? 2 : 0,
      },
    ],
  };

  const options: ChartOptions<"doughnut"> = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: "74%",
    animation: reduce ? false : { duration: 800, easing: "easeOutQuart" },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: c(p.surface, 0.97),
        titleColor: c(p.foreground),
        bodyColor: c(p.muted),
        borderColor: c(p.border),
        borderWidth: 1,
        padding: 12,
        cornerRadius: 10,
        usePointStyle: true,
        callbacks: {
          label: (ctx) => {
            const d = present[ctx.dataIndex];
            return d ? ` ${d.count} student${d.count === 1 ? "" : "s"} (${d.percentage}%)` : "";
          },
        },
      },
    },
  };

  return (
    <ChartCard
      icon={<Award size={15} />}
      title="Grade Distribution"
      badge={
        total > 0 ? (
          <ChartBadge
            value={`${passRate}% pass`}
            tone={passRate >= 80 ? "success" : passRate >= 60 ? "warning" : "danger"}
          />
        ) : undefined
      }
      action={<span className="t-caption">All students</span>}
    >
      <div ref={ref}>
        {total === 0 ? (
          <ChartEmpty
            icon={<GraduationCap size={18} />}
            title="No grades yet"
            hint="Once tasks are marked and attendance recorded, the spread of grades appears here."
          />
        ) : (
          <div className="space-y-5">
            <div className="relative mx-auto h-[196px] w-[196px]">
              {/* A soft bloom behind the ring, so the donut sits in the card
                  rather than on top of it. */}
              <div
                aria-hidden
                className="pointer-events-none absolute inset-6 rounded-full opacity-25 blur-2xl"
                style={{
                  background: `radial-gradient(circle, ${c(gradients[avgLetter][0], 0.8)}, transparent 70%)`,
                }}
              />
              <Doughnut data={chartData} options={options} />
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <p className="text-3xl font-semibold leading-none tabular-nums text-[--color-foreground]">
                  {gpa.toFixed(2)}
                </p>
                <p className="t-caption mt-1">Average GPA</p>
                <p
                  className="mt-1 text-xs font-semibold"
                  style={{ color: c(gradients[avgLetter][0]) }}
                >
                  Grade {avgLetter}
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              {data.map((item) => (
                <div key={item.grade}>
                  <div className="mb-1 flex items-baseline justify-between gap-2">
                    <span className="flex items-baseline gap-2">
                      <span className="text-sm font-medium text-[--color-foreground]">
                        Grade {item.grade}
                      </span>
                      <span className="t-caption">{GRADE_LABEL[item.grade]}</span>
                    </span>
                    <span className="t-caption tabular-nums">
                      {item.count} · {item.percentage}%
                    </span>
                  </div>
                  <Progress
                    value={item.percentage}
                    tone={GRADE_TONE[item.grade]}
                    size="sm"
                    label={`Grade ${item.grade}: ${item.percentage} percent`}
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between border-t border-[--color-border] pt-4 text-xs">
              <span className="text-[--color-muted-foreground]">
                <span className="font-semibold text-[hsl(var(--success))]">{passCount}</span> passed
              </span>
              <span className="text-[--color-muted-foreground]">
                <span className="font-semibold text-[hsl(var(--destructive))]">{failCount}</span> failing
              </span>
              <span className="text-[--color-muted-foreground]">
                <span className="font-semibold text-[--color-foreground]">{total}</span> students
              </span>
            </div>
          </div>
        )}
      </div>
    </ChartCard>
  );
}
