import { Sidebar } from "@/components/nav/sidebar";
import { getSession } from "@/lib/auth/session";
import { isWrapUpEnabledFor } from "@/lib/services/wrapUpService";
import { dashboardPathFor } from "@/lib/auth/dashboard";
import { redirect } from "next/navigation";

export default async function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  // Only students belong here. Anyone else is sent to their own area rather
  // than rendering a portal whose every API call will refuse them — which is
  // what a wrong redirect used to look like: a wall of "Connection Error".
  if (session.role !== "STUDENT") redirect(dashboardPathFor(session.role));
  // Resolved server-side so the tab never flashes in before being hidden.
  const wrapUpEnabled = await isWrapUpEnabledFor(session.userId);
  return (
    <div className="flex h-screen overflow-hidden bg-[--color-background]">
      <Sidebar role="STUDENT" isVerified={session.isVerified} wrapUpEnabled={wrapUpEnabled} />
      <main className="flex-1 overflow-y-auto">
        {/* Mobile top bar */}
        <div className="flex items-center h-14 px-4 md:hidden sticky top-0 z-30 border-b border-[--color-border] bg-[--color-background]/90 backdrop-blur-sm">
          <span className="ml-12 text-sm font-semibold tracking-wide" style={{ color: "var(--sidebar-text-bright)" }}>LabTrack — Student</span>
        </div>
        <div
          className="min-h-full p-3 sm:p-6"
          style={{
            backgroundImage:
              "radial-gradient(circle, hsl(220 16% 22% / 0.6) 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        >
          {children}
        </div>
      </main>
    </div>
  );
}
