// Living Library — PRODUCTION mode for / and /c/<id>.
//
// Hard rule: published content only (lifecycle_state='published', labels
// approved+published, statements approved+published, relations approved
// between published concepts). Imported ai_draft statements are published
// as-is under the owner's written authorization and carry a visible
// machine-draft badge; authorship_type stays ai_draft.
// Read-only: nothing in this file writes to D1.

import { normalizeArabic } from "../lib/arabic";
import { LANGUAGE_DIR, isLanguage, languageCookieHeader, siteLanguage, siteTheme, type Language } from "../lib/i18n";
import type { Env } from "../types";
import { GATE_DEFS, PRODUCTS, STR, all, coastPlate, esc, html, methodNotAllowed, one, relationSketch, s, shell, bgLayer, warraqSvg, THREAD_HTML, type Row, productIcon, buildDiscoveryPath, discoveryPathHtml, sourceKind, neighboursOf } from "./preview";

const MODE = "prod" as const;
const CONCEPT_RE = /^SAL-CON-[0-9]{6}$/;

function prefLabel(row: Row | null): string {
  if (!row) return "";
  return String(row.ar ?? row.en ?? row.fr ?? row.public_id ?? "");
}
function latestLangLabel(labels: Row[], lang: Language): string {
  const pick = labels.find((l) => l.lang === lang && l.label_type === "preferred")
    ?? labels.find((l) => l.label_type === "preferred")
    ?? labels[0];
  return pick ? String(pick.text) : "";
}

