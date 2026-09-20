"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { rise, stagger } from "@/lib/ui/motion";
import { cn } from "@/lib/utils";

/**
 * AuthPanel / AuthPanelItem
 *
 * The entrance for an auth screen. `AuthPanel` is the stagger parent;
 * everything that should arrive in sequence is an `AuthPanelItem` somewhere
 * beneath it — variant context passes through ordinary elements, so the items
 * do not have to be direct children.
 *
 * Both collapse to a plain `div` when the user has asked for reduced motion.
 * The CSS honours the setting already, but JS animation does not, so the gate
 * has to be here.
 */
export function AuthPanel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduce = useReducedMotion();

  if (reduce) return <div className={cn(className)}>{children}</div>;

  return (
    <motion.div
      className={cn(className)}
      variants={stagger}
      initial="hidden"
      animate="show"
    >
      {children}
    </motion.div>
  );
}

export function AuthPanelItem({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduce = useReducedMotion();

  if (reduce) return <div className={cn(className)}>{children}</div>;

  return (
    <motion.div className={cn(className)} variants={rise}>
      {children}
    </motion.div>
  );
}
