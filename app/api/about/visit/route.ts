/**
 * POST /api/about/visit
 *
 * Public endpoint — records a visit to the developer /about page.
 * If the visitor has a valid access token cookie, their identity is captured.
 * Otherwise the visit is recorded as anonymous.
 */

import { NextResponse }       from "next/server";
import { cookies }            from "next/headers";
import { db }                 from "@/lib/db/prisma";
import { getIpAddress }       from "@/lib/db/audit";
import { verifyAccessToken }  from "@/lib/auth/jwt";
import { COOKIE_NAMES }       from "@/lib/auth/cookies";

export async function POST(request: Request): Promise<Response> {
  try {
    const ip        = getIpAddress(request);
    const userAgent = request.headers.get("user-agent") ?? null;

    // Optionally identify the logged-in visitor from their access token cookie
    let visitorId:   string | null = null;
    let visitorName: string | null = null;
    let visitorRole: string | null = null;

    try {
      const cookieStore = await cookies();
      const rawToken    = cookieStore.get(COOKIE_NAMES.ACCESS_TOKEN)?.value;
      if (rawToken) {
        const session = await verifyAccessToken(rawToken);
        if (session) {
          visitorId   = session.userId;
          visitorRole = session.role;
          const user  = await db.user.findUnique({
            where:  { id: session.userId },
            select: { name: true },
          });
          visitorName = user?.name ?? null;
        }
      }
    } catch {
      // Anonymous visit — token absent or invalid, continue without identity
    }

    await db.pageVisit.create({
      data: {
        page:         "developer",
        visitor_id:   visitorId,
        visitor_name: visitorName,
        visitor_role: visitorRole,
        ip_address:   ip,
        user_agent:   userAgent,
      },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[about/visit POST]", error);
    // Non-critical — never fail the page load because of tracking
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
