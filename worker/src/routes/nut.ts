// /nut — «نوت» (Nut), a floating celestial map of SAL Gate knowledge.
// Full-viewport sky: pan, zoom (wheel + pinch), rotate; clicking any star,
// constellation, relation line, zodiac or named real star opens a floating
// information panel. The sky data stays in web/nut-data.js (lazy-loaded) and
// web/sky-data.js (already loaded by the shell); this route renders only the
// minimal stage, hint, panel skeleton and a screen-reader concept list.
//
// Research workspace APIs (additive):
//   GET  /api/nut/terms      all published concepts (id + ar/en/fr labels)
//   GET  /api/nut/workspace  the signed-in verified user's saved workspace
//   PUT  /api/nut/workspace  save that workspace (CSRF, verified email)
//   POST /api/nut/hypatia    suggestion-only research mode (see nut-ai.ts)
// Guests keep the workspace in localStorage only.

import { escapeHtml as esc, document } from "../lib/html";
import { languageCookieHeader, siteLanguage, siteTheme, type Language, type Theme } from "../lib/i18n";
import { NUT_META } from "../lib/nut-meta";
import { currentUser, requireUser, verifyCsrf } from "../lib/accounts";
import { apiError, json, readJson } from "../lib/responses";
import { labelIn, snap } from "../lib/snapshot-read";
import type { Env } from "../types";

const WORKSPACE_MAX_BYTES = 220 * 1024;

function tr(lang: Language, ar: string, en: string, fr: string): string {
  return lang === "en" ? en : lang === "fr" ? fr : ar;
}

function nameIn(n: readonly [string, string, string] | string[], lang: Language): string {
  return lang === "en" ? n[1] ?? n[0] ?? "" : lang === "fr" ? n[2] ?? n[1] ?? n[0] ?? "" : n[0] ?? "";
}

interface DbAccount { id: number; status: string; email_verified_at: string | null }

async function verifiedAccount(env: Env, userId: number): Promise<DbAccount | null> {
  const row = await env.DB.prepare("SELECT id, status, email_verified_at FROM users WHERE id = ?")
    .bind(userId).first<DbAccount>();
  if (!row || row.status !== "active" || !row.email_verified_at) return null;
  return row;
}

