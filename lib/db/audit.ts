/**
 * lib/db/audit.ts
 *
 * Centralized, typed audit log writer.
 *
 * All audit events in the system must go through this function so that:
 *   - Every log entry has a consistent shape.
 *   - Sensitive fields are never accidentally included in metadata.
 *   - The caller never has to remember the table name or field mapping.
 *
 * Usage:
 *   await writeAuditLog({
 *     actorId: session.userId,
 *     action:  "USER_LOGIN",
 *     ipAddress: ip,
 *   });
 */

import type { AuditAction } from "@prisma/client";
import { db } from "./prisma";

/**
 * Transaction client as produced by this project's extended PrismaClient.
 *
 * Prisma's interactive transaction passes an Omit of the extended client
 * (strips $connect/$disconnect/$on/$transaction/$extends/$use), which is
 * structurally different from the generic Prisma.TransactionClient that
 * assumes DefaultArgs. We derive the type directly from the singleton so
 * it always tracks the actual shape of `tx` inside `db.$transaction`.
 */
type DbTransactionClient = Omit<
  typeof db,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$extends" | "$use"
>;

// ── Types ─────────────────────────────────────────────────────────────────────

export interface AuditLogParams {
  /** The user who performed the action. */
  actorId: string;
  /** The specific action that occurred (from the AuditAction enum). */
  action: AuditAction;
  /**
   * The type of entity that was affected (e.g. "user", "task", "attendance").
   * Optional — omit for system-level events (login, logout, etc.).
   */
  entityType?: string;
  /** The ID of the affected entity. */
  entityId?: string;
  /**
   * Arbitrary structured metadata relevant to the event.
   * Never include password hashes, token hashes, or other secrets here.
   */
  metadata?: Record<string, unknown>;
  /** The IP address of the request that triggered this event. */
  ipAddress: string;
}

// ── Writer ────────────────────────────────────────────────────────────────────

/**
 * Writes a single audit log entry to the database.
 *
 * This is a fire-and-forget-safe async function — callers may await it to
 * ensure the log is persisted before responding, or omit the await when the
 * log is non-critical to the response path (e.g. token refresh).
 *
 * Pass the transaction client (`tx`) when writing the audit log inside a
 * `db.$transaction` callback so the insert is part of the same transaction
 * and is automatically rolled back if the transaction fails.
 */
export async function writeAuditLog(
  params: AuditLogParams,
  tx?: DbTransactionClient,
): Promise<void> {
  const client = tx ?? db;
  await client.auditLog.create({
    data: {
      actor_id:    params.actorId,
      action:      params.action,
      entity_type: params.entityType,
      entity_id:   params.entityId,
      // Prisma types Json as InputJsonValue — cast the plain object accordingly
      ...(params.metadata !== undefined && { metadata: params.metadata as Parameters<typeof db.auditLog.create>[0]["data"]["metadata"] }),
      ip_address:  params.ipAddress,
    },
    // Explicit select — never return sensitive fields
    select: { id: true },
  });
}

// ── IP extraction helper ──────────────────────────────────────────────────────

/**
 * Extracts the client IP address from a Next.js Request object.
 *
 * Reads `x-forwarded-for` (set by Vercel edge) or falls back to "unknown".
 * Always use this helper when building AuditLogParams to ensure consistency.
 */
export function getIpAddress(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown"
  );
}
