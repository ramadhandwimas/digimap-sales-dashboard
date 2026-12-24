import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth-session";

const publicPaths = new Set(["/login", "/api/auth/login", "/manifest.webmanifest"]);

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (
    publicPaths.has(pathname) ||
    (pathname === "/transaction-queue-preview" && (/^deploy-preview-\d+--m238\.netlify\.app$/i.test(request.nextUrl.hostname) || process.env.NODE_ENV !== "production")) ||
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.svg"
  )
    return NextResponse.next();

  const session = verifySessionToken(
    request.cookies.get(SESSION_COOKIE)?.value,
  );
  if (session) {
    if (pathname === "/api/weekly") {
      const url = request.nextUrl.clone();
      url.pathname = "/api/weekly-stable";
      return NextResponse.rewrite(url);
    }
    if (pathname === "/api/data") {
      const url = request.nextUrl.clone();
      url.pathname = "/api/data-fixed";
      return NextResponse.rewrite(url);
    }
    if (pathname === "/api/daily") {
      const url = request.nextUrl.clone();
      url.pathname = "/api/daily-fast";
      return NextResponse.rewrite(url);
    }
    if (pathname === "/api/daily-summary-fast") {
      const url = request.nextUrl.clone();
      url.pathname = "/api/daily-summary-fast-fixed";
      return NextResponse.rewrite(url);
    }
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/"))
    return NextResponse.json(
      { error: "Sesi login berakhir." },
      { status: 401 },
    );
  const login = new URL("/login", request.url);
  if (pathname !== "/" || request.nextUrl.search) login.searchParams.set("next", pathname + request.nextUrl.search);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico)$).*)",
  ],
};
