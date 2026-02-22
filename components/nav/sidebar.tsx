"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard, ClipboardList, CalendarDays, User,
  BarChart3, FileText, Users, Settings, LogOut,
  BookOpen, ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";

type NavItem = {
  href:  string;
  label: string;
  icon:  React.ReactNode;
  locked?: boolean;
};

interface SidebarProps {
  role:       "STUDENT" | "CLASSADMIN" | "ADMIN";
  isVerified?: boolean;
}

const studentNav: NavItem[] = [
  { href: "/student/dashboard",   label: "Dashboard",  icon: <LayoutDashboard size={18} /> },
  { href: "/student/tasks",       label: "Tasks",       icon: <BookOpen size={18} /> },
  { href: "/student/attendance",  label: "Attendance",  icon: <CalendarDays size={18} /> },
  { href: "/student/task-report", label: "Task Report", icon: <FileText size={18} /> },
  { href: "/student/profile",     label: "Profile",     icon: <User size={18} /> },
];

const classadminNav: NavItem[] = [
  { href: "/classadmin/dashboard",            label: "Dashboard",       icon: <LayoutDashboard size={18} /> },
  { href: "/classadmin/attendance/mark",      label: "Mark Attendance", icon: <CalendarDays size={18} /> },
  { href: "/classadmin/attendance/requests",  label: "Attendance Req.", icon: <ClipboardList size={18} /> },
  { href: "/classadmin/students/requests",    label: "Student Req.",    icon: <Users size={18} /> },
];

const adminNav: NavItem[] = [
  { href: "/admin/dashboard",    label: "Dashboard",  icon: <LayoutDashboard size={18} /> },
  { href: "/admin/students",     label: "Students",   icon: <Users size={18} /> },
  { href: "/admin/sections",     label: "Sections",   icon: <Settings size={18} /> },
  { href: "/admin/tasks/create", label: "Tasks",      icon: <BookOpen size={18} /> },
  { href: "/admin/requests",     label: "Requests",   icon: <ClipboardList size={18} /> },
  { href: "/admin/audit-logs",   label: "Audit Logs", icon: <FileText size={18} /> },
  { href: "/admin/analytics",    label: "Analytics",  icon: <BarChart3 size={18} /> },
];

const navByRole: Record<SidebarProps["role"], NavItem[]> = {
  STUDENT:    studentNav,
  CLASSADMIN: classadminNav,
  ADMIN:      adminNav,
};

const roleLabel: Record<SidebarProps["role"], string> = {
  STUDENT:    "Student",
  CLASSADMIN: "Class Admin",
  ADMIN:      "Admin",
};

export function Sidebar({ role, isVerified = true }: SidebarProps) {
  const pathname = usePathname();
  const router   = useRouter();
  const items    = navByRole[role];

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    toast.success("Logged out");
    router.push("/login");
  }

  return (
    <aside className="flex h-full w-56 flex-col border-r border-[--color-border] bg-[--color-card]">
      {/* Brand */}
      <div className="flex items-center gap-2 border-b border-[--color-border] px-4 py-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[--color-primary] text-[--color-primary-foreground] text-sm font-bold">
          LM
        </div>
        <div>
          <p className="text-sm font-semibold">Lab Mgmt</p>
          <p className="text-xs text-[--color-muted-foreground]">{roleLabel[role]}</p>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto p-2 space-y-0.5">
        {items.map((item) => {
          const isLocked  = role === "STUDENT" && !isVerified && item.href !== "/student/profile";
          const isActive  = pathname === item.href || pathname.startsWith(item.href + "/");

          return (
            <Link
              key={item.href}
              href={isLocked ? "#" : item.href}
              title={isLocked ? "Email verification required" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                isActive
                  ? "bg-[--color-primary] text-[--color-primary-foreground]"
                  : "text-[--color-muted-foreground] hover:bg-[--color-accent] hover:text-[--color-accent-foreground]",
                isLocked && "opacity-50 cursor-not-allowed",
              )}
              onClick={isLocked ? (e) => e.preventDefault() : undefined}
            >
              {item.icon}
              <span className="flex-1">{item.label}</span>
              {isLocked && (
                <span className="text-[10px] border border-current rounded px-1 opacity-70">
                  🔒
                </span>
              )}
              {isActive && !isLocked && <ChevronRight size={14} />}
            </Link>
          );
        })}
      </nav>

      {/* Logout */}
      <div className="border-t border-[--color-border] p-2">
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start gap-3 text-[--color-muted-foreground]"
          onClick={handleLogout}
        >
          <LogOut size={16} />
          Sign Out
        </Button>
      </div>
    </aside>
  );
}
