import { Sidebar } from "@/components/nav/sidebar";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-screen overflow-hidden bg-[--color-background]">
      <Sidebar role="ADMIN" />
      <main className="flex-1 overflow-y-auto">
        {/* Subtle dot-grid texture overlay */}
        <div
          className="min-h-full p-6"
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
