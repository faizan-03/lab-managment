/**
 * lib/storage/signedUrls.ts
 *
 * Server-side signed URL generation with access control checks.
 *
 * Both buckets are PRIVATE — no public URLs ever.
 * Every read goes through this file, which enforces ownership/membership rules
 * before generating a time-limited signed URL from Supabase Storage.
 *
 * Access rules:
 *   Avatar  → requesting user owns the profile  OR  role is ADMIN
 *   PDF     → requesting user's section is in task_assignments for this task
 *              OR role is ADMIN  OR role is CLASSADMIN with matching section
 *
 * Signed URL expiry:
 *   avatars   → 24 hours
 *   task-pdfs → 1 hour
 */

import type { Role } from "@prisma/client";
import { db }          from "@/lib/db/prisma";
import {
  getStorageClient,
  BUCKETS,
  SIGNED_URL_EXPIRY,
  validateStoragePath,
} from "@/lib/storage/supabase";

// ── Internal: generate the signed URL ────────────────────────────────────────

async function createSignedUrl(
  bucket:           string,
  storagePath:      string,
  expiresInSeconds: number,
): Promise<string> {
  const supabase = getStorageClient();

  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(storagePath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw new Error(
      `Failed to generate signed URL for ${bucket}/${storagePath}: ${error?.message ?? "unknown error"}`,
    );
  }

  return data.signedUrl;
}

// ── Avatar signed URL ─────────────────────────────────────────────────────────

export interface AvatarSignedUrlParams {
  /** The user requesting the URL. */
  requestingUserId:   string;
  requestingUserRole: Role;
  /** The owner of the avatar being requested. */
  targetUserId:       string;
  /** Storage object path from users.profile_picture_path (e.g. "avatars/uuid.jpg"). */
  storagePath:        string;
}

/**
 * Generates a 24-hour signed URL for an avatar.
 *
 * Access check:
 *   - Requesting user owns the profile (self)  →  allowed
 *   - Requesting user has ADMIN role             →  allowed
 *   - Anyone else                                →  throws AccessDeniedError
 */
export async function getAvatarSignedUrl(
  params: AvatarSignedUrlParams,
): Promise<string> {
  const isOwner = params.requestingUserId === params.targetUserId;
  const isAdmin = params.requestingUserRole === "ADMIN";

  if (!isOwner && !isAdmin) {
    throw new AccessDeniedError(
      "You do not have permission to view this profile picture",
    );
  }

  // Prevent path traversal — storagePath must be within the avatars bucket
  // Reject paths with ".." segments or leading slashes, then verify prefix
  try { validateStoragePath(params.storagePath); } catch {
    throw new InvalidStoragePathError(params.storagePath, "avatars");
  }
  if (!params.storagePath.startsWith("avatars/")) {
    throw new InvalidStoragePathError(params.storagePath, "avatars");
  }

  return createSignedUrl(BUCKETS.AVATARS, params.storagePath, SIGNED_URL_EXPIRY.AVATAR);
}

// ── Task PDF signed URL ───────────────────────────────────────────────────────

export interface TaskPdfSignedUrlParams {
  requestingUserId:        string;
  requestingUserRole:      Role;
  /** Section the requesting user belongs to (null for ADMIN). */
  requestingUserSectionId: string | null;
  taskId:                  string;
  /** Storage object path from tasks.pdf_storage_path (e.g. "task-pdfs/uuid.pdf"). */
  storagePath:             string;
}

/**
 * Generates a 1-hour signed URL for a task PDF.
 *
 * Access check (in order):
 *   - ADMIN → always allowed
 *   - CLASSADMIN → allowed if their section_id is in task_assignments for this task
 *   - STUDENT    → allowed if their section_id is in task_assignments for this task
 *   - No matching assignment → throws AccessDeniedError
 */
export async function getTaskPdfSignedUrl(
  params: TaskPdfSignedUrlParams,
): Promise<string> {
  // Prevent path traversal — reject ".." segments and validate prefix
  try { validateStoragePath(params.storagePath); } catch {
    throw new InvalidStoragePathError(params.storagePath, "task-pdfs");
  }
  if (!params.storagePath.startsWith("task-pdfs/")) {
    throw new InvalidStoragePathError(params.storagePath, "task-pdfs");
  }

  if (params.requestingUserRole === "ADMIN") {
    // Admin can access any task PDF
    return createSignedUrl(BUCKETS.TASK_PDFS, params.storagePath, SIGNED_URL_EXPIRY.TASK_PDF);
  }

  // Students and ClassAdmins must belong to a section assigned to this task
  if (!params.requestingUserSectionId) {
    throw new AccessDeniedError("You are not assigned to a section");
  }

  const assignment = await db.taskAssignment.findUnique({
    where: {
      task_id_section_id: {
        task_id:    params.taskId,
        section_id: params.requestingUserSectionId,
      },
    },
    select: { id: true },
  });

  if (!assignment) {
    throw new AccessDeniedError(
      "Your section does not have access to this task",
    );
  }

  return createSignedUrl(BUCKETS.TASK_PDFS, params.storagePath, SIGNED_URL_EXPIRY.TASK_PDF);
}

// ── Typed errors ──────────────────────────────────────────────────────────────

export class AccessDeniedError extends Error {
  readonly statusCode = 403;
  constructor(message: string) {
    super(message);
    this.name = "AccessDeniedError";
  }
}

export class InvalidStoragePathError extends Error {
  readonly statusCode = 400;
  constructor(path: string, expectedBucket: string) {
    super(`Storage path "${path}" is not valid for bucket "${expectedBucket}"`);
    this.name = "InvalidStoragePathError";
  }
}
