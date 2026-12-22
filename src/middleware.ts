import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE_NAME, verifySessionToken } from "./lib/jwt";
import { getHomePathForRole, OPS_ROLES, STORE_ROLES } from "./lib/types";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isStorePage = pathname.startsWith("/store");
  const isRiderPage = pathname.startsWith("/rider");
  const isOpsPage = pathname.startsWith("/ops");

  if (!isStorePage && !isRiderPage && !isOpsPage) {
    return NextResponse.next();
  }

  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  if (!token) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const user = await verifySessionToken(token);
  if (!user) {
    const loginUrl = new URL("/login", request.url);
    return NextResponse.redirect(loginUrl);
  }

  if (isStorePage && !STORE_ROLES.includes(user.role)) {
    return NextResponse.redirect(new URL(getHomePathForRole(user.role), request.url));
  }
  if (isStorePage && user.storeApprovalStatus && user.storeApprovalStatus !== "APPROVED") {
    return NextResponse.redirect(new URL("/onboarding/pending", request.url));
  }
  if (isRiderPage && user.role !== "RIDER") {
    return NextResponse.redirect(new URL(getHomePathForRole(user.role), request.url));
  }
  if (isOpsPage && !OPS_ROLES.includes(user.role)) {
    return NextResponse.redirect(new URL(getHomePathForRole(user.role), request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/store/:path*", "/rider/:path*", "/ops/:path*"],
};
