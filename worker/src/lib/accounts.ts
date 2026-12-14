import { apiError } from "./responses";
import type { Env } from "../types";

export const SESSION_COOKIE = "sal-session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
const SESSION_RENEW_AFTER_SECONDS = 60 * 60 * 24;
const PBKDF2_ITERATIONS = 100000;

export interface SessionUser {
  id: number;
  email: string;
  display_name: string;
  status: string;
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

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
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
    new TextEncoder().encode(password),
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

function sessionCookieHeader(token: string, maxAge: number): string {
  const secure = "Secure; ";
  return `${SESSION_COOKIE}=${token}; Path=/; Max-Age=${maxAge}; HttpOnly; ${secure}SameSite=Lax`;
}

export function sessionCookie(token: string): string {
  return sessionCookieHeader(token, SESSION_TTL_SECONDS);
}

export function clearSessionCookie(): string {
  return sessionCookieHeader("", 0);
}

function tokenFromCookie(header: string | null): string | null {
  if (!header) return null;
  const match = new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`).exec(header);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  return first ? first.slice(0, 100) : "unknown";
}

export async function createSession(env: Env, userId: number): Promise<string> {
  const token = base64Url(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = await sha256Hex(token);
  const expires = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
  await env.DB.prepare(
    "INSERT INTO sessions (user_id, token_hash, expires_at) VALUES (?, ?, ?)"
  )
    .bind(userId, tokenHash, expires)
    .run();
  return token;
}

export async function currentUser(
  request: Request,
  env: Env
): Promise<{ user: SessionUser; renewalToken: string | null } | null> {
  const token = tokenFromCookie(request.headers.get("cookie"));
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(
    `SELECT s.id AS session_id, s.expires_at, s.last_seen_at,
            u.id, u.email, u.display_name, u.status
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?`
  )
    .bind(tokenHash)
    .first<{
      session_id: number;
      expires_at: string;
      last_seen_at: string;
      id: number;
      email: string;
      display_name: string;
      status: string;
    }>();
  if (!row || row.status !== "active") return null;

  const now = Date.now();
  const expires = Date.parse(row.expires_at);
  const lastSeen = Date.parse(row.last_seen_at);
  if (Number.isNaN(expires) || expires <= now) {
    await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(row.session_id).run();
    return null;
  }

  let renewalToken: string | null = null;
  if (Number.isNaN(lastSeen) || now - lastSeen > SESSION_RENEW_AFTER_SECONDS * 1000) {
    const newExpiry = new Date(now + SESSION_TTL_SECONDS * 1000).toISOString();
    await env.DB.prepare(
      "UPDATE sessions SET expires_at = ?, last_seen_at = ? WHERE id = ?"
    )
      .bind(newExpiry, new Date(now).toISOString(), row.session_id)
      .run();
    renewalToken = token;
  } else {
    await env.DB.prepare("UPDATE sessions SET last_seen_at = ? WHERE id = ?")
      .bind(new Date(now).toISOString(), row.session_id)
      .run();
  }

  return {
    user: { id: row.id, email: row.email, display_name: row.display_name, status: row.status },
    renewalToken
  };
}

export async function requireUser(
  request: Request,
  env: Env
): Promise<{ user: SessionUser; renewalToken: string | null } | Response> {
  const found = await currentUser(request, env);
  if (!found) return apiError(401, "unauthorized", "سجّل الدخول أولًا.");
  return found;
}

export async function deleteSession(env: Env, request: Request): Promise<void> {
  const token = tokenFromCookie(request.headers.get("cookie"));
  if (!token) return;
  const tokenHash = await sha256Hex(token);
  await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
}
