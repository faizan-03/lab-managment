import * as React from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * BrandMark
 *
 * One mark, two sizes. `lg` is the signed-out hero on the login panel; `sm` is
 * the inline lockup that takes its place once the panel is hidden on mobile
 * and on the setup screens.
 *
 * The wordmark is deliberately not an `h1`: every auth screen already has a
 * real heading that says what the page is for, and two competing `h1`s make
 * the page harder to navigate with a screen reader, not easier.
 */
function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("font-bold tracking-tight text-[--color-foreground]", className)}>
      Lab{" "}
      <span className="bg-linear-to-r from-[hsl(var(--accent-role))] to-[hsl(var(--info))] bg-clip-text text-transparent">
        Track
      </span>
    </span>
  );
}

export function BrandMark({
  size = "sm",
  className,
}: {
  size?: "sm" | "lg";
  className?: string;
}) {
  if (size === "lg") {
    return (
      <div className={cn("flex flex-col items-center text-center", className)}>
        <div className="relative mb-7">
          {/* A ring of light behind the mark — depth in a dark UI comes from
              something getting brighter, not from a heavier shadow. */}
          <div
            aria-hidden
            className="absolute -inset-3 rounded-full bg-linear-to-br from-[hsl(var(--accent-role)/0.45)] via-[hsl(var(--accent-role)/0.25)] to-[hsl(var(--info)/0.4)] blur-2xl"
          />
          <div className="relative rounded-full p-1 bg-linear-to-br from-[hsl(var(--accent-role))] via-[hsl(var(--accent-role)/0.7)] to-[hsl(var(--info))]">
            <Image
              src="/logo.jpeg"
              alt="LabTrack Logo"
              width={150}
              height={150}
              className="rounded-full bg-[hsl(var(--background))] object-cover"
              style={{ mixBlendMode: "lighten" }}
              priority
            />
          </div>
        </div>

        <Wordmark className="text-3xl" />
        <p className="t-body mt-2 text-[--color-muted-foreground]">
          University of Gujrat — CS Lab Portal
        </p>
      </div>
    );
  }

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <Image
        src="/logo.jpeg"
        alt="LabTrack Logo"
        width={40}
        height={40}
        className="rounded-xl ring-1 ring-inset ring-white/10"
      />
      <div className="min-w-0">
        <Wordmark className="block text-sm leading-none" />
        <p className="t-caption mt-1 leading-none">University of Gujrat</p>
      </div>
    </div>
  );
}