export async function nutPage(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Use GET.", { status: 405, headers: { "content-type": "text/plain; charset=utf-8", allow: "GET, HEAD" } });
  }
  const lang = siteLanguage(request, url);
  const theme: Theme = siteTheme(request);
  const headers: Record<string, string> = { "cache-control": "private, no-store", vary: "Cookie" };
  const explicit = url.searchParams.get("lang");
  if (explicit === "ar" || explicit === "en" || explicit === "fr") headers["set-cookie"] = languageCookieHeader(lang);
  const langSuffix = lang === "ar" ? "" : `?lang=${lang}`;

  const meta = NUT_META;
  const title = tr(lang, "نوت", "Nut", "Nut");
  const subtitle = tr(lang, "سماء المعرفة", "Sky of Knowledge", "Ciel du savoir");
  const hint = tr(lang, "اسحب للتحرك، انقر على نجم، واسحب مصطلحًا من اللوحة إلى السماء", "Drag to move, tap a star, and drag a term from the panel to the sky", "Glissez pour déplacer, touchez une étoile et glissez un terme du panneau vers le ciel");
  const closeLabel = tr(lang, "إغلاق", "Close", "Fermer");
  const addLabel = tr(lang, "إضافة عنصر", "Add item", "Ajouter un élément");
  const wsLabel = tr(lang, "مساحة العمل", "Workspace", "Espace de travail");
  const termsLabel = tr(lang, "المصطلحات والبحث في السماء", "Terms and sky search", "Termes et recherche dans le ciel");
  const termsTitle = tr(lang, "المصطلحات والسماء", "Terms and sky", "Termes et ciel");
  const termsSearch = tr(lang, "ابحث في كل المصطلحات وفي السماء…", "Search all terms and the sky…", "Chercher dans tous les termes et le ciel…");
  const termsEmpty = tr(lang, "جارٍ تحميل المصطلحات…", "Loading terms…", "Chargement des termes…");
  const termsTab = tr(lang, "المصطلحات", "Terms", "Termes");
  const sourcesTab = tr(lang, "المصادر", "Sources", "Sources");
  const sourcesEmpty = tr(lang, "جارٍ تحميل المصادر…", "Loading sources…", "Chargement des sources…");
  const sourcesHint = tr(lang, "اسحب مصدرًا إلى المسودة أو انقر عليه لإضافته إلى مصادرها بصيغة APA.", "Drag a source into the draft or click it to add it to the draft sources in APA.", "Glissez une source dans le brouillon ou cliquez pour l’ajouter aux sources en APA.");
  const termsHint = tr(lang, "اسحب أي مصطلح إلى السماء ليصير نجمًا، أو انقر عليه لإضافته. كلها مفاهيم SAL Gate المنشورة.", "Drag any term onto the sky to make it a star, or click to add it. All are published SAL Gate concepts.", "Glissez un terme sur le ciel pour en faire une étoile, ou cliquez pour l’ajouter. Tous sont des concepts publiés de SAL Gate.");
  const mapLabel = tr(
    lang,
    "خريطة السماء: نجوم وأبراج سال غيت على السماء الحقيقية",
    "Sky map: SAL Gate stars and constellations on the real sky",
    "Carte du ciel : étoiles et constellations SAL Gate sur le vrai ciel"
  );

  const srItems = meta.cons.map((c) => {
    const nm = nameIn(c.n, lang);
    const rn = nameIn(c.cn, lang);
    return `<li><a class="nut-con-name" href="/c/${esc(c.id)}${esc(langSuffix)}" dir="auto">${esc(nm)}</a> <span dir="auto">${esc(rn)} (${esc(c.abbr)})</span></li>`;
  }).join("");

  const body = `<div class="nut-stage" id="nut-stage">
  <canvas id="nut-map" class="nut-map" tabindex="0" role="img" aria-label="${esc(mapLabel)}" data-nut-account="guest"></canvas>
  <p class="nut-hint-toast" id="nut-hint-toast" data-nut-hint hidden>${esc(hint)}</p>
  <aside class="nut-side" id="nut-side" aria-label="${esc(termsTitle)}">
    <div class="nut-side-head">
      <strong>${esc(termsTitle)}</strong>
      <button type="button" class="nut-mini-btn" id="nut-side-close" aria-label="${esc(closeLabel)}" title="${esc(closeLabel)}">×</button>
    </div>
    <div class="nut-side-tabs" role="tablist">
      <button type="button" class="nut-tab is-active" id="nut-side-tab-terms" data-side-tab="terms" role="tab" aria-selected="true">${esc(termsTab)}</button>
      <button type="button" class="nut-tab" id="nut-side-tab-sources" data-side-tab="sources" role="tab" aria-selected="false">${esc(sourcesTab)}</button>
    </div>
    <label class="nut-side-search"><span class="nut-sr">${esc(termsSearch)}</span><input id="nut-find" type="search" autocomplete="off" placeholder="${esc(termsSearch)}"></label>
    <p class="nut-side-status" id="nut-find-status" role="status"></p>
    <ul class="nut-find-results" id="nut-find-results" hidden></ul>
    <div id="nut-side-terms-pane">
      <p class="nut-side-hint">${esc(termsHint)}</p>
      <p class="nut-side-status" id="nut-terms-status" role="status">${esc(termsEmpty)}</p>
      <ul class="nut-terms-list" id="nut-terms-list"></ul>
    </div>
    <div id="nut-side-sources-pane" hidden>
      <p class="nut-side-hint">${esc(sourcesHint)}</p>
      <p class="nut-side-status" id="nut-sources-status" role="status">${esc(sourcesEmpty)}</p>
      <ul class="nut-terms-list" id="nut-sources-list"></ul>
    </div>
  </aside>
  <aside class="nut-panel" id="nut-panel" hidden role="dialog" aria-modal="false" aria-labelledby="nut-panel-title">
    <button type="button" class="nut-panel-close" id="nut-panel-close" aria-label="${esc(closeLabel)}">×</button>
    <div class="nut-panel-body" id="nut-panel-body"></div>
  </aside>
  <div class="nut-user-tools">
    <button type="button" class="nut-tool-btn" id="nut-terms-btn" aria-label="${esc(termsLabel)}" title="${esc(termsLabel)}" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg></button>
    <button type="button" class="nut-tool-btn" id="nut-workspace-btn" aria-label="${esc(wsLabel)}" title="${esc(wsLabel)}"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M9 13h6M12 10v6"/></svg></button>
    <button type="button" class="nut-tool-btn nut-tool-add" id="nut-add-item" aria-label="${esc(addLabel)}" title="${esc(addLabel)}">+</button>
  </div>
  <p class="nut-sr" id="nut-map-loading" role="status">${esc(tr(lang, "جارٍ تحميل بيانات السماء…", "Loading sky data…", "Chargement des données du ciel…"))}</p>
  <nav class="nut-sr" aria-label="${esc(tr(lang, "مفاهيم السماء", "Sky concepts", "Concepts du ciel"))}">
    <ul>${srItems}</ul>
  </nav>
</div>`;

  const found = await currentUser(request, env);
  let accountState: "guest" | "unverified" | "verified" = "guest";
  if (found) {
    const acc = await verifiedAccount(env, found.user.id);
    accountState = acc ? "verified" : "unverified";
  }
  const bodyWithAccount = body.replace('data-nut-account="guest"', `data-nut-account="${accountState}"`);
  const html = document({
    title: `${title} — ${subtitle} — SAL Gate`,
    description: tr(lang,
      "نوت: خريطة سماوية عائمة لمفاهيم SAL Gate المنشورة على السماء الحقيقية — أبراج فلكية حقيقية لمفاهيم كبيرة، ونجوم حقيقية لمفاهيم فرعية، وخطوط للعلاقات المعتمدة. مساحة عصف ذهني ومسودة بحث للباحث.",
      "Nut: a floating celestial map of published SAL Gate concepts on the real sky — real constellations for big concepts, real stars for sub-concepts, and lines for approved relations. A brainstorming space and a simple research draft for researchers.",
      "Nut : une carte céleste flottante des concepts publiés de SAL Gate sur le vrai ciel — constellations réelles pour les grands concepts, étoiles réelles pour les sous-concepts et lignes pour les relations approuvées. Un espace de remue-méninges et un brouillon de recherche simple."
    ),
    canonical: `${url.origin}/nut`,
    robots: "index, follow",
    ogType: "website",
    body: bodyWithAccount,
    lang,
    theme,
    user: found ? found.user : null,
    currentPath: "/nut",
    extraHead: `<link rel="stylesheet" href="/nut.css">`,
    extraScripts: `<script src="/nut-workspace-model.js" defer></script><script src="/nut.js" defer></script>`
  });
  const response = new Response(html, { status: 200, headers: { "content-type": "text/html; charset=utf-8", ...headers } });
  return request.method === "HEAD" ? new Response(null, response) : response;
}