export async function homePage(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();
  const lang: Language = siteLanguage(request, url);
  const theme = siteTheme(request);
  const headers: Record<string, string> = {};
  if (isLanguage(url.searchParams.get("lang"))) headers["set-cookie"] = languageCookieHeader(lang);

  const statsRow = await one<Row>(env, `
    SELECT
      (SELECT COUNT(*) FROM concepts WHERE lifecycle_state = 'published') AS published,
      (SELECT COUNT(DISTINCT source_id) FROM statement_evidence se
         JOIN statements st ON st.id = se.statement_id
         JOIN concepts c ON c.id = st.concept_id AND c.lifecycle_state = 'published'
        WHERE st.status = 'approved' AND st.published_at IS NOT NULL) AS sources,
      (SELECT COUNT(*) FROM concepts WHERE lifecycle_state = 'draft') AS review,
      (SELECT COUNT(*) FROM relations r
         JOIN concepts a ON a.id = r.from_concept_id AND a.lifecycle_state = 'published'
         JOIN concepts b ON b.id = r.to_concept_id AND b.lifecycle_state = 'published'
        WHERE r.status = 'approved') AS relations,
      (SELECT COUNT(*) FROM statements st JOIN concepts c ON c.id = st.concept_id AND c.lifecycle_state = 'published' WHERE st.status = 'approved' AND st.published_at IS NOT NULL) AS statements`);
  const featured = await one<Row>(env, `
    SELECT c.id, c.public_id, c.canonical_url,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'ar' AND label_type = 'preferred' AND status = 'approved' AND published_at IS NOT NULL) AS ar,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'en' AND label_type = 'preferred' AND status = 'approved' AND published_at IS NOT NULL) AS en,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'fr' AND label_type = 'preferred' AND status = 'approved' AND published_at IS NOT NULL) AS fr,
      (SELECT text FROM statements WHERE concept_id = c.id AND lang = 'ar' AND statement_type = 'definition' AND status = 'approved' AND published_at IS NOT NULL LIMIT 1) AS def_ar,
      (SELECT COUNT(*) FROM relations r
         JOIN concepts o ON o.id = CASE WHEN r.from_concept_id = c.id THEN r.to_concept_id ELSE r.from_concept_id END
        WHERE (r.from_concept_id = c.id OR r.to_concept_id = c.id)
          AND r.status = 'approved' AND o.lifecycle_state = 'published') AS rel_count
    FROM concepts c
    WHERE c.lifecycle_state = 'published'
    ORDER BY c.updated_at DESC, c.public_id DESC LIMIT 1`);
  const latest = await all<Row>(env, `
    SELECT c.public_id,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'ar' AND label_type = 'preferred' AND status = 'approved' AND published_at IS NOT NULL) AS ar,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'en' AND label_type = 'preferred' AND status = 'approved' AND published_at IS NOT NULL) AS en,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'fr' AND label_type = 'preferred' AND status = 'approved' AND published_at IS NOT NULL) AS fr
    FROM concepts c WHERE c.lifecycle_state = 'published'
    ORDER BY c.updated_at DESC, c.public_id DESC LIMIT 6`);
  // Live published branches only (approved relations to published concepts).
  let mapNodes: Row[] = [];
  if (featured) {
    mapNodes = await all<Row>(env, `
      SELECT c.public_id,
        (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'ar' AND label_type = 'preferred' AND status = 'approved' AND published_at IS NOT NULL) AS ar,
        (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'en' AND label_type = 'preferred' AND status = 'approved' AND published_at IS NOT NULL) AS en
      FROM relations r JOIN concepts c ON c.id = r.from_concept_id
      WHERE r.to_concept_id = ? AND r.relation_type = 'broader' AND r.status = 'approved'
        AND c.lifecycle_state = 'published'
      ORDER BY c.public_id LIMIT 12`, featured.id);
  }
  const gateRows: Array<{ def: (typeof GATE_DEFS)[number]; row: Row | null }> = [];
  for (const def of GATE_DEFS) {
    const row = await one<Row>(env, `
      SELECT c.public_id,
        (SELECT COUNT(*) FROM relations r
           JOIN concepts o ON o.id = CASE WHEN r.from_concept_id = c.id THEN r.to_concept_id ELSE r.from_concept_id END
          WHERE (r.from_concept_id = c.id OR r.to_concept_id = c.id)
            AND r.status = 'approved' AND o.lifecycle_state = 'published') AS rel_count,
        (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'ar' AND label_type = 'preferred' AND status = 'approved' AND published_at IS NOT NULL) AS ar
      FROM concepts c JOIN concept_identifiers i ON i.concept_id = c.id
      WHERE i.external_key = ? AND c.lifecycle_state = 'published'`, def.ext);
    gateRows.push({ def, row });
  }
  const sources = await all<Row>(env, `
    SELECT DISTINCT s.title, s.year, s.source_type, s.url
    FROM statement_evidence se
    JOIN statements st ON st.id = se.statement_id
    JOIN concepts c ON c.id = st.concept_id AND c.lifecycle_state = 'published'
    JOIN sources s ON s.id = se.source_id
    WHERE st.status = 'approved' AND st.published_at IS NOT NULL
    ORDER BY s.title LIMIT 6`);
  const langSuffix = lang === "ar" ? "" : `?lang=${lang}`;
  const title = (row: Row | null) => (row ? String(row[lang] ?? row.ar ?? row.public_id ?? "") : "");

  const statsStrip = `<dl class="pv-band" aria-label="${esc(s(lang, "countsConcepts"))}">
    <div><dd data-count>${esc(statsRow?.published ?? 0)}</dd><dt>${esc(s(lang, "statPub"))}</dt></div>
    <div><dd>${esc(statsRow?.review ?? 0)}</dd><dt>${esc(s(lang, "statReview"))}</dt></div>
    <div><dd data-count>${esc(statsRow?.relations ?? 0)}</dd><dt>${esc(s(lang, "statRel"))}</dt></div>
    <div><dd data-count>${esc(statsRow?.statements ?? 0)}</dd><dt>${esc(s(lang, "statStmt"))}</dt></div>
  </dl>`;

  const gateNotes = gateRows.filter((g) => g.row).slice(0, 2).map((g) => ({
    href: `/c/${String(g.row!.public_id)}${langSuffix}`,
    label: String(g.row!.ar ?? g.row!.public_id),
    meta: String(g.row!.public_id)
  }));

  const hero = `<section class="pv-hero" aria-labelledby="pv-hero-title">
    <div class="pv-hero-grid">
      <div class="pv-hero-text">
        <p class="pv-eyebrow">${esc(s(lang, "catalogueEyebrow"))}</p>
        <h1 id="pv-hero-title">${esc(s(lang, "tagline"))}</h1>
        <p class="pv-dek">${esc(s(lang, "heroText"))}</p>
        <p class="pv-hero-cta"><a class="pv-btn" href="#pv-desk-title">${esc(s(lang, "deskTitle"))}</a></p>
        <p class="pv-core-note">${esc(s(lang, "coreNote"))}</p>
      </div>
      ${coastPlate(lang, gateNotes)}
    </div>
    <aside class="pv-warraq-note" id="pv-welcome" hidden>
      <div class="pv-warraq-fig">${warraqSvg()}</div>
      <div>
        <p class="pv-warraq-cap">${esc(s(lang, "warraqCaption"))}</p>
        <h2>${esc(s(lang, "welcomeTitle"))}</h2>
        <p>${esc(s(lang, "welcomeText"))}</p>
        <button type="button" class="pv-btn-ghost" id="pv-welcome-close">${esc(s(lang, "close"))}</button>
      </div>
    </aside>
    ${statsStrip}
  </section>`;

  const desk = `<section class="pv-desk" aria-labelledby="pv-desk-title">
    <h2 id="pv-desk-title">${esc(s(lang, "deskTitle"))}</h2>
    <p class="pv-hint">${esc(s(lang, "deskHint"))}</p>
    <form class="pv-search-form" id="pv-search-form" role="search" action="/search" method="get">
      <label class="visually-hidden" for="pv-q">${esc(s(lang, "deskTitle"))}</label>
      <kbd class="pv-ctrlk" aria-hidden="true">Ctrl+K</kbd>
      <input id="pv-q" name="q" type="search" autocomplete="off" spellcheck="false"
        placeholder="${esc(s(lang, "searchPh"))}" aria-describedby="pv-hint pv-results-live"
        role="combobox" aria-expanded="false" aria-controls="pv-results" aria-haspopup="listbox" aria-autocomplete="list">
      <input type="hidden" name="lang" value="${esc(lang)}">
      <button type="submit" class="pv-btn">${lang === "ar" ? "ابحث" : "Search"}</button>
    </form>
    <div class="pv-filters" role="group" aria-label="${esc(s(lang, "deskTitle"))} — ${esc(s(lang, "labels"))}">
      ${["ar", "en", "fr", "all"].map((c) => `<button type="button" class="pv-chip" data-pv-lang="${c}" aria-pressed="${c === "all"}">${c === "all" ? esc(s(lang, "filterAll")) : c.toUpperCase()}</button>`).join("")}
    </div>
    <p id="pv-results-live" class="visually-hidden" role="status"></p>
    <div class="pv-desk-start" id="pv-desk-start">
      <h3>${esc(s(lang, "deskStartTitle"))}</h3>
      <p class="pv-hint">${esc(s(lang, "deskStartText"))}</p>
      <ol class="pv-path">${gateRows.filter((g) => g.row).slice(0, 4).map((g) => `<li><a href="/c/${esc(g.row!.public_id)}${langSuffix}">${esc(g.row!.ar ?? g.row!.public_id)}</a></li>`).join("")}</ol>
      <p class="pv-hint">${lang === "ar" ? "أو جرّب:" : lang === "fr" ? "Ou essayez :" : "Or try:"} ${["الفهرسة", "Cataloguing", "MARC 21", "Linked Data"].map((q) => `<button type="button" class="pv-chip" data-pv-example="${esc(q)}">${esc(q)}</button>`).join(" ")}</p>
    </div>
    <ul class="pv-results" id="pv-results" role="listbox" aria-label="${esc(s(lang, "documented"))}"></ul>
    <div class="pv-zero" id="pv-zero" hidden>
      ${warraqSvg("zero")}
      <div>
        <p>${esc(s(lang, "noResults"))}</p>
        <p class="pv-hint">${esc(s(lang, "noResultsHint"))}</p>
        <p id="pv-suggestions" class="pv-suggestions"></p>
        <p>${esc(s(lang, "warraqPathTitle"))}</p>
        <ol class="pv-path">
${featured ? `          <li><a href="${esc(featured.canonical_url)}${langSuffix}">الوصف الببليوجرافي · SAL-CON-000001</a></li>` : ""}
        </ol>
        <p class="pv-hint">${esc(s(lang, "museumPreparing"))}</p>
      </div>
    </div>
    <p class="pv-separation">${esc(s(lang, "documented"))} ≠ ${esc(s(lang, "altLabel"))} ≠ ${lang === "ar" ? "إجابة المساعد" : "assistant answer"}</p>
  </section>`;

  const featuredHtml = featured ? `<section class="pv-featured" aria-labelledby="pv-feat-title">
    <p class="pv-sec-label">${esc(s(lang, "featured"))}</p>
    <h2 id="pv-feat-title" class="pv-section-title">${esc(title(featured))}</h2>
    ${featured.en || featured.fr ? `<p class="pv-trilingual" lang="en" dir="ltr">${esc(featured.en ?? "")} · <span lang="fr">${esc(featured.fr ?? "")}</span></p>` : ""}
    ${featured.def_ar ? `<p class="pv-cat-lede">${esc(featured.def_ar)}</p>` : ""}
    <p><a class="pv-btn" href="${esc(featured.canonical_url)}${langSuffix}">${esc(s(lang, "openConcept"))} · ${esc(featured.public_id)}</a>
    ${Number(featured.rel_count ?? 0) > 0 ? `<span class="pv-meta">${esc(featured.rel_count)} ${esc(s(lang, "countsRelations"))}</span>` : ""}</p>
  </section>` : "";

  const gatesHtml = gateRows.filter((g) => g.row).length ? `<section aria-labelledby="pv-gates-title">
    <p class="pv-sec-label">${esc(s(lang, "gates"))}</p>
    <h2 id="pv-gates-title" class="pv-section-title">${esc(s(lang, "gates"))}</h2>
    <ul class="pv-hairlist">${gateRows.filter((g) => g.row).map((g) => `<li><a class="pv-row" href="/c/${esc(g.row!.public_id)}${langSuffix}">
        <span class="pv-row-num">${esc(g.def.key.slice(0, 2).toUpperCase())}</span>
        <span class="pv-row-main"><span class="pv-row-name">${esc(g.def.label[lang])}</span>
        <span class="pv-row-desc">${esc(g.row!.ar ?? g.row!.public_id)}</span></span>
        <span class="pv-meta">${esc(g.row!.public_id)} · ${esc(g.row!.rel_count)} ${esc(s(lang, "countsRelations"))}</span>
      </a></li>`).join("")}</ul>
  </section>` : "";

  const productsHtml = `<section aria-labelledby="pv-prod-title">
    <p class="pv-sec-label">${esc(s(lang, "hallsTitle"))}</p>
    <h2 id="pv-prod-title" class="pv-section-title">${esc(s(lang, "products"))}</h2>
    <nav class="pv-index" aria-label="${esc(s(lang, "products"))}">
      ${PRODUCTS.map((p, i) => `<a class="pv-index-row pv-hall-${esc(p.hall)}" data-hall="${esc(p.hall)}" href="${p.href}"><span class="pv-index-num">${String(i + 1).padStart(2, "0")}</span><span class="pv-index-main"><span class="pv-index-name pv-index-name-icon">${productIcon(p.icon)}<span>${esc(p[lang])}</span></span><span class="pv-index-desc">${esc(p.desc[lang])}</span><span class="pv-index-when"><span class="pv-when-k">${esc(s(lang, "whenUse"))}:</span> ${esc(p.when[lang])}</span></span><span class="pv-index-arrow" aria-hidden="true">←</span></a>`).join("")}
    </nav>
  </section>`;

  const mapHtml = mapNodes.length ? `<section aria-labelledby="pv-map-title">
    <h2 id="pv-map-title" class="pv-section-title">${esc(s(lang, "mapTitle"))}</h2>
    <p class="pv-hint">${esc(s(lang, "mapText"))}</p>
    <svg class="pv-map" viewBox="0 0 800 360" role="img" aria-label="${esc(s(lang, "mapTitle"))}">
      ${mapNodes.map((n, i) => {
        const angle = (i / Math.max(mapNodes.length, 1)) * Math.PI * 2 - Math.PI / 2;
        const x = 400 + Math.cos(angle) * 270;
        const y = 180 + Math.sin(angle) * 118;
        return `<line x1="400" y1="180" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--accent)" stroke-width="1.4" opacity=".55" class="pv-map-edge"/>
        <a href="/c/${esc(n.public_id)}${langSuffix}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" fill="var(--surface-3)" stroke="var(--accent)" stroke-width="2" class="pv-map-node"/>
        <text x="${x.toFixed(1)}" y="${(y - 12).toFixed(1)}" text-anchor="middle" fill="var(--text)" font-size="13">${esc(String(n[lang] ?? n.ar ?? n.public_id))}</text></a>`;
      }).join("")}
      <circle cx="400" cy="180" r="14" fill="var(--accent-fill)"/>
      <text x="400" y="168" text-anchor="middle" fill="var(--text)" font-size="14">${esc(featured ? title(featured) : "")}</text>
    </svg>
    <p class="pv-lingua-note">${esc(s(lang, "linguaNote"))}</p>
  </section>` : "";

  const latestHtml = latest.length ? `<section aria-labelledby="pv-latest-title">
    <p class="pv-sec-label">${esc(s(lang, "latest"))}</p>
    <h2 id="pv-latest-title" class="pv-section-title">${esc(s(lang, "latest"))}</h2>
    <ul class="pv-hairlist">${latest.map((c) => `<li><a class="pv-row" href="/c/${esc(c.public_id)}${langSuffix}"><span class="pv-row-main"><span class="pv-row-name">${esc(title(c))}</span><span class="pv-row-desc" lang="en" dir="ltr">${esc(c.en ?? "")}</span></span><span class="pv-meta">${esc(c.public_id)}</span></a></li>`).join("")}</ul>
  </section>` : "";

  const sourcesHtml = sources.length ? `<section aria-labelledby="pv-src-title">
    <p class="pv-sec-label">${esc(s(lang, "sourcesTitle"))}</p>
    <h2 id="pv-src-title" class="pv-section-title">${esc(s(lang, "sourcesTitle"))}</h2>
    <ul class="pv-source-list pv-hairlist">${sources.map((src) => `<li class="pv-source-card"><strong>${esc(src.title)}</strong> <span class="pv-meta">${src.year ? esc(src.year) + " · " : ""}${esc(src.source_type)}</span> ${src.url ? `<a href="${esc(src.url)}" rel="noopener" target="_blank">${esc(String(src.url).replace(/^https?:\/\//, "").slice(0, 56))}</a>` : ""}</li>`).join("")}</ul>
  </section>` : "";

  const body = `<div class="pv-wrap pv-home">
    ${bgLayer()}
    ${hero}
    ${THREAD_HTML}
    ${desk}
    ${featuredHtml}
    ${gatesHtml}
    ${productsHtml}
    ${mapHtml}
    ${latestHtml}
    ${sourcesHtml}
  </div>`;
  const response = html(shell(lang, theme, s(lang, "heroTitle"), body, "", MODE), 200, headers, MODE);
  return request.method === "HEAD" ? new Response(null, response) : response;
}

