/**
 * proxy.ts — Global JWT verification + RBAC (Edge Runtime)
 *
 * Runs before every matched request. Responsibilities:
 *   1. Skip static assets and fully public routes
 *   2. Verify the access token (jose — Edge compatible)
 *   3. If expired / missing → redirect to /api/auth/refresh (page routes)
 *      or return 401 JSON (API routes)
 *   4. Enforce must_change_password redirect
 *   5. Enforce role-based access on API routes
 *   6. Forward session metadata via request headers to downstream handlers
 *
 * RBAC table (API routes — enforced here):
 *   /api/auth/*         → public  (login, refresh, OTP)
 *   /api/student/*      → STUDENT | CLASSADMIN | ADMIN
 *   /api/classadmin/*   → CLASSADMIN | LAB_ATTENDANT | ADMIN
 *   /api/admin/*        → ADMIN | LAB_ATTENDANT
 *
 * The admin prefix grants REACHABILITY, not authority. Every route beneath it
 * either scopes its data to the offerings the caller instructs (lib/auth/scope)
 * or re-asserts ADMIN itself. An attendant hitting an admin-only route gets a
 * 403 from the route, not from here.
 *
 * Page routes /(auth)/* are public; all others require authentication.
 * Role-specific page rendering is handled by layout.tsx guards, not middleware.
 */

import { type NextRequest, NextResponse } from "next/server";
import { COOKIE_NAMES } from "@/lib/auth/cookies";
import { verifyAccessToken, type AccessTokenPayload } from "@/lib/auth/jwt";
import type { Role } from "@prisma/client";

// ── Route classification ──────────────────────────────────────────────────────

/** Fully public — no token needed. */
const PUBLIC_PATHS = new Set([
  "/login",
  "/about",
  "/api/auth/login",
  "/api/auth/otp/send",
  "/api/auth/otp/verify",
  // Forgot-password flow — reachable while logged OUT (no token yet)
  "/api/auth/forgot-password/send-otp",
  "/api/auth/forgot-password/verify-otp",
  "/api/auth/forgot-password/reset",
  "/api/about/visit",
]);

/** During the first-login flow, only these are accessible. */
const FIRST_LOGIN_ALLOWED = new Set([
  "/change-password",
  "/api/auth/change-password",
  // Logout must always be reachable, even before the user changes their password
  "/api/auth/logout",
]);

/** Routes accessible once authenticated (even without email verification). */
const PRE_VERIFIED_ALLOWED = new Set([
  "/complete-profile",
  "/verify-otp",
  "/api/auth/otp/send",
  "/api/auth/otp/verify",
  "/api/student/profile",
  // Logout must always be accessible
  "/api/auth/logout",
  // Refresh must always be accessible
  "/api/auth/refresh",
]);

/** API route → minimum required roles. */
const API_ROLE_MAP: Array<{ prefix: string; roles: Role[] }> = [
  // LAB_ATTENDANT reaches the admin surface, but every route under it either
  // scopes its data to the classes he teaches or re-asserts ADMIN on its own.
  // This prefix grants reachability, not authority.
  { prefix: "/api/admin",      roles: ["ADMIN", "LAB_ATTENDANT"] },
  { prefix: "/api/classadmin", roles: ["CLASSADMIN", "LAB_ATTENDANT", "ADMIN"] },
  { prefix: "/api/student",    roles: ["STUDENT", "CLASSADMIN", "ADMIN"] },
  // Chat presence heartbeat — any authenticated, verified user. Instructors
  // included: their online state is what suppresses the offline e-mail.
  { prefix: "/api/chat",       roles: ["STUDENT", "CLASSADMIN", "LAB_ATTENDANT", "ADMIN"] },
];

// ── Helpers ───────────────────────────────────────────────────────────────────

function isApiRoute(pathname: string): boolean {
  return pathname.startsWith("/api/");
}

function buildUnauthorizedJson(message: string): NextResponse {
  return NextResponse.json({ error: message }, { status: 401 });
}

function buildForbiddenJson(message: string): NextResponse {
  return NextResponse.json({ error: message }, { status: 403 });
}

