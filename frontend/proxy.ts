import { NextResponse, type NextRequest } from "next/server";
import { ROUTES } from "@/lib/routes";

const ACCESS_TOKEN_COOKIE = "access_token";

export function proxy(request: NextRequest) {
  if (request.cookies.has(ACCESS_TOKEN_COOKIE)) {
    return NextResponse.redirect(new URL(ROUTES.dashboard, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/"],
};
