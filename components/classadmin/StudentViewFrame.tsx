"use client";

import * as React from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, UserRound } from "lucide-react";
import { rise } from "@/lib/ui/motion";

/**
 * StudentViewFrame
 *
 * A class admin wears two hats, and the pages they use for each are otherwise
 * identical in shape: a list of sessions they mark for the class looks much
 * like the list of sessions they attended themselves. Being one tab off is
 * the difference between reading your own attendance and editing everyone's.
 *
 * The student-view routes render the student portal's own screens, so their
 * headers are not ours to change. This strip sits above them and says, before
 * anything else is read, which of the two modes you are in.
 */
export function StudentViewFrame({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();

  return (
    <div className="space-y-5">
      <motion.aside
        variants={reduce ? undefined : rise}
        initial={reduce ? undefined : "hidden"}
        animate={reduce ? undefined : "show"}
        className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-[hsl(var(--accent-role)/0.3)] bg-[hsl(var(--accent-role)/0.08)] px-4 py-2.5"
      >
        <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[hsl(var(--accent-role))]">
          <UserRound size={14} aria-hidden />
          Student view
        </span>
        <p className="t-caption min-w-0">
          Your own record as a student — nothing here belongs to the class.
        </p>
        <Link
          href="/classadmin/dashboard"
          className="ml-auto inline-flex items-center gap-1 rounded-md text-[11px] font-medium text-[hsl(var(--accent-role))] transition-opacity hover:opacity-80"
        >
          Class duties
          <ArrowUpRight size={12} aria-hidden />
        </Link>
      </motion.aside>

      {children}
    </div>
  );
}
