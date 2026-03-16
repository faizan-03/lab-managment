"use client";

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

// ── Shared helpers ──────────────────────────────────────────────────────────────

function sanitize(str: string): string {
  return str.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40);
}

function formatDate(date: Date): string {
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function addHeader(
  doc: jsPDF,
  title: string,
  meta: Record<string, string>,
): number {
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.text(title, 14, 18);

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(100);

  let y = 26;
  for (const [key, value] of Object.entries(meta)) {
    doc.text(`${key}: ${value}`, 14, y);
    // Right-align second column if it fits
    if (Object.keys(meta).indexOf(key) === 1) {
      doc.text(`${key}: ${value}`, pageWidth - 14, y, { align: "right" });
      // Skip the left-aligned one
      continue;
    }
    y += 5;
  }

  doc.setTextColor(0);

  // Draw separator line
  y += 2;
  doc.setDrawColor(200);
  doc.setLineWidth(0.3);
  doc.line(14, y, pageWidth - 14, y);

  return y + 4;
}

// ── Report 1: Task Report (single task, single section) ────────────────────────

export interface TaskReportStudent {
  name: string;
  rollNumber: string | null;
  obtainedMarks: number | null;
  status: string; // TaskStatus
}

export interface TaskReportInput {
  taskTitle: string;
  sectionName: string;
  batch: string;
  generatedAt: Date;
  students: TaskReportStudent[];
}

function statusLabel(status: string): string {
  if (status === "INCOMPLETE" || status === "PENDING") return "Absent";
  if (status === "REVIEW1" || status === "REVIEW2") return "Under Review";
  return "Scored";
}

function isAbsent(status: string): boolean {
  return status === "INCOMPLETE" || status === "PENDING";
}

export function generateTaskReport(input: TaskReportInput): void {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

  // Header
  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.text("TASK REPORT", 14, 18);

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(100);
  doc.text(`Task: ${input.taskTitle}`, 14, 26);
  doc.text(`Section: ${input.sectionName} - ${input.batch}`, 14, 31);
  doc.text(`Generated: ${formatDate(input.generatedAt)}`, 14, 36);
  doc.setTextColor(0);

  doc.setDrawColor(200);
  doc.setLineWidth(0.3);
  doc.line(14, 39, doc.internal.pageSize.getWidth() - 14, 39);

  // Table
  autoTable(doc, {
    startY: 43,
    head: [["#", "Name", "Roll Number", "Marks (out of 5)", "Status"]],
    body: input.students.map((s, i) => [
      i + 1,
      s.name,
      s.rollNumber ?? "—",
      isAbsent(s.status)
        ? "—"
        : `${s.obtainedMarks !== null ? Number(s.obtainedMarks).toFixed(1) : "0.0"} / 5`,
      statusLabel(s.status),
    ]),
    styles: { fontSize: 10, cellPadding: 3 },
    headStyles: {
      fillColor: [41, 50, 65],
      textColor: 255,
      fontStyle: "bold",
    },
    alternateRowStyles: { fillColor: [245, 245, 250] },
    columnStyles: {
      0: { cellWidth: 12, halign: "center" },
      3: { halign: "center" },
      4: { halign: "center" },
    },
    foot: [
      [
        {
          content: `Total Students: ${input.students.length}`,
          colSpan: 5,
          styles: { halign: "right", fontStyle: "italic", fillColor: [255, 255, 255] },
        },
      ],
    ],
  });

  const filename = `Task-Report_${sanitize(input.taskTitle)}_${sanitize(input.sectionName)}.pdf`;
  doc.save(filename);
}

// ── Report 2: Class Report (all tasks, single section) ─────────────────────────

export interface ClassReportStudent {
  name: string;
  rollNumber: string | null;
  taskScores: Record<string, { score: number | null; status: string }>;
  attendance: { present: number; late: number; absent: number };
  taskPct: number;
  attendancePct: number;
  overallPct: number;
  grade: string;
}

export interface ClassReportInput {
  section: { name: string; batch: string };
  tasks: Array<{ id: string; title: string }>;
  students: ClassReportStudent[];
  generatedAt: Date;
}

function truncate(str: string, max: number): string {
  return str.length > max ? str.slice(0, max - 1) + "…" : str;
}

export function generateClassReport(input: ClassReportInput): void {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

  // Header
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text(`CLASS REPORT  —  ${input.section.name} - ${input.section.batch}`, 14, 16);

  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(100);
  doc.text(`Generated: ${formatDate(input.generatedAt)}`, 14, 22);
  doc.text(
    `Students: ${input.students.length}    Tasks: ${input.tasks.length}`,
    doc.internal.pageSize.getWidth() - 14,
    22,
    { align: "right" },
  );
  doc.setTextColor(0);

  doc.setDrawColor(200);
  doc.setLineWidth(0.3);
  doc.line(14, 25, doc.internal.pageSize.getWidth() - 14, 25);

  // Build column headers
  const taskCols = input.tasks.map((t) => truncate(t.title, 12));
  const head = ["#", "Name", "Roll No.", ...taskCols, "P/L/A", "Task%", "Att%", "Overall%", "Grade"];

  // Build rows
  const body = input.students.map((s, i) => [
    i + 1,
    s.name,
    s.rollNumber ?? "—",
    ...input.tasks.map((t) => {
      const detail = s.taskScores[t.id];
      if (!detail) return "—";
      if (detail.status === "INCOMPLETE" || detail.status === "PENDING") return "A";
      return detail.score !== null ? Number(detail.score).toFixed(1) : "0.0";
    }),
    `${s.attendance.present}/${s.attendance.late}/${s.attendance.absent}`,
    `${s.taskPct}%`,
    `${s.attendancePct}%`,
    `${s.overallPct}%`,
    s.grade,
  ]);

  // Dynamic column styles
  const colStyles: Record<number, object> = {
    0: { cellWidth: 8, halign: "center" },
    1: { cellWidth: 28 },
    2: { cellWidth: 20 },
  };
  // Task columns get auto-width, summary columns at the end
  const summaryStart = 3 + input.tasks.length;
  colStyles[summaryStart] = { cellWidth: 16, halign: "center" };     // P/L/A
  colStyles[summaryStart + 1] = { cellWidth: 13, halign: "center" }; // Task%
  colStyles[summaryStart + 2] = { cellWidth: 13, halign: "center" }; // Att%
  colStyles[summaryStart + 3] = { cellWidth: 16, halign: "center" }; // Overall%
  colStyles[summaryStart + 4] = { cellWidth: 13, halign: "center" }; // Grade

  autoTable(doc, {
    startY: 28,
    head: [head],
    body,
    styles: { fontSize: 7, cellPadding: 2 },
    headStyles: {
      fillColor: [41, 50, 65],
      textColor: 255,
      fontStyle: "bold",
      fontSize: 7,
    },
    alternateRowStyles: { fillColor: [245, 245, 250] },
    columnStyles: colStyles,
  });

  const filename = `Class-Report_${sanitize(input.section.name)}_${sanitize(input.section.batch)}.pdf`;
  doc.save(filename);
}
