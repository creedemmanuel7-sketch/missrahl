import { createHmac, timingSafeEqual } from "node:crypto";
import { authSecret } from "./env.js";

export type SessionUser = {
  id: string;
  email?: string;
  name?: string;
};

const COOKIE = "miss_rahl_session";

function b64url(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromB64url(input: string): Buffer {
  const pad = input.length % 4 === 0 ? "" : "=".repeat(4 - (input.length % 4));
  const b64 = input.replace(/-/g, "+").replace(/_/g, "/") + pad;
  return Buffer.from(b64, "base64");
}

function sign(payloadB64: string): string {
  return b64url(
    createHmac("sha256", authSecret()).update(payloadB64).digest(),
  );
}

export function createSessionToken(user: SessionUser, maxAgeSec = 60 * 60 * 24 * 30): string {
  const payload = b64url(
    JSON.stringify({
      ...user,
      exp: Math.floor(Date.now() / 1000) + maxAgeSec,
    }),
  );
  return `${payload}.${sign(payload)}`;
}

export function verifySessionToken(token: string | null | undefined): SessionUser | null {
  if (!token) return null;
  const [payloadB64, sig] = token.split(".");
  if (!payloadB64 || !sig) return null;
  const expected = sign(payloadB64);
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  try {
    const data = JSON.parse(fromB64url(payloadB64).toString("utf8")) as SessionUser & {
      exp?: number;
    };
    if (!data.id) return null;
    if (data.exp && data.exp < Math.floor(Date.now() / 1000)) return null;
    return { id: data.id, email: data.email, name: data.name };
  } catch {
    return null;
  }
}

export function readSessionCookie(req: Request): string | null {
  const raw = req.headers.get("cookie") || "";
  const match = raw.match(/(?:^|;\s*)miss_rahl_session=([^;]*)/);
  return match ? decodeURIComponent(match[1]!) : null;
}

export function sessionCookieHeader(token: string, maxAgeSec = 60 * 60 * 24 * 30): string {
  const secure = process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
  return [
    `${COOKIE}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSec}`,
    secure ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

export function clearSessionCookieHeader(): string {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function resolveSessionUser(req: Request): SessionUser | null {
  const auth = req.headers.get("Authorization");
  const bearer = auth?.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const fromBearer = verifySessionToken(bearer);
  if (fromBearer) return fromBearer;
  return verifySessionToken(readSessionCookie(req));
}

export { COOKIE as SESSION_COOKIE_NAME };
