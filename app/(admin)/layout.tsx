import { redirect } from "next/navigation";
import { Sidebar } from "@/components/nav/sidebar";
import { getSession } from "@/lib/auth/session";
import { NotificationsCenter } from "@/components/shared/NotificationsCenter";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  return (
    <div className="flex h-screen overflow-hidden bg-[--color-background]">
      <Sidebar role="ADMIN" isVerified={session.isVerified ?? false} />
      <main className="flex-1 overflow-y-auto">
        {/* Mobile top bar spacer (hamburger button lives here) */}
        <div className="flex items-center justify-between h-14 px-4 md:hidden sticky top-0 z-30 border-b border-[--color-border] bg-[--color-background]/90 backdrop-blur-sm">
          <span className="ml-12 text-sm font-semibold tracking-wide" style={{ color: "var(--sidebar-text-bright)" }}>LabTrack — Admin</span>
          <NotificationsCenter role="admin" />
        </div>
        {/* Desktop notifications */}
        <div className="hidden md:flex justify-end p-4 sticky top-0 z-30 bg-[--color-background]/90 backdrop-blur-sm border-b border-[--color-border]">
          <NotificationsCenter role="admin" />
        </div>
        {/* Subtle dot-grid texture overlay */}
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
