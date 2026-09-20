"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { X, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { EASE_OUT } from "@/lib/ui/motion";
import type { TourStep } from "@/lib/ui/tour";

/**
 * GuidedTour
 *
 * A spotlight walkthrough that can move between pages.
 *
 * Two decisions worth knowing about:
 *
 * 1. The highlighted element is never touched. The previous attempt lifted the
 *    target with `position: relative; z-index: 9999`, which cannot work: an
 *    element inside a transformed ancestor — and framer-motion transforms most
 *    of this app — is trapped in that ancestor's stacking context and stays
 *    behind the overlay no matter how high its z-index. Here the dimming is a
 *    single enormous `box-shadow` spread on a ring positioned over the target,
 *    so the "hole" is a hole in the overlay rather than a raised element. It
 *    works regardless of where the target sits in the tree.
 *
 * 2. Clicking the backdrop does nothing. Dismissing a first-run tour with a
 *    stray click, with no way back, is how people end up never seeing it.
 *    Leaving is explicit: the close button, Skip, or Escape.
 */

/** Breathing room between the target's edge and the cut-out. */
const SPOT_PAD = 6;
/** Gap between the cut-out and the card. */
const GAP = 16;
/** Keep the card this far from the viewport edge. */
const MARGIN = 16;
const CARD_MAX = 380;
/** How long to wait for a target to appear after a route change. */
const TARGET_TIMEOUT_MS = 3500;

type Rect = { top: number; left: number; width: number; height: number };

function sameRect(a: Rect | null, b: Rect | null) {
  if (!a || !b) return a === b;
  return (
    Math.round(a.top) === Math.round(b.top) &&
    Math.round(a.left) === Math.round(b.left) &&
    Math.round(a.width) === Math.round(b.width) &&
    Math.round(a.height) === Math.round(b.height)
  );
}

/**
 * Tracks the on-screen box of the current step's target.
 *
 * Polls on animation frames rather than subscribing to scroll/resize, because
 * the things that actually move a target here are route changes, entrance
 * animations and lazy data — none of which fire a scroll or resize event.
 * One `getBoundingClientRect` per frame is not a cost worth optimising away.
 *
 * Returns `null` for "no spotlight": no selector, the element never arrived, or
 * it is off-screen — which is the normal case on mobile, where the sidebar is
 * translated out of view and highlighting it would point at nothing.
 */
