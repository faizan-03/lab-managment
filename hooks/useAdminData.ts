import { useApi } from "./useApi";

// ── Types ──────────────────────────────────────────────────────────────────────

export type Section = {
  id: string;
  name: string;
  batch: string;
  created_at?: string;
};

export type User = {
  id: string;
  name: string;
  email: string;
  role: "STUDENT" | "CLASSADMIN" | "ADMIN";
  roll_number: string | null;
  section_id: string | null;
  whatsapp_number: string | null;
  is_active: boolean;
  is_verified: boolean;
  last_login_at: string | null;
  created_at: string;
};

export type Task = {
  id: string;
  title: string;
  description: string | null;
  deadline: string;
  guidelines: string | null;
  created_at: string;
};

export type TaskWithSections = Task & {
  sections: {
    sectionId: string;
    name: string;
    batch: string;
    total: number;
    complete: number;
    incomplete: number;
    pending: number;
  }[];
};

export type StudentRequest = {
  id: string;
  type: string;
  status: string;
  payload: any;
  submitter: { name: string; email: string };
  section: { name: string; batch: string };
};

export type CorrectionRequest = {
  id: string;
  requested_status: string;
  status: string;
  reason: string;
  expires_at: string;
  requestor: { name: string };
  subject: { name: string; roll_number: string | null };
  lab_session: { session_date: string; session_number: number };
};

export type AuditLog = {
  id: string;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  ip_address: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
  actor: {
    id: string;
    name: string;
    roll_number: string | null;
    role: string;
    section: { name: string } | null;
  } | null;
};

export type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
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
        ? `/api/admin/students?sectionId=${sectionId}`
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
      // First mark overdue (side effect)
      await fetch("/api/admin/tasks/ongoing", { method: "POST" }).catch(
        () => {},
      );

      // Then fetch
      const res = await fetch("/api/admin/tasks/ongoing");
      if (!res.ok) throw new Error("Failed to load tasks");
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