export async function searchApi(request: Request, env: Env, url: URL): Promise<Response> {
  const q = (url.searchParams.get("q") ?? "").trim();
  const langParam = url.searchParams.get("lang");
  if (q.length < 2) {
    return new Response(JSON.stringify({ items: [], query: q }), {
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=30" }
    });
  }
  const norm = normalizeArabic(q).replace(/[%_]/g, "");
  const like = `%${norm}%`;
  const items = await all<Row>(env, `
    SELECT DISTINCT c.public_id, c.canonical_url,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'ar' AND label_type = 'preferred' AND status = 'approved' AND published_at IS NOT NULL) AS ar,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'en' AND label_type = 'preferred' AND status = 'approved' AND published_at IS NOT NULL) AS en,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'fr' AND label_type = 'preferred' AND status = 'approved' AND published_at IS NOT NULL) AS fr,
      m.lang AS matched_lang, m.text AS matched_text, m.label_type AS matched_type
    FROM concepts c JOIN labels m ON m.concept_id = c.id
    WHERE c.lifecycle_state = 'published'
      AND m.status = 'approved' AND m.published_at IS NOT NULL
      AND m.text_normalized LIKE ?
      ${isLanguage(langParam) ? "AND m.lang = ?" : ""}
    ORDER BY (m.label_type = 'preferred') DESC, c.public_id LIMIT 12`,
    ...(isLanguage(langParam) ? [like, langParam] : [like]));
  let suggestions: Row[] = [];
  if (!items.length) {
    const core = norm.replace(/\s+/g, "").slice(0, 12);
    if (core.length >= 2) {
      suggestions = await all<Row>(env, `
        SELECT DISTINCT c.public_id, c.canonical_url,
          (SELECT text FROM labels WHERE concept_id = c.id AND lang='ar' AND label_type='preferred' AND status='approved' AND published_at IS NOT NULL) AS ar,
          (SELECT text FROM labels WHERE concept_id = c.id AND lang='en' AND label_type='preferred' AND status='approved' AND published_at IS NOT NULL) AS en,
          (SELECT text FROM labels WHERE concept_id = c.id AND lang='fr' AND label_type='preferred' AND status='approved' AND published_at IS NOT NULL) AS fr,
          m.text AS matched_text, m.lang AS matched_lang
        FROM concepts c JOIN labels m ON m.concept_id = c.id
        WHERE c.lifecycle_state='published' AND m.status='approved' AND m.published_at IS NOT NULL
          AND (m.text_normalized LIKE ? OR m.text_normalized LIKE ?)
        ORDER BY (m.label_type='preferred') DESC, c.public_id LIMIT 5`,
        `%${core.slice(0, 3)}%`, `%${core.slice(0, Math.max(2, core.length - 1))}%`);
    }
  }
  return new Response(JSON.stringify({ query: q, items, suggestions }), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=30" }
  });
}

