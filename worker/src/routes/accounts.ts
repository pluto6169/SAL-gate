import { document, escapeHtml } from "../lib/html";
import { isLanguage, languageCookieHeader, siteLanguage, t, type Language } from "../lib/i18n";
import { recordRevision } from "../lib/audit";
import {
  clearSessionCookie,
  clientIp,
  createSession,
  currentUser,
  deleteSession,
  hashPassword,
  isValidEmail,
  normalizeEmail,
  requireUser,
  sessionCookie,
  verifyPassword,
  type SessionUser
} from "../lib/accounts";
import { apiError, json, readJson } from "../lib/responses";
import type { Env } from "../types";

const LOGIN_WINDOW_MINUTES = 15;
const LOGIN_MAX_ATTEMPTS = 5;

function textField(body: Record<string, unknown>, key: string): string | null {
  const value = body[key];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : null;
}

function invalid(field: string, message: string): Response {
  return apiError(400, "invalid_field", message, { field });
}

interface UserRow {
  id: number;
  email: string;
  display_name: string;
  password_hash: string;
  email_verified_at: string | null;
  status: string;
  created_at: string;
}

async function userByEmail(env: Env, email: string): Promise<UserRow | null> {
  return env.DB.prepare(
    `SELECT id, email, display_name, password_hash, email_verified_at, status, created_at
     FROM users WHERE email = ?`
  )
    .bind(email)
    .first<UserRow>();
}

function publicUser(user: SessionUser | UserRow): { id: number; email: string; display_name: string } {
  return { id: user.id, email: user.email, display_name: user.display_name };
}

