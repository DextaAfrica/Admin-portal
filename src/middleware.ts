import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getSessionCookieName } from "./lib/auth/constants";

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const host = req.headers.get("host") || "";
  const token = req.cookies.get(getSessionCookieName(host))?.value;
  const protocol = req.nextUrl.protocol || "http:";

  // 1. Subdomain Host Detection
  const hostname = host.split(":")[0].toLowerCase();
  const isOpsHost = hostname.startsWith("ops.");
  const isAdminHost = hostname.startsWith("admin.");
  const portalMode = (process.env.PORTAL_MODE || "").toLowerCase();

  // Production Ops and Admin deployments use separate app processes and
  // databases. Reject a host routed to the wrong deployment at the edge.
  const isLocalLoopback =
    hostname === "localhost" || hostname === "127.0.0.1" || hostname.endsWith(".localhost");
  const localHealthProbe = pathname === "/api/health" && isLocalLoopback;
  const allowDevLoopback = process.env.NODE_ENV !== "production" && isLocalLoopback;
  if (!localHealthProbe && !allowDevLoopback && ((portalMode === "ops" && !isOpsHost) || (portalMode === "admin" && !isAdminHost))) {
    return new NextResponse("Misdirected portal host", { status: 421 });
  }

  const buildSubdomainRedirect = (subdomain: "ops" | "admin", subPath = "/") => {
    const isLocal = hostname.includes("localhost") || hostname === "127.0.0.1";
    if (isLocal) {
      const port = host.split(":")[1] || "3000";
      return new URL(`${protocol}//${subdomain}.localhost:${port}${subPath}`);
    }
    const baseDomain = process.env.NEXT_PUBLIC_BASE_DOMAIN || (
      hostname.includes(".") ? hostname.split(".").slice(-2).join(".") : "dextaafrica.com"
    );
    const targetDomain = subdomain === "ops"
      ? (process.env.NEXT_PUBLIC_OPS_DOMAIN || `ops.${baseDomain}`)
      : (process.env.NEXT_PUBLIC_ADMIN_DOMAIN || `admin.${baseDomain}`);
    return new URL(`https://${targetDomain}${subPath}`);
  };

  // 2. Strict Subdomain Isolation on Root Host (localhost / dextafrica.org)
  // If someone accesses /ops or /admin-portal paths on the root host, redirect to the dedicated subdomain!
  if (!isOpsHost && !isAdminHost) {
    if (pathname === "/ops" || pathname.startsWith("/ops/")) {
      const subPath = pathname.replace(/^\/ops/, "") || "/";
      return NextResponse.redirect(buildSubdomainRedirect("ops", subPath));
    }
    if (pathname === "/admin-portal" || pathname.startsWith("/admin-portal/")) {
      const subPath = pathname.replace(/^\/admin-portal/, "") || "/";
      return NextResponse.redirect(buildSubdomainRedirect("admin", subPath));
    }
    if (token && pathname === "/") {
      return NextResponse.redirect(new URL("/dashboard", req.url));
    }
  }

  // 3. Subdomain Root & Auth Rewrites on OPS Subdomain
  if (isOpsHost) {
    // Strip redundant /ops prefix on ops subdomain
    if (pathname === "/ops" || pathname.startsWith("/ops/")) {
      const sub = pathname.replace(/^\/ops/, "") || "/";
      return NextResponse.redirect(new URL(sub, req.url));
    }

    // Admin security administration is not exposed from the Ops service.
    if (
      pathname === "/it" || pathname.startsWith("/it/") ||
      pathname === "/users" || pathname.startsWith("/users/")
    ) {
      return new NextResponse("Not found", { status: 404 });
    }

    // If already authenticated and hitting root, route to Operations Command dashboard
    if (token && pathname === "/") {
      return NextResponse.redirect(new URL("/dashboard?tab=operations", req.url));
    }

    // Unauthenticated root on operations subdomain redirects directly to /login (no conflicting landing)
    if (pathname === "/") {
      return NextResponse.redirect(new URL("/login", req.url));
    }

    if (pathname === "/login") {
      return NextResponse.rewrite(new URL("/ops/login", req.url));
    }

    if (pathname === "/register") {
      return NextResponse.rewrite(new URL("/ops/register", req.url));
    }
  }

  // 4. Subdomain Root & Auth Rewrites on ADMIN Subdomain
  if (isAdminHost) {
    // Public credential verification is strictly isolated from the internal Admin portal host.
    if (
      pathname === "/verify" ||
      pathname.startsWith("/verify/") ||
      pathname.startsWith("/api/certificates/verify/")
    ) {
      return new NextResponse("Not found", { status: 404 });
    }

    // Strip redundant /admin-portal prefix on admin subdomain
    if (pathname === "/admin-portal" || pathname.startsWith("/admin-portal/")) {
      const sub = pathname.replace(/^\/admin-portal/, "") || "/";
      return NextResponse.redirect(new URL(sub, req.url));
    }

    // If already authenticated and hitting root, route to Systems IT Command dashboard
    if (token && pathname === "/") {
      return NextResponse.redirect(new URL("/dashboard?tab=systems", req.url));
    }

    // Unauthenticated root serves the dedicated high-end Systems Command Welcome Landing page
    if (pathname === "/") {
      return NextResponse.rewrite(new URL("/admin-portal", req.url));
    }

    if (pathname === "/login") {
      return NextResponse.rewrite(new URL("/admin-portal/login", req.url));
    }

    if (pathname === "/register") {
      return NextResponse.rewrite(new URL("/admin-portal/register", req.url));
    }
  }

  // 5. Public Routes Whitelist
  const isPublicRoute =
    pathname === "/" ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/register") ||
    pathname === "/visit" ||
    pathname.startsWith("/visit/") ||
    pathname === "/verify" ||
    pathname.startsWith("/verify/") ||
    pathname === "/unsubscribe" ||
    pathname.startsWith("/unsubscribe/") ||
    pathname.startsWith("/events/") ||
    pathname.startsWith("/onboarding/") ||
    pathname.startsWith("/academy/") ||
    pathname.startsWith("/f/") ||
    pathname.startsWith("/ops") ||
    pathname.startsWith("/admin-portal") ||
    pathname.startsWith("/crm-portal") ||
    pathname.startsWith("/setup/password") ||
    pathname.startsWith("/mfa-challenge") ||
    pathname.startsWith("/api/auth");

  const isStaticOrApi =
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname === "/favicon.ico";

  // 6. Redirect unauthenticated users trying to access protected workspace pages
  if (!token && !isPublicRoute && !isStaticOrApi) {
    const loginTarget = "/login";
    const url = new URL(loginTarget, req.url);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|api/storage/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
