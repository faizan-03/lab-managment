import { Sidebar } from "@/components/nav/sidebar";

export default function ClassAdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen bg-[--color-background]">
      <Sidebar role="CLASSADMIN" />
      <main className="flex-1 overflow-y-auto p-6">{children}</main>
    </div>
  );
}
