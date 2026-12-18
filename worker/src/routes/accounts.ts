import { document, escapeHtml } from "../lib/html";
import { isLanguage, languageCookieHeader, siteLanguage, t, type Language } from "../lib/i18n";
import { recordRevision } from "../lib/audit";
import {
  clearSessionCookie,
  clientIp,
  createSession,
  csrfCookieHeader,
  csrfTokenForSession,
  csrfTokenFromCookie,
  currentUser,
  deleteSession,
  hashPassword,
  isValidEmail,
  newCsrfToken,
  newOpaqueToken,
  normalizeEmail,
  requireUser,
  revokeSession,
  revokeUserSessions,
  sessionCookie,
  sessionTokenFromRequest,
  sha256Hex,
  verifyCsrf,
  verifyPassword,
  type SessionUser
} from "../lib/accounts";
import { requireOwner } from "../lib/auth";
import { buildAccountEmail, emailEnabled, emailProvider, fakeEmailOutbox, sendEmail } from "../lib/email";
import { MAX_BODY_BYTES, apiError, json, readJson, type JsonBodyResult } from "../lib/responses";
import type { Env } from "../types";

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const PAIR_MAX_ATTEMPTS = 5;
const IP_MAX_ATTEMPTS = 20;
const EMAIL_MAX_ATTEMPTS = 10;
const REGISTER_IP_MAX_ATTEMPTS = 100;
const REGISTER_EMAIL_MAX_ATTEMPTS = 5;
const DUMMY_PASSWORD_HASH = "pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const MAX_FAVORITES = 1000;
const MAX_NOTES = 200;
const MAX_COLLECTIONS = 50;
const MAX_COLLECTION_ITEMS = 500;
const EMAIL_TOKEN_TTL_MS = 60 * 60 * 1000;
const EMAIL_WINDOW_MS = 15 * 60 * 1000;
const EMAIL_PAIR_MAX = 5;
const EMAIL_IP_MAX = 20;
const EMAIL_EMAIL_MAX = 10;
const FORGOT_UNIFIED_MESSAGE =
  "إن كان هذا البريد مسجلًا لدينا فسيصلك رابط لتعيين كلمة مرور جديدة. تحقق من بريدك.";

// Extra in-isolate limit for verification/reset email requests. A D1 table
// (email_request_attempts) makes the same limit shared across isolates.
const emailAttempts = new Map<string, number[]>();

function recentEmailAttempts(key: string, now: number): number[] {
  const list = emailAttempts.get(key);
  if (!list) return [];
  const fresh = list.filter((stamp) => now - stamp < EMAIL_WINDOW_MS);
  if (fresh.length) emailAttempts.set(key, fresh);
  else emailAttempts.delete(key);
  return fresh;
}

