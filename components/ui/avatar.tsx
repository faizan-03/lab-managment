import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Avatar
 *
 * Falls back to initials on a colour derived from the name, so a list of people
 * is scannable even when nobody has uploaded a picture — which is everybody,
 * today. The hue is a hash of the name, so the same person is the same colour
 * everywhere without storing anything.
 */
const SIZES = { sm: "h-7 w-7 text-[10px]", md: "h-9 w-9 text-xs", lg: "h-12 w-12 text-sm" };

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function hue(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return h;
}

export function Avatar({
  name,
  src,
  size = "md",
  className,
}: {
  name: string;
  src?: string | null;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const h = hue(name);
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold",
        "ring-1 ring-inset ring-white/10",
        SIZES[size],
        className,
      )}
      style={
        src
          ? undefined
          : { backgroundColor: `hsl(${h} 45% 22%)`, color: `hsl(${h} 70% 75%)` }
      }
      role="img"
      aria-label={name}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" />
      ) : (
        initials(name)
      )}
    </span>
  );
}
