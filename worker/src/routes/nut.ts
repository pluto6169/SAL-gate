// /nut — «نوت» (Nut), a floating celestial map of SAL Gate knowledge.
// Full-viewport sky: pan, zoom (wheel + pinch), rotate; clicking any star,
// constellation, relation line, zodiac or named real star opens a floating
// information panel. The sky data stays in web/nut-data.js (lazy-loaded) and
// web/sky-data.js (already loaded by the shell); this route renders only the
// minimal stage, hint, panel skeleton and a screen-reader concept list.

import { escapeHtml as esc, document } from "../lib/html";
import { languageCookieHeader, siteLanguage, siteTheme, type Language, type Theme } from "../lib/i18n";
import { NUT_META } from "../lib/nut-meta";
import { currentUser } from "../lib/accounts";
import type { Env } from "../types";

function tr(lang: Language, ar: string, en: string, fr: string): string {
  return lang === "en" ? en : lang === "fr" ? fr : ar;
}

function nameIn(n: readonly [string, string, string] | string[], lang: Language): string {
  return lang === "en" ? n[1] ?? n[0] ?? "" : lang === "fr" ? n[2] ?? n[1] ?? n[0] ?? "" : n[0] ?? "";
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
  const hint = tr(lang, "اسحب للتحرك، انقر على نجم", "Drag to move, tap a star", "Glissez pour déplacer, touchez une étoile");
  const closeLabel = tr(lang, "إغلاق", "Close", "Fermer");
  const addLabel = tr(lang, "إضافة عنصر", "Add item", "Ajouter un élément");
  const wsLabel = tr(lang, "مساحة العمل", "Workspace", "Espace de travail");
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
  <canvas id="nut-map" class="nut-map" tabindex="0" role="img" aria-label="${esc(mapLabel)}"></canvas>
  <p class="nut-hint-toast" id="nut-hint-toast" data-nut-hint hidden>${esc(hint)}</p>
  <aside class="nut-panel" id="nut-panel" hidden role="dialog" aria-modal="false" aria-labelledby="nut-panel-title">
    <button type="button" class="nut-panel-close" id="nut-panel-close" aria-label="${esc(closeLabel)}">×</button>
    <div class="nut-panel-body" id="nut-panel-body"></div>
  </aside>
  <div class="nut-user-tools">
    <button type="button" class="nut-tool-btn" id="nut-workspace-btn" aria-label="${esc(wsLabel)}" title="${esc(wsLabel)}"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M9 13h6M12 10v6"/></svg></button>
    <button type="button" class="nut-tool-btn nut-tool-add" id="nut-add-item" aria-label="${esc(addLabel)}" title="${esc(addLabel)}">+</button>
  </div>
  <p class="nut-sr" id="nut-map-loading" role="status">${esc(tr(lang, "جارٍ تحميل بيانات السماء…", "Loading sky data…", "Chargement des données du ciel…"))}</p>
  <nav class="nut-sr" aria-label="${esc(tr(lang, "مفاهيم السماء", "Sky concepts", "Concepts du ciel"))}">
    <ul>${srItems}</ul>
  </nav>
</div>`;

  const found = await currentUser(request, env);
  const html = document({
    title: `${title} — ${subtitle} — SAL Gate`,
    description: tr(lang,
      "نوت: خريطة سماوية عائمة لمفاهيم SAL Gate المنشورة على السماء الحقيقية — أبراج فلكية حقيقية لمفاهيم كبيرة، ونجوم حقيقية لمفاهيم فرعية، وخطوط للعلاقات المعتمدة.",
      "Nut: a floating celestial map of published SAL Gate concepts on the real sky — real constellations for big concepts, real stars for sub-concepts, and lines for approved relations.",
      "Nut : une carte céleste flottante des concepts publiés de SAL Gate sur le vrai ciel — constellations réelles pour les grands concepts, étoiles réelles pour les sous-concepts et lignes pour les relations approuvées."
    ),
    canonical: `${url.origin}/nut`,
    robots: "index, follow",
    ogType: "website",
    body,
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
