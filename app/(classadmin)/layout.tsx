import { Sidebar } from "@/components/nav/sidebar";

export default function ClassAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-screen overflow-hidden bg-[--color-background]">
      <Sidebar role="CLASSADMIN" />
      <main className="flex-1 overflow-y-auto">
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
