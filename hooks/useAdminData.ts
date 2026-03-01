import { useApi } from "./useApi";
import type {
  Section,
  User,
  UserRole,
  AdminTask as Task,
  TaskWithSections,
  StudentRequest,
  CorrectionRequest,
  AuditLog,
  PageVisit,
  Pagination,
} from "@/types/entities";

// Re-export types so existing imports like:
//   import { useSections, type Section } from "@/hooks/useAdminData"
// continue to work without changes.
export type {
  Section,
  User,
  UserRole,
  Task,
  TaskWithSections,
  StudentRequest,
  CorrectionRequest,
  AuditLog,
  PageVisit,
  Pagination,
};

// ── Hooks ──────────────────────────────────────────────────────────────────────

export function useSections() {
  return useApi<{ sections: Section[] }>(
    async () => {
      const res = await fetch("/api/admin/sections");
      if (!res.ok) throw new Error("Failed to load sections");
      return res.json();
    },
    {
      cacheKey: "admin-sections",
      cacheDuration: 5 * 60 * 1000, // 5 minutes (rarely changes)
    },
  );
}

export function useStudents(sectionId?: string | null) {
  return useApi<{ users: User[] }>(
    async () => {
      const url = sectionId
        ? `/api/admin/students?sectionId=${encodeURIComponent(sectionId)}`
        : "/api/admin/students";
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to load students");
      return res.json();
    },
    {
      cacheKey: `admin-students-${sectionId || "all"}`,
      cacheDuration: 2 * 60 * 1000, // 2 minutes
      enabled: true,
    },
  );
}

export function useTasks(status?: "active" | "expired") {
  return useApi<{ tasks: TaskWithSections[] }>(
    async () => {
      // Fetch tasks (server should handle marking overdue)
      const res = await fetch("/api/admin/tasks/ongoing");
      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(body.error ?? `HTTP ${res.status}`);
      }
      const data = await res.json();

      // Filter by status if provided
      if (status) {
        const now = new Date();
        const filtered = (data.tasks || []).filter((t: TaskWithSections) => {
          const deadline = new Date(t.deadline);
          return status === "active" ? deadline >= now : deadline < now;
        });
        return { tasks: filtered };
      }

      return data;
    },
    {
      cacheKey: `admin-tasks-${status || "all"}`,
      cacheDuration: 1 * 60 * 1000, // 1 minute
    },
  );
}

export function useRequests() {
  return useApi<{
    studentRequests: StudentRequest[];
    correctionRequests: CorrectionRequest[];
  }>(
    async () => {
      const res = await fetch("/api/admin/requests");
      if (!res.ok) throw new Error("Failed to load requests");
      return res.json();
    },
    {
      cacheKey: "admin-requests",
      cacheDuration: 30 * 1000, // 30 seconds (needs to be fresh)
    },
  );
}

export function useAuditLogs(limit = 100) {
  return useApi<{ logs: AuditLog[] }>(
    async () => {
      const res = await fetch(`/api/admin/audit-logs?limit=${limit}`);
      if (!res.ok) throw new Error("Failed to load audit logs");
      return res.json();
    },
    {
      cacheKey: `admin-audit-logs-${limit}`,
      cacheDuration: 1 * 60 * 1000, // 1 minute
    },
  );
}

export function useDeveloperPageVisits() {
  return useApi<{ visits: PageVisit[] }>(
    async () => {
      const res = await fetch("/api/admin/developer-page-visits");
      if (!res.ok) throw new Error("Failed to load developer page visits");
      return res.json();
    },
    {
      cacheKey: "admin-developer-page-visits",
      cacheDuration: 1 * 60 * 1000, // 1 minute
    },
  );
}