function redirectToRefresh(request: NextRequest): NextResponse {
  const callbackUrl = encodeURIComponent(request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(
    new URL(`/api/auth/refresh?callbackUrl=${callbackUrl}`, request.url),
  );
}

/**
 * Clones the request and injects session metadata as x-* headers.
 * Downstream route handlers read these with `headers()` from next/headers.
 */
function withSessionHeaders(
  request: NextRequest,
  session: AccessTokenPayload,
): NextResponse {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-user-id",              session.userId);
  requestHeaders.set("x-user-role",            session.role);
  requestHeaders.set("x-user-email",           session.email);
  requestHeaders.set("x-user-section-id",      session.sectionId ?? "");
  requestHeaders.set("x-must-change-password", String(session.mustChangePassword));
  requestHeaders.set("x-is-verified",          String(session.isVerified));

  return NextResponse.next({ request: { headers: requestHeaders } });
}

// ── Main middleware ───────────────────────────────────────────────────────────

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  // ── 1. Fully public routes — pass through immediately ────────────────────
  if (PUBLIC_PATHS.has(pathname)) {
    return NextResponse.next();
  }

  // ── 2. Read and verify the access token ──────────────────────────────────
  const rawToken = request.cookies.get(COOKIE_NAMES.ACCESS_TOKEN)?.value;
  const session  = rawToken ? await verifyAccessToken(rawToken) : null;

  // ── 3. Unauthenticated — no valid token ──────────────────────────────────
  if (!session) {
    // Refresh and logout endpoints handle their own token reading
    if (pathname === "/api/auth/refresh" || pathname === "/api/auth/logout") {
      return NextResponse.next();
    }
    if (isApiRoute(pathname)) {
      return buildUnauthorizedJson("Authentication required");
    }
    // Page route — attempt silent refresh; if no refresh token, go to login
    const hasRefreshToken = Boolean(
      request.cookies.get(COOKIE_NAMES.REFRESH_TOKEN)?.value,
    );
    return hasRefreshToken
      ? redirectToRefresh(request)
      : NextResponse.redirect(new URL("/login", request.url));
  }

  // ── 4. Force password change on first login ───────────────────────────────
  if (session.mustChangePassword && !FIRST_LOGIN_ALLOWED.has(pathname)) {
    if (isApiRoute(pathname)) {
      return buildForbiddenJson("Password change required before accessing this resource");
    }
    return NextResponse.redirect(new URL("/change-password", request.url));
  }

  // ── 5. Allow pre-verification routes (profile setup, OTP) ────────────────
  if (PRE_VERIFIED_ALLOWED.has(pathname)) {
    return withSessionHeaders(request, session);
  }

  // ── 5b. Block unverified users from everything else ──────────────────────
  // Skip this check for FIRST_LOGIN_ALLOWED paths — a user with
  // mustChangePassword=true AND isVerified=false must still reach /change-password.
  if (!session.isVerified && !FIRST_LOGIN_ALLOWED.has(pathname)) {
    if (isApiRoute(pathname)) {
      return buildForbiddenJson("Email verification required. Please verify your email first.");
    }
    return NextResponse.redirect(new URL("/verify-otp", request.url));
  }

  // ── 6. Role-based access for API routes ──────────────────────────────────
  if (isApiRoute(pathname)) {
    const rule = API_ROLE_MAP.find((r) => pathname.startsWith(r.prefix));
    if (rule && !rule.roles.includes(session.role)) {
      return buildForbiddenJson(
        `Role "${session.role}" is not allowed to access ${pathname}`,
      );
    }
  }

  // ── 7. All checks passed — forward with session headers ──────────────────
  return withSessionHeaders(request, session);
}

export const config = {
  matcher: [
    /*
     * Match all paths EXCEPT:
     *   - _next/static  (JS/CSS bundles, fonts)
     *   - _next/image   (image optimisation)
     *   - favicon.ico, sitemap.xml, robots.txt
     *   - common static extensions
     */
    "/((?!_next/static|_next/image|favicon\\.ico|sitemap\\.xml|robots\\.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
