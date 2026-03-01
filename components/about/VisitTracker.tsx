"use client";

import { useEffect } from "react";

/** Silently records a visit to the developer page on mount. */
export function VisitTracker() {
  useEffect(() => {
    fetch("/api/about/visit", { method: "POST" }).catch(() => {});
  }, []);
  return null;
}
