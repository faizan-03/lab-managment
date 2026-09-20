import { redirect } from "next/navigation";
import { cn } from "@/lib/utils";
import { Sidebar, roleAccentClass } from "@/components/nav/sidebar";
import { getSession } from "@/lib/auth/session";
import { TourProvider } from "@/components/tour/TourProvider";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  // Attendants share these screens; each page's data is scoped server-side.
  if (session.role !== "ADMIN" && session.role !== "LAB_ATTENDANT") {
    redirect("/unauthorized");
  }
  return (
    <TourProvider userId={session.userId} role={session.role}>
      <div className={cn(roleAccentClass[session.role as "ADMIN" | "LAB_ATTENDANT"], "flex h-screen overflow-hidden bg-[--color-background]")}>
        <Sidebar role={session.role} isVerified={session.isVerified ?? false} />
        <main className="flex-1 overflow-y-auto">
          {/* Mobile top bar */}
          <div className="sticky top-0 z-30 flex h-14 items-center border-b border-[--color-border] bg-[hsl(var(--background)/0.85)] px-4 backdrop-blur-md md:hidden">
            <span className="ml-12 text-sm font-semibold tracking-wide" style={{ color: "var(--sidebar-text-bright)" }}>LabTrack — {session.role === "ADMIN" ? "Admin" : "Lab Attendant"}</span>
          </div>
          {/* Subtle dot-grid texture overlay */}
          <div
            className="mx-auto min-h-full w-full max-w-[1400px] p-4 sm:p-6 lg:p-8"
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
    </TourProvider>
  );
}
