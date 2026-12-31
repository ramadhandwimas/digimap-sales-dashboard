import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth-session";

import { isLoginDesignPreview } from "@/lib/m238-login-preview";

// Only bundled PDF.js runtime code and fonts, never ticket documents or data.
const previewPdfAsset=/^\/pdf-assets\/\d+\.\d+\.\d+\/(?:pdf\.(?:worker|renderer)\.min\.mjs|(?:cmaps|standard_fonts|wasm|iccs)\/[a-z0-9_.-]+\.(?:bcmap|pfb|ttf|wasm|js|icc))$/i;

const publicPaths = new Set(["/login", "/api/auth/login", "/manifest.webmanifest"]);

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (
    publicPaths.has(pathname) ||
    (isLoginDesignPreview() && request.method === "GET" && (pathname === "/period-qa/index.html" || pathname === "/period-qa/picker.html")) ||
    ((pathname === "/login-preview" || pathname === "/workspace-preview" || pathname === "/theme-preview") && isLoginDesignPreview()) ||
    (pathname === "/data-review-preview" && isLoginDesignPreview()) ||
    ((pathname === "/price-ticket-preview" || pathname === "/transaction-preview" || pathname === "/staff-ar-preview" || pathname === "/sales-update-preview" || pathname === "/loading-preview" || ((pathname === "/api/price-ticket-preview" || pathname.startsWith("/api/price-ticket-preview/")) && request.method === "GET")) && isLoginDesignPreview()) ||
    (isLoginDesignPreview() && pathname === "/api/price-ticket-preview/fixed/masters" && request.method === "POST") ||
    (isLoginDesignPreview() && (request.method === "GET" || request.method === "HEAD") && previewPdfAsset.test(pathname)) ||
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