// GET /api/nut/terms — every published SAL Gate concept with its three labels.
// Public, snapshot-only (no D1), cacheable like other list endpoints.
export async function nutTermsApi(env: Env): Promise<Response> {
  const snapshot = await snap(env);
  if (!snapshot) return apiError(503, "snapshot_unavailable", "The catalogue is temporarily unavailable. Try again shortly.");
  const items = snapshot.concepts
    .filter((c) => /^SAL-CON-[0-9]{6}$/.test(c.public_id))
    .map((c) => ({
      id: c.public_id,
      ar: labelIn(c, "ar") || c.page_title || c.public_id,
      en: labelIn(c, "en") || "",
      fr: labelIn(c, "fr") || ""
    }))
    .sort((a, b) => (a.ar || a.en).localeCompare(b.ar || b.en, "ar") || a.id.localeCompare(b.id));
  return json({ total: items.length, items }, 200, { "cache-control": "public, max-age=300" });
}

// GET/PUT /api/nut/workspace — optional account copy for verified users.
export async function nutWorkspaceApi(request: Request, env: Env): Promise<Response> {
  if (request.method === "GET") {
    const found = await requireUser(request, env);
    if (found instanceof Response) return found;
    const acc = await verifiedAccount(env, found.user.id);
    if (!acc) return apiError(403, "email_not_verified", "أكّد بريدك الإلكتروني أولًا لتتزامن مساحة عملك مع حسابك. / Verify your email first to sync your workspace.");
    const row = await env.DB.prepare("SELECT data_json, updated_at FROM nut_workspaces WHERE user_id = ?")
      .bind(found.user.id).first<{ data_json: string; updated_at: string }>();
    let workspace: unknown = null;
    if (row) {
      try { workspace = JSON.parse(row.data_json); } catch { workspace = null; }
    }
    return json(
      { workspace, updated_at: row?.updated_at ?? null, account: { display_name: found.user.display_name, verified: true } },
      200,
      { "cache-control": "no-store" }
    );
  }
  if (request.method === "PUT" || request.method === "POST") {
    const found = await requireUser(request, env);
    if (found instanceof Response) return found;
    const acc = await verifiedAccount(env, found.user.id);
    if (!acc) return apiError(403, "email_not_verified", "أكّد بريدك الإلكتروني أولًا لتُحفظ مساحة عملك في حسابك. / Verify your email first to save your workspace to your account.");
    if (!(await verifyCsrf(request, env))) {
      return apiError(403, "csrf_failed", "انتهت صلاحية الجلسة. أعد تحميل الصفحة وحاول مرة أخرى.");
    }
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > WORKSPACE_MAX_BYTES) {
      return apiError(413, "payload_too_large", "Workspace data is too large.");
    }
    let body: unknown;
    try { body = JSON.parse(raw); } catch { return apiError(400, "invalid_json", "Body must be valid JSON."); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return apiError(400, "invalid_json", "Body must be a JSON object.");
    const ws = (body as Record<string, unknown>).workspace;
    if (!ws || typeof ws !== "object" || Array.isArray(ws)) return apiError(400, "invalid_workspace", "Workspace must be an object.");
    const w = ws as Record<string, unknown>;
    if (!Array.isArray(w.items) || !Array.isArray(w.relations) || (w.groups !== undefined && !Array.isArray(w.groups))) {
      return apiError(400, "invalid_workspace", "Workspace must carry items, relations and groups arrays.");
    }
    const now = new Date().toISOString();
    const dataJson = JSON.stringify(ws);
    await env.DB.prepare(
      `INSERT INTO nut_workspaces (user_id, data_json, schema_version, created_at, updated_at)
       VALUES (?, ?, 2, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`
    ).bind(found.user.id, dataJson, now, now).run();
    return json({ ok: true, updated_at: now, items: w.items.length, bytes: dataJson.length }, 200, { "cache-control": "no-store" });
  }
  return apiError(405, "method_not_allowed", "Use GET or PUT.");
}
