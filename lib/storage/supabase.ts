/**
 * lib/storage/supabase.ts
 *
 * Server-only Supabase client scoped to storage operations.
 *
 * Uses the SERVICE ROLE KEY which bypasses Row Level Security (RLS).
 * This file must NEVER be imported from client-side code or any file
 * that could end up in the browser bundle.
 *
 * Required env vars:
 *   NEXT_PUBLIC_SUPABASE_URL     — Supabase project URL (safe to expose)
 *   SUPABASE_SERVICE_ROLE_KEY    — Full access key (server-only, never NEXT_PUBLIC_)
 *
 * Bucket constants (both buckets must be private — zero public access):
 *   avatars    — Profile pictures (signed URL expiry: 24 hours)
 *   task-pdfs  — Task PDF files (signed URL expiry: 1 hour)
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// ── Bucket names ──────────────────────────────────────────────────────────────

export const BUCKETS = {
  AVATARS:   "avatars",
  TASK_PDFS: "task-pdfs",
} as const;

export type BucketName = (typeof BUCKETS)[keyof typeof BUCKETS];

// ── Signed URL expiry (seconds) ───────────────────────────────────────────────

export const SIGNED_URL_EXPIRY = {
  AVATAR:   60 * 60 * 24, // 24 hours
  TASK_PDF: 60 * 60,      // 1 hour
} as const;

// ── Client singleton ──────────────────────────────────────────────────────────

let _client: SupabaseClient | null = null;

/**
 * Returns the server-side Supabase client (service role).
 *
 * Lazily instantiated and cached for the lifetime of the process.
 * Throws early if the required environment variables are missing so that
 * misconfiguration is caught at startup rather than at request time.
 */
export function getStorageClient(): SupabaseClient {
  if (_client) return _client;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url) throw new Error("Missing env var: NEXT_PUBLIC_SUPABASE_URL");
  if (!key) throw new Error("Missing env var: SUPABASE_SERVICE_ROLE_KEY");

  _client = createClient(url, key, {
    auth: {
      persistSession:   false, // server-side — never persist auth state
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return _client;
}

// ── Path validation helper ────────────────────────────────────────────────────

/**
 * Validates a storage path to prevent path traversal attacks.
 * Rejects paths with ".." segments or leading slashes.
 * Throws if invalid.
 */
export function validateStoragePath(path: string): void {
  if (path.startsWith("/") || path.includes("..")) {
    throw new Error(`Invalid storage path: ${path}`);
  }
}

// ── Upload helper ─────────────────────────────────────────────────────────────

export interface UploadFileParams {
  bucket: BucketName;
  /** Storage object path within the bucket, e.g. "user-id/uuid.jpg" (no leading slash, no ..) */
  path: string;
  file: File | Blob | Buffer | ArrayBuffer;
  contentType: string;
}

/**
 * Uploads a file to the specified private bucket.
 *
 * Returns the storage object path (not a URL). Signed URLs must be
 * generated on-demand via generateSignedUrl() in lib/storage/signedUrls.ts.
 */
export async function uploadFile({
  bucket,
  path,
  file,
  contentType,
}: UploadFileParams): Promise<string> {
  // Guard against path traversal attacks
  validateStoragePath(path);

  const supabase = getStorageClient();

  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, file, {
      contentType,
      upsert: true, // replace existing file at the same path
    });

  if (error) {
    throw new Error(`Storage upload failed [${bucket}/${path}]: ${error.message}`);
  }

  return path;
}

// ── Delete helper ─────────────────────────────────────────────────────────────

/**
 * Deletes a file from the specified private bucket.
 * Safe to call even if the file does not exist (Supabase does not error).
 */
export async function deleteFile(bucket: BucketName, path: string): Promise<void> {
  validateStoragePath(path);
  const supabase = getStorageClient();

  const { error } = await supabase.storage.from(bucket).remove([path]);

  if (error) {
    throw new Error(`Storage delete failed [${bucket}/${path}]: ${error.message}`);
  }
}
