/**
 * GET  /api/student/profile  — get own profile (with signed avatar URL)
 * POST /api/student/profile  — complete profile (whatsapp + optional avatar upload)
 */

import { NextResponse }          from "next/server";
import { requireSession }        from "@/lib/auth/session";
import { getIpAddress, writeAuditLog } from "@/lib/db/audit";
import { db }                    from "@/lib/db/prisma";
import { getUserById, updateUserProfile } from "@/lib/db/users";
import { uploadFile, deleteFile, BUCKETS } from "@/lib/storage/supabase";
import { getAvatarSignedUrl }    from "@/lib/storage/signedUrls";
import { randomUUID }            from "crypto";

// ── GET — own profile ─────────────────────────────────────────────────────────

export async function GET(_request: Request): Promise<Response> {
  try {
    const session = await requireSession();
    const user    = await getUserById(session.userId);

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    let avatarUrl: string | null = null;
    if (user.profile_picture_path) {
      avatarUrl = await getAvatarSignedUrl({
        requestingUserId:   session.userId,
        requestingUserRole: session.role,
        targetUserId:       session.userId,
        storagePath:        user.profile_picture_path,
      });
    }

    return NextResponse.json({ user: { ...user, avatarUrl } });
  } catch (error) {
    if (error instanceof Error && error.name === "UnauthenticatedError") {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    console.error("[student/profile GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// ── POST — complete profile ───────────────────────────────────────────────────

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await requireSession();
    const ip      = getIpAddress(request);

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json({ error: "Expected multipart/form-data" }, { status: 400 });
    }

    const whatsapp = (formData.get("whatsapp_number") as string | null)?.trim();
    if (!whatsapp || !/^\+?[1-9]\d{9,14}$/.test(whatsapp)) {
      return NextResponse.json({ error: "Invalid WhatsApp number" }, { status: 400 });
    }

    const updateData: { whatsapp_number: string; profile_picture_path?: string } = {
      whatsapp_number: whatsapp,
    };

    // Handle optional avatar upload
    const avatarFile = formData.get("profile_picture") as File | null;
    if (avatarFile && avatarFile.size > 0) {
      if (avatarFile.size > 5 * 1024 * 1024) {
        return NextResponse.json({ error: "Image must be under 5 MB" }, { status: 400 });
      }

      const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
      const ALLOWED_EXTENSIONS = ["jpg", "jpeg", "png", "webp", "gif"];
      const ext = (avatarFile.name.split(".").pop() ?? "").toLowerCase();
      if (!ALLOWED_EXTENSIONS.includes(ext) || !ALLOWED_MIME_TYPES.includes(avatarFile.type)) {
        return NextResponse.json(
          { error: "Only JPEG, PNG, WebP, or GIF images are allowed" },
          { status: 400 },
        );
      }

      const storagePath = `avatars/${session.userId}-${randomUUID()}.${ext}`;
      const buffer      = Buffer.from(await avatarFile.arrayBuffer());

      await uploadFile({
        bucket:      BUCKETS.AVATARS,
        path:        storagePath,
        file:        buffer,
        contentType: avatarFile.type || "image/jpeg",
      });

      updateData.profile_picture_path = storagePath;

      void writeAuditLog({
        actorId:   session.userId,
        action:    "FILE_UPLOADED",
        metadata:  { bucket: BUCKETS.AVATARS, storage_path: storagePath },
        ipAddress: ip,
      });
    }

    // Delete old avatar if being replaced (best-effort)
    if (updateData.profile_picture_path) {
      const current = await db.user.findUnique({
        where:  { id: session.userId },
        select: { profile_picture_path: true },
      });
      if (current?.profile_picture_path) {
        void deleteFile(BUCKETS.AVATARS, current.profile_picture_path).catch(() => undefined);
      }
    }

    const updated = await updateUserProfile(session.userId, updateData);

    void writeAuditLog({
      actorId:   session.userId,
      action:    "PROFILE_COMPLETED",
      ipAddress: ip,
    });

    return NextResponse.json({ user: updated });
  } catch (error) {
    if (error instanceof Error && error.name === "UnauthenticatedError") {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    console.error("[student/profile POST]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
