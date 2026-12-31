import { createHash, timingSafeEqual } from "node:crypto";
import { unstable_cache } from "next/cache";
import { after, NextRequest, NextResponse } from "next/server";
import { appendSheetValues, getSheetRangesFresh } from "@/lib/google-sheets";
import { loginMotivation, LOGIN_MOTIVATION_COOKIE, LOGIN_MOTIVATION_COOKIE_AGE } from "@/lib/m238-daily-motivation";
import {
  createSessionToken,
  SESSION_COOKIE,
  sessionCookieOptions,
  verifySessionToken,
} from "@/lib/auth-session";

const SHEET_ID = "160_eV8tgT_eXH7dm8pHP8Ym2mHPyHhlFpKWf1bpxEP0";
const MASTER_ID = "1v479QFSArfDb-vt_YRGcw0o4RhYxCzFlNOCH6VMvCSk";
const STORE = "M238",
  LOGIN_TAB = "Dashboard Login Activity";
const text = (v: unknown) => String(v ?? "").trim();
const jakartaDate = () =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
type Attempt = { count: number; firstAt: number };
const attempts = new Map<string, Attempt>();

const readLoginConfig = unstable_cache(
  async () => {
    const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      key = process.env.GOOGLE_PRIVATE_KEY;
    if (!email || !key) throw new Error("Login credentials unavailable");
    return getSheetRangesFresh(
      SHEET_ID,
      ["Config!H28:L60", "Config!AG1000"],
      email,
      key,
    );
  },
  ["m238-login-config-v1"],
  // This cache controls roster freshness, not the login duration.
  { revalidate: 15 * 60, tags: ["m238-login-config"] },
);

let loginConfigInflight: ReturnType<typeof readLoginConfig> | undefined;
function loadLoginConfig() {
  if (!loginConfigInflight) {
    loginConfigInflight = readLoginConfig().finally(() => {
      loginConfigInflight = undefined;
    });
  }
  return loginConfigInflight;
}

export async function GET(request?:NextRequest) {
  const headers={"cache-control":"private, no-store"};
  if(request?.cookies.get(SESSION_COOKIE)?.value&&verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value))
    return NextResponse.json({ok:true,signedIn:true},{headers});
  try {
    await loadLoginConfig();
    return NextResponse.json({ ok: true },{headers});
  } catch (error) {
    // Internal diagnostic only: never log account identifiers, key material, or Google response bodies.
    const message = error instanceof Error ? error.message : "";
    const status = message.match(/\b(400|401|403|404|408|429|500|502|503|504)\b/)?.[1];
    const phase = !process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || !process.env.GOOGLE_PRIVATE_KEY
      ? "missing-binding"
      : /cache/i.test(message) ? "runtime-cache" : /access token|oauth|jwt/i.test(message) ? "google-token"
      : /read|membaca|sheets/i.test(message) ? "google-read" : "runtime";
    console.warn("M238_LOGIN_CONFIG_UNAVAILABLE", { phase, status: status ?? null });
    return NextResponse.json(
      { error: "Koneksi data login belum tersedia." },
      { status: 503, headers },
    );
  }
}

function clientIp(request: NextRequest) {
  return text(
    request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip"),
  )
    .split(",")[0]
    .trim() || "unknown";
}

function cleanupAttempts(now: number) {
  if (attempts.size < 200) return;
  for (const [key, value] of attempts) {
    if (now - value.firstAt >= WINDOW_MS) attempts.delete(key);
  }
}

function blocked(key: string, now = Date.now()) {
  const current = attempts.get(key);
  if (!current) return false;
  if (now - current.firstAt >= WINDOW_MS) {
    attempts.delete(key);
    return false;
  }
  return current.count >= MAX_ATTEMPTS;
}

function registerFailure(key: string, now = Date.now()) {
  const current = attempts.get(key);
  if (!current || now - current.firstAt >= WINDOW_MS) {
    attempts.set(key, { count: 1, firstAt: now });
  } else {
    current.count += 1;
  }
  cleanupAttempts(now);
}

