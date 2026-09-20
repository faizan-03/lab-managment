"use client";

import * as React from "react";
import { Modal } from "@/components/ui/modal";
import { SimpleMarkdown } from "./SimpleMarkdown";

/**
 * The AI's working for one student, in an overlay. Long — so the body scrolls
 * rather than the page, and the student's name stays in the header.
 */
export function AiReportModal({
  report,
  onClose,
}: {
  report: { name: string; report: string } | null;
  onClose: () => void;
}) {
  if (!report) return null;

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`AI report — ${report.name}`}
      description="How the evaluator reached its suggestion. You can still change the mark."
      maxWidth="max-w-2xl"
    >
      <div className="max-h-[70vh] overflow-y-auto pr-1">
        <SimpleMarkdown text={report.report} />
      </div>
    </Modal>
  );
}
