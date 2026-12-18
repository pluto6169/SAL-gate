import { apiError } from "./responses";
import type { Env } from "../types";

export const SESSION_COOKIE = "sal-session";
export const CSRF_COOKIE = "sal-csrf";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
const PBKDF2_ITERATIONS = 100000;
const encoder = new TextEncoder();

export interface SessionUser {
  id: number;
  email: string;
  display_name: string;
  role: string;
  status: string;
  csrf_token?: string;
}

export interface SessionFound {
  user: SessionUser;
  renewalToken: string | null;
  issuedAt: number;
}

interface SessionPayload {
  uid: number;
  role: string;
  exp: number;
  email: string;
  name: string;
  iat?: number;
  jti?: string;
  issuedAt?: number;
}

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array {
  const padded = text.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function newOpaqueToken(): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(32)));
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

function safeEqualString(a: string, b: string): boolean {
  return timingSafeEqual(encoder.encode(a), encoder.encode(b));
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    key,
    256
  );
  return `pbkdf2$${PBKDF2_ITERATIONS}$${base64Url(salt)}$${base64Url(new Uint8Array(bits))}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > 1000000) return false;
  let salt: Uint8Array;
  let expected: Uint8Array;
  try {
    salt = fromBase64Url(parts[2] ?? "");
    expected = fromBase64Url(parts[3] ?? "");
  } catch {
    return false;
  }
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    key,
    expected.length * 8
  );
  return timingSafeEqual(new Uint8Array(bits), expected);
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidEmail(value: string): boolean {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function sessionSecret(env: Env): string {
  // SESSION_SECRET is the intended production secret. OWNER_TOKEN is a safe
  // fallback so a missing secret never disables accounts silently; local
  // tests use a fixed value in .dev.vars.
  return env.SESSION_SECRET || env.OWNER_TOKEN || "local-test-session-secret";
}

async function hmac(env: Env, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(sessionSecret(env)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(data)));
}

function sessionCookieHeader(token: string, maxAge: number): string {
  return `${SESSION_COOKIE}=${token}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}

export function sessionCookie(token: string): string {
  return sessionCookieHeader(token, SESSION_TTL_SECONDS);
}

export function clearSessionCookie(): string {
  return sessionCookieHeader("", 0);
}

export function csrfCookieHeader(token: string): string {
  return `${CSRF_COOKIE}=${token}; Path=/; Max-Age=3600; HttpOnly; Secure; SameSite=Lax`;
}

export function newCsrfToken(): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(32)));
}

function cookieValue(header: string | null, name: string): string | null {
  if (!header) return null;
  const match = new RegExp(`(?:^|;\\s*)${name}=([^;]+)`).exec(header);
  if (!match?.[1]) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

export function sessionTokenFromRequest(request: Request): string | null {
  return cookieValue(request.headers.get("cookie"), SESSION_COOKIE);
}

export function csrfTokenFromCookie(request: Request): string | null {
  return cookieValue(request.headers.get("cookie"), CSRF_COOKIE);
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  return first ? first.slice(0, 100) : "unknown";
}

async function signSession(env: Env, payload: SessionPayload): Promise<string> {
  const encoded = base64Url(encoder.encode(JSON.stringify(payload)));
  const signature = base64Url(await hmac(env, encoded));
  return `${encoded}.${signature}`;
}

async function verifySession(env: Env, token: string): Promise<SessionPayload | null> {
  const dot = token.indexOf(".");
  if (dot <= 0 || dot !== token.lastIndexOf(".")) return null;
  const encoded = token.slice(0, dot);
  const signatureText = token.slice(dot + 1);
  if (!encoded || !signatureText) return null;
  let signature: Uint8Array;
  try {
    signature = fromBase64Url(signatureText);
  } catch {
    return null;
  }
  const expected = await hmac(env, encoded);
  if (!timingSafeEqual(signature, expected)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(encoded)));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const value = parsed as Record<string, unknown>;
  const uid = Number(value.uid);
  const exp = Number(value.exp);
  if (!Number.isInteger(uid) || uid <= 0) return null;
  if (!Number.isFinite(exp) || exp <= Math.floor(Date.now() / 1000)) return null;
  if (typeof value.role !== "string" || !value.role) return null;
  if (typeof value.email !== "string" || typeof value.name !== "string") return null;
  const issuedAt = Number(value.iat);
  return {
    uid,
    role: value.role,
    exp,
    email: value.email,
    name: value.name,
    issuedAt: Number.isFinite(issuedAt) && issuedAt > 0 ? issuedAt : 0
  };
}

export async function csrfTokenForSession(env: Env, token: string): Promise<string> {
  return base64Url(await hmac(env, `csrf:${token}`));
}

export async function createSession(
  env: Env,
  user: { id: number; email: string; display_name: string; role?: string }
): Promise<string> {
  const payload: SessionPayload = {
    uid: user.id,
    role: user.role || "visitor",
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
    email: user.email,
    name: user.display_name,
    iat: Date.now(),
    jti: base64Url(crypto.getRandomValues(new Uint8Array(12)))
  };
  return signSession(env, payload);
}

