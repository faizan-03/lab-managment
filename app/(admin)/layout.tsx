import { redirect } from "next/navigation";
import { Sidebar } from "@/components/nav/sidebar";
import { getSession } from "@/lib/auth/session";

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
    <div className="flex h-screen overflow-hidden bg-[--color-background]">
      <Sidebar role={session.role} isVerified={session.isVerified ?? false} />
      <main className="flex-1 overflow-y-auto">
        {/* Mobile top bar */}
        <div className="flex items-center h-14 px-4 md:hidden sticky top-0 z-30 border-b border-[--color-border] bg-[--color-background]/90 backdrop-blur-sm">
          <span className="ml-12 text-sm font-semibold tracking-wide" style={{ color: "var(--sidebar-text-bright)" }}>LabTrack — {session.role === "ADMIN" ? "Admin" : "Lab Attendant"}</span>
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