async function recentAttempts(env: Env, ip: string, email: string): Promise<number> {
  const cutoff = new Date(Date.now() - LOGIN_WINDOW_MINUTES * 60 * 1000).toISOString();
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM login_attempts
     WHERE ip = ? AND email_normalized = ? AND attempted_at >= ?`
  )
    .bind(ip, email, cutoff)
    .first<{ n: number }>();
  return Number(row?.n ?? 0);
}

async function recordAttempt(env: Env, ip: string, email: string): Promise<void> {
  await env.DB.prepare("INSERT INTO login_attempts (ip, email_normalized) VALUES (?, ?)")
    .bind(ip, email)
    .run();
}

export async function register(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  if (!body.ok) return body.response;

  const email = normalizeEmail(textField(body.value, "email") ?? "");
  const displayName = textField(body.value, "display_name");
  const password = typeof body.value.password === "string" ? body.value.password : "";

  if (!isValidEmail(email)) return invalid("email", "اكتب إيميلًا صحيحًا.");
  if (!displayName || displayName.length > 100) {
    return invalid("display_name", "اكتب الاسم المعروض (حتى 100 حرف).");
  }
  if (password.length < 8 || password.length > 200) {
    return invalid("password", "كلمة السر لازم تكون 8 أحرف على الأقل.");
  }

  const existing = await userByEmail(env, email);
  if (existing && existing.status !== "deleted") {
    return apiError(409, "email_taken", "هذا الإيميل مسجل بالفعل. سجّل الدخول بدلًا من ذلك.");
  }

  const passwordHash = await hashPassword(password);
  let id: number;
  if (existing) {
    // A deleted account leaves a tombstone row; re-registering it reuses the
    // row as a fresh active account so the email stays unique.
    await env.DB.prepare(
      `UPDATE users SET display_name = ?, password_hash = ?, email_verified_at = NULL,
       status = 'active', updated_at = ? WHERE id = ?`
    )
      .bind(displayName, passwordHash, new Date().toISOString(), existing.id)
      .run();
    id = existing.id;
  } else {
    const result = await env.DB.prepare(
      "INSERT INTO users (email, display_name, password_hash) VALUES (?, ?, ?)"
    )
      .bind(email, displayName, passwordHash)
      .run();
    id = Number(result.meta.last_row_id);
  }

  await recordRevision(env, {
    entityType: "user",
    entityId: id,
    summary: "account registered",
    after: { email, display_name: displayName }
  });

  const token = await createSession(env, id);
  return json({ user: { id, email, display_name: displayName } }, 201, {
    "set-cookie": sessionCookie(token)
  });
}

export async function login(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  if (!body.ok) return body.response;

  const email = normalizeEmail(textField(body.value, "email") ?? "");
  const password = typeof body.value.password === "string" ? body.value.password : "";
  const ip = clientIp(request);

  if (!isValidEmail(email)) return invalid("email", "اكتب إيميلًا صحيحًا.");
  if ((await recentAttempts(env, ip, email)) >= LOGIN_MAX_ATTEMPTS) {
    return apiError(429, "too_many_attempts", "حاول مرة أخرى بعد قليل. عدد المحاولات تجاوز الحد.");
  }

  const user = await userByEmail(env, email);
  const ok =
    user !== null &&
    user.status === "active" &&
    (await verifyPassword(password, user.password_hash));

  if (!ok) {
    await recordAttempt(env, ip, email);
    return apiError(401, "invalid_credentials", "الإيميل أو كلمة السر غير صحيحة.");
  }

  await env.DB.prepare("DELETE FROM login_attempts WHERE ip = ? AND email_normalized = ?")
    .bind(ip, email)
    .run();
  const token = await createSession(env, user.id);
  return json({ user: publicUser(user) }, 200, { "set-cookie": sessionCookie(token) });
}

export async function logout(request: Request, env: Env): Promise<Response> {
  await deleteSession(env, request);
  return json({ ok: true }, 200, { "set-cookie": clearSessionCookie() });
}

export async function me(request: Request, env: Env): Promise<Response> {
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  const headers: Record<string, string> = {};
  if (found.renewalToken) headers["set-cookie"] = sessionCookie(found.renewalToken);
  return json({ user: publicUser(found.user) }, 200, headers);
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
  await env.DB.prepare(
    "INSERT OR IGNORE INTO collection_items (collection_id, concept_id) VALUES (?, ?)"
  )
    .bind(collectionId, concept.id)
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
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const password = typeof body.value.password === "string" ? body.value.password : "";
  if (!password) return invalid("password", "اكتب كلمة السر لتأكيد الحذف.");

  const user = await env.DB.prepare("SELECT password_hash, status FROM users WHERE id = ?")
    .bind(found.user.id)
    .first<{ password_hash: string; status: string }>();
  if (!user || user.status !== "active" || !(await verifyPassword(password, user.password_hash))) {
    return apiError(401, "invalid_credentials", "كلمة السر غير صحيحة. لم يُحذف الحساب.");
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
  return json({ ok: true }, 200, { "set-cookie": clearSessionCookie() });
}

export function currentUserForPage(found: Awaited<ReturnType<typeof currentUser>>): SessionUser | null {
  return found?.user ?? null;
}

export { currentUser };

function accountChrome(title: string, description: string, canonical: string, body: string, origin: string, lang: Language = "ar", user: { display_name: string } | null = null): string {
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

export async function loginPage(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Use GET.", { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const lang = siteLanguage(request, url);
  const headers: Record<string, string> = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" };
  if (isLanguage(url.searchParams.get("lang"))) headers["set-cookie"] = languageCookieHeader(lang);
  const found = await currentUser(request, env);
  const body = found
    ? `      <h1>${escapeHtml(t(lang, "loggedInTitle"))}</h1>
      <p class="muted">${escapeHtml(t(lang, "welcomeBack", { name: found.user.display_name }))}</p>`
    : `      <h1>${escapeHtml(t(lang, "loginTitle"))}</h1>
      <p class="muted">${escapeHtml(t(lang, "loginIntro"))}</p>
      <form class="account-form" id="login-form" method="post" action="/api/auth/login">
        <label class="field"><span>${escapeHtml(t(lang, "emailLabel"))}</span><input name="email" type="email" autocomplete="username" required dir="ltr"></label>
        <label class="field"><span>${escapeHtml(t(lang, "passwordLabel"))}</span>
          <input name="password" type="password" autocomplete="current-password" required></label>
        <button class="button-primary" type="submit">${escapeHtml(t(lang, "signInButton"))}</button>
      </form>
      <div id="account-message" class="message" role="alert" aria-live="polite"></div>
      <p class="muted">${escapeHtml(t(lang, "noAccountYet"))} <a href="/register">${escapeHtml(t(lang, "createAccountLink"))}</a>.</p>`;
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
  const headers: Record<string, string> = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" };
  if (isLanguage(url.searchParams.get("lang"))) headers["set-cookie"] = languageCookieHeader(lang);
  const found = await currentUser(request, env);
  const body = found
    ? `      <h1>${escapeHtml(t(lang, "loggedInTitle"))}</h1>
      <p class="muted">${escapeHtml(t(lang, "welcomeBack", { name: found.user.display_name }))}</p>`
    : `      <h1>${escapeHtml(t(lang, "registerTitle"))}</h1>
      <p class="muted">${escapeHtml(t(lang, "registerIntro"))}</p>
      <form class="account-form" id="register-form" method="post" action="/api/auth/register">
        <label class="field"><span>${escapeHtml(t(lang, "displayNameLabel"))}</span><input name="display_name" maxlength="100" required></label>
        <label class="field"><span>${escapeHtml(t(lang, "emailLabel"))}</span><input name="email" type="email" autocomplete="username" required dir="ltr"></label>
        <label class="field"><span>${escapeHtml(t(lang, "passwordMinLabel"))}</span>
          <input name="password" type="password" autocomplete="new-password" minlength="8" required></label>
        <button class="button-primary" type="submit">${escapeHtml(t(lang, "createAccountButton"))}</button>
      </form>
      <div id="account-message" class="message" role="alert" aria-live="polite"></div>
      <p class="muted">${escapeHtml(t(lang, "haveAccountYet"))} <a href="/login">${escapeHtml(t(lang, "signInLink"))}</a>.</p>`;
  return new Response(accountChrome(`${t(lang, "registerTitle")} — SAL Gate`, t(lang, "registerPageDesc"), "/register", body, url.origin, lang, found ? found.user : null), {
    status: 200,
    headers
  });
}

export async function accountPage(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Use GET.", { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const lang = siteLanguage(request, url);
  const headers: Record<string, string> = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" };
  if (isLanguage(url.searchParams.get("lang"))) headers["set-cookie"] = languageCookieHeader(lang);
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
  const favorites = await env.DB.prepare(
    `SELECT c.public_id, c.canonical_url, c.page_title, f.created_at
     FROM favorites f JOIN concepts c ON c.id = f.concept_id
     WHERE f.user_id = ? ORDER BY f.created_at DESC`
  )
    .bind(userId)
    .all<{ public_id: string; canonical_url: string; page_title: string; created_at: string }>();
  const notes = await env.DB.prepare(
    `SELECT n.id, n.body, n.created_at, c.public_id, c.canonical_url, c.page_title
     FROM concept_notes n JOIN concepts c ON c.id = n.concept_id
     WHERE n.user_id = ? ORDER BY n.updated_at DESC`
  )
    .bind(userId)
    .all<{ id: number; body: string; created_at: string; public_id: string; canonical_url: string; page_title: string }>();
  const collections = await env.DB.prepare(
    `SELECT c.id, c.name, c.description, c.is_private, COUNT(ci.concept_id) AS item_count
     FROM collections c LEFT JOIN collection_items ci ON ci.collection_id = c.id
     WHERE c.user_id = ? GROUP BY c.id ORDER BY c.updated_at DESC`
  )
    .bind(userId)
    .all<{ id: number; name: string; description: string | null; is_private: number; item_count: number }>();

  const favoriteItems = favorites.results
    .map((item) => `<li><a href="${escapeHtml(item.canonical_url)}">${escapeHtml(item.page_title)}</a>
      <span class="badge">${escapeHtml(item.public_id)}</span>
      <form class="inline-action" method="post" action="/api/workspace/favorites/${encodeURIComponent(item.public_id)}?_method=DELETE">
        <button type="submit" class="button-quiet">${escapeHtml(t(lang, "removeWord"))}</button></form></li>`)
    .join("\n        ");
  const noteItems = notes.results
    .map((item) => `<li><a href="${escapeHtml(item.canonical_url)}">${escapeHtml(item.page_title)}</a>
      <span class="badge">${escapeHtml(item.public_id)}</span>
      <p class="note-body">${escapeHtml(item.body)}</p>
      <form class="inline-action" method="post" action="/api/workspace/notes/${item.id}?_method=DELETE">
        <button type="submit" class="button-quiet">${escapeHtml(t(lang, "deleteNoteWord"))}</button></form></li>`)
    .join("\n        ");
  const collectionItems = collections.results
    .map((item) => `<li><strong>${escapeHtml(item.name)}</strong>
      ${item.is_private ? `<span class="badge">${escapeHtml(t(lang, "privateWord"))}</span>` : `<span class="badge">${escapeHtml(t(lang, "publicWord"))}</span>`}
      <span class="muted">${item.item_count} ${escapeHtml(t(lang, "conceptsWord2"))}</span>
      ${item.description ? `<div class="sub">${escapeHtml(item.description)}</div>` : ""}
      <form class="inline-action" method="post" action="/api/workspace/collections/${item.id}?_method=DELETE">
        <button type="submit" class="button-quiet">${escapeHtml(t(lang, "deleteCollectionWord"))}</button></form></li>`)
    .join("\n        ");

  const body = `      <nav class="crumbs"><a href="/">${escapeHtml(t(lang, "home"))}</a> / <span class="muted">${escapeHtml(t(lang, "workspaceTitle"))}</span></nav>
      <h1>${escapeHtml(t(lang, "workspaceTitle"))}</h1>
      <p class="muted">${escapeHtml(t(lang, "accountWelcome", { name: found.user.display_name, email: found.user.email }))}</p>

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
          <label class="field"><span>${escapeHtml(t(lang, "collectionNameLabel"))}</span><input name="name" maxlength="200" required></label>
          <label class="field"><span>${escapeHtml(t(lang, "collectionDescLabel"))}</span><input name="description" maxlength="1000"></label>
          <button class="button-primary" type="submit">${escapeHtml(t(lang, "createCollectionButton"))}</button>
        </form>
        ${collections.results.length ? `<ul class="workspace-list">${collectionItems}</ul>` : `<p class="muted">${escapeHtml(t(lang, "noCollectionsYet"))}</p>`}
      </section>

      <section class="section">
        <h2>${escapeHtml(t(lang, "myDataHeading"))}</h2>
        <p class="muted">${escapeHtml(t(lang, "exportIntro"))}</p>
        <p><a class="button-primary" href="/api/account/export">${escapeHtml(t(lang, "exportButton"))}</a></p>
        <form class="account-form danger-zone" id="delete-account-form" method="post" action="/api/account/delete">
          <label class="field"><span>${escapeHtml(t(lang, "deleteConfirmLabel"))}</span>
            <input name="password" type="password" autocomplete="current-password" required></label>
          <button class="button-danger" type="submit">${escapeHtml(t(lang, "deleteAccountButton"))}</button>
        </form>
        <div id="account-message" class="message" role="alert" aria-live="polite"></div>
        <p><a href="/logout">${escapeHtml(t(lang, "logoutLinkText"))}</a></p>
      </section>`;

  return new Response(accountChrome(t(lang, "accountPageDesc"), t(lang, "signInFirstDesc"), "/account", body, url.origin, lang, found.user), {
    status: 200,
    headers
  });
}

export async function logoutPage(request: Request, env: Env, url: URL): Promise<Response> {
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
  headers.set("set-cookie", clearSessionCookie());
  return new Response(response.body, { status: response.status, headers });
}

export async function handleAuth(request: Request, env: Env, parts: string[]): Promise<Response> {
  const [action] = parts;
  if (action === "register") return request.method === "POST" ? register(request, env) : apiError(405, "method_not_allowed", "Use POST.");
  if (action === "login") return request.method === "POST" ? login(request, env) : apiError(405, "method_not_allowed", "Use POST.");
  if (action === "logout") return request.method === "POST" ? logout(request, env) : apiError(405, "method_not_allowed", "Use POST.");
  if (action === "me") return request.method === "GET" ? me(request, env) : apiError(405, "method_not_allowed", "Use GET.");
  return apiError(404, "not_found", "No route matches this path.");
}

export async function handleWorkspace(request: Request, env: Env, parts: string[]): Promise<Response> {
  const method = request.method === "POST" && new URL(request.url).searchParams.get("_method") === "DELETE"
    ? "DELETE"
    : request.method;
  const [resource, rawId, rawSub] = parts;

  if (resource === "favorites" && parts.length === 1) {
    if (method === "GET") return listFavorites(request, env);
    if (method === "POST") return addFavorite(request, env);
    return apiError(405, "method_not_allowed", "Use GET or POST.");
  }
  if (resource === "favorites" && parts.length === 2) {
    if (method === "DELETE") return removeFavorite(request, env, decodeURIComponent(rawId ?? ""));
    return apiError(405, "method_not_allowed", "Use DELETE.");
  }
  if (resource === "notes" && parts.length === 1) {
    if (method === "GET") return listNotes(request, env);
    if (method === "POST") return addNote(request, env);
    return apiError(405, "method_not_allowed", "Use GET or POST.");
  }
  if (resource === "notes" && rawId && /^[0-9]+$/.test(rawId) && parts.length === 2) {
    if (method === "DELETE") return deleteNote(request, env, Number(rawId));
    return apiError(405, "method_not_allowed", "Use DELETE.");
  }
  if (resource === "collections" && parts.length === 1) {
    if (method === "GET") return listCollections(request, env);
    if (method === "POST") return createCollection(request, env);
    return apiError(405, "method_not_allowed", "Use GET or POST.");
  }
  if (resource === "collections" && rawId && /^[0-9]+$/.test(rawId) && parts.length === 2) {
    if (method === "DELETE") return deleteCollection(request, env, Number(rawId));
    return apiError(405, "method_not_allowed", "Use DELETE.");
  }
  if (resource === "collections" && rawId && /^[0-9]+$/.test(rawId) && rawSub === "items" && parts.length === 3) {
    if (method === "POST") return addCollectionItem(request, env, Number(rawId));
    return apiError(405, "method_not_allowed", "Use POST.");
  }
  if (resource === "collections" && rawId && /^[0-9]+$/.test(rawId) && rawSub && parts.length === 3) {
    if (method === "DELETE") return removeCollectionItem(request, env, Number(rawId), decodeURIComponent(rawSub));
    return apiError(405, "method_not_allowed", "Use DELETE.");
  }
  return apiError(404, "not_found", "No route matches this path.");
}

export async function handleAccountData(request: Request, env: Env, parts: string[]): Promise<Response> {
  const [action] = parts;
  if (action === "export") return request.method === "GET" ? exportMyData(request, env) : apiError(405, "method_not_allowed", "Use GET.");
  if (action === "delete") return request.method === "POST" ? deleteMyAccount(request, env) : apiError(405, "method_not_allowed", "Use POST.");
  return apiError(404, "not_found", "No route matches this path.");
}
