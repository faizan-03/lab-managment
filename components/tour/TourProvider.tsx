"use client";

import * as React from "react";
import { GuidedTour } from "./GuidedTour";
import { tourFor, tourStorageKey, type TourStep } from "@/lib/ui/tour";
import { accentClassFor } from "@/lib/ui/roles";

/**
 * TourProvider
 *
 * Decides whether the walkthrough runs, and lets anything inside the portal
 * start it again.
 *
 * First-run state is a `localStorage` flag rather than a column on the user.
 * That is deliberate: whether someone has watched a walkthrough is a property
 * of the browser they are sitting at, not a fact about them worth storing
 * server-side, and getting it wrong costs one skippable card. Everything the
 * tour *says* comes from the role on the session, which is not guessable from
 * the client.
 *
 * It is keyed per user, so an instructor and a student sharing a lab machine do
 * not inherit each other's "already seen it".
 */

type TourContextValue = {
  /** Start (or restart) the walkthrough. */
  start: () => void;
  /** False when this role has no script — hide the entry point rather than
   *  offering a tour that opens and immediately closes. */
  available: boolean;
};

const TourContext = React.createContext<TourContextValue>({
  start: () => {},
  available: false,
});

export function useTour() {
  return React.useContext(TourContext);
}

export function TourProvider({
  userId,
  role,
  children,
}: {
  userId: string;
  role: string;
  children: React.ReactNode;
}) {
  const steps: TourStep[] = React.useMemo(() => tourFor(role), [role]);
  const [active, setActive] = React.useState(false);

  // First run. Delayed a beat so the tour opens onto a painted page rather than
  // spotlighting a skeleton.
  React.useEffect(() => {
    if (steps.length === 0) return;
    let seen = true;
    try {
      seen = localStorage.getItem(tourStorageKey(userId)) !== null;
    } catch {
      // Private browsing or blocked storage: treat as seen. Re-running the tour
      // on every single page load would be far worse than never running it.
    }
    if (seen) return;
    const timer = setTimeout(() => setActive(true), 700);
    return () => clearTimeout(timer);
  }, [steps.length, userId]);

  const start = React.useCallback(() => {
    if (steps.length > 0) setActive(true);
  }, [steps.length]);

  const finish = React.useCallback(
    (reason: "done" | "skipped") => {
      setActive(false);
      try {
        localStorage.setItem(tourStorageKey(userId), reason);
      } catch {
        // Nothing to do — the tour simply offers itself again next time.
      }
    },
    [userId],
  );

  const value = React.useMemo(
    () => ({ start, available: steps.length > 0 }),
    [start, steps.length],
  );

  return (
    <TourContext.Provider value={value}>
      {children}
      {active && (
        <GuidedTour steps={steps} accentClass={accentClassFor(role)} onFinish={finish} />
      )}
    </TourContext.Provider>
  );
}