export async function livingPathApi(env: Env, url: URL): Promise<Response> {
  const from = url.searchParams.get("from") ?? "";
  const langParam = url.searchParams.get("lang");
  const lang: Language = isLanguage(langParam) ? langParam : "ar";
  const langSuffix = lang === "ar" ? "" : "?lang=" + lang;
  if (!/^SAL-CON-[0-9]{6}$/.test(from)) return new Response(JSON.stringify({ nodes: [] }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=30" } });
  const start = await one<Row>(env, "SELECT id FROM concepts WHERE public_id = ? AND lifecycle_state='published'", from);
  if (!start) return new Response(JSON.stringify({ nodes: [] }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=30" } });
  const nodes = await buildDiscoveryPath(env, Number(start.id), { prod: true, lang, base: "/", langSuffix });
  return new Response(JSON.stringify({ nodes }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=30" } });
}

export async function livingDiscoverApi(env: Env, url: URL): Promise<Response> {
  const from = url.searchParams.get("from") ?? "";
  const langParam = url.searchParams.get("lang");
  const lang: Language = isLanguage(langParam) ? langParam : "ar";
  const langSuffix = lang === "ar" ? "" : "?lang=" + lang;
  let pick: Row | null = null;
  if (/^SAL-CON-[0-9]{6}$/.test(from)) {
    const start = await one<Row>(env, "SELECT id FROM concepts WHERE public_id = ? AND lifecycle_state='published'", from);
    if (start) {
      const ns = await neighboursOf(env, Number(start.id), true, 20);
      if (ns.length) {
        const c = ns[Math.floor(Math.random() * ns.length)]!;
        const row = await one<Row>(env, "SELECT public_id, canonical_url FROM concepts WHERE id = ? AND lifecycle_state='published'", c.other_id);
        if (row) { pick = { public_id: row.public_id, canonical_url: row.canonical_url, rel: c.rel, ar: c.other_ar, en: c.other_en }; }
      }
    }
  }
  if (!pick) {
    pick = await one<Row>(env, "SELECT public_id, canonical_url, (SELECT text FROM labels WHERE concept_id = concepts.id AND lang='ar' AND label_type='preferred' AND status='approved' AND published_at IS NOT NULL LIMIT 1) AS ar, (SELECT text FROM labels WHERE concept_id = concepts.id AND lang='en' AND label_type='preferred' AND status='approved' AND published_at IS NOT NULL LIMIT 1) AS en, 'random' AS rel FROM concepts WHERE lifecycle_state='published' ORDER BY RANDOM() LIMIT 1");
  }
  const href = pick ? `${String(pick.canonical_url ?? "/c/" + String(pick.public_id))}${langSuffix}` : "";
  const label = pick ? String((lang === "en" ? pick.en : pick.ar) ?? pick.ar ?? pick.public_id ?? "") : "";
  return new Response(JSON.stringify({ concept: pick ? { public_id: pick.public_id, href, label, rel: pick.rel } : null }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store" } });
}

export async function livingSourceConceptsApi(env: Env, url: URL): Promise<Response> {
  const ref = url.searchParams.get("ref") ?? "";
  const langParam = url.searchParams.get("lang");
  const lang: Language = isLanguage(langParam) ? langParam : "ar";
  const langSuffix = lang === "ar" ? "" : "?lang=" + lang;
  if (!/^SAL-SRC-[0-9]{6}$/.test(ref)) return new Response(JSON.stringify({ items: [], source: null }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=30" } });
  const source = await one<Row>(env, "SELECT public_id, title, source_type FROM sources WHERE public_id = ?", ref);
  if (!source) return new Response(JSON.stringify({ items: [], source: null }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=30" } });
  const items = await all<Row>(env, `
    SELECT DISTINCT c.public_id, c.canonical_url,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang='ar' AND label_type='preferred' AND status='approved' AND published_at IS NOT NULL) AS ar,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang='en' AND label_type='preferred' AND status='approved' AND published_at IS NOT NULL) AS en,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang='fr' AND label_type='preferred' AND status='approved' AND published_at IS NOT NULL) AS fr
    FROM statement_evidence se JOIN statements st ON st.id = se.statement_id JOIN sources s ON s.id = se.source_id JOIN concepts c ON c.id = st.concept_id
    WHERE s.public_id = ? AND c.lifecycle_state='published' AND st.status='approved' AND st.published_at IS NOT NULL ORDER BY c.public_id LIMIT 40`, ref);
  const kind = sourceKind(lang, source.source_type);
  return new Response(JSON.stringify({ source: { public_id: source.public_id, title: source.title, type: source.source_type, kind: kind.key, label: kind.label }, items: items.map((r) => ({ public_id: r.public_id, lifecycle_state: "published", ar: r.ar, en: r.en, fr: r.fr, href: `${String(r.canonical_url ?? "/c/" + String(r.public_id))}${langSuffix}` })) }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=30" } });
}

export async function conceptPage(request: Request, env: Env, url: URL, publicId: string): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();
  const lang: Language = siteLanguage(request, url);
  const theme = siteTheme(request);
  const headers: Record<string, string> = {};
  if (isLanguage(url.searchParams.get("lang"))) headers["set-cookie"] = languageCookieHeader(lang);
  const langSuffix = lang === "ar" ? "" : `?lang=${lang}`;

  const concept = CONCEPT_RE.test(publicId)
    ? await one<Row>(env, `SELECT id, public_id, canonical_url, page_title, concept_class, scope, updated_at FROM concepts WHERE public_id = ? AND lifecycle_state = 'published'`, publicId)
    : null;
  if (!concept) {
    const body = `<div class="pv-wrap"><section class="pv-card pv-notfound">${warraqSvg("path")}<h1>${esc(s(lang, "notFound"))}</h1><p>${esc(s(lang, "museumPreparing"))}</p><p><a class="pv-btn" href="/${lang === "ar" ? "" : "?lang=" + lang}">${esc(s(lang, "deskTitle"))}</a></p></section></div>`;
    const response = html(shell(lang, theme, s(lang, "notFound"), body, "", MODE), 404, headers, MODE);
    return request.method === "HEAD" ? new Response(null, response) : response;
  }

  const labels = await all<Row>(env, `SELECT lang, label_type, text FROM labels WHERE concept_id = ? AND status = 'approved' AND published_at IS NOT NULL ORDER BY lang, label_type, text`, concept.id);
  const statements = await all<Row>(env, `
    SELECT s.id, s.lang, s.statement_type, s.authorship_type, s.text, s.status, s.reviewed_at
    FROM statements s WHERE s.concept_id = ?
      AND s.status = 'approved' AND s.published_at IS NOT NULL
    ORDER BY CASE s.lang WHEN 'ar' THEN 0 WHEN 'en' THEN 1 ELSE 2 END, s.statement_type, s.id`, concept.id);
  const editorial = await one<Row>(env, `SELECT terminological_status, translation_review_status, classification_review_status, source_release FROM concept_editorial_metadata WHERE concept_id = ?`, concept.id);
  const identifiers = await all<Row>(env, `SELECT scheme, identifier, external_key FROM concept_identifiers WHERE concept_id = ?`, concept.id);
  const relations = await all<Row>(env, `
    SELECT r.relation_type,
      CASE WHEN r.from_concept_id = ? THEN 'outgoing' ELSE 'incoming' END AS direction,
      other.public_id AS other_id, other.canonical_url AS other_url,
      (SELECT text FROM labels WHERE concept_id = other.id AND lang = 'ar' AND label_type = 'preferred' AND status = 'approved' AND published_at IS NOT NULL) AS other_ar,
      (SELECT text FROM labels WHERE concept_id = other.id AND lang = 'en' AND label_type = 'preferred' AND status = 'approved' AND published_at IS NOT NULL) AS other_en
    FROM relations r
    JOIN concepts other ON other.id = CASE WHEN r.from_concept_id = ? THEN r.to_concept_id ELSE r.from_concept_id END
    WHERE (r.from_concept_id = ? OR r.to_concept_id = ?)
      AND r.status = 'approved' AND other.lifecycle_state = 'published'
    ORDER BY r.relation_type, other.public_id LIMIT 200`, concept.id, concept.id, concept.id, concept.id);
  const evidence = statements.length ? await all<Row>(env, `
    SELECT se.statement_id, se.locator, se.evidence_type, se.evidence_role,
      src.public_id AS src_id, src.title AS src_title, src.year AS src_year, src.source_type AS src_type
    FROM statement_evidence se JOIN sources src ON src.id = se.source_id
    WHERE se.statement_id IN (${statements.map(() => "?").join(",")})
    ORDER BY se.id`, ...statements.map((st) => st.id)) : [];
  const footnoteIndex = new Map<string, number>();
  const footnotes: Row[] = [];
  for (const ev of evidence) {
    if (!footnoteIndex.has(String(ev.src_id))) { footnoteIndex.set(String(ev.src_id), footnotes.length + 1); footnotes.push(ev); }
  }
  const marksFor = (statementId: unknown) => evidence
    .filter((e) => String(e.statement_id) === String(statementId))
    .map((e) => footnoteIndex.get(String(e.src_id)))
    .filter(Boolean) as number[];

  const titleText = latestLangLabel(labels, lang) || String(concept.page_title);
  const byLang = (rows: Row[], field: string) => ["ar", "en", "fr"].filter((l) => rows.some((r) => r.lang === l)).map((l) => rows.filter((r) => r.lang === l));
  const labelsByLang = byLang(labels, "lang").map((rows) => {
    const l = String(rows[0]?.lang ?? "ar");
    return `<section class="pv-lang-block" lang="${esc(l)}" dir="${l === "ar" ? "rtl" : "ltr"}">
      <h3>${esc(l.toUpperCase())}</h3>
      <ul>${rows.map((r) => `<li><span class="pv-label-type">${esc(String(r.label_type) === "preferred" ? s(lang, "preferredLabel") : s(lang, "altLabel"))}</span> ${esc(r.text)}</li>`).join("")}</ul>
    </section>`;
  }).join("");
  const stmtsByLang = byLang(statements, "lang").map((rows) => {
    const l = String(rows[0]?.lang ?? "ar");
    return `<section class="pv-lang-block" lang="${esc(l)}" dir="${l === "ar" ? "rtl" : "ltr"}">
      <h3>${esc(l.toUpperCase())}</h3>
      ${rows.map((r) => `<p class="pv-statement pv-quote">${esc(r.text)}
        <span class="pv-meta">${esc(r.statement_type)} · ${esc(r.authorship_type)}</span>
        ${marksFor(r.id).map((n) => `<sup><a href="#fn-${n}" id="fnref-${n}-${esc(r.id)}">[${n}]</a></sup>`).join(" ")}
      </p>`).join("")}
    </section>`;
  }).join("");
  const relHtml = relations.length ? `<div class="pv-cat-rel">
    ${relationSketch(lang, titleText, relations.slice(0, 5).map((r) => ({ href: `${String(r.other_url)}${langSuffix}`, label: String(r.other_ar ?? r.other_en ?? r.other_id), type: String(r.relation_type) })))}
    <ul class="pv-relations">
      ${relations.map((r) => `<li><span class="pv-rel-type pv-rel-${esc(r.relation_type)}">${esc(r.relation_type)}</span> <a href="${esc(r.other_url)}${langSuffix}">${esc(String(r.other_ar ?? r.other_en ?? r.other_id))}</a> <span class="pv-meta">${esc(r.other_id)}</span></li>`).join("")}
    </ul>
  </div>` : "";
  const auditHtml = `<p class="pv-zero-note">${esc(s(lang, "reviewPending"))}</p>`;
  const linguaHtml = relations.length ? `<p class="pv-lingua-note">${esc(s(lang, "linguaNote"))}</p>` : "";
  const usedByMap = new Map<string, number>();
  if (footnotes.length) {
    const ub = await all<Row>(env, `
      SELECT s.public_id AS sid, COUNT(DISTINCT st.concept_id) AS n
      FROM statement_evidence se JOIN statements st ON st.id = se.statement_id JOIN sources s ON s.id = se.source_id JOIN concepts c ON c.id = st.concept_id AND c.lifecycle_state='published'
      WHERE s.public_id IN (${footnotes.map(() => "?").join(",")}) AND st.status='approved' AND st.published_at IS NOT NULL
      GROUP BY s.public_id`, ...footnotes.map((f) => f.src_id));
    for (const u of ub) usedByMap.set(String(u.sid), Number(u.n ?? 0));
  }
  const pathNodes2 = await buildDiscoveryPath(env, Number(concept.id), { prod: true, lang, base: "/", langSuffix });
  const currentIdx2 = pathNodes2.findIndex((n) => n.publicId === String(concept.public_id));
  const footnotesHtml = footnotes.length ? `<div class="pv-cite-block"><p class="pv-sec-label">${esc(s(lang, "citeBlock"))}</p><ol class="pv-footnotes">
      ${footnotes.map((fn, i) => { const k = sourceKind(lang, (fn as Row).src_type ?? ""); const n = usedByMap.get(String(fn.src_id)) ?? 0; return `<li id="fn-${i + 1}"><strong>[${i + 1}]</strong> ${esc(fn.src_title)}${fn.src_year ? ` (${esc(fn.src_year)})` : ""} <span class="pv-ref-badge" data-kind="${esc(k.key)}">${esc(k.label)}</span>${n > 0 ? ` <a class="pv-used-by" href="/api/source-concepts?ref=${esc(fn.src_id)}&lang=${esc(lang)}" data-pv-ref="${esc(fn.src_id)}">${esc(s(lang, "usedBy"))} ${esc(n)} ${esc(s(lang, "conceptsWord"))}</a>` : ""} <span class="pv-meta">${esc(fn.locator)}</span></li>`; }).join("")}
    </ol><div class="pv-ref-list" id="pv-ref-list" hidden></div></div>` : "";

  const body = `<div class="pv-wrap pv-page-in">
    <p class="pv-back"><a href="/${lang === "ar" ? "" : "?lang=" + lang}">← ${esc(s(lang, "deskTitle"))}</a></p>
    <p class="pv-col-heads"><span>${esc(s(lang, "colTree"))}</span> · <span>${esc(s(lang, "colGlossary"))}</span> · <span>${esc(s(lang, "colAtlas"))}</span> <span class="pv-state is-published">${esc(s(lang, "statusPublished"))}</span></p>
    <h1 id="pv-concept-title">${esc(titleText)}</h1>
    <p class="pv-trilingual" lang="ar" dir="rtl">${esc(labels.find((l) => l.lang === "ar" && l.label_type === "preferred")?.text ?? "")} · <span lang="en" dir="ltr">${esc(labels.find((l) => l.lang === "en" && l.label_type === "preferred")?.text ?? "")}</span> · <span lang="fr">${esc(labels.find((l) => l.lang === "fr" && l.label_type === "preferred")?.text ?? "")}</span></p>
    ${statements.some((r) => String(r.authorship_type) === "ai_draft") ? `<p><span class="pv-ai-draft-badge">${esc(s(lang, "aiDraftBadge"))}</span></p>` : ""}
    <p class="pv-meta">${esc(concept.public_id)} · ${esc(concept.concept_class)} · ${esc(concept.scope)} · ${esc(s(lang, "countsPublished"))}</p>
    <div class="pv-cat-row"><span class="pv-cat-key">${esc(s(lang, "labels"))}</span><div class="pv-cat-val">${labelsByLang}</div></div>
    <div class="pv-cat-row"><span class="pv-cat-key">${esc(s(lang, "definitions"))}</span><div class="pv-cat-val pv-cat-lede-wrap">${stmtsByLang}</div></div>
    ${relHtml ? `<div class="pv-cat-row"><span class="pv-cat-key">${esc(s(lang, "relations"))} (${relations.length})</span><div class="pv-cat-val">${relHtml}</div></div>` : ""}
    ${linguaHtml ? `<div class="pv-cat-row"><span class="pv-cat-key">Lingua</span><div class="pv-cat-val">${linguaHtml}</div></div>` : ""}
    <div class="pv-cat-row"><span class="pv-cat-key">${esc(s(lang, "scopeRow"))}</span><div class="pv-cat-val"><p class="pv-cat-scope">${esc(concept.scope ?? "—")}</p>${auditHtml}</div></div>
    ${footnotesHtml ? `<div class="pv-cat-row"><span class="pv-cat-key">${esc(s(lang, "citeBlock"))}</span><div class="pv-cat-val">${footnotesHtml}</div></div>` : ""}
    <div class="pv-cat-row"><span class="pv-cat-key">${esc(s(lang, "discoveryPath"))}</span><div class="pv-cat-val">
      <p class="pv-concept-actions"><button type="button" class="pv-btn-ghost" data-pv-save data-pv-id="${esc(concept.public_id)}" data-pv-title="${esc(titleText)}" data-pv-url="${esc(concept.canonical_url ?? "/c/" + concept.public_id)}">${esc(s(lang, "saveMine"))}</button>
      <button type="button" class="pv-btn" data-pv-discover data-pv-from="${esc(concept.public_id)}">${esc(s(lang, "discoverNearby"))}</button></p>
      <p class="pv-hint">${esc(s(lang, "pathHint"))}</p>
      ${discoveryPathHtml(lang, pathNodes2, currentIdx2 >= 0 ? currentIdx2 : 0)}
    </div></div>
  </div>`;
  const jsonLd = JSON.stringify({"@context":"https://schema.org","@type":"DefinedTerm",name:titleText,identifier:concept.public_id,url:new URL(String(concept.canonical_url),url.origin).href,inLanguage:lang,description:String(statements.find((r)=>String(r.statement_type)==="definition")?.text ?? "")});
  const headExtra = '<script type="application/ld+json">'+jsonLd.replace(/</g,String.fromCharCode(92)+'u003c')+'</script>';
  const response = html(shell(lang, theme, `${titleText} — ${s(lang, "heroTitle")}`, body, "", MODE, headExtra), 200, headers, MODE);
  return request.method === "HEAD" ? new Response(null, response) : response;
}

export async function statsApi(request: Request, env: Env): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();
  const row = await one<Row>(env, "SELECT (SELECT COUNT(*) FROM concepts WHERE lifecycle_state = 'published') AS concepts_published, (SELECT COUNT(*) FROM concepts WHERE lifecycle_state = 'draft') AS concepts_draft, (SELECT COUNT(*) FROM labels WHERE status = 'approved' AND published_at IS NOT NULL) AS labels_published, (SELECT COUNT(*) FROM statements WHERE status = 'approved' AND published_at IS NOT NULL) AS statements_published, (SELECT COUNT(*) FROM statements WHERE status = 'approved' AND published_at IS NOT NULL AND authorship_type = 'ai_draft') AS statements_ai_draft_published, (SELECT COUNT(*) FROM relations WHERE status = 'approved') AS relations_approved, (SELECT COUNT(*) FROM relations WHERE status = 'draft') AS relations_draft");
  const body = JSON.stringify({
    concepts_published: Number(row?.concepts_published ?? 0),
    concepts_draft: Number(row?.concepts_draft ?? 0),
    labels_published: Number(row?.labels_published ?? 0),
    statements_published: Number(row?.statements_published ?? 0),
    statements_ai_draft_published: Number(row?.statements_ai_draft_published ?? 0),
    relations_approved: Number(row?.relations_approved ?? 0),
    relations_draft: Number(row?.relations_draft ?? 0)
  });
  const response = new Response(body, {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=60" }
  });
  return request.method === "HEAD" ? new Response(null, response) : response;
}