function sameSecret(supplied: string, expected: string) {
  const left = createHash("sha256").update(supplied).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}

function matchesStoredHash(password: string, stored: string) {
  const [salt, expectedHex] = stored.split(":");
  if (!salt || !expectedHex) return false;
  const suppliedHex = createHash("sha256")
    .update(`${salt}${password}`)
    .digest("hex");
  const left = Buffer.from(suppliedHex, "utf8");
  const right = Buffer.from(expectedHex, "utf8");
  return left.length === right.length && timingSafeEqual(left, right);
}

const unauthorized = () =>
  NextResponse.json(
    { error: "NIK atau password tidak sesuai." },
    { status: 401 },
  );

export async function POST(request: NextRequest) {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    key = process.env.GOOGLE_PRIVATE_KEY;
  if (!email || !key)
    return NextResponse.json(
      { error: "Koneksi data login belum tersedia." },
      { status: 503 },
    );

  const body = (await request.json().catch(() => ({}))) as {
      nik?: string;
      password?: string;
    },
    nik = text(body.nik).replace(/\s+/g, ""),
    password = text(body.password),
    ip = clientIp(request),
    rateKey = `${ip}:${nik || "unknown"}`;

  if (!nik || !password)
    return NextResponse.json(
      { error: "NIK dan password wajib diisi." },
      { status: 400 },
    );
  if (blocked(rateKey))
    return NextResponse.json(
      { error: "Terlalu banyak percobaan login. Silakan coba kembali beberapa saat lagi." },
      { status: 429, headers: { "retry-after": String(WINDOW_MS / 1000) } },
    );

  const [rows, authRows] = await loadLoginConfig(),
    storedHash = text(authRows?.[0]?.[0]),
    configuredPassword = process.env.DASHBOARD_LOGIN_PASSWORD?.trim();

  const passwordOk = configuredPassword
    ? sameSecret(password, configuredPassword)
    : matchesStoredHash(password, storedHash);
  if (!passwordOk) {
    registerFailure(rateKey);
    return unauthorized();
  }

  const member = rows.find(
    (row) =>
      text(row[0]).toUpperCase() === STORE &&
      text(row[1]) === nik &&
      text(row[2]) &&
      !/ONLINE/i.test(text(row[3])),
  );
  if (!member) {
    registerFailure(rateKey);
    return unauthorized();
  }

  attempts.delete(rateKey);
  const name = text(member[2]),
    timestamp = new Date().toISOString(),
    ua = text(request.headers.get("user-agent"));
  after(async () => {
    try {
      await appendSheetValues(
        MASTER_ID,
        `'${LOGIN_TAB}'!A:F`,
        [[timestamp, jakartaDate(), nik, name, ua, ip]],
        email,
        key,
        "RAW",
      );
    } catch {}
  });
  const isSpv = /\bSPV\b|SUPERVISOR/i.test(text(member[3]));
  const role = isSpv ? "Supervisor" : text(member[3]) || "Staff";
  const previous = request.cookies?.get(LOGIN_MOTIVATION_COOKIE)?.value;
  const { index, day, text: message } = loginMotivation(previous);
  const motivation = { day, text: message };
  // Greeting is returned only after the same successful authentication as the cookie.
  const response = NextResponse.json({ ok: true, name, role, motivation },{headers:{"cache-control":"private, no-store"}});
  // This non-authentication cookie survives logout and has no NIK or personal data.
  response.cookies.set(LOGIN_MOTIVATION_COOKIE, String(index), {
    ...sessionCookieOptions, path: "/api/auth/login", maxAge: LOGIN_MOTIVATION_COOKIE_AGE,
  });
  response.cookies.set(
    SESSION_COOKIE,
    createSessionToken(
      nik,
      name,
      isSpv,
    ),
    sessionCookieOptions,
  );
  return response;
}
