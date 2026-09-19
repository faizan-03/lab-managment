/**
 * GET /api/auth/me
 * Returns the current session user's name, role, and signed avatar URL.
 * Works for all roles: ADMIN, CLASSADMIN, STUDENT.
 */

import { NextResponse }           from "next/server";
import { requireSession }         from "@/lib/auth/session";
import { getUserById }            from "@/lib/db/users";
import { getAvatarSignedUrl }     from "@/lib/storage/signedUrls";

export async function GET(_request: Request): Promise<Response> {
  try {
    const session = await requireSession();
    const user    = await getUserById(session.userId);

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    let avatarUrl: string | null = null;
    if (user.profile_picture_path) {
      try {
        avatarUrl = await getAvatarSignedUrl({
          requestingUserId:   session.userId,
          requestingUserRole: session.role,
          targetUserId:       session.userId,
          storagePath:        user.profile_picture_path,
        });
      } catch {
        // Non-fatal — just won't show avatar
      }
    }

    return NextResponse.json({
      id:        session.userId,
      name:      user.name,
      email:     user.email,
      role:      user.role,
      avatarUrl,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "UnauthenticatedError") {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    console.error("[auth/me GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