function useTargetRect(selector: string | undefined, stepKey: string) {
  const [rect, setRect] = React.useState<Rect | null>(null);
  const [resolved, setResolved] = React.useState(false);

  React.useEffect(() => {
    setResolved(false);
    setRect(null);

    if (!selector) {
      setResolved(true);
      return;
    }

    let raf = 0;
    let scrolled = false;
    const start = performance.now();

    const tick = () => {
      const el = document.querySelector(selector);
      if (el) {
        if (!scrolled) {
          scrolled = true;
          // "nearest" is a no-op when the element is already visible, so a step
          // on something in view does not yank the page around.
          el.scrollIntoView({ block: "nearest", inline: "nearest" });
        }
        const r = el.getBoundingClientRect();
        const onScreen =
          r.width > 0 &&
          r.height > 0 &&
          r.right > 0 &&
          r.bottom > 0 &&
          r.left < window.innerWidth &&
          r.top < window.innerHeight;

        if (onScreen) {
          const next = { top: r.top, left: r.left, width: r.width, height: r.height };
          setRect((prev) => (sameRect(prev, next) ? prev : next));
          setResolved(true);
        } else if (performance.now() - start > TARGET_TIMEOUT_MS) {
          setResolved(true);
        }
      } else if (performance.now() - start > TARGET_TIMEOUT_MS) {
        setResolved(true);
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [selector, stepKey]);

  return { rect, resolved };
}

/** Places the card beside the cut-out, flipping to whichever side it fits. */
function placeCard(
  rect: Rect | null,
  preferred: TourStep["placement"],
  card: { width: number; height: number },
): { top: number; left: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  if (!rect) {
    return {
      top: Math.max(MARGIN, (vh - card.height) / 2),
      left: Math.max(MARGIN, (vw - card.width) / 2),
    };
  }

  const spot = {
    top: rect.top - SPOT_PAD,
    left: rect.left - SPOT_PAD,
    right: rect.left + rect.width + SPOT_PAD,
    bottom: rect.top + rect.height + SPOT_PAD,
  };

  const fits = {
    right: vw - spot.right - GAP - MARGIN >= card.width,
    left: spot.left - GAP - MARGIN >= card.width,
    bottom: vh - spot.bottom - GAP - MARGIN >= card.height,
    top: spot.top - GAP - MARGIN >= card.height,
  };

  const order = (["right", "bottom", "left", "top"] as const).filter((s) => s !== preferred);
  const side = [preferred, ...order].find((s) => s && fits[s]) ?? null;

  let top: number;
  let left: number;

  switch (side) {
    case "right":
      left = spot.right + GAP;
      top = rect.top + rect.height / 2 - card.height / 2;
      break;
    case "left":
      left = spot.left - GAP - card.width;
      top = rect.top + rect.height / 2 - card.height / 2;
      break;
    case "bottom":
      top = spot.bottom + GAP;
      left = rect.left + rect.width / 2 - card.width / 2;
      break;
    case "top":
      top = spot.top - GAP - card.height;
      left = rect.left + rect.width / 2 - card.width / 2;
      break;
    default:
      // Nothing fits beside it — centre the card and let the ring carry the
      // pointing. Better than wedging it half off-screen.
      top = (vh - card.height) / 2;
      left = (vw - card.width) / 2;
  }

  return {
    top: Math.min(Math.max(top, MARGIN), Math.max(MARGIN, vh - card.height - MARGIN)),
    left: Math.min(Math.max(left, MARGIN), Math.max(MARGIN, vw - card.width - MARGIN)),
  };
}

export function GuidedTour({
  steps,
  accentClass,
  onFinish,
}: {
  steps: TourStep[];
  /**
   * The portal's accent utility. Required because this renders through a React
   * portal into document.body, which sits outside the layout that sets
   * `--accent-role` — without it an instructor's amber tour comes out indigo.
   */
  accentClass: string;
  /** `done` when the user reached the end, `skipped` when they left early. */
  onFinish: (reason: "done" | "skipped") => void;
}) {
  const [index, setIndex] = React.useState(0);
  const [mounted, setMounted] = React.useState(false);
  const [pos, setPos] = React.useState<{ top: number; left: number } | null>(null);
  const cardRef = React.useRef<HTMLDivElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const reduce = useReducedMotion();

  const step = steps[Math.min(index, steps.length - 1)];
  const isLast = index >= steps.length - 1;
  const { rect, resolved } = useTargetRect(step?.target, step?.id ?? "");

  React.useEffect(() => setMounted(true), []);

  // Move to the step's page before it is described.
  React.useEffect(() => {
    if (step?.route && pathname !== step.route) router.push(step.route);
  }, [step?.route, pathname, router]);

  const next = React.useCallback(() => {
    if (isLast) onFinish("done");
    else setIndex((i) => i + 1);
  }, [isLast, onFinish]);

  const prev = React.useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);
  const skip = React.useCallback(() => onFinish("skipped"), [onFinish]);

  // Position the card once it has a measurable height, and keep it beside the
  // target as that target settles.
  React.useLayoutEffect(() => {
    if (!mounted || !resolved) return;
    const el = cardRef.current;
    if (!el) return;
    const width = Math.min(CARD_MAX, window.innerWidth - MARGIN * 2);
    const nextPos = placeCard(rect, step?.placement, { width, height: el.offsetHeight });
    setPos((p) =>
      p && Math.round(p.top) === Math.round(nextPos.top) && Math.round(p.left) === Math.round(nextPos.left)
        ? p
        : nextPos,
    );
  }, [mounted, resolved, rect, step?.placement, step?.id, index]);

  // Keyboard: move with the arrows, leave with Escape. Tab is trapped inside
  // the card so focus cannot wander onto the page the overlay is covering.
  React.useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        skip();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prev();
      } else if (e.key === "Tab") {
        const card = cardRef.current;
        if (!card) return;
        const focusable = card.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;
        if (e.shiftKey && (active === first || active === card)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [next, prev, skip]);

  // Announce each step to a screen reader by moving focus to the card.
  React.useEffect(() => {
    cardRef.current?.focus({ preventScroll: true });
  }, [index]);

  // The page behind must not scroll under the overlay.
  React.useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  if (!mounted || !step) return null;

  const cardWidth = Math.min(CARD_MAX, window.innerWidth - MARGIN * 2);
  const pct = ((index + 1) / steps.length) * 100;

  return createPortal(
    <AnimatePresence>
      <motion.div
        key="tour"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={reduce ? { duration: 0 } : { duration: 0.25, ease: EASE_OUT }}
        className={accentClass}
      >
        {/* Swallows every click on the page underneath. Deliberately inert —
            leaving the tour is an explicit choice, not a stray click. */}
        <div className="fixed inset-0 z-[9998]" aria-hidden />

        {rect ? (
          <motion.div
            aria-hidden
            className="pointer-events-none fixed z-[9999] rounded-xl"
            initial={false}
            animate={{
              top: rect.top - SPOT_PAD,
              left: rect.left - SPOT_PAD,
              width: rect.width + SPOT_PAD * 2,
              height: rect.height + SPOT_PAD * 2,
            }}
            transition={reduce ? { duration: 0 } : { duration: 0.35, ease: EASE_OUT }}
            style={{
              boxShadow:
                "0 0 0 2px hsl(var(--accent-role)), 0 0 0 6px hsl(var(--accent-role) / 0.22), 0 0 0 9999px hsl(224 42% 4% / 0.74)",
            }}
          />
        ) : (
          <div
            aria-hidden
            className="pointer-events-none fixed inset-0 z-[9999]"
            style={{ background: "hsl(224 42% 4% / 0.74)" }}
          />
        )}

        {/* Card */}
        <motion.div
          ref={cardRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="tour-title"
          aria-describedby="tour-body"
          tabIndex={-1}
          className="elev-4 fixed z-[10000] overflow-hidden rounded-2xl border border-[--color-border] bg-[hsl(var(--surface-2))] outline-none"
          style={{ width: cardWidth, top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}
          initial={reduce ? false : { opacity: 0, scale: 0.97 }}
          animate={{ opacity: pos ? 1 : 0, scale: 1 }}
          transition={reduce ? { duration: 0 } : { duration: 0.22, ease: EASE_OUT }}
        >
          {/* Accent edge: the card belongs to the portal it is explaining. */}
          <div className="grad-accent h-1 w-full" aria-hidden />

          <div className="space-y-4 p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[hsl(var(--accent-role))]">
                  Step {index + 1} of {steps.length}
                </p>
                <h2 id="tour-title" className="t-h2 text-[--color-foreground]">
                  {step.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={skip}
                aria-label="Close tour"
                className="-mr-1 -mt-1 shrink-0 rounded-md p-1 text-[--color-muted-foreground] transition-colors hover:bg-[hsl(var(--surface-3))] hover:text-[--color-foreground]"
              >
                <X size={16} />
              </button>
            </div>

            <p id="tour-body" className="t-body text-[--color-muted-foreground]">
              {step.body}
            </p>

            <Progress value={pct} size="sm" label={`Tour progress: step ${index + 1} of ${steps.length}`} />

            <div className="flex items-center justify-between gap-3 pt-0.5">
              <button
                type="button"
                onClick={skip}
                className="text-xs font-medium text-[--color-muted-foreground] underline-offset-4 transition-colors hover:text-[--color-foreground] hover:underline"
              >
                {index === 0 ? "Not now" : "Skip tour"}
              </button>

              <div className="flex items-center gap-2">
                {index > 0 && (
                  <Button size="sm" variant="outline" onClick={prev} className="gap-1">
                    <ChevronLeft size={13} />
                    Back
                  </Button>
                )}
                <Button size="sm" onClick={next} className="gap-1">
                  {index === 0 ? "Take the tour" : isLast ? "Finish" : "Next"}
                  {!isLast && <ChevronRight size={13} />}
                </Button>
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>,
    document.body,
  );
}
