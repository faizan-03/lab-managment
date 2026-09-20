/**
 * lib/ui/motion.ts
 *
 * Shared framer-motion variants.
 *
 * framer-motion has been a dependency all along and gone essentially unused,
 * which is part of why the interface reads as static. The point of putting the
 * variants here rather than inline is consistency: a list that staggers at one
 * speed on one page and another speed elsewhere feels careless in a way nobody
 * can name, but everybody notices.
 *
 * Durations and easings mirror the CSS custom properties in globals.css so
 * animation driven by JS and animation driven by CSS agree.
 *
 * Reduced motion: the CSS in globals.css already collapses transitions, but JS
 * animation ignores that, so components should gate on `useReducedMotion()`
 * from framer-motion. `instant` below is the fallback to swap in.
 */

import type { Variants, Transition } from "framer-motion";

// ── Timing, matching the CSS tokens ───────────────────────────────────────────

export const DUR = { fast: 0.12, base: 0.2, slow: 0.32 } as const;

/** Decelerates hard. Reads as responsive rather than floaty. */
export const EASE_OUT = [0.16, 1, 0.3, 1] as const;
export const EASE_IN_OUT = [0.65, 0, 0.35, 1] as const;

export const transition: Transition = { duration: DUR.base, ease: EASE_OUT };
export const fastTransition: Transition = { duration: DUR.fast, ease: EASE_OUT };

/** Swap in when the user has asked for reduced motion. */
export const instant: Transition = { duration: 0 };

// ── Entrances ─────────────────────────────────────────────────────────────────

/** Plain fade. For anything where movement would be noise. */
export const fade: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition },
};

/**
 * Fade plus a short lift. The default entrance for cards and panels.
 *
 * 6px, not 20: a large travel distance turns a page load into a performance
 * and delays the moment the content is readable.
 */
export const rise: Variants = {
  hidden: { opacity: 0, y: 6 },
  show: { opacity: 1, y: 0, transition },
};

/** Entrance for a dialog: rises and settles from slightly under scale. */
export const dialog: Variants = {
  hidden: { opacity: 0, y: 8, scale: 0.98 },
  show: { opacity: 1, y: 0, scale: 1, transition },
  exit: { opacity: 0, y: 4, scale: 0.99, transition: fastTransition },
};

/** Slides in from the leading edge — drawers and mobile navigation. */
export const slideIn: Variants = {
  hidden: { opacity: 0, x: -12 },
  show: { opacity: 1, x: 0, transition },
  exit: { opacity: 0, x: -8, transition: fastTransition },
};

// ── Lists ─────────────────────────────────────────────────────────────────────

/**
 * Parent of a staggered list. Children use `rise`.
 *
 * 0.03s between items and capped by `staggerChildren` alone: on a 60-row table
 * a longer delay means the last row arrives a noticeable moment after the
 * first, which looks broken rather than considered. Short and uniform reads as
 * one motion.
 */
export const stagger: Variants = {
  hidden: {},
  show: {
    transition: { staggerChildren: 0.03, delayChildren: 0.02 },
  },
};

/** For counts and figures that update in place. */
export const pop: Variants = {
  hidden: { opacity: 0, scale: 0.96 },
  show: { opacity: 1, scale: 1, transition: fastTransition },
};

// ── Interaction ───────────────────────────────────────────────────────────────

/** Press feedback. Subtle enough to feel physical, not bouncy. */
export const press = {
  whileTap: { scale: 0.985 },
  transition: fastTransition,
} as const;

/** Lift on hover, for cards that behave as a single target. */
export const liftOnHover = {
  whileHover: { y: -2 },
  transition: fastTransition,
} as const;
