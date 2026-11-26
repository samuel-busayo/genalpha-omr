import { getToken } from "next-auth/jwt";
import { NextRequest, NextResponse } from "next/server";

// All known root domains. The env var takes highest priority.
const BASE_DOMAINS = [
  process.env.NEXT_PUBLIC_ROOT_DOMAIN,
  "omrtech.app",
  "omr.omrtech.app",
  "genalphaedtech.com",
  "omr.genalphaedtech.com",
  "genalphaomr.com",
  "omrportal.com",
  "omrportal.app",
  "omrportal.vercel.app",
  "schmgtportal.com",
  "schmgtportal.vercel.app",
  "schmgtportal.app",
  "schmgtportal.org",
  "localhost:3000",
  "localhost:5173",
  "localhost",
].filter(Boolean) as string[];

function extractSubdomain(hostname: string): string {
  // Support legacy `{slug}-omr.{domain}` as well as standalone `{slug}.{domain}`
  for (const domain of BASE_DOMAINS) {
    if (
      hostname !== domain &&
      hostname !== `www.${domain}` &&
      hostname.endsWith(`.${domain}`)
    ) {
      const prefix = hostname.slice(0, hostname.length - domain.length - 1);
      if (prefix.endsWith("-omr")) {
        return prefix.slice(0, -4);
      }
      return prefix;
    }
    if (hostname.endsWith(`-omr.${domain}`)) {
      return hostname.slice(0, hostname.length - `-omr.${domain}`.length);
    }
  }
  return "";
}

function isRootHostname(hostname: string): boolean {
  return BASE_DOMAINS.some((d) => hostname === d || hostname === `www.${d}`);
}

export async function proxy(req: NextRequest) {
  const url = req.nextUrl.clone();
  const path = url.pathname;
  const hostname = req.headers.get("host") || "";

  const subdomain = extractSubdomain(hostname);
  const onRootDomain = isRootHostname(hostname);

  // Inject subdomain into headers for server components to read
  const requestHeaders = new Headers(req.headers);
  if (subdomain) {
    requestHeaders.set("x-subdomain", subdomain);

    // Auto-redirect subdomain root "/" → "/login"
    if (path === "/" || path === "") {
      return NextResponse.redirect(new URL("/login", req.url));
    }
  }

  // ── Root-domain routing ──────────────────────────────────────────────────
  if (onRootDomain && !subdomain) {
    // Block "/login" and tenant portal routes ("/admin", "/director", "/examiner")
    // on the root domain — schools must access their portal via their dedicated subdomain.
    if (
      path === "/login" ||
      path.startsWith("/admin") ||
      path.startsWith("/director") ||
      path.startsWith("/examiner")
    ) {
      return NextResponse.redirect(new URL("/", req.url));
    }

    // Protect SuperAdmin Control Room sub-routes & root-domain auth callback
    if (
      (path.startsWith("/control-room") && path !== "/control-room") ||
      path.startsWith("/login/callback") ||
      path.startsWith("/super")
    ) {
      const authSecret =
        process.env.NEXTAUTH_SECRET ||
        (process.env.NODE_ENV === "production"
          ? undefined
          : "fallback_secret_for_local_dev_12345");
      const token = authSecret
        ? await getToken({ req, secret: authSecret })
        : null;
      if (!token || token.role !== "SUPERADMIN") {
        return NextResponse.redirect(new URL("/control-room", req.url));
      }
    }

    // All other root-domain paths (marketing pages, register, etc.) — pass through
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // Block Control Room on school tenant subdomains
  if (subdomain && path.startsWith("/control-room")) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  // ── Portal (subdomain) routing ───────────────────────────────────────────
  const isProtectedPath =
    path.startsWith("/director") ||
    path.startsWith("/admin") ||
    path.startsWith("/examiner");

  if (isProtectedPath) {
    const authSecret =
      process.env.NEXTAUTH_SECRET ||
      (process.env.NODE_ENV === "production"
        ? undefined
        : "fallback_secret_for_local_dev_12345");
    const token = authSecret
      ? await getToken({ req, secret: authSecret })
      : null;

    if (!token) {
      return NextResponse.redirect(new URL("/login", req.url));
    }
    if (
      path.startsWith("/director") &&
      token.role !== "DIRECTOR" &&
      token.role !== "SUPERADMIN"
    ) {
      return NextResponse.redirect(new URL("/login", req.url));
    }
    if (
      path.startsWith("/admin") &&
      token.role !== "ADMIN" &&
      token.role !== "SUPERADMIN"
    ) {
      return NextResponse.redirect(new URL("/login", req.url));
    }
    if (
      path.startsWith("/examiner") &&
      token.role !== "EXAMINER" &&
      token.role !== "ADMIN" &&
      token.role !== "SUPERADMIN"
    ) {
      return NextResponse.redirect(new URL("/login", req.url));
    }
  }

  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|_vercel|favicon.ico|.*\\..*).*)"],
};
