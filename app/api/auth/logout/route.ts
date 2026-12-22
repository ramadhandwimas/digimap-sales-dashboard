import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE,sessionCookieOptions } from "@/lib/auth-session";

export async function POST(request: NextRequest) {
  const response = NextResponse.redirect(new URL("/login", request.url), 303);
  response.headers.set("cache-control","private, no-store");
  response.cookies.set(SESSION_COOKIE,"",{...sessionCookieOptions,maxAge:0});
  return response;
}
