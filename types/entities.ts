/**
 * Canonical entity type definitions shared across the application.
 *
 * Import from here (or re-exports in @/hooks/useAdminData) rather than
 * redefining the same shapes inline in individual page files.
 */

// ── Shared ────────────────────────────────────────────────────────────────────

/** Lab section (admin + classadmin + task creation) */
export type Section = {
    id: string;
    name: string;
    batch: string;
    created_at?: string;
};

// ── Admin ─────────────────────────────────────────────────────────────────────

/** Full user record returned by admin APIs */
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

export type UserRole = "STUDENT" | "CLASSADMIN" | "ADMIN";

/** Admin task record */
export type AdminTask = {
    id: string;
    title: string;
    description: string | null;
    deadline: string;
    guidelines: string | null;
    created_at: string;
};

export type TaskWithSections = AdminTask & {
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
    payload: unknown;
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

export type PageVisit = {
    id: string;
    page: string;
    visitor_id: string | null;
    visitor_name: string | null;
    visitor_role: string | null;
    ip_address: string;
    user_agent: string | null;
    created_at: string;
};

export type Pagination = {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
};

// ── ClassAdmin ────────────────────────────────────────────────────────────────

/** Student record as returned by classadmin APIs */
export type Student = {
    id: string;
    name: string;
    email: string;
    roll_number: string | null;
    whatsapp_number?: string | null;
    is_active?: boolean;
};

// ── Student (portal) ──────────────────────────────────────────────────────────

/** Task as seen by a student — includes submission status and score */
export type StudentTask = {
    id: string;
    title: string;
    description: string | null;
    deadline: string | null;
    guidelines: string | null;
    created_at: string;
    status: "PENDING" | "COMPLETE" | "INCOMPLETE";
    score: number | null;
};

export type TaskStatus = "PENDING" | "COMPLETE" | "INCOMPLETE";