const localRevoked = new Map<string, number>();
const localUserCutoffs = new Map<number, number>();

function pruneLocalRevoked(): void {
  if (localRevoked.size < 5000) return;
  const now = Date.now();
  for (const [key, expires] of localRevoked) {
    if (expires <= now) localRevoked.delete(key);
  }
}

async function isLocallyRevoked(token: string): Promise<boolean> {
  const hash = await sha256Hex(token);
  const expires = localRevoked.get(hash);
  if (!expires) return false;
  if (expires <= Date.now()) {
    localRevoked.delete(hash);
    return false;
  }
  return true;
}

export async function revokeUserSessions(env: Env, userId: number): Promise<void> {
  const cutoff = Date.now();
  if (localUserCutoffs.size > 5000) localUserCutoffs.clear();
  localUserCutoffs.set(userId, cutoff);
  try {
    if (env.SAL_SNAPSHOT) {
      await env.SAL_SNAPSHOT.put(`user-cutoff:${userId}`, String(cutoff), { expirationTtl: SESSION_TTL_SECONDS });
    }
  } catch {
    // Best-effort: the database password change still succeeded.
  }
}

async function isUserCutoff(env: Env, userId: number, issuedAt: number, checkKv: boolean): Promise<boolean> {
  const local = localUserCutoffs.get(userId);
  if (local !== undefined) return issuedAt < local;
  if (!checkKv || !env.SAL_SNAPSHOT) return false;
  try {
    const stored = await env.SAL_SNAPSHOT.get(`user-cutoff:${userId}`);
    const cutoff = Number(stored ?? 0);
    return Number.isFinite(cutoff) && cutoff > 0 && issuedAt < cutoff;
  } catch {
    return false;
  }
}

export async function revokeSession(env: Env, request: Request): Promise<void> {
  const token = sessionTokenFromRequest(request);
  if (!token) return;
  const hash = await sha256Hex(token);
  pruneLocalRevoked();
  localRevoked.set(hash, Date.now() + SESSION_TTL_SECONDS * 1000);
  try {
    if (env.SAL_SNAPSHOT) {
      await env.SAL_SNAPSHOT.put(`revoked:${hash}`, "1", { expirationTtl: SESSION_TTL_SECONDS });
    }
  } catch {
    // Revocation is best-effort; the browser cookie is still cleared.
  }
}

async function isRevoked(env: Env, token: string): Promise<boolean> {
  if (await isLocallyRevoked(token)) return true;
  try {
    if (!env.SAL_SNAPSHOT) return false;
    const hash = await sha256Hex(token);
    return (await env.SAL_SNAPSHOT.get(`revoked:${hash}`)) !== null;
  } catch {
    return false;
  }
}

export async function currentUser(request: Request, env: Env): Promise<SessionFound | null> {
  const token = sessionTokenFromRequest(request);
  if (!token) return null;
  if (await isLocallyRevoked(token)) return null;
  const payload = await verifySession(env, token);
  if (!payload) return null;
  const issuedAt = payload.issuedAt ?? 0;
  if (await isUserCutoff(env, payload.uid, issuedAt, false)) return null;
  return {
    user: {
      id: payload.uid,
      email: payload.email,
      display_name: payload.name,
      role: payload.role,
      status: "active",
      csrf_token: await csrfTokenForSession(env, token)
    },
    renewalToken: null,
    issuedAt
  };
}

export async function requireUser(request: Request, env: Env): Promise<SessionFound | Response> {
  const found = await currentUser(request, env);
  if (!found) return apiError(401, "unauthorized", "سجّل الدخول أولًا.");
  const token = sessionTokenFromRequest(request);
  if (token && (await isRevoked(env, token))) {
    return apiError(401, "unauthorized", "سجّل الدخول أولًا.");
  }
  if (await isUserCutoff(env, found.user.id, found.issuedAt, true)) {
    return apiError(401, "unauthorized", "سجّل الدخول أولًا.");
  }
  return found;
}

export async function deleteSession(env: Env, request: Request): Promise<void> {
  await revokeSession(env, request);
}

export async function verifyCsrf(
  request: Request,
  env: Env,
  bodyToken?: string | null
): Promise<boolean> {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true;

  const sessionToken = sessionTokenFromRequest(request);
  const expected = sessionToken
    ? await csrfTokenForSession(env, sessionToken)
    : csrfTokenFromCookie(request);
  const provided = request.headers.get("x-csrf-token") || bodyToken || "";

  if (provided) {
    if (!expected) return false;
    return safeEqualString(provided, expected);
  }

  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  if (contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data")) {
    return false;
  }
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).origin !== new URL(request.url).origin) return false;
    } catch {
      return false;
    }
  }
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "same-site" && fetchSite !== "none") {
    return false;
  }
  return true;
}
