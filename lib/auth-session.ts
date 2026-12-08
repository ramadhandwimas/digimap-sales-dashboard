import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "m238_session";
export const SESSION_MAX_AGE_SECONDS = 24 * 60 * 60;

export type SessionPayload = {
  nik: string;
  name: string;
  isSpv?: boolean;
  exp: number;
};

function secret() {
  const configured = process.env.DASHBOARD_AUTH_SECRET?.trim();
  if (configured) return configured;

  const serviceAccountEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  const privateKey = process.env.GOOGLE_PRIVATE_KEY?.trim();
  if (serviceAccountEmail && privateKey) {
    return createHash("sha256")
      .update("m238-dashboard-session-v1\n")
      .update(serviceAccountEmail)
      .update("\n")
      .update(privateKey)
      .digest("hex");
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("Konfigurasi autentikasi dashboard belum tersedia.");
  }
  return "m238-dashboard-local-development-session";
}

function signature(value: string) {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}

export function createSessionToken(nik: string, name: string, isSpv = false, expiresAt?: number) {
  const maxExpiry=Math.floor(Date.now()/1000)+SESSION_MAX_AGE_SECONDS;
  const payload: SessionPayload = {
      nik,
      name,
      isSpv,
      exp: expiresAt === undefined ? maxExpiry : Math.min(expiresAt,maxExpiry),
    },
    encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${signature(encoded)}`;
}

export function verifySessionToken(token?: string): SessionPayload | null {
  if (!token) return null;
  try {
    const [encoded, supplied] = token.split(".");
    if (!encoded || !supplied) return null;
    const expected = signature(encoded),
      left = Buffer.from(supplied),
      right = Buffer.from(expected);
    if (left.length !== right.length || !timingSafeEqual(left, right))
      return null;
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as SessionPayload;
    if (!payload.nik || !payload.name || !Number.isSafeInteger(payload.exp) || payload.exp <= Date.now() / 1000)
      return null;
    return payload;
  } catch {
    return null;
  }
}

export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/",
  maxAge: SESSION_MAX_AGE_SECONDS,
};

// A verified role upgrade never starts a fresh login window.
export function existingSessionCookieOptions(expiresAt:number){
 return {...sessionCookieOptions,maxAge:Math.max(0,Math.min(SESSION_MAX_AGE_SECONDS,expiresAt-Math.floor(Date.now()/1000)))};
}
