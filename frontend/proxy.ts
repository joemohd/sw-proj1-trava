import { NextResponse, type NextRequest } from "next/server";
import { ROUTES } from "@/lib/routes";

const ACCESS_TOKEN_COOKIE = "access_token";

/**
 * Next.js 16 server-side Proxy.
 * Redirects authenticated users away from `/` directly to `/dashboard` before
 * any landing-page HTML is rendered, eliminating the guest-page flash.
 *
 * Edge cases handled cleanly:
 * - Expired/revoked `access_token`: `/dashboard` (`AuthenticatedShell`) validates
 *   the session, attempts `/api/auth/refresh`, and redirects to `/login` (never `/`).
 * - Pruned `access_token` with an active `refresh_token` (scoped to `/api/auth`):
 *   `LandingHeader` falls back to refreshing and redirecting client-side.
 */
export function proxy(request: NextRequest) {
  if (request.cookies.has(ACCESS_TOKEN_COOKIE)) {
    return NextResponse.redirect(new URL(ROUTES.dashboard, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/"],
};
