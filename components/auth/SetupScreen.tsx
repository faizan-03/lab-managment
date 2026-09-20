import * as React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { AuthPanel, AuthPanelItem } from "./AuthPanel";
import { BrandMark } from "./BrandMark";
import { SetupProgress } from "./StepProgress";

/**
 * SetupScreen
 *
 * The three first-run screens are one sequence, so they are one layout: mark,
 * progress, heading, form. Sharing the frame is what makes the progress bar
 * believable — if each screen laid itself out differently the user would read
 * three unrelated pages rather than three steps of the same thing.
 *
 * Capped at `max-w-md`: a six-digit code stretched across a 27-inch monitor is
 * harder to fill in, not easier.
 */
export function SetupScreen({
  step,
  icon,
  title,
  description,
  children,
}: {
  step: 1 | 2 | 3;
  icon: React.ReactNode;
  title: React.ReactNode;
  description: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <AuthPanel className="mx-auto w-full max-w-md">
      <AuthPanelItem className="mb-7">
        <BrandMark />
      </AuthPanelItem>

      <AuthPanelItem className="mb-6">
        <SetupProgress current={step} />
      </AuthPanelItem>

      <AuthPanelItem className="mb-5">
        <div className="flex items-start gap-3">
          <span
            aria-hidden
            className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[hsl(var(--accent-role)/0.3)] bg-[hsl(var(--accent-role)/0.12)] text-[hsl(var(--accent-role))]"
          >
            {icon}
          </span>
          <PageHeader className="min-w-0 flex-1" title={title} description={description} />
        </div>
      </AuthPanelItem>

      <AuthPanelItem>
        <Card>
          <CardContent className="pt-5">{children}</CardContent>
        </Card>
      </AuthPanelItem>
    </AuthPanel>
  );
}
