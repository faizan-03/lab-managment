import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Natural-sort comparator for roll numbers of any format.
 *
 * Splits each string into alternating numeric / non-numeric segments and
 * compares digit runs as integers and text runs lexicographically.
 * This correctly orders both zero-padded ("22021519-005") and non-padded
 * ("22021519-5") sequences, as well as mixed formats.
 *
 * Null values always sort after all non-null values.
 *
 * @example
 *   ["22021519-010", "22021519-2", "22021519-100"]
 *     .sort(compareRollNumbers)
 *   // → ["22021519-2", "22021519-010", "22021519-100"]
 */
export function compareRollNumbers(
  a: string | null | undefined,
  b: string | null | undefined,
): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;

  // Split into alternating text / digit segments
  const re = /(\d+)|(\D+)/g;
  const segsA = a.match(re) ?? [];
  const segsB = b.match(re) ?? [];
  const len   = Math.max(segsA.length, segsB.length);

  for (let i = 0; i < len; i++) {
    const sa = segsA[i] ?? "";
    const sb = segsB[i] ?? "";
    const na = parseInt(sa, 10);
    const nb = parseInt(sb, 10);

    if (!isNaN(na) && !isNaN(nb)) {
      if (na !== nb) return na - nb;
    } else {
      const cmp = sa.localeCompare(sb);
      if (cmp !== 0) return cmp;
    }
  }

  return 0;
}