async function emailRateLimitState(
  env: Env,
  kind: "verify" | "reset",
  ip: string,
  email: string
): Promise<{ limited: boolean; retryAfter: number }> {
  const now = Date.now();
  const pair = recentEmailAttempts(`${kind}:pair:${ip}|${email}`, now);
  const byIp = recentEmailAttempts(`${kind}:ip:${ip}`, now);
  const byEmail = recentEmailAttempts(`${kind}:email:${email}`, now);
  const cutoff = new Date(now - EMAIL_WINDOW_MS).toISOString();
  const counts = await env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM email_request_attempts WHERE kind = ? AND ip = ? AND email_normalized = ? AND attempted_at >= ?) AS pair_n,
       (SELECT COUNT(*) FROM email_request_attempts WHERE kind = ? AND ip = ? AND attempted_at >= ?) AS ip_n,
       (SELECT COUNT(*) FROM email_request_attempts WHERE kind = ? AND email_normalized = ? AND attempted_at >= ?) AS email_n`
  )
    .bind(kind, ip, email, cutoff, kind, ip, cutoff, kind, email, cutoff)
    .first<{ pair_n: number; ip_n: number; email_n: number }>();
  const pairLimited = pair.length >= EMAIL_PAIR_MAX || Number(counts?.pair_n ?? 0) >= EMAIL_PAIR_MAX;
  const ipLimited = byIp.length >= EMAIL_IP_MAX || Number(counts?.ip_n ?? 0) >= EMAIL_IP_MAX;
  const emailLimited = byEmail.length >= EMAIL_EMAIL_MAX || Number(counts?.email_n ?? 0) >= EMAIL_EMAIL_MAX;
  const limited = pairLimited || ipLimited || emailLimited;
  if (!limited) return { limited: false, retryAfter: 0 };
  const oldest = Math.min(
    pairLimited && pair.length ? pair[0]! : now,
    ipLimited && byIp.length ? byIp[0]! : now,
    emailLimited && byEmail.length ? byEmail[0]! : now
  );
  return { limited: true, retryAfter: Math.max(1, Math.ceil((oldest + EMAIL_WINDOW_MS - now) / 1000)) };
}

async function recordEmailAttempt(env: Env, kind: "verify" | "reset", ip: string, email: string): Promise<void> {
  const now = Date.now();
  if (emailAttempts.size > 5000) emailAttempts.clear();
  for (const key of [`${kind}:pair:${ip}|${email}`, `${kind}:ip:${ip}`, `${kind}:email:${email}`]) {
    const list = recentEmailAttempts(key, now);
    list.push(now);
    emailAttempts.set(key, list);
  }
  await env.DB.prepare(
    "INSERT INTO email_request_attempts (kind, ip, email_normalized) VALUES (?, ?, ?)"
  )
    .bind(kind, ip, email)
    .run();
}

function tokenTtlMs(env: Env, requested: unknown): number {
  const seconds = Number(requested);
  if (emailProvider(env) === "fake" && Number.isFinite(seconds) && seconds >= 1 && seconds <= 3600) {
    return Math.floor(seconds * 1000);
  }
  return EMAIL_TOKEN_TTL_MS;
}

async function issueEmailToken(
  env: Env,
  userId: number,
  purpose: "verify" | "reset",
  ttlMs: number
): Promise<string> {
  const now = new Date().toISOString();
  await env.DB.prepare(
    "UPDATE email_tokens SET used_at = ? WHERE user_id = ? AND purpose = ? AND used_at IS NULL"
  )
    .bind(now, userId, purpose)
    .run();
  const token = newOpaqueToken();
  const tokenHash = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();
  await env.DB.prepare(
    "INSERT INTO email_tokens (user_id, purpose, token_hash, expires_at) VALUES (?, ?, ?, ?)"
  )
    .bind(userId, purpose, tokenHash, expiresAt)
    .run();
  return token;
}

function emailLink(base: string, path: string, token: string, lang: Language): string {
  const query = `token=${encodeURIComponent(token)}${lang === "ar" ? "" : `&lang=${lang}`}`;
  return `${base}${path}?${query}`;
}

function textField(body: Record<string, unknown>, key: string): string | null {
  const value = body[key];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : null;
}

function invalid(field: string, message: string): Response {
  return apiError(400, "invalid_field", message, { field });
}

function isDatabaseError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /D1_ERROR|exceeded.*free tier|row read limit|no such table|SQLITE_|database is locked|database unavailable/i.test(message);
}

function accountsUnavailable(): Response {
  return apiError(503, "accounts_unavailable", "خدمة الحسابات غير متاحة مؤقتًا. حاول بعد قليل.");
}

function workspaceLimit(message: string): Response {
  return apiError(409, "limit_reached", message);
}

async function countRows(env: Env, sql: string, ...binds: unknown[]): Promise<number> {
  const row = await env.DB.prepare(sql).bind(...binds).first<{ n: number }>();
  return Number(row?.n ?? 0);
}

function safeNextPath(value: string | null): string {
  if (!value) return "/account";
  const path = value.trim();
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\") || /[\u0000-\u001f]/.test(path)) return "/account";
  if (/^\/(?:api|admin|login|register|logout)(?:\/|$|\?)/.test(path)) return "/account";
  return path.slice(0, 500);
}

async function readAuthBody(request: Request): Promise<JsonBodyResult> {
  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  if (contentType.includes("application/x-www-form-urlencoded")) {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) {
      return { ok: false, response: apiError(413, "payload_too_large", `Body must be at most ${MAX_BODY_BYTES} bytes.`) };
    }
    const params = new URLSearchParams(raw);
    const value: Record<string, unknown> = {};
    for (const [key, item] of params) value[key] = item;
    return { ok: true, value };
  }
  return readJson(request);
}

async function formCsrfToken(request: Request): Promise<string | null> {
  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  if (!contentType.includes("application/x-www-form-urlencoded")) return null;
  const raw = await request.text();
  return new URLSearchParams(raw).get("csrf_token");
}

// Cheap in-isolate rate limit: no D1 writes on failed attempts.
const attempts = new Map<string, number[]>();

function recentAttempts(key: string, now: number): number[] {
  const list = attempts.get(key);
  if (!list) return [];
  const fresh = list.filter((stamp) => now - stamp < LOGIN_WINDOW_MS);
  if (fresh.length) attempts.set(key, fresh);
  else attempts.delete(key);
  return fresh;
}

function rateLimitState(ip: string, email: string): { limited: boolean; retryAfter: number } {
  const now = Date.now();
  const pair = recentAttempts(`pair:${ip}|${email}`, now);
  const byIp = recentAttempts(`ip:${ip}`, now);
  const byEmail = recentAttempts(`email:${email}`, now);
  const limited =
    pair.length >= PAIR_MAX_ATTEMPTS ||
    byIp.length >= IP_MAX_ATTEMPTS ||
    byEmail.length >= EMAIL_MAX_ATTEMPTS;
  if (!limited) return { limited: false, retryAfter: 0 };
  const oldest = Math.min(
    pair.length >= PAIR_MAX_ATTEMPTS ? pair[0]! : now,
    byIp.length >= IP_MAX_ATTEMPTS ? byIp[0]! : now,
    byEmail.length >= EMAIL_MAX_ATTEMPTS ? byEmail[0]! : now
  );
  return { limited: true, retryAfter: Math.max(1, Math.ceil((oldest + LOGIN_WINDOW_MS - now) / 1000)) };
}

function recordFailure(ip: string, email: string): void {
  const now = Date.now();
  if (attempts.size > 5000) attempts.clear();
  for (const key of [`pair:${ip}|${email}`, `ip:${ip}`, `email:${email}`]) {
    const list = recentAttempts(key, now);
    list.push(now);
    attempts.set(key, list);
  }
}

function clearFailures(ip: string, email: string): void {
  attempts.delete(`pair:${ip}|${email}`);
}

function registerLimitState(ip: string, email: string): { limited: boolean; retryAfter: number } {
  const now = Date.now();
  const byIp = recentAttempts(`regip:${ip}`, now);
  const byEmail = recentAttempts(`regemail:${email}`, now);
  const limited = byIp.length >= REGISTER_IP_MAX_ATTEMPTS || byEmail.length >= REGISTER_EMAIL_MAX_ATTEMPTS;
  if (!limited) return { limited: false, retryAfter: 0 };
  const oldest = Math.min(
    byIp.length >= REGISTER_IP_MAX_ATTEMPTS ? byIp[0]! : now,
    byEmail.length >= REGISTER_EMAIL_MAX_ATTEMPTS ? byEmail[0]! : now
  );
  return { limited: true, retryAfter: Math.max(1, Math.ceil((oldest + LOGIN_WINDOW_MS - now) / 1000)) };
}

function recordRegisterAttempt(ip: string, email: string): void {
  const now = Date.now();
  if (attempts.size > 5000) attempts.clear();
  for (const key of [`regip:${ip}`, `regemail:${email}`]) {
    const list = recentAttempts(key, now);
    list.push(now);
    attempts.set(key, list);
  }
}

// Small shared check for the in-isolate fast path: five failures on one
// Cloudflare isolate are enough, but production can route across isolates.
// One small COUNT query on the existing login_attempts table makes the limit
// shared without touching D1 for session checks on public pages.
async function recentDbAttempts(
  env: Env,
  ip: string,
  email: string
): Promise<{ pair_n: number; ip_n: number; email_n: number } | null> {
  const cutoff = new Date(Date.now() - LOGIN_WINDOW_MS).toISOString();
  try {
    return await env.DB.prepare(
      `SELECT
         (SELECT COUNT(*) FROM login_attempts WHERE ip = ? AND email_normalized = ? AND attempted_at >= ?) AS pair_n,
         (SELECT COUNT(*) FROM login_attempts WHERE ip = ? AND attempted_at >= ?) AS ip_n,
         (SELECT COUNT(*) FROM login_attempts WHERE email_normalized = ? AND attempted_at >= ?) AS email_n`
    )
      .bind(ip, email, cutoff, ip, cutoff, email, cutoff)
      .first<{ pair_n: number; ip_n: number; email_n: number }>();
  } catch {
    return null;
  }
}

async function recordDbAttempt(env: Env, ip: string, email: string): Promise<void> {
  try {
    await env.DB.prepare("INSERT INTO login_attempts (ip, email_normalized) VALUES (?, ?)")
      .bind(ip, email)
      .run();
  } catch {
    // Memory limit still applies if the audit insert fails.
  }
}

interface UserRow {
  id: number;
  email: string;
  display_name: string;
  password_hash: string;
  email_verified_at: string | null;
  status: string;
  role: string;
  created_at: string;
}

async function userByEmail(env: Env, email: string): Promise<UserRow | null> {
  return env.DB.prepare(
    `SELECT id, email, display_name, password_hash, email_verified_at, status, role, created_at
     FROM users WHERE email = ?`
  )
    .bind(email)
    .first<UserRow>();
}

function publicUser(user: SessionUser | UserRow): { id: number; email: string; display_name: string; role: string } {
  return { id: user.id, email: user.email, display_name: user.display_name, role: user.role || "visitor" };
}

export async function register(request: Request, env: Env): Promise<Response> {
  const body = await readAuthBody(request);
  if (!body.ok) return body.response;
  if (!(await verifyCsrf(request, env, textField(body.value, "csrf_token")))) {
    return apiError(403, "csrf_failed", "انتهت صلاحية النموذج. أعد تحميل الصفحة وحاول مرة أخرى.");
  }

  const email = normalizeEmail(textField(body.value, "email") ?? "");
  const displayName = textField(body.value, "display_name");
  const password = typeof body.value.password === "string" ? body.value.password : "";
  const ip = clientIp(request);
  const registerLimit = registerLimitState(ip, email);
  if (registerLimit.limited) {
    return json(
      { error: { code: "too_many_attempts", message: "حاول مرة أخرى بعد قليل. تجاوزت عدد المحاولات الحد." } },
      429,
      { "retry-after": String(registerLimit.retryAfter) }
    );
  }
  recordRegisterAttempt(ip, email);

  if (!isValidEmail(email)) return invalid("email", "اكتب بريدًا إلكترونيًا صحيحًا.");
  if (!displayName || displayName.length > 100) {
    return invalid("display_name", "اكتب الاسم المعروض (حتى 100 حرف).");
  }
  if (password.length < 8 || password.length > 200) {
    return invalid("password", "يجب أن تكون كلمة المرور 8 أحرف على الأقل.");
  }

  try {
    const existing = await userByEmail(env, email);
    if (existing && existing.status !== "deleted") {
      return apiError(409, "registration_conflict", "تعذّر إنشاء الحساب بهذه البيانات. حاول تسجيل الدخول أو استخدم بريدًا آخر.");
    }

    const passwordHash = await hashPassword(password);
    let id: number;
    if (existing) {
      await env.DB.prepare(
        `UPDATE users SET display_name = ?, password_hash = ?, email_verified_at = NULL,
         status = 'active', role = 'visitor', updated_at = ? WHERE id = ?`
      )
        .bind(displayName, passwordHash, new Date().toISOString(), existing.id)
        .run();
      id = existing.id;
    } else {
      const result = await env.DB.prepare(
        "INSERT INTO users (email, display_name, password_hash, role) VALUES (?, ?, ?, 'visitor')"
      )
        .bind(email, displayName, passwordHash)
        .run();
      id = Number(result.meta.last_row_id);
    }

    await recordRevision(env, {
      entityType: "user",
      entityId: id,
      summary: "account registered",
      after: { email, display_name: displayName, role: "visitor" }
    });

    const user = { id, email, display_name: displayName, role: "visitor" };
    const token = await createSession(env, user);
    return json({ user: { ...user } }, 201, { "set-cookie": sessionCookie(token) });
  } catch (error) {
    if (isDatabaseError(error)) return accountsUnavailable();
    throw error;
  }
}

export async function login(request: Request, env: Env): Promise<Response> {
  const body = await readAuthBody(request);
  if (!body.ok) return body.response;
  if (!(await verifyCsrf(request, env, textField(body.value, "csrf_token")))) {
    return apiError(403, "csrf_failed", "انتهت صلاحية النموذج. أعد تحميل الصفحة وحاول مرة أخرى.");
  }

  const email = normalizeEmail(textField(body.value, "email") ?? "");
  const password = typeof body.value.password === "string" ? body.value.password : "";
  const ip = clientIp(request);

  if (!isValidEmail(email)) return invalid("email", "اكتب بريدًا إلكترونيًا صحيحًا.");
  const limit = rateLimitState(ip, email);
  const dbCounts = await recentDbAttempts(env, ip, email);
  const dbLimited = Boolean(
    dbCounts &&
      (Number(dbCounts.pair_n) >= PAIR_MAX_ATTEMPTS ||
        Number(dbCounts.ip_n) >= IP_MAX_ATTEMPTS ||
        Number(dbCounts.email_n) >= EMAIL_MAX_ATTEMPTS)
  );
  if (limit.limited || dbLimited) {
    return json(
      { error: { code: "too_many_attempts", message: "حاول مرة أخرى بعد قليل. تجاوزت عدد المحاولات الحد." } },
      429,
      { "retry-after": String(limit.retryAfter || 60) }
    );
  }

  try {
    const user = await userByEmail(env, email);
    const ok =
      user !== null &&
      user.status === "active" &&
      (await verifyPassword(password, user.password_hash));
    if (!ok) {
      if (!user) await verifyPassword(password, DUMMY_PASSWORD_HASH);
      recordFailure(ip, email);
      await recordDbAttempt(env, ip, email);
      return apiError(401, "invalid_credentials", "البريد الإلكتروني أو كلمة المرور غير صحيحة.");
    }

    clearFailures(ip, email);
    await env.DB.prepare("DELETE FROM login_attempts WHERE ip = ? AND email_normalized = ?")
      .bind(ip, email)
      .run()
      .catch(() => undefined);
    const token = await createSession(env, user);
    return json({ user: publicUser(user) }, 200, { "set-cookie": sessionCookie(token) });
  } catch (error) {
    if (isDatabaseError(error)) return accountsUnavailable();
    throw error;
  }
}

export async function logout(request: Request, env: Env): Promise<Response> {
  const bodyToken = await formCsrfToken(request);
  if (!(await verifyCsrf(request, env, bodyToken))) {
    return apiError(403, "csrf_failed", "انتهت صلاحية النموذج. أعد تحميل الصفحة وحاول مرة أخرى.");
  }
  await deleteSession(env, request);
  return json({ ok: true }, 200, { "set-cookie": clearSessionCookie() });
}

export async function requestEmailVerification(request: Request, env: Env): Promise<Response> {
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  const body = await readAuthBody(request);
  if (!body.ok) return body.response;
  if (!(await verifyCsrf(request, env, textField(body.value, "csrf_token")))) {
    return apiError(403, "csrf_failed", "انتهت صلاحية النموذج. أعد تحميل الصفحة وحاول مرة أخرى.");
  }
  const lang = siteLanguage(request, new URL(request.url));
  const IP = clientIp(request);

  try {
    const user = await env.DB.prepare(
      "SELECT email, display_name, email_verified_at, status FROM users WHERE id = ?"
    )
      .bind(found.user.id)
      .first<{ email: string; display_name: string; email_verified_at: string | null; status: string }>();
    if (!user || user.status !== "active") {
      return apiError(401, "unauthorized", "سجّل الدخول أولًا.");
    }
    if (user.email_verified_at) {
      return json({ ok: true, already_verified: true, delivery: "none" }, 200);
    }
    const email = normalizeEmail(user.email);
    const limit = await emailRateLimitState(env, "verify", IP, email);
    if (limit.limited) {
      return json(
        { error: { code: "too_many_requests", message: "طلبات كثيرة. حاول مرة أخرى بعد قليل." } },
        429,
        { "retry-after": String(limit.retryAfter) }
      );
    }
    await recordEmailAttempt(env, "verify", IP, email);
    const ttlMs = tokenTtlMs(env, body.value.ttl_seconds);
    const token = await issueEmailToken(env, found.user.id, "verify", ttlMs);
    const link = emailLink(new URL(request.url).origin, "/verify-email", token, lang);
    const message = buildAccountEmail(lang, "verify", link, email);
    const result = await sendEmail(env, message);
    return json(
      {
        ok: true,
        email_verified: false,
        delivery: result.ok ? "sent" : result.disabled ? "disabled" : "failed"
      },
      200
    );
  } catch (error) {
    if (isDatabaseError(error)) return accountsUnavailable();
    throw error;
  }
}

interface ResetTokenRow {
  id: number;
  user_id: number;
  expires_at: string;
  used_at: string | null;
  status: string;
}

async function findUsableResetToken(env: Env, token: string): Promise<ResetTokenRow | null> {
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(token)) return null;
  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(
    `SELECT t.id, t.user_id, t.expires_at, t.used_at, u.status
     FROM email_tokens t JOIN users u ON u.id = t.user_id
     WHERE t.token_hash = ? AND t.purpose = 'reset'`
  )
    .bind(tokenHash)
    .first<ResetTokenRow>();
  if (!row || row.used_at || row.status !== "active") return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) return null;
  return row;
}

export async function forgot(request: Request, env: Env): Promise<Response> {
  const body = await readAuthBody(request);
  if (!body.ok) return body.response;
  if (!(await verifyCsrf(request, env, textField(body.value, "csrf_token")))) {
    return apiError(403, "csrf_failed", "انتهت صلاحية النموذج. أعد تحميل الصفحة وحاول مرة أخرى.");
  }
  const email = normalizeEmail(textField(body.value, "email") ?? "");
  if (!isValidEmail(email)) return invalid("email", "اكتب بريدًا إلكترونيًا صحيحًا.");
  const IP = clientIp(request);
  const lang = siteLanguage(request, new URL(request.url));

  try {
    const limit = await emailRateLimitState(env, "reset", IP, email);
    if (limit.limited) {
      return json(
        { error: { code: "too_many_requests", message: "طلبات كثيرة. حاول مرة أخرى بعد قليل." } },
        429,
        { "retry-after": String(limit.retryAfter) }
      );
    }
    await recordEmailAttempt(env, "reset", IP, email);
    const user = await userByEmail(env, email);
    if (user && user.status === "active") {
      const ttlMs = tokenTtlMs(env, body.value.ttl_seconds);
      const token = await issueEmailToken(env, user.id, "reset", ttlMs);
      const link = emailLink(new URL(request.url).origin, "/reset", token, lang);
      const message = buildAccountEmail(lang, "reset", link, email);
      await sendEmail(env, message);
    }
    // Uniform response for existing and unknown emails (no enumeration).
    return json({ ok: true, message: FORGOT_UNIFIED_MESSAGE }, 200);
  } catch (error) {
    if (isDatabaseError(error)) return accountsUnavailable();
    throw error;
  }
}

export async function resetPassword(request: Request, env: Env): Promise<Response> {
  const body = await readAuthBody(request);
  if (!body.ok) return body.response;
  if (!(await verifyCsrf(request, env, textField(body.value, "csrf_token")))) {
    return apiError(403, "csrf_failed", "انتهت صلاحية النموذج. أعد تحميل الصفحة وحاول مرة أخرى.");
  }
  const token = textField(body.value, "token") ?? "";
  const password = typeof body.value.password === "string" ? body.value.password : "";
  if (!token) return apiError(400, "invalid_token", "الرابط غير صالح أو انتهت صلاحيته.");
  if (password.length < 8 || password.length > 200) {
    return invalid("password", "يجب أن تكون كلمة المرور 8 أحرف على الأقل.");
  }

  try {
    const row = await findUsableResetToken(env, token);
    if (!row) return apiError(400, "invalid_token", "الرابط غير صالح أو انتهت صلاحيته.");
    const now = new Date().toISOString();
    const claimed = await env.DB.prepare(
      "UPDATE email_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL"
    )
      .bind(now, row.id)
      .run();
    if (Number(claimed.meta.changes ?? 0) !== 1) {
      return apiError(400, "invalid_token", "الرابط غير صالح أو انتهت صلاحيته.");
    }
    const passwordHash = await hashPassword(password);
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?").bind(
        passwordHash,
        now,
        row.user_id
      ),
      env.DB.prepare(
        "UPDATE email_tokens SET used_at = ? WHERE user_id = ? AND purpose = 'reset' AND used_at IS NULL"
      ).bind(now, row.user_id),
      env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(row.user_id)
    ]);
    await revokeUserSessions(env, row.user_id);
    await recordRevision(env, {
      entityType: "user",
      entityId: row.user_id,
      summary: "password reset completed",
      after: { password_reset: true }
    });
    return json({ ok: true }, 200);
  } catch (error) {
    if (isDatabaseError(error)) return accountsUnavailable();
    throw error;
  }
}

export async function devEmailOutbox(request: Request, env: Env): Promise<Response> {
  if (request.method !== "GET") return apiError(405, "method_not_allowed", "Use GET.");
  if (emailProvider(env) !== "fake") return apiError(404, "not_found", "No route matches this path.");
  const denied = requireOwner(request, env);
  if (denied) return denied;
  const url = new URL(request.url);
  const to = url.searchParams.get("to") ?? undefined;
  return json({ items: fakeEmailOutbox(to) }, 200);
}

export async function me(request: Request, env: Env): Promise<Response> {
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  return json({ user: publicUser(found.user), csrf_token: found.user.csrf_token ?? null }, 200);
}

export async function updateProfile(request: Request, env: Env): Promise<Response> {
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  const body = await readAuthBody(request);
  if (!body.ok) return body.response;
  if (!(await verifyCsrf(request, env, textField(body.value, "csrf_token")))) {
    return apiError(403, "csrf_failed", "انتهت صلاحية النموذج. أعد تحميل الصفحة وحاول مرة أخرى.");
  }
  const displayName = textField(body.value, "display_name");
  if (!displayName || displayName.length > 100) {
    return invalid("display_name", "اكتب الاسم المعروض (حتى 100 حرف).");
  }

  try {
    await env.DB.prepare("UPDATE users SET display_name = ?, updated_at = ? WHERE id = ?")
      .bind(displayName, new Date().toISOString(), found.user.id)
      .run();
    await recordRevision(env, {
      entityType: "user",
      entityId: found.user.id,
      summary: "profile display name updated",
      before: { display_name: found.user.display_name },
      after: { display_name: displayName }
    });
    const updated = { ...found.user, display_name: displayName };
    const token = await createSession(env, updated);
    await revokeSession(env, request);
    return json(
      { user: publicUser(updated), csrf_token: await csrfTokenForSession(env, token) },
      200,
      { "set-cookie": sessionCookie(token) }
    );
  } catch (error) {
    if (isDatabaseError(error)) return accountsUnavailable();
    throw error;
  }
}

async function conceptByPublicId(env: Env, publicId: string) {
  return env.DB.prepare(
    "SELECT id, public_id, canonical_url, page_title, lifecycle_state FROM concepts WHERE public_id = ?"
  )
    .bind(publicId)
    .first<{ id: number; public_id: string; canonical_url: string; page_title: string; lifecycle_state: string }>();
}

function withRenewal(response: Response, renewalToken: string | null): Response {
  if (!renewalToken) return response;
  const headers = new Headers(response.headers);
  headers.set("set-cookie", sessionCookie(renewalToken));
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

export async function listFavorites(request: Request, env: Env): Promise<Response> {
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  const rows = await env.DB.prepare(
    `SELECT c.public_id, c.canonical_url, c.page_title, f.created_at
     FROM favorites f JOIN concepts c ON c.id = f.concept_id
     WHERE f.user_id = ? ORDER BY f.created_at DESC`
  )
    .bind(found.user.id)
    .all();
  return withRenewal(json({ items: rows.results }), found.renewalToken);
}

export async function addFavorite(request: Request, env: Env): Promise<Response> {
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const publicId = textField(body.value, "concept_public_id");
  if (!publicId) return invalid("concept_public_id", "concept_public_id مطلوب.");
  const concept = await conceptByPublicId(env, publicId.toUpperCase());
  if (!concept) return apiError(404, "concept_not_found", "لا يوجد مفهوم بهذا المعرّف.");
  const existing = await env.DB.prepare("SELECT 1 AS ok FROM favorites WHERE user_id = ? AND concept_id = ?")
    .bind(found.user.id, concept.id)
    .first<{ ok: number }>();
  if (!existing) {
    const count = await countRows(env, "SELECT COUNT(*) AS n FROM favorites WHERE user_id = ?", found.user.id);
    if (count >= MAX_FAVORITES) {
      return withRenewal(workspaceLimit(`بلغت الحد الأقصى لعدد المفاهيم في المفضلة (${MAX_FAVORITES}).`), found.renewalToken);
    }
  }

  await env.DB.prepare("INSERT OR IGNORE INTO favorites (user_id, concept_id) VALUES (?, ?)")
    .bind(found.user.id, concept.id)
    .run();
  await recordRevision(env, {
    entityType: "user_favorite",
    entityId: found.user.id,
    summary: "concept added to favorites",
    after: { user_id: found.user.id, concept_public_id: concept.public_id }
  });
  return withRenewal(json({ concept_public_id: concept.public_id }, 201), found.renewalToken);
}

export async function removeFavorite(request: Request, env: Env, publicId: string): Promise<Response> {
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  const concept = await conceptByPublicId(env, publicId.toUpperCase());
  if (concept) {
    await env.DB.prepare("DELETE FROM favorites WHERE user_id = ? AND concept_id = ?")
      .bind(found.user.id, concept.id)
      .run();
  }
  return withRenewal(json({ ok: true }), found.renewalToken);
}

export async function listNotes(request: Request, env: Env): Promise<Response> {
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  const rows = await env.DB.prepare(
    `SELECT n.id, n.body, n.created_at, n.updated_at,
            c.public_id, c.canonical_url, c.page_title
     FROM concept_notes n JOIN concepts c ON c.id = n.concept_id
     WHERE n.user_id = ? ORDER BY n.updated_at DESC`
  )
    .bind(found.user.id)
    .all();
  return withRenewal(json({ items: rows.results }), found.renewalToken);
}

export async function addNote(request: Request, env: Env): Promise<Response> {
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const publicId = textField(body.value, "concept_public_id");
  const noteBody = textField(body.value, "body");
  if (!publicId) return invalid("concept_public_id", "concept_public_id مطلوب.");
  if (!noteBody || noteBody.length > 5000) {
    return invalid("body", "اكتب ملاحظة (حتى 5000 حرف).");
  }
  const concept = await conceptByPublicId(env, publicId.toUpperCase());
  if (!concept) return apiError(404, "concept_not_found", "لا يوجد مفهوم بهذا المعرّف.");
  const noteCount = await countRows(env, "SELECT COUNT(*) AS n FROM concept_notes WHERE user_id = ?", found.user.id);
  if (noteCount >= MAX_NOTES) {
    return withRenewal(workspaceLimit(`بلغت الحد الأقصى لعدد الملاحظات (${MAX_NOTES}).`), found.renewalToken);
  }

  const result = await env.DB.prepare(
    "INSERT INTO concept_notes (user_id, concept_id, body) VALUES (?, ?, ?)"
  )
    .bind(found.user.id, concept.id, noteBody)
    .run();
  const id = Number(result.meta.last_row_id);
  await recordRevision(env, {
    entityType: "user_note",
    entityId: id,
    summary: "note created",
    after: { user_id: found.user.id, concept_public_id: concept.public_id }
  });
  return withRenewal(json({ id, concept_public_id: concept.public_id, body: noteBody }, 201), found.renewalToken);
}

export async function deleteNote(request: Request, env: Env, noteId: number): Promise<Response> {
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  await env.DB.prepare("DELETE FROM concept_notes WHERE id = ? AND user_id = ?")
    .bind(noteId, found.user.id)
    .run();
  return withRenewal(json({ ok: true }), found.renewalToken);
}

export async function listCollections(request: Request, env: Env): Promise<Response> {
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  const rows = await env.DB.prepare(
    `SELECT c.id, c.name, c.description, c.is_private, c.created_at, c.updated_at,
            COUNT(ci.concept_id) AS item_count
     FROM collections c LEFT JOIN collection_items ci ON ci.collection_id = c.id
     WHERE c.user_id = ? GROUP BY c.id ORDER BY c.updated_at DESC`
  )
    .bind(found.user.id)
    .all();
  return withRenewal(json({ items: rows.results }), found.renewalToken);
}

export async function createCollection(request: Request, env: Env): Promise<Response> {
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const name = textField(body.value, "name");
  const description = textField(body.value, "description");
  const isPrivate = body.value.is_private === undefined ? 1 : body.value.is_private === false ? 0 : 1;
  if (!name || name.length > 200) return invalid("name", "اكتب اسم المجموعة (حتى 200 حرف).");
  if (description && description.length > 1000) return invalid("description", "الوصف حتى 1000 حرف.");
  const collectionCount = await countRows(env, "SELECT COUNT(*) AS n FROM collections WHERE user_id = ?", found.user.id);
  if (collectionCount >= MAX_COLLECTIONS) {
    return withRenewal(workspaceLimit(`بلغت الحد الأقصى لعدد المجموعات (${MAX_COLLECTIONS}).`), found.renewalToken);
  }

  const result = await env.DB.prepare(
    "INSERT INTO collections (user_id, name, description, is_private) VALUES (?, ?, ?, ?)"
  )
    .bind(found.user.id, name, description, isPrivate)
    .run();
  const id = Number(result.meta.last_row_id);
  await recordRevision(env, {
    entityType: "user_collection",
    entityId: id,
    summary: "collection created",
    after: { user_id: found.user.id, name, is_private: isPrivate }
  });
  return withRenewal(
    json({ id, name, description, is_private: isPrivate }, 201),
    found.renewalToken
  );
}

async function ownCollection(env: Env, userId: number, collectionId: number) {
  return env.DB.prepare("SELECT id FROM collections WHERE id = ? AND user_id = ?")
    .bind(collectionId, userId)
    .first<{ id: number }>();
}

export async function getCollection(request: Request, env: Env, collectionId: number): Promise<Response> {
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  const collection = await env.DB.prepare(
    `SELECT id, name, description, is_private, created_at, updated_at
     FROM collections WHERE id = ? AND user_id = ?`
  )
    .bind(collectionId, found.user.id)
    .first<{ id: number; name: string; description: string | null; is_private: number; created_at: string; updated_at: string }>();
  if (!collection) return apiError(404, "collection_not_found", "لا توجد مجموعة بهذا الرقم.");
  const items = await env.DB.prepare(
    `SELECT c.public_id, c.canonical_url, c.page_title, ci.created_at
     FROM collection_items ci JOIN concepts c ON c.id = ci.concept_id
     WHERE ci.collection_id = ? ORDER BY ci.created_at DESC`
  )
    .bind(collectionId)
    .all();
  return withRenewal(json({ collection: { ...collection, items: items.results } }), found.renewalToken);
}

export async function updateCollection(request: Request, env: Env, collectionId: number): Promise<Response> {
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  const current = await env.DB.prepare("SELECT id, name, description FROM collections WHERE id = ? AND user_id = ?")
    .bind(collectionId, found.user.id)
    .first<{ id: number; name: string; description: string | null }>();
  if (!current) return apiError(404, "collection_not_found", "لا توجد مجموعة بهذا الرقم.");
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const name = textField(body.value, "name");
  if (!name || name.length > 200) return invalid("name", "اكتب اسم المجموعة (حتى 200 حرف).");
  const hasDescription = Object.prototype.hasOwnProperty.call(body.value, "description");
  const description = hasDescription ? textField(body.value, "description") : current.description;
  if (description && description.length > 1000) return invalid("description", "الوصف حتى 1000 حرف.");
  const now = new Date().toISOString();
  await env.DB.prepare(
    "UPDATE collections SET name = ?, description = ?, updated_at = ? WHERE id = ? AND user_id = ?"
  )
    .bind(name, description, now, collectionId, found.user.id)
    .run();
  await recordRevision(env, {
    entityType: "user_collection",
    entityId: collectionId,
    summary: "collection renamed",
    before: { name: current.name, description: current.description },
    after: { name, description }
  });
  return withRenewal(json({ id: collectionId, name, description }), found.renewalToken);
}

export async function getConceptWorkspaceState(request: Request, env: Env, publicId: string): Promise<Response> {
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  const concept = await conceptByPublicId(env, publicId.toUpperCase());
  if (!concept) return apiError(404, "concept_not_found", "لا يوجد مفهوم بهذا المعرّف.");
  const favorite = await env.DB.prepare("SELECT 1 AS ok FROM favorites WHERE user_id = ? AND concept_id = ?")
    .bind(found.user.id, concept.id)
    .first<{ ok: number }>();
  const collections = await env.DB.prepare(
    `SELECT c.id, c.name,
            EXISTS(SELECT 1 FROM collection_items ci WHERE ci.collection_id = c.id AND ci.concept_id = ?) AS contains_concept
     FROM collections c WHERE c.user_id = ? ORDER BY c.updated_at DESC`
  )
    .bind(concept.id, found.user.id)
    .all();
  return withRenewal(
    json({
      concept_public_id: concept.public_id,
      favorited: Boolean(favorite),
      collections: (collections.results ?? []).map((row) => ({
        ...(row as Record<string, unknown>),
        contains_concept: Boolean((row as { contains_concept?: number }).contains_concept)
      }))
    }),
    found.renewalToken
  );
}

export async function deleteCollection(request: Request, env: Env, collectionId: number): Promise<Response> {
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  const owned = await ownCollection(env, found.user.id, collectionId);
  if (!owned) return apiError(404, "collection_not_found", "لا توجد مجموعة بهذا الرقم.");
  await env.DB.prepare("DELETE FROM collections WHERE id = ? AND user_id = ?")
    .bind(collectionId, found.user.id)
    .run();
  return withRenewal(json({ ok: true }), found.renewalToken);
}

export async function addCollectionItem(request: Request, env: Env, collectionId: number): Promise<Response> {
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  const owned = await ownCollection(env, found.user.id, collectionId);
  if (!owned) return apiError(404, "collection_not_found", "لا توجد مجموعة بهذا الرقم.");
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const publicId = textField(body.value, "concept_public_id");
  if (!publicId) return invalid("concept_public_id", "concept_public_id مطلوب.");
  const concept = await conceptByPublicId(env, publicId.toUpperCase());
  if (!concept) return apiError(404, "concept_not_found", "لا يوجد مفهوم بهذا المعرّف.");
  const existing = await env.DB.prepare(
    "SELECT 1 AS ok FROM collection_items WHERE collection_id = ? AND concept_id = ?"
  )
    .bind(collectionId, concept.id)
    .first<{ ok: number }>();
  if (!existing) {
    const itemCount = await countRows(
      env,
      "SELECT COUNT(*) AS n FROM collection_items WHERE collection_id = ?",
      collectionId
    );
    if (itemCount >= MAX_COLLECTION_ITEMS) {
      return withRenewal(workspaceLimit(`بلغت الحد الأقصى لعدد المفاهيم في المجموعة (${MAX_COLLECTION_ITEMS}).`), found.renewalToken);
    }
  }
  await env.DB.prepare(
    "INSERT OR IGNORE INTO collection_items (collection_id, concept_id) VALUES (?, ?)"
  )
    .bind(collectionId, concept.id)
    .run();
  await env.DB.prepare("UPDATE collections SET updated_at = ? WHERE id = ? AND user_id = ?")
    .bind(new Date().toISOString(), collectionId, found.user.id)
    .run();
  return withRenewal(json({ ok: true, concept_public_id: concept.public_id }), found.renewalToken);
}

export async function removeCollectionItem(request: Request, env: Env, collectionId: number, publicId: string): Promise<Response> {
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  const owned = await ownCollection(env, found.user.id, collectionId);
  if (!owned) return apiError(404, "collection_not_found", "لا توجد مجموعة بهذا الرقم.");
  const concept = await conceptByPublicId(env, publicId.toUpperCase());
  if (concept) {
    await env.DB.prepare("DELETE FROM collection_items WHERE collection_id = ? AND concept_id = ?")
      .bind(collectionId, concept.id)
      .run();
    await env.DB.prepare("UPDATE collections SET updated_at = ? WHERE id = ? AND user_id = ?")
      .bind(new Date().toISOString(), collectionId, found.user.id)
      .run();
  }
  return withRenewal(json({ ok: true }), found.renewalToken);
}

export async function exportMyData(request: Request, env: Env): Promise<Response> {
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  const userId = found.user.id;

  const favorites = await env.DB.prepare(
    `SELECT c.public_id, c.canonical_url, c.page_title, f.created_at
     FROM favorites f JOIN concepts c ON c.id = f.concept_id WHERE f.user_id = ?`
  )
    .bind(userId)
    .all();
  const notes = await env.DB.prepare(
    `SELECT n.id, n.body, n.created_at, n.updated_at, c.public_id AS concept_public_id
     FROM concept_notes n JOIN concepts c ON c.id = n.concept_id WHERE n.user_id = ?`
  )
    .bind(userId)
    .all();
  const collections = await env.DB.prepare(
    `SELECT c.id, c.name, c.description, c.is_private, c.created_at, c.updated_at,
            (SELECT GROUP_CONCAT(concept.public_id, ',')
             FROM collection_items ci JOIN concepts concept ON concept.id = ci.concept_id
             WHERE ci.collection_id = c.id) AS concept_public_ids
     FROM collections c WHERE c.user_id = ?`
  )
    .bind(userId)
    .all();

  const data = {
    exported_at: new Date().toISOString(),
    user: publicUser(found.user),
    favorites: favorites.results,
    notes: notes.results,
    collections: collections.results.map((row) => ({
      ...(row as Record<string, unknown>),
      concept_public_ids: (row as { concept_public_ids: string | null }).concept_public_ids
        ? (row as { concept_public_ids: string }).concept_public_ids.split(",")
        : []
    }))
  };
  return withRenewal(json(data), found.renewalToken);
}

export async function deleteMyAccount(request: Request, env: Env): Promise<Response> {
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  const body = await readAuthBody(request);
  if (!body.ok) return body.response;
  if (!(await verifyCsrf(request, env, textField(body.value, "csrf_token")))) {
    return apiError(403, "csrf_failed", "انتهت صلاحية النموذج. أعد تحميل الصفحة وحاول مرة أخرى.");
  }
  const password = typeof body.value.password === "string" ? body.value.password : "";
  if (!password) return invalid("password", "اكتب كلمة المرور لتأكيد الحذف.");

  try {
    const user = await env.DB.prepare("SELECT password_hash, status FROM users WHERE id = ?")
      .bind(found.user.id)
      .first<{ password_hash: string; status: string }>();
    if (!user || user.status !== "active" || !(await verifyPassword(password, user.password_hash))) {
      return apiError(401, "invalid_credentials", "كلمة المرور غير صحيحة. لم يُحذف الحساب.");
    }

    const before = { email: found.user.email, display_name: found.user.display_name, status: "active" };
    await env.DB.batch([
      env.DB.prepare("DELETE FROM favorites WHERE user_id = ?").bind(found.user.id),
      env.DB.prepare("DELETE FROM concept_notes WHERE user_id = ?").bind(found.user.id),
      env.DB.prepare("DELETE FROM collections WHERE user_id = ?").bind(found.user.id),
      env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(found.user.id),
      env.DB.prepare(
        `UPDATE users SET status = 'deleted', email = 'deleted-' || id || '@deleted.local',
         display_name = 'حساب محذوف', password_hash = 'deleted', updated_at = ? WHERE id = ?`
      ).bind(new Date().toISOString(), found.user.id)
    ]);
    await recordRevision(env, {
      entityType: "user",
      entityId: found.user.id,
      summary: "account deleted by user",
      before,
      after: { status: "deleted" }
    });
    await revokeSession(env, request);
    return json({ ok: true }, 200, { "set-cookie": clearSessionCookie() });
  } catch (error) {
    if (isDatabaseError(error)) return accountsUnavailable();
    throw error;
  }
}

export function currentUserForPage(found: Awaited<ReturnType<typeof currentUser>>): SessionUser | null {
  return found?.user ?? null;
}

export { currentUser };

function accountChrome(
  title: string,
  description: string,
  canonical: string,
  body: string,
  origin: string,
  lang: Language = "ar",
  user: { display_name: string; csrf_token?: string } | null = null
): string {
  return document({
    title,
    description,
    canonical: `${origin}${canonical}`,
    robots: "noindex, follow",
    ogType: "website",
    body,
    lang,
    user,
    currentPath: canonical,
    extraHead: `    <script src="/workspace.js" defer></script>`
  });
}

function anonymousCsrf(request: Request): { token: string; setCookie: string | null } {
  const existing = csrfTokenFromCookie(request);
  if (existing && /^[A-Za-z0-9_-]{20,}$/.test(existing)) return { token: existing, setCookie: null };
  const token = newCsrfToken();
  return { token, setCookie: csrfCookieHeader(token) };
}

function pageHeaders(lang: Language, url: URL, csrfSetCookie: string | null): Headers {
  const headers = new Headers({
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store"
  });
  if (isLanguage(url.searchParams.get("lang"))) headers.append("set-cookie", languageCookieHeader(lang));
  if (csrfSetCookie) headers.append("set-cookie", csrfSetCookie);
  return headers;
}

export async function loginPage(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Use GET.", { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const lang = siteLanguage(request, url);
  const nextPath = safeNextPath(url.searchParams.get("next"));
  const nextQuery = nextPath === "/account" ? "" : `?next=${encodeURIComponent(nextPath)}`;
  const resetDone = url.searchParams.get("reset") === "1";
  const forgotHref = "/forgot" + (lang === "ar" ? "" : `?lang=${lang}`);
  const found = await currentUser(request, env);
  const csrf = found ? { token: "", setCookie: null } : anonymousCsrf(request);
  const headers = pageHeaders(lang, url, csrf.setCookie);
  const body = found
    ? `      <h1>${escapeHtml(t(lang, "loggedInTitle"))}</h1>
      <p class="muted">${escapeHtml(t(lang, "welcomeBack", { name: found.user.display_name }))}</p>`
    : `      <h1>${escapeHtml(t(lang, "loginTitle"))}</h1>
      <p class="muted">${escapeHtml(t(lang, "loginIntro"))}</p>
      ${resetDone ? `<div class="message" role="status">${escapeHtml(t(lang, "resetSuccessMessage"))}</div>` : ""}
      <form class="account-form" id="login-form" method="post" action="/api/auth/login">
        <input type="hidden" name="csrf_token" value="${escapeHtml(csrf.token)}">
        <input type="hidden" name="next" value="${escapeHtml(nextPath)}">
        <label class="field"><span>${escapeHtml(t(lang, "emailLabel"))}</span><input name="email" type="email" autocomplete="username" required dir="ltr"></label>
        <label class="field"><span>${escapeHtml(t(lang, "passwordLabel"))}</span>
          <input name="password" type="password" autocomplete="current-password" required></label>
        <button class="button-primary" type="submit">${escapeHtml(t(lang, "signInButton"))}</button>
      </form>
      <div id="account-message" class="message" role="alert" aria-live="polite"></div>
      <p class="muted"><a href="${forgotHref}">${escapeHtml(t(lang, "forgotPasswordLink"))}</a></p>
      <p class="muted">${escapeHtml(t(lang, "noAccountYet"))} <a href="/register${nextQuery}">${escapeHtml(t(lang, "createAccountLink"))}</a>.</p>`;
  return new Response(accountChrome(`${t(lang, "loginTitle")} — SAL Gate`, t(lang, "loginPageDesc"), "/login", body, url.origin, lang, found ? found.user : null), {
    status: 200,
    headers
  });
}

export async function registerPage(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Use GET.", { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const lang = siteLanguage(request, url);
  const nextPath = safeNextPath(url.searchParams.get("next"));
  const nextQuery = nextPath === "/account" ? "" : `?next=${encodeURIComponent(nextPath)}`;
  const found = await currentUser(request, env);
  const csrf = found ? { token: "", setCookie: null } : anonymousCsrf(request);
  const headers = pageHeaders(lang, url, csrf.setCookie);
  const body = found
    ? `      <h1>${escapeHtml(t(lang, "loggedInTitle"))}</h1>
      <p class="muted">${escapeHtml(t(lang, "welcomeBack", { name: found.user.display_name }))}</p>`
    : `      <h1>${escapeHtml(t(lang, "registerTitle"))}</h1>
      <p class="muted">${escapeHtml(t(lang, "registerIntro"))}</p>
      <form class="account-form" id="register-form" method="post" action="/api/auth/register">
        <input type="hidden" name="csrf_token" value="${escapeHtml(csrf.token)}">
        <input type="hidden" name="next" value="${escapeHtml(nextPath)}">
        <label class="field"><span>${escapeHtml(t(lang, "displayNameLabel"))}</span><input name="display_name" maxlength="100" required></label>
        <label class="field"><span>${escapeHtml(t(lang, "emailLabel"))}</span><input name="email" type="email" autocomplete="username" required dir="ltr"></label>
        <label class="field"><span>${escapeHtml(t(lang, "passwordMinLabel"))}</span>
          <input name="password" type="password" autocomplete="new-password" minlength="8" required></label>
        <button class="button-primary" type="submit">${escapeHtml(t(lang, "createAccountButton"))}</button>
      </form>
      <div id="account-message" class="message" role="alert" aria-live="polite"></div>
      <p class="muted">${escapeHtml(t(lang, "haveAccountYet"))} <a href="/login${nextQuery}">${escapeHtml(t(lang, "signInLink"))}</a>.</p>`;
  return new Response(accountChrome(`${t(lang, "registerTitle")} — SAL Gate`, t(lang, "registerPageDesc"), "/register", body, url.origin, lang, found ? found.user : null), {
    status: 200,
    headers
  });
}

interface VerifyTokenRow {
  id: number;
  user_id: number;
  expires_at: string;
  used_at: string | null;
  status: string;
}

export async function verifyEmailPage(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Use GET.", { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const lang = siteLanguage(request, url);
  const headers = pageHeaders(lang, url, null);
  const token = url.searchParams.get("token")?.trim() ?? "";
  let verified = false;
  try {
    if (/^[A-Za-z0-9_-]{20,200}$/.test(token)) {
      const tokenHash = await sha256Hex(token);
      const row = await env.DB.prepare(
        `SELECT t.id, t.user_id, t.expires_at, t.used_at, u.status
         FROM email_tokens t JOIN users u ON u.id = t.user_id
         WHERE t.token_hash = ? AND t.purpose = 'verify'`
      )
        .bind(tokenHash)
        .first<VerifyTokenRow>();
      if (
        row &&
        !row.used_at &&
        row.status === "active" &&
        new Date(row.expires_at).getTime() > Date.now()
      ) {
        const now = new Date().toISOString();
        const claimed = await env.DB.prepare(
          "UPDATE email_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL"
        )
          .bind(now, row.id)
          .run();
        if (Number(claimed.meta.changes ?? 0) === 1) {
          await env.DB.prepare(
            "UPDATE users SET email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?"
          )
            .bind(now, now, row.user_id)
            .run();
          await recordRevision(env, {
            entityType: "user",
            entityId: row.user_id,
            summary: "email verified",
            after: { email_verified_at: now }
          });
          verified = true;
        }
      }
    }
    const found = await currentUser(request, env);
    const primaryHref = found ? "/account" : "/login";
    const primaryLabel = found ? t(lang, "openWorkspaceLink") : t(lang, "backToLogin");
    const body = verified
      ? `      <h1>${escapeHtml(t(lang, "verifyEmailSuccessTitle"))}</h1>
      <div class="message" role="status"><strong>${escapeHtml(t(lang, "verifyEmailSuccessTitle"))}</strong>
      <span>${escapeHtml(t(lang, "verifyEmailSuccessText"))}</span></div>
      <p><a class="button-primary" href="${primaryHref}">${escapeHtml(primaryLabel)}</a></p>`
      : `      <h1>${escapeHtml(t(lang, "verifyEmailInvalidTitle"))}</h1>
      <div class="error-box" role="alert"><strong>${escapeHtml(t(lang, "verifyEmailInvalidTitle"))}</strong>
      <span>${escapeHtml(t(lang, "verifyEmailInvalidText"))}</span></div>
      <p><a class="button-primary" href="${primaryHref}">${escapeHtml(primaryLabel)}</a></p>`;
    return new Response(
      accountChrome(
        `${verified ? t(lang, "verifyEmailSuccessTitle") : t(lang, "verifyEmailInvalidTitle")} — SAL Gate`,
        t(lang, "verifyEmailTitle"),
        "/verify-email",
        body,
        url.origin,
        lang,
        found ? found.user : null
      ),
      { status: 200, headers }
    );
  } catch (error) {
    if (!isDatabaseError(error)) throw error;
    return new Response(
      accountChrome(
        t(lang, "accountsUnavailable"),
        t(lang, "verifyEmailTitle"),
        "/verify-email",
        `      <h1>${escapeHtml(t(lang, "verifyEmailTitle"))}</h1>
      <div class="error-box" role="alert"><strong>${escapeHtml(t(lang, "accountsUnavailable"))}</strong></div>
      <p><a href="/login">${escapeHtml(t(lang, "backToLogin"))}</a></p>`,
        url.origin,
        lang,
        null
      ),
      { status: 503, headers }
    );
  }
}

export async function forgotPage(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Use GET.", { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const lang = siteLanguage(request, url);
  const csrf = anonymousCsrf(request);
  const headers = pageHeaders(lang, url, csrf.setCookie);
  const found = await currentUser(request, env);
  const loginHref = "/login" + (lang === "ar" ? "" : `?lang=${lang}`);
  const deliveryReady = emailEnabled(env);
  const body = `      <nav class="crumbs"><a href="/">${escapeHtml(t(lang, "home"))}</a> / <span class="muted">${escapeHtml(t(lang, "forgotTitle"))}</span></nav>
      <h1>${escapeHtml(t(lang, "forgotTitle"))}</h1>
      <p class="muted">${escapeHtml(t(lang, "forgotIntro"))}</p>
      ${deliveryReady ? "" : `<p class="muted" data-email-disabled-notice role="status">${escapeHtml(t(lang, "emailDisabledNotice"))}</p>`}
      <form class="account-form" id="forgot-form" method="post" action="/api/auth/forgot">
        <input type="hidden" name="csrf_token" value="${escapeHtml(csrf.token)}">
        <label class="field"><span>${escapeHtml(t(lang, "emailLabel"))}</span><input name="email" type="email" autocomplete="username" required dir="ltr"></label>
        <button class="button-primary" type="submit">${escapeHtml(t(lang, "forgotSubmitButton"))}</button>
      </form>
      <div id="account-message" class="message" role="status" aria-live="polite"></div>
      <p class="muted"><a href="${loginHref}">${escapeHtml(t(lang, "backToLogin"))}</a></p>`;
  return new Response(
    accountChrome(t(lang, "forgotTitle") + " — SAL Gate", t(lang, "forgotPageDesc"), "/forgot", body, url.origin, lang, found ? found.user : null),
    { status: 200, headers }
  );
}

export async function resetPage(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Use GET.", { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const lang = siteLanguage(request, url);
  const csrf = anonymousCsrf(request);
  const headers = pageHeaders(lang, url, csrf.setCookie);
  const token = url.searchParams.get("token")?.trim() ?? "";
  const forgotHref = "/forgot" + (lang === "ar" ? "" : `?lang=${lang}`);
  let valid = false;
  try {
    valid = Boolean(await findUsableResetToken(env, token));
  } catch (error) {
    if (!isDatabaseError(error)) throw error;
    return new Response(
      accountChrome(
        t(lang, "accountsUnavailable"),
        t(lang, "resetPageDesc"),
        "/reset",
        `      <h1>${escapeHtml(t(lang, "resetTitle"))}</h1>
      <div class="error-box" role="alert"><strong>${escapeHtml(t(lang, "accountsUnavailable"))}</strong></div>
      <p><a href="${forgotHref}">${escapeHtml(t(lang, "requestNewResetLink"))}</a></p>`,
        url.origin,
        lang,
        null
      ),
      { status: 503, headers }
    );
  }
  const body = valid
    ? `      <nav class="crumbs"><a href="/">${escapeHtml(t(lang, "home"))}</a> / <span class="muted">${escapeHtml(t(lang, "resetTitle"))}</span></nav>
      <h1>${escapeHtml(t(lang, "resetTitle"))}</h1>
      <p class="muted">${escapeHtml(t(lang, "resetIntro"))}</p>
      <form class="account-form" id="reset-form" method="post" action="/api/auth/reset">
        <input type="hidden" name="token" value="${escapeHtml(token)}">
        <input type="hidden" name="csrf_token" value="${escapeHtml(csrf.token)}">
        <label class="field"><span>${escapeHtml(t(lang, "resetPasswordLabel"))}</span><input name="password" type="password" autocomplete="new-password" minlength="8" maxlength="200" required></label>
        <label class="field"><span>${escapeHtml(t(lang, "resetConfirmLabel"))}</span><input name="password_confirm" type="password" autocomplete="new-password" minlength="8" maxlength="200" required></label>
        <button class="button-primary" type="submit">${escapeHtml(t(lang, "resetSubmitButton"))}</button>
      </form>
      <div id="account-message" class="message" role="alert" aria-live="polite"></div>
      <p class="muted"><a href="${forgotHref}">${escapeHtml(t(lang, "requestNewResetLink"))}</a></p>`
    : `      <nav class="crumbs"><a href="/">${escapeHtml(t(lang, "home"))}</a> / <span class="muted">${escapeHtml(t(lang, "resetTitle"))}</span></nav>
      <h1>${escapeHtml(t(lang, "resetInvalidTitle"))}</h1>
      <div class="error-box" role="alert"><strong>${escapeHtml(t(lang, "resetInvalidTitle"))}</strong>
      <span>${escapeHtml(t(lang, "resetInvalidText"))}</span></div>
      <p><a class="button-primary" href="${forgotHref}">${escapeHtml(t(lang, "requestNewResetLink"))}</a></p>`;
  return new Response(
    accountChrome(t(lang, "resetTitle") + " — SAL Gate", t(lang, "resetPageDesc"), "/reset", body, url.origin, lang, null),
    { status: 200, headers }
  );
}

export async function accountPage(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Use GET.", { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const lang = siteLanguage(request, url);
  const headers = pageHeaders(lang, url, null);
  const found = await currentUser(request, env);
  if (!found) {
    return new Response(accountChrome(
      t(lang, "accountPageDesc"),
      t(lang, "signInFirstDesc"),
      "/account",
      `      <h1>${escapeHtml(t(lang, "workspaceTitle"))}</h1>
      <div class="error-box" role="alert"><strong>${escapeHtml(t(lang, "signInFirstStrong"))}</strong>
      <span>${escapeHtml(t(lang, "signInFirstText"))}</span></div>
      <p><a href="/login">${escapeHtml(t(lang, "signInButton"))}</a> · <a href="/register">${escapeHtml(t(lang, "createAccountLink"))}</a></p>`,
      url.origin,
      lang,
      null
    ), { status: 200, headers });
  }

  const userId = found.user.id;
  const csrf = found.user.csrf_token ?? "";
  let favorites: { results: Array<{ public_id: string; canonical_url: string; page_title: string; created_at: string }> };
  let notes: { results: Array<{ id: number; body: string; created_at: string; public_id: string; canonical_url: string; page_title: string }> };
  let collections: { results: Array<{ id: number; name: string; description: string | null; is_private: number; item_count: number }> };
  let collectionConcepts: { results: Array<{ collection_id: number; public_id: string; canonical_url: string; page_title: string }> };
  let accountEmail: { email: string; email_verified_at: string | null } | null = null;
  try {
    accountEmail = await env.DB.prepare("SELECT email, email_verified_at FROM users WHERE id = ?")
      .bind(userId)
      .first<{ email: string; email_verified_at: string | null }>();
    favorites = await env.DB.prepare(
      `SELECT c.public_id, c.canonical_url, c.page_title, f.created_at
       FROM favorites f JOIN concepts c ON c.id = f.concept_id
       WHERE f.user_id = ? ORDER BY f.created_at DESC`
    )
      .bind(userId)
      .all<{ public_id: string; canonical_url: string; page_title: string; created_at: string }>();
    notes = await env.DB.prepare(
      `SELECT n.id, n.body, n.created_at, c.public_id, c.canonical_url, c.page_title
       FROM concept_notes n JOIN concepts c ON c.id = n.concept_id
       WHERE n.user_id = ? ORDER BY n.updated_at DESC`
    )
      .bind(userId)
      .all<{ id: number; body: string; created_at: string; public_id: string; canonical_url: string; page_title: string }>();
    collections = await env.DB.prepare(
      `SELECT c.id, c.name, c.description, c.is_private, COUNT(ci.concept_id) AS item_count
       FROM collections c LEFT JOIN collection_items ci ON ci.collection_id = c.id
       WHERE c.user_id = ? GROUP BY c.id ORDER BY c.updated_at DESC`
    )
      .bind(userId)
      .all<{ id: number; name: string; description: string | null; is_private: number; item_count: number }>();
    collectionConcepts = await env.DB.prepare(
      `SELECT ci.collection_id, c.public_id, c.canonical_url, c.page_title
       FROM collection_items ci
       JOIN collections col ON col.id = ci.collection_id
       JOIN concepts c ON c.id = ci.concept_id
       WHERE col.user_id = ? ORDER BY ci.created_at DESC`
    )
      .bind(userId)
      .all<{ collection_id: number; public_id: string; canonical_url: string; page_title: string }>();
  } catch (error) {
    if (!isDatabaseError(error)) throw error;
    return new Response(accountChrome(
      t(lang, "accountPageDesc"),
      t(lang, "signInFirstDesc"),
      "/account",
      `      <h1>${escapeHtml(t(lang, "workspaceTitle"))}</h1>
      <div class="error-box" role="alert"><strong>${escapeHtml(t(lang, "accountsUnavailable"))}</strong></div>
      <p><a href="/account">${escapeHtml(t(lang, "signInAgain"))}</a></p>`,
      url.origin,
      lang,
      found.user
    ), { status: 503, headers });
  }

  const favoriteItems = favorites.results
    .map((item) => `<li><a href="${escapeHtml(item.canonical_url)}">${escapeHtml(item.page_title)}</a>
      <span class="badge">${escapeHtml(item.public_id)}</span>
      <form class="inline-action" method="post" action="/api/workspace/favorites/${encodeURIComponent(item.public_id)}?_method=DELETE">
        <input type="hidden" name="csrf_token" value="${escapeHtml(csrf)}">
        <button type="submit" class="button-quiet">${escapeHtml(t(lang, "removeWord"))}</button></form></li>`)
    .join("\n        ");
  const noteItems = notes.results
    .map((item) => `<li><a href="${escapeHtml(item.canonical_url)}">${escapeHtml(item.page_title)}</a>
      <span class="badge">${escapeHtml(item.public_id)}</span>
      <p class="note-body">${escapeHtml(item.body)}</p>
      <form class="inline-action" method="post" action="/api/workspace/notes/${item.id}?_method=DELETE">
        <input type="hidden" name="csrf_token" value="${escapeHtml(csrf)}">
        <button type="submit" class="button-quiet">${escapeHtml(t(lang, "deleteNoteWord"))}</button></form></li>`)
    .join("\n        ");
  const conceptsByCollection = new Map<number, Array<{ public_id: string; canonical_url: string; page_title: string }>>();
  for (const row of collectionConcepts.results) {
    const list = conceptsByCollection.get(row.collection_id) ?? [];
    list.push({ public_id: row.public_id, canonical_url: row.canonical_url, page_title: row.page_title });
    conceptsByCollection.set(row.collection_id, list);
  }
  const collectionItems = collections.results
    .map((item) => {
      const concepts = conceptsByCollection.get(item.id) ?? [];
      const itemList = concepts.length
        ? `<ul class="workspace-item-list">${concepts.map((concept) => `<li>
          <div class="workspace-item-main"><a href="${escapeHtml(concept.canonical_url)}">${escapeHtml(concept.page_title)}</a> <span class="badge">${escapeHtml(concept.public_id)}</span></div>
          <form class="inline-action" method="post" action="/api/workspace/collections/${item.id}/items/${encodeURIComponent(concept.public_id)}?_method=DELETE">
            <input type="hidden" name="csrf_token" value="${escapeHtml(csrf)}">
            <button type="submit" class="button-quiet">${escapeHtml(t(lang, "removeFromCollection"))}</button></form>
        </li>`).join("\n          ")}</ul>`
        : `<p class="muted">${escapeHtml(t(lang, "collectionEmpty"))}</p>`;
      return `<li class="workspace-collection-card">
      <div class="workspace-collection-head">
        <div class="workspace-collection-meta"><strong>${escapeHtml(item.name)}</strong>
          ${item.is_private ? `<span class="badge">${escapeHtml(t(lang, "privateWord"))}</span>` : `<span class="badge">${escapeHtml(t(lang, "publicWord"))}</span>`}
          <span class="muted">${item.item_count} ${escapeHtml(t(lang, "conceptsWord2"))}</span>
        </div>
      </div>
      ${item.description ? `<div class="sub">${escapeHtml(item.description)}</div>` : ""}
      <details class="workspace-rename"><summary>${escapeHtml(t(lang, "renameCollection"))}</summary>
        <form class="inline-action" data-rename-form data-collection-id="${item.id}" method="post" action="/api/workspace/collections/${item.id}?_method=PATCH">
          <input type="hidden" name="csrf_token" value="${escapeHtml(csrf)}">
          <label class="field"><span>${escapeHtml(t(lang, "renameCollectionLabel"))}</span><input name="name" maxlength="200" value="${escapeHtml(item.name)}" required></label>
          <button type="submit" class="button-quiet">${escapeHtml(t(lang, "saveCollectionName"))}</button>
        </form>
      </details>
      <div class="workspace-collection-items">
        <h3>${escapeHtml(t(lang, "collectionItemsHeading"))}</h3>
        ${itemList}
      </div>
      <form class="inline-action" data-collection-add-form data-collection-id="${item.id}" method="post" action="/api/workspace/collections/${item.id}/items">
        <input type="hidden" name="csrf_token" value="${escapeHtml(csrf)}">
        <label class="field"><span>${escapeHtml(t(lang, "addConceptToCollection"))}</span><input name="concept_public_id" maxlength="20" placeholder="${escapeHtml(t(lang, "conceptCodePlaceholder"))}" required dir="ltr"></label>
        <button type="submit" class="button-quiet">${escapeHtml(t(lang, "addConceptToCollectionButton"))}</button>
      </form>
      <form class="inline-action" method="post" action="/api/workspace/collections/${item.id}?_method=DELETE">
        <input type="hidden" name="csrf_token" value="${escapeHtml(csrf)}">
        <button type="submit" class="button-quiet">${escapeHtml(t(lang, "deleteCollectionWord"))}</button></form>
      </li>`;
    })
    .join("\n        ");

  const emailVerified = Boolean(accountEmail?.email_verified_at);
  const deliveryReady = emailEnabled(env);
  const body = `      <nav class="crumbs"><a href="/">${escapeHtml(t(lang, "home"))}</a> / <span class="muted">${escapeHtml(t(lang, "workspaceTitle"))}</span></nav>
      <h1>${escapeHtml(t(lang, "workspaceTitle"))}</h1>
      <p class="muted">${escapeHtml(t(lang, "accountWelcome", { name: found.user.display_name, email: found.user.email }))}</p>

      <section class="section" data-email-status="${emailVerified ? "verified" : "unverified"}">
        <h2>${escapeHtml(t(lang, "verifyEmailTitle"))}</h2>
        ${emailVerified
          ? `<p><span class="badge">${escapeHtml(t(lang, "emailVerifiedBadge"))}</span></p>`
          : `<p><span class="badge">${escapeHtml(t(lang, "emailNotVerifiedBadge"))}</span> <span class="muted">${escapeHtml(t(lang, "emailNotVerifiedText"))}</span></p>
        ${deliveryReady ? "" : `<p class="muted">${escapeHtml(t(lang, "emailDisabledNotice"))}</p>`}
        <form class="account-form" id="verify-email-form" method="post" action="/api/account/verify-email/request">
          <input type="hidden" name="csrf_token" value="${escapeHtml(csrf)}">
          <button class="button-quiet" type="submit">${escapeHtml(t(lang, "resendVerificationButton"))}</button>
        </form>
        <div class="message" data-verify-email-message role="status" aria-live="polite"></div>`}
      </section>

      <section class="section">
        <h2>${escapeHtml(t(lang, "profileHeading"))}</h2>
        <p class="muted">${escapeHtml(t(lang, "profileIntro"))}</p>
        <form class="account-form" id="profile-form" method="post" action="/api/account/profile">
          <input type="hidden" name="csrf_token" value="${escapeHtml(csrf)}">
          <label class="field"><span>${escapeHtml(t(lang, "displayNameLabel"))}</span>
            <input name="display_name" maxlength="100" value="${escapeHtml(found.user.display_name)}" required></label>
          <button class="button-primary" type="submit">${escapeHtml(t(lang, "saveProfileButton"))}</button>
        </form>
      </section>

      <section class="section">
        <h2>${escapeHtml(t(lang, "myFavorites"))}</h2>
        ${favorites.results.length ? `<ul class="workspace-list">${favoriteItems}</ul>` : `<p class="muted">${escapeHtml(t(lang, "noFavoritesYet"))}</p>`}
      </section>

      <section class="section">
        <h2>${escapeHtml(t(lang, "myNotes"))}</h2>
        ${notes.results.length ? `<ul class="workspace-list">${noteItems}</ul>` : `<p class="muted">${escapeHtml(t(lang, "noNotesYet"))}</p>`}
      </section>

      <section class="section">
        <h2>${escapeHtml(t(lang, "myCollections"))}</h2>
        <p class="muted">${escapeHtml(t(lang, "collectionsIntro"))}</p>
        <form class="account-form" id="collection-form" method="post" action="/api/workspace/collections">
          <input type="hidden" name="csrf_token" value="${escapeHtml(csrf)}">
          <label class="field"><span>${escapeHtml(t(lang, "collectionNameLabel"))}</span><input name="name" maxlength="200" required></label>
          <label class="field"><span>${escapeHtml(t(lang, "collectionDescLabel"))}</span><input name="description" maxlength="1000"></label>
          <button class="button-primary" type="submit">${escapeHtml(t(lang, "createCollectionButton"))}</button>
        </form>
        <div class="message" data-workspace-message role="status" aria-live="polite"></div>
        ${collections.results.length ? `<ul class="workspace-collections-grid">${collectionItems}</ul>` : `<p class="muted">${escapeHtml(t(lang, "noCollectionsYet"))}</p>`}
      </section>

      <section class="section">
        <h2>${escapeHtml(t(lang, "myDataHeading"))}</h2>
        <p class="muted">${escapeHtml(t(lang, "exportIntro"))}</p>
        <p><a class="button-primary" href="/api/account/export">${escapeHtml(t(lang, "exportButton"))}</a></p>
        <form class="account-form danger-zone" id="delete-account-form" method="post" action="/api/account/delete">
          <input type="hidden" name="csrf_token" value="${escapeHtml(csrf)}">
          <label class="field"><span>${escapeHtml(t(lang, "deleteConfirmLabel"))}</span>
            <input name="password" type="password" autocomplete="current-password" required></label>
          <button class="button-danger" type="submit">${escapeHtml(t(lang, "deleteAccountButton"))}</button>
        </form>
        <div id="account-message" class="message" role="alert" aria-live="polite"></div>
        <form class="inline-action" method="post" action="/logout">
          <input type="hidden" name="csrf_token" value="${escapeHtml(csrf)}">
          <button type="submit" class="button-quiet">${escapeHtml(t(lang, "logoutButtonText"))}</button>
        </form>
      </section>`;

  return new Response(accountChrome(t(lang, "accountPageDesc"), t(lang, "signInFirstDesc"), "/account", body, url.origin, lang, found.user), {
    status: 200,
    headers
  });
}

export async function logoutPage(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method === "POST") {
    const bodyToken = await formCsrfToken(request);
    if (!(await verifyCsrf(request, env, bodyToken))) {
      return apiError(403, "csrf_failed", "انتهت صلاحية النموذج. أعد تحميل الصفحة وحاول مرة أخرى.");
    }
    await deleteSession(env, request);
    const headers = new Headers({ location: "/", "cache-control": "no-store" });
    headers.append("set-cookie", clearSessionCookie());
    return new Response(null, { status: 303, headers });
  }
  await deleteSession(env, request);
  const lang = siteLanguage(request, url);
  const response = new Response(
    accountChrome(
      t(lang, "logoutTitle"),
      t(lang, "logoutDesc"),
      "/logout",
      `      <h1>${escapeHtml(t(lang, "signedOutTitle"))}</h1><p class="muted">${escapeHtml(t(lang, "signedOutBody"))} <a href="/login">${escapeHtml(t(lang, "signInAgain"))}</a>.</p>`,
      url.origin,
      lang,
      null
    ),
    { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } }
  );
  const headers = new Headers(response.headers);
  headers.append("set-cookie", clearSessionCookie());
  return new Response(response.body, { status: response.status, headers });
}

export async function handleAuth(request: Request, env: Env, parts: string[]): Promise<Response> {
  const [action] = parts;
  if (action === "register") return request.method === "POST" ? register(request, env) : apiError(405, "method_not_allowed", "Use POST.");
  if (action === "login") return request.method === "POST" ? login(request, env) : apiError(405, "method_not_allowed", "Use POST.");
  if (action === "logout") return request.method === "POST" ? logout(request, env) : apiError(405, "method_not_allowed", "Use POST.");
  if (action === "me") return request.method === "GET" ? me(request, env) : apiError(405, "method_not_allowed", "Use GET.");
  if (action === "forgot") return request.method === "POST" ? forgot(request, env) : apiError(405, "method_not_allowed", "Use POST.");
  if (action === "reset") return request.method === "POST" ? resetPassword(request, env) : apiError(405, "method_not_allowed", "Use POST.");
  if (action === "dev-outbox") return devEmailOutbox(request, env);
  return apiError(404, "not_found", "No route matches this path.");
}

export async function handleWorkspace(request: Request, env: Env, parts: string[]): Promise<Response> {
  const rawMethod = request.method === "POST" ? new URL(request.url).searchParams.get("_method") : null;
  const method = rawMethod === "DELETE" || rawMethod === "PATCH" ? rawMethod : request.method;
  if (method !== "GET" && !(await verifyCsrf(request, env))) {
    return apiError(403, "csrf_failed", "انتهت صلاحية النموذج. أعد تحميل الصفحة وحاول مرة أخرى.");
  }
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  if (found.user.role !== "visitor") {
    return apiError(403, "forbidden_role", "هذه المساحة مخصصة لحسابات الزوار.");
  }
  const [resource, rawId, rawSub, rawSubId] = parts;

  try {
    if (resource === "favorites" && parts.length === 1) {
      if (method === "GET") return await listFavorites(request, env);
      if (method === "POST") return await addFavorite(request, env);
      return apiError(405, "method_not_allowed", "Use GET or POST.");
    }
    if (resource === "favorites" && parts.length === 2) {
      if (method === "DELETE") return await removeFavorite(request, env, decodeURIComponent(rawId ?? ""));
      return apiError(405, "method_not_allowed", "Use DELETE.");
    }
    if (resource === "notes" && parts.length === 1) {
      if (method === "GET") return await listNotes(request, env);
      if (method === "POST") return await addNote(request, env);
      return apiError(405, "method_not_allowed", "Use GET or POST.");
    }
    if (resource === "notes" && rawId && /^[0-9]+$/.test(rawId) && parts.length === 2) {
      if (method === "DELETE") return await deleteNote(request, env, Number(rawId));
      return apiError(405, "method_not_allowed", "Use DELETE.");
    }
    if (resource === "concepts" && rawId && parts.length === 2) {
      if (method === "GET") return await getConceptWorkspaceState(request, env, decodeURIComponent(rawId));
      return apiError(405, "method_not_allowed", "Use GET.");
    }
    if (resource === "collections" && parts.length === 1) {
      if (method === "GET") return await listCollections(request, env);
      if (method === "POST") return await createCollection(request, env);
      return apiError(405, "method_not_allowed", "Use GET or POST.");
    }
    if (resource === "collections" && rawId && /^[0-9]+$/.test(rawId) && parts.length === 2) {
      if (method === "GET") return await getCollection(request, env, Number(rawId));
      if (method === "PATCH") return await updateCollection(request, env, Number(rawId));
      if (method === "DELETE") return await deleteCollection(request, env, Number(rawId));
      return apiError(405, "method_not_allowed", "Use GET, PATCH or DELETE.");
    }
    if (resource === "collections" && rawId && /^[0-9]+$/.test(rawId) && rawSub === "items" && parts.length === 3) {
      if (method === "POST") return await addCollectionItem(request, env, Number(rawId));
      return apiError(405, "method_not_allowed", "Use POST.");
    }
    if (resource === "collections" && rawId && /^[0-9]+$/.test(rawId) && rawSub === "items" && rawSubId && parts.length === 4) {
      if (method === "DELETE") return await removeCollectionItem(request, env, Number(rawId), decodeURIComponent(rawSubId));
      return apiError(405, "method_not_allowed", "Use DELETE.");
    }
    if (resource === "collections" && rawId && /^[0-9]+$/.test(rawId) && rawSub && parts.length === 3) {
      if (method === "DELETE") return await removeCollectionItem(request, env, Number(rawId), decodeURIComponent(rawSub));
      return apiError(405, "method_not_allowed", "Use DELETE.");
    }
    return apiError(404, "not_found", "No route matches this path.");
  } catch (error) {
    if (isDatabaseError(error)) return accountsUnavailable();
    throw error;
  }
}

export async function handleAccountData(request: Request, env: Env, parts: string[]): Promise<Response> {
  const [action, subaction] = parts;
  if (action === "verify-email" && subaction === "request") {
    return request.method === "POST" ? requestEmailVerification(request, env) : apiError(405, "method_not_allowed", "Use POST.");
  }
  if (action === "export") {
    if (request.method !== "GET") return apiError(405, "method_not_allowed", "Use GET.");
    try {
      return await exportMyData(request, env);
    } catch (error) {
      if (isDatabaseError(error)) return accountsUnavailable();
      throw error;
    }
  }
  if (action === "delete") return request.method === "POST" ? deleteMyAccount(request, env) : apiError(405, "method_not_allowed", "Use POST.");
  if (action === "profile") return request.method === "POST" ? updateProfile(request, env) : apiError(405, "method_not_allowed", "Use POST.");
  return apiError(404, "not_found", "No route matches this path.");
}
