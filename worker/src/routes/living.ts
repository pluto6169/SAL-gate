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
import { GATE_DEFS, PRODUCTS, STR, coastPlate, esc, html, methodNotAllowed, relationSketch, s, shell, bgLayer, warraqSvg, THREAD_HTML, trustIndicatorsHtml, type Row, productIcon, discoveryPathHtml, sourceKind, busyPage, latestConceptsHtml, groupRelationsHtml, authorshipLabel, languageName, conceptClassLabel, scopeLabel } from "./preview";
import { snap, conceptByPublicId, conceptByExternalKey, labelIn, definitionIn, anyDefinition, neighboursOfSnap, discoveryPathSnap } from "../lib/snapshot-read";
import { buildArabicSimplifiedCitation, buildCitations } from "../lib/citation";
import { conceptCitationPopoverHtml, deriveTrustState, trustBadgeHtml } from "../lib/components";
import { currentUser } from "../lib/accounts";
import { absolute, breadcrumbSchema, GUIDE_LINKS, jsonLdScript, pathForLang, SITE_URL } from "../lib/seo";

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

  const snapshot = await snap(env);
  if (!snapshot) { const r = busyPage(lang, theme); return request.method === "HEAD" ? new Response(null, r) : r; }
  const statsRow = {
    published: snapshot.stats.concepts_published,
    review: snapshot.stats.concepts_draft,
    relations: snapshot.stats.relations_approved,
    statements: snapshot.stats.statements_published,
    statements_ai_draft_published: snapshot.stats.statements_ai_draft_published ?? 0,
  };
  const featuredConcept = snapshot.featured_id ? conceptByPublicId(snapshot, snapshot.featured_id) : (snapshot.concepts[0] ?? null);
  const featured: Row | null = featuredConcept
    ? {
        id: featuredConcept.id,
        public_id: featuredConcept.public_id,
        canonical_url: featuredConcept.canonical_url,
        ar: labelIn(featuredConcept, "ar") || null,
        en: labelIn(featuredConcept, "en") || null,
        fr: labelIn(featuredConcept, "fr") || null,
        def_ar: definitionIn(featuredConcept, "ar") || anyDefinition(featuredConcept),
        rel_count: featuredConcept.relations.length,
      }
    : null;
  const latest: Row[] = (snapshot.latest_ids.length ? snapshot.latest_ids : snapshot.concepts.slice(0, 6).map((c) => c.public_id))
    .map((id) => conceptByPublicId(snapshot, id))
    .filter(Boolean)
    .map((c) => ({
      public_id: c!.public_id,
      canonical_url: c!.canonical_url,
      updated_at: c!.updated_at ?? null,
      publication_date: c!.publication_date ?? null,
      trustState: deriveTrustState((c!.statements ?? []).map((st) => ({
        authorship_type: st.authorship,
        reviewed_at: st.reviewed_at,
        reviewer_agent_type: st.reviewer_agent_type
      }))),
      sourceCount: new Set((c!.evidence ?? []).flatMap((ev) => (ev.sources ?? []).map((ref) => ref.source_id))).size,
      ar: labelIn(c!, "ar") || null,
      en: labelIn(c!, "en") || null,
      fr: labelIn(c!, "fr") || null,
      concept_class: c!.concept_class ?? null,
    }));
  let mapNodes: Row[] = [];
  if (featuredConcept) {
    mapNodes = snapshot.relations
      .filter((r) => r.to_id === featuredConcept.public_id && r.type === "broader")
      .slice(0, 12)
      .map((r) => conceptByPublicId(snapshot, r.from_id))
      .filter(Boolean)
      .map((c) => ({ public_id: c!.public_id, ar: labelIn(c!, "ar") || null, en: labelIn(c!, "en") || null }));
  }
  const gateRows: Array<{ def: (typeof GATE_DEFS)[number]; row: Row | null }> = GATE_DEFS.map((def) => {
    const gate = snapshot.gates.find((g) => g.ext === def.ext);
    const concept = gate?.public_id ? conceptByPublicId(snapshot, gate.public_id) : conceptByExternalKey(snapshot, def.ext);
    if (!concept) return { def, row: null };
    return {
      def,
      row: {
        public_id: concept.public_id,
        rel_count: gate?.rel_count ?? concept.relations.length,
        ar: labelIn(concept, "ar") || concept.public_id,
      } as Row,
    };
  });
  const sources: Row[] = snapshot.home_sources.map((src) => ({
    title: src.title,
    year: src.year,
    source_type: src.source_type,
    url: src.url,
  }));
  const langSuffix = lang === "ar" ? "" : `?lang=${lang}`;
  const title = (row: Row | null) => (row ? String(row[lang] ?? row.ar ?? row.public_id ?? "") : "");

  const statsStrip = `<dl class="pv-band" aria-label="${esc(s(lang, "countsConcepts"))}">
    <div><dd data-count data-stat="concepts_published">${esc(statsRow?.published ?? 0)}</dd><dt>${esc(s(lang, "statPub"))}</dt></div>
    ${Number(statsRow?.review ?? 0) > 0 ? `<div><dd data-stat="concepts_draft">${esc(statsRow?.review ?? 0)}</dd><dt>${esc(s(lang, "statReview"))}</dt></div>` : ""}
    <div><dd data-count data-stat="relations_approved">${esc(statsRow?.relations ?? 0)}</dd><dt>${esc(s(lang, "statRel"))}</dt></div>
    <div><dd data-count data-stat="statements_published">${esc(statsRow?.statements ?? 0)}</dd><dt>${esc(s(lang, "statStmt"))}</dt>${Number(statsRow?.statements_ai_draft_published ?? 0) > 0 ? `<dt class="pv-band-note">${esc(s(lang, "statStmtAiNote").replace("{n}", String(statsRow.statements_ai_draft_published)))}</dt>` : ""}</div>
    <div><dd data-count data-stat="sources_published">${esc(snapshot.stats.sources ?? 0)}</dd><dt>${esc(s(lang, "statSources"))}</dt></div>
  </dl>`;

  const startExamples = ["الفهرسة", "Cataloguing", "MARC 21", "Linked Data"];
  const startGates = gateRows.filter((g) => g.row).slice(0, 4).map((g) => `<a class="pv-chip" data-pv-start href="/c/${esc(g.row!.public_id)}${langSuffix}">${esc(g.row!.ar ?? g.row!.public_id)}</a>`);
  const startExampleChips = startExamples.slice(0, Math.max(0, 4 - startGates.length)).map((q) => `<button type="button" class="pv-chip" data-pv-example="${esc(q)}">${esc(q)}</button>`);
  const startItems = [...startGates, ...startExampleChips].slice(0, 4);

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
      <div class="pv-warraq-fig">${warraqSvg(lang)}</div>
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
    <div class="pv-filters pv-type-filters" role="group" aria-label="${esc(s(lang, "deskTitle"))} — ${lang === "ar" ? "نوع النتيجة" : lang === "fr" ? "Type de résultat" : "Result type"}">
      ${([["all", lang === "ar" ? "الكل" : lang === "fr" ? "Tout" : "All"], ["concept", lang === "ar" ? "مفهوم" : "Concept"], ["source", lang === "ar" ? "مصدر" : "Source"], ["tag", lang === "ar" ? "وسم" : lang === "fr" ? "Mot-clé" : "Tag"]] as const).map(([c, label]) => `<button type="button" class="pv-chip" data-pv-type="${c}" aria-pressed="${c === "all"}">${esc(label)}</button>`).join("")}
    </div>
    <div class="pv-desk-recent" id="pv-recent-queries" aria-live="polite"></div>
    <p id="pv-results-live" class="visually-hidden" role="status"></p>
    <div class="pv-desk-start" id="pv-desk-start" role="group" aria-label="${esc(s(lang, "deskStartTitle"))}">
      ${startItems.join("\n      ")}
    </div>
    <ul class="pv-results" id="pv-results" role="listbox" aria-label="${esc(s(lang, "documented"))}"></ul>
    <div class="pv-zero" id="pv-zero" hidden></div>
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

  const guidesHtml = `<section aria-labelledby="pv-guides-title">
    <p class="pv-sec-label">${esc(lang === "ar" ? "دليل الباحث" : lang === "fr" ? "Guides du chercheur" : "Researcher guides")}</p>
    <h2 id="pv-guides-title" class="pv-section-title">${esc(lang === "ar" ? "أدوات البحث العلمي بالعربية" : lang === "fr" ? "Outils de recherche en arabe" : "Arabic research tools")}</h2>
    <nav class="pv-guide-links" aria-label="${esc(lang === "ar" ? "أدلة الباحث" : lang === "fr" ? "Guides du chercheur" : "Researcher guides")}">
      ${GUIDE_LINKS.map((g) => `<a href="${esc(pathForLang(g.path, lang))}">${esc(g.label[lang] ?? g.label.ar)}</a>`).join("\n      ")}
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
    ${latestConceptsHtml(lang, latest.map((c) => ({ public_id: c.public_id, title: title(c), en: c.en, concept_class: c.concept_class, canonical_url: c.canonical_url, updatedAt: c.updated_at as string | null, publishedAt: c.publication_date as string | null, trustState: c.trustState as "verified" | "needs_evidence" | "unverified" | "excluded", sourceCount: c.sourceCount as number })), (id) => `/c/${id}`, langSuffix, url.origin)}
  </section>` : "";

  const sourcesHtml = sources.length ? `<section aria-labelledby="pv-src-title">
    <p class="pv-sec-label">${esc(s(lang, "sourcesTitle"))}</p>
    <h2 id="pv-src-title" class="pv-section-title">${esc(s(lang, "sourcesTitle"))}</h2>
    <ul class="pv-source-list pv-hairlist">${sources.map((src) => { const kind = sourceKind(lang, src.source_type); return `<li class="pv-source-card"><strong>${esc(src.title)}</strong> <span class="pv-meta">${src.year ? esc(src.year) + " · " : ""}${esc(kind.label)}</span> ${src.url ? `<a class="pv-source-open" href="${esc(src.url)}" rel="noopener" target="_blank">${esc(s(lang, "openSource"))}</a>` : ""}</li>`; }).join("")}</ul>
  </section>` : "";

  const body = `<div class="pv-wrap pv-home">
    ${bgLayer()}
    ${hero}
    ${THREAD_HTML}
    ${desk}
    ${featuredHtml}
    ${gatesHtml}
    ${productsHtml}
    ${guidesHtml}
    ${mapHtml}
    ${latestHtml}
    ${sourcesHtml}
  </div>`;
  const found = await currentUser(request, env);
  const response = html(shell(lang, theme, s(lang, "heroTitle"), body, "", MODE, "", "/", found ? found.user : null), 200, headers, MODE);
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
  const snapshot = await snap(env);
  if (!snapshot) {
    return new Response(JSON.stringify({ items: [], query: q, suggestions: [] }), {
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=30" }
    });
  }
  const norm = normalizeArabic(q).replace(/[%_]/g, "");
  const needle = norm;
  const rowFor = (c: (typeof snapshot.concepts)[number], matched: { lang: string; text: string; type: string }) => ({
    public_id: c.public_id,
    canonical_url: c.canonical_url,
    ar: labelIn(c, "ar") || null,
    en: labelIn(c, "en") || null,
    fr: labelIn(c, "fr") || null,
    matched_lang: matched.lang,
    matched_text: matched.text,
    matched_type: matched.type,
  });
  const langOk = (l: string) => !isLanguage(langParam) || l === langParam;
  const hits: Array<{ c: (typeof snapshot.concepts)[number]; matched: { lang: string; text: string; type: string }; score: number }> = [];
  for (const c of snapshot.concepts) {
    for (const l of c.labels) {
      if (!langOk(l.lang)) continue;
      const textNorm = l.text_normalized ?? normalizeArabic(l.text);
      if (needle && textNorm.includes(needle)) {
        hits.push({ c, matched: { lang: l.lang, text: l.text, type: l.type }, score: l.type === "preferred" ? 0 : 1 });
      }
    }
  }
  hits.sort((a, b) => a.score - b.score || a.c.public_id.localeCompare(b.c.public_id));
  const items = hits.slice(0, 12).map((h) => rowFor(h.c, h.matched));
  let suggestions: Row[] = [];
  if (!items.length) {
    const core = norm.replace(/\s+/g, "").slice(0, 12);
    if (core.length >= 2) {
      const seen = new Set<string>();
      for (const c of snapshot.concepts) {
        if (seen.has(c.public_id)) continue;
        const m = c.labels.find((l) => {
          const textNorm = l.text_normalized ?? normalizeArabic(l.text);
          return textNorm.includes(core.slice(0, 3)) || textNorm.includes(core.slice(0, Math.max(2, core.length - 1)));
        });
        if (m) {
          seen.add(c.public_id);
          suggestions.push(rowFor(c, { lang: m.lang, text: m.text, type: m.type }) as Row);
          if (suggestions.length >= 5) break;
        }
      }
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
  const snapshot = await snap(env);
  const start = snapshot ? conceptByPublicId(snapshot, from) : null;
  if (!snapshot || !start) return new Response(JSON.stringify({ nodes: [] }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=30" } });
  const nodes = discoveryPathSnap(snapshot, start, { lang, base: "/", langSuffix });
  return new Response(JSON.stringify({ nodes }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=30" } });
}

export async function livingDiscoverApi(env: Env, url: URL): Promise<Response> {
  const from = url.searchParams.get("from") ?? "";
  const langParam = url.searchParams.get("lang");
  const lang: Language = isLanguage(langParam) ? langParam : "ar";
  const langSuffix = lang === "ar" ? "" : "?lang=" + lang;
  const snapshot = await snap(env);
  let pick: Row | null = null;
  if (snapshot && /^SAL-CON-[0-9]{6}$/.test(from)) {
    const start = conceptByPublicId(snapshot, from);
    if (start) {
      const ns = neighboursOfSnap(snapshot, start, 20);
      if (ns.length) {
        const c = ns[Math.floor(Math.random() * ns.length)]!;
        pick = { public_id: c.other_pub, canonical_url: c.other_url, rel: c.rel, ar: c.other_ar, en: c.other_en };
      }
    }
  }
  if (!pick && snapshot && snapshot.concepts.length) {
    const c = snapshot.concepts[Math.floor(Math.random() * snapshot.concepts.length)]!;
    pick = { public_id: c.public_id, canonical_url: c.canonical_url, rel: "random", ar: labelIn(c, "ar") || null, en: labelIn(c, "en") || null };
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
  const snapshot = await snap(env);
  const source = snapshot?.sources.find((s) => s.public_id === ref) ?? null;
  if (!snapshot || !source) return new Response(JSON.stringify({ items: [], source: null }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=30" } });
  const items = snapshot.concepts
    .filter((c) => c.evidence.some((ev) => ev.sources.some((s) => s.source_id === ref)))
    .sort((a, b) => a.public_id.localeCompare(b.public_id))
    .slice(0, 40)
    .map((r) => ({ public_id: r.public_id, lifecycle_state: "published", ar: labelIn(r, "ar") || null, en: labelIn(r, "en") || null, fr: labelIn(r, "fr") || null, href: `${String(r.canonical_url ?? "/c/" + String(r.public_id))}${langSuffix}` }));
  const kind = sourceKind(lang, source.source_type);
  return new Response(JSON.stringify({ source: { public_id: source.public_id, title: source.title, type: source.source_type, kind: kind.key, label: kind.label }, items }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=30" } });
}

export async function conceptPage(request: Request, env: Env, url: URL, publicId: string, pathLang?: Language): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();
  const lang: Language = pathLang ?? siteLanguage(request, url);
  const theme = siteTheme(request);
  const headers: Record<string, string> = {};
  if (isLanguage(url.searchParams.get("lang")) || pathLang) headers["set-cookie"] = languageCookieHeader(lang);
  const langSuffix = lang === "ar" ? "" : `?lang=${lang}`;

  const snapshot = await snap(env);
  if (!snapshot) { const r = busyPage(lang, theme); return request.method === "HEAD" ? new Response(null, r) : r; }
  const snapConcept = CONCEPT_RE.test(publicId) ? conceptByPublicId(snapshot, publicId) : null;
  if (!snapConcept) {
    const body = `<div class="pv-wrap"><section class="pv-card pv-notfound">${warraqSvg(lang, "path")}<h1>${esc(s(lang, "notFound"))}</h1><p>${esc(s(lang, "museumPreparing"))}</p><p><a class="pv-btn" href="/${lang === "ar" ? "" : "?lang=" + lang}">${esc(s(lang, "deskTitle"))}</a></p></section></div>`;
    const response = html(shell(lang, theme, s(lang, "notFound"), body, "", MODE), 404, headers, MODE);
    return request.method === "HEAD" ? new Response(null, response) : response;
  }
  const concept = {
    id: snapConcept.id,
    public_id: snapConcept.public_id,
    canonical_url: snapConcept.canonical_url,
    publication_date: snapConcept.publication_date ?? "",
    page_title: snapConcept.page_title,
    concept_class: snapConcept.concept_class ?? "",
    scope: snapConcept.scope ?? "",
    updated_at: snapConcept.updated_at ?? "",
  };
  const labels: Row[] = snapConcept.labels.map((l) => ({ lang: l.lang, label_type: l.type, text: l.text }));
  const langOrder: Record<string, number> = { ar: 0, en: 1, fr: 2 };
  const statements: Row[] = [...snapConcept.statements]
    .sort((a, b) => (langOrder[a.lang] ?? 3) - (langOrder[b.lang] ?? 3) || a.type.localeCompare(b.type) || a.id - b.id)
    .map((st) => ({ id: st.id, lang: st.lang, statement_type: st.type, authorship_type: st.authorship, text: st.text, status: "approved", reviewed_at: st.reviewed_at ?? null, reviewer_agent_type: st.reviewer_agent_type ?? null }));
  const editorial = snapConcept.editorial ?? null;
  void editorial;
  const identifiers: Row[] = (snapConcept.identifiers ?? []).map((i) => ({ scheme: i.scheme, identifier: i.identifier, external_key: i.external_key }));
  void identifiers;
  const relations: Row[] = (snapConcept.relations ?? []).slice(0, 200).map((r) => {
    const other = conceptByPublicId(snapshot, r.other_id);
    return {
      relation_type: r.type,
      direction: r.direction,
      other_id: r.other_id,
      other_url: r.other_url,
      other_ar: other ? labelIn(other, "ar") || null : null,
      other_en: other ? labelIn(other, "en") || null : null,
    };
  }).sort((a, b) => String(a.relation_type).localeCompare(String(b.relation_type)) || String(a.other_id).localeCompare(String(b.other_id)));
  const evidence: Row[] = [];
  for (const ev of snapConcept.evidence ?? []) {
    for (const src of ev.sources) {
      evidence.push({
        statement_id: ev.statement_id,
        locator: src.locator ?? ev.locator ?? null,
        evidence_type: ev.evidence_type,
        evidence_role: ev.evidence_role,
        src_id: src.source_id,
        src_title: src.title,
        src_year: src.year,
        src_type: src.source_type,
      });
    }
  }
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
  const preferredText = (l: string) => String(labels.find((r) => r.lang === l && r.label_type === "preferred")?.text ?? "");
  const citeAlt = lang === "en" ? preferredText("ar") : preferredText("en");
  const citePermalink = new URL(String(concept.canonical_url || "/c/" + concept.public_id), url.origin).href;
  const citeInput = {
    lang,
    title: titleText,
    altTitle: citeAlt,
    id: String(concept.public_id),
    url: citePermalink,
    publishedAt: concept.publication_date || null,
    updatedAt: concept.updated_at || null,
    accessed: new Date().toISOString().slice(0, 10),
  };
  const citeStyles = [
    ...buildCitations(citeInput),
    { id: "arabic" as const, label: lang === "ar" ? "نص عربي مبسّط" : lang === "fr" ? "Texte arabe simplifié" : "Arabic simplified", text: buildArabicSimplifiedCitation(citeInput) },
  ];
  const trustState = deriveTrustState(statements);
  const langStatus = ["ar", "en", "fr"].map((l) => {
    const hasLabel = labels.some((r) => r.lang === l && r.label_type === "preferred");
    const hasDef = statements.some((r) => r.lang === l && r.statement_type === "definition");
    return { lang: l, complete: hasLabel && hasDef };
  });
  const completeLangCount = langStatus.filter((s) => s.complete).length;
  const citeHtml = `<div class="pv-cite-widget" data-pv-cite>
    <p class="pv-cite-hint">${esc(s(lang, "citeHint"))}</p>
    <div class="pv-cite-tabs" role="tablist" aria-label="${esc(s(lang, "citeThis"))}">
      ${citeStyles.map((st, i) => `<button type="button" class="pv-cite-tab" role="tab" id="pv-cite-tab-${st.id}" aria-controls="pv-cite-panel-${st.id}" aria-selected="${i === 0 ? "true" : "false"}" tabindex="${i === 0 ? "0" : "-1"}" data-pv-cite-tab="${st.id}">${esc(st.label)}</button>`).join("")}
    </div>
    <div class="pv-cite-panels">
      ${citeStyles.map((st, i) => `<div class="pv-cite-panel${i === 0 ? " is-active" : ""}" id="pv-cite-panel-${st.id}" role="tabpanel" aria-labelledby="pv-cite-tab-${st.id}" data-pv-cite-panel="${st.id}">
        <p class="pv-cite-style">${esc(st.label)}</p>
        <p class="pv-cite-text"${st.id === "bibtex" ? ' dir="ltr"' : ""}>${esc(st.text)}</p>
        <p class="pv-cite-actions"><button type="button" class="pv-btn-ghost pv-cite-copy" data-pv-copy data-pv-copied="${esc(s(lang, "citationCopied"))}" data-pv-failed="${esc(s(lang, "citeCopyFailed"))}">${esc(s(lang, "citeCopy"))}</button> <span class="pv-cite-done" role="status" hidden>${esc(s(lang, "citationCopied"))}</span></p>
      </div>`).join("")}
    </div>
  </div>`;
  const byLang = (rows: Row[], field: string) => ["ar", "en", "fr"].filter((l) => rows.some((r) => r.lang === l)).map((l) => rows.filter((r) => r.lang === l));
  const labelsByLang = byLang(labels, "lang").map((rows) => {
    const l = String(rows[0]?.lang ?? "ar");
    return `<section class="pv-lang-block" lang="${esc(l)}" dir="${l === "ar" ? "rtl" : "ltr"}">
      <h3>${esc(languageName(l, lang))}</h3>
      <ul>${rows.map((r) => `<li><span class="pv-label-type">${esc(String(r.label_type) === "preferred" ? s(lang, "preferredLabel") : s(lang, "altLabel"))}</span> ${esc(r.text)}</li>`).join("")}</ul>
    </section>`;
  }).join("");
  const originChip = (authorship: unknown) => `<span class="pv-origin-chip${String(authorship) === "ai_draft" ? " is-ai" : ""}">${esc(authorshipLabel(lang, authorship))}</span>`;
  const definitionRows = statements.filter((r) => String(r.statement_type) === "definition");
  const noteRows = statements.filter((r) => String(r.statement_type) !== "definition");
  const defByLang = byLang(definitionRows, "lang").map((rows) => {
    const l = String(rows[0]?.lang ?? "ar");
    return `<section class="pv-def-block" lang="${esc(l)}" dir="${l === "ar" ? "rtl" : "ltr"}">
      <p class="pv-def-lang">${esc(languageName(l, lang))}</p>
      ${rows.map((r) => `<p class="pv-definition">${esc(r.text)} ${originChip(r.authorship_type)}${marksFor(r.id).map((n) => `<sup><a href="#fn-${n}" id="fnref-${n}-${esc(r.id)}">[${n}]</a></sup>`).join(" ")}</p>`).join("")}
    </section>`;
  }).join("");
  const definitionHtml = definitionRows.length ? `<section class="pv-def" id="pv-sec-definition" aria-labelledby="pv-def-title">
    <p class="pv-sec-label" id="pv-def-title">${esc(s(lang, "definitionWord"))}</p>
    ${defByLang}
  </section>` : "";
  const notesHtml = noteRows.length ? `<div class="pv-cat-row pv-notes-row"><span class="pv-cat-key">${esc(s(lang, "scopeNote"))}</span><div class="pv-cat-val">${byLang(noteRows, "lang").map((rows) => {
    const l = String(rows[0]?.lang ?? "ar");
    return `<section class="pv-def-block" lang="${esc(l)}" dir="${l === "ar" ? "rtl" : "ltr"}"><p class="pv-def-lang">${esc(languageName(l, lang))}</p>${rows.map((r) => `<p class="pv-note">${esc(r.text)} ${originChip(r.authorship_type)}${marksFor(r.id).map((n) => `<sup><a href="#fn-${n}" id="fnref-${n}-${esc(r.id)}">[${n}]</a></sup>`).join(" ")}</p>`).join("")}</section>`;
  }).join("")}</div></div>` : "";
  // Any SAL-CON-… code shown as plain text becomes a link to that concept.
  // Codes inside an existing <a>…</a>, inside href="…", or inside the JSON-LD
  // script stay untouched. Definitions/citations are content: not linked here.
  const linkifyCon = (htmlIn: string): string => {
    // Split into tags and text: only text nodes are linked, so codes inside
    // attributes (href, data-pv-id, data-pv-url…) stay untouched.
    const parts = htmlIn.split(/(<[^>]+>)/g);
    return parts.map((part) => {
      if (part.startsWith("<")) return part;
      return part.replace(/SAL-CON-[0-9]{6}/g, (code) => `<a class="pv-code-link" href="/c/${code}${langSuffix}">${code}</a>`);
    }).join("");
  };
  const codeLink = (code: unknown) => {
    const c = String(code ?? "");
    return /^SAL-CON-[0-9]{6}$/.test(c) ? `<a class="pv-code-link" href="/c/${c}${langSuffix}">${esc(c)}</a>` : esc(c);
  };
  const sourcePage = (srcId: unknown) => /^SAL-SRC-[0-9]{6}$/.test(String(srcId ?? ""));
  const relHtml = relations.length ? `<div class="pv-cat-rel">
    ${relationSketch(lang, titleText, relations.slice(0, 5).map((r) => ({ href: `${String(r.other_url)}${langSuffix}`, label: String(lang === "en" ? (r.other_en ?? r.other_ar ?? r.other_id) : lang === "fr" ? (r.other_ar ?? r.other_en ?? r.other_id) : (r.other_ar ?? r.other_en ?? r.other_id)), type: String(r.relation_type) })))}
    <div class="pv-rel-groups">${groupRelationsHtml(lang, relations, (r) => String(r.relation_type), (r) => `<li><a href="${esc(r.other_url)}${langSuffix}">${esc(String(lang === "en" ? (r.other_en ?? r.other_ar ?? r.other_id) : (r.other_ar ?? r.other_en ?? r.other_id)))}</a> <span class="pv-meta">${codeLink(r.other_id)}</span></li>`)}</div>
  </div>` : "";
  const auditHtml = `<p class="pv-zero-note">${esc(s(lang, "reviewPending"))}</p>`;
  const conceptTags = snapConcept.tags ?? [];
  const tagsHtml = conceptTags.length ? `<ul class="tag-chip-links">${conceptTags.map((tg) => `<li><a href="/tags/${encodeURIComponent(tg.text_normalized ?? "")}${langSuffix}" lang="${esc(tg.lang ?? "en")}">${esc(tg.text ?? tg.label ?? "")}</a></li>`).join("")}</ul>` : "";
  const tagsRowHtml = tagsHtml ? `<div class="pv-cat-row"><span class="pv-cat-key">${esc(s(lang, "tagsTitle"))}</span><div class="pv-cat-val">${tagsHtml}</div></div>` : "";
  const researchHref = `/research?concept=${encodeURIComponent(concept.public_id)}${lang === "ar" ? "" : `&lang=${lang}`}`;
  const researchRowHtml = `<div class="pv-cat-row pv-research-row" id="pv-sec-research"><span class="pv-cat-key">${esc(s(lang, "researchConceptLink"))}</span><div class="pv-cat-val"><p class="pv-research-cta"><a class="pv-btn" href="${researchHref}">${esc(s(lang, "researchConceptLink"))} ←</a> <span class="pv-hint">${esc(s(lang, "researchDesc"))}</span></p></div></div>`;
  const linguaHtml = relations.length ? `<p class="pv-lingua-note">${esc(s(lang, "linguaNote"))}</p>` : "";
  const usedByMap = new Map<string, number>();
  for (const fn of footnotes) {
    const n = snapshot.used_by[String(fn.src_id)] ?? 0;
    if (n > 0) usedByMap.set(String(fn.src_id), n);
  }
  const pathNodes2 = discoveryPathSnap(snapshot, snapConcept, { lang, base: "/", langSuffix });
  const currentIdx2 = pathNodes2.findIndex((n) => n.publicId === String(concept.public_id));
  const footnotesHtml = footnotes.length ? `<div class="pv-cite-block"><p class="pv-sec-label">${esc(s(lang, "sourcesRefs"))}</p><ol class="pv-footnotes">
      ${footnotes.map((fn, i) => { const k = sourceKind(lang, (fn as Row).src_type ?? ""); const n = usedByMap.get(String(fn.src_id)) ?? 0; const hasPage = sourcePage(fn.src_id); const titleHtml = hasPage ? `<a class="pv-source-link" href="/sources/${esc(fn.src_id)}${langSuffix}">${esc(fn.src_title)}</a>` : `<span>${esc(fn.src_title)}</span>`; const loc = String(fn.locator ?? "").trim(); return `<li id="fn-${i + 1}"><strong>[${i + 1}]</strong> ${titleHtml}${fn.src_year ? ` (${esc(fn.src_year)})` : ""} <span class="pv-ref-badge" data-kind="${esc(k.key)}">${esc(k.label)}</span>${n > 0 ? ` <a class="pv-used-by" href="/api/source-concepts?ref=${esc(fn.src_id)}&lang=${esc(lang)}" data-pv-ref="${esc(fn.src_id)}">${esc(s(lang, "usedBy"))} ${esc(n)} ${esc(s(lang, "conceptsWord"))}</a>` : ""}${hasPage ? ` <a class="pv-source-open" href="/sources/${esc(fn.src_id)}${langSuffix}">${esc(s(lang, "openSource"))} ${esc(fn.src_id)}</a>` : ""}${loc ? `<span class="pv-locator">${esc(s(lang, "locatorWord"))}: ${esc(loc)}</span>` : ""}</li>`; }).join("")}
    </ol><div class="pv-ref-list" id="pv-ref-list" hidden></div></div>` : "";

  const actionsHtml = `<p class="pv-concept-actions pv-action-bar">
      <button type="button" class="pv-btn-ghost" data-pv-save data-pv-id="${esc(concept.public_id)}" data-pv-title="${esc(titleText)}" data-pv-url="${esc(concept.canonical_url ?? "/c/" + concept.public_id)}">${esc(s(lang, "saveMine"))}</button>
      <button type="button" class="pv-btn-ghost" data-pv-copy-link data-pv-url="${esc(new URL(String(concept.canonical_url ?? "/c/" + concept.public_id), url.origin).href)}">${esc(s(lang, "copyLink"))}</button> <span class="pv-copy-done" data-pv-copy-done="${esc(s(lang, "citeCopied"))}" role="status" hidden>${esc(s(lang, "copiedShort"))}</span>
      <a class="pv-btn-ghost pv-action-link" href="#pv-sec-cite">${esc(s(lang, "citeThisShort"))}</a>
      <a class="pv-btn-ghost pv-action-link" href="/atlas?focus=${esc(concept.public_id)}${langSuffix}">${esc(s(lang, "openAtlas"))}</a>
      <a class="pv-btn-ghost pv-action-link" href="/tree?focus=${esc(concept.public_id)}${langSuffix}">${esc(s(lang, "openInTree"))}</a>
      ${conceptCitationPopoverHtml({ ...citeInput, lang })}
    </p>`;
  const tocItems: Array<{ id: string; label: string }> = [];
  if (definitionHtml) tocItems.push({ id: "pv-sec-definition", label: s(lang, "definitionWord") });
  tocItems.push({ id: "pv-sec-labels", label: s(lang, "labelsSection") });
  if (relHtml) tocItems.push({ id: "pv-sec-relations", label: s(lang, "relations") });
  tocItems.push({ id: "pv-sec-cite", label: s(lang, "citeThis") });
  if (footnotesHtml) tocItems.push({ id: "pv-sec-sources", label: s(lang, "sourcesRefs") });
  const tocHtml = tocItems.length ? `<nav class="pv-toc" aria-label="${esc(s(lang, "tocLabel"))}" data-pv-toc>
      <p class="pv-toc-title">${esc(s(lang, "tocLabel"))}</p>
      <ul>${tocItems.map((item) => `<li><a href="#${item.id}" data-pv-toc-link="${item.id}">${esc(item.label)}</a></li>`).join("")}</ul>
    </nav>` : "";
  const found = await currentUser(request, env);
  const wsLangQuery = lang === "ar" ? "" : "?lang=" + lang;
  const conceptPath = "/c/" + encodeURIComponent(concept.public_id) + wsLangQuery;
  const loginHref = "/login?next=" + encodeURIComponent(conceptPath);
  let workspaceHtml = "";
  if (found) {
    workspaceHtml = `<section class="section workspace-actions" aria-label="${esc(s(lang, "workspaceArea"))}" data-workspace-concept="${esc(concept.public_id)}">
      <h2>${esc(s(lang, "workspaceHeading"))}</h2>
      <form class="inline-action" method="post" action="/api/workspace/favorites" data-workspace-form data-favorite-form>
        <input type="hidden" name="concept_public_id" value="${esc(concept.public_id)}">
        <button class="button-quiet" type="submit" data-save-button data-saved-label="${esc(s(lang, "savedFavorite"))}">${esc(s(lang, "saveFavorite"))}</button>
      </form>
      <form class="account-form" method="post" action="/api/workspace/notes" data-workspace-form>
        <input type="hidden" name="concept_public_id" value="${esc(concept.public_id)}">
        <label class="field"><span>${esc(s(lang, "noteLabel"))}</span><textarea name="body" rows="3" maxlength="5000" required></textarea></label>
        <button class="button-quiet" type="submit">${esc(s(lang, "addNote"))}</button>
      </form>
      <form class="inline-action" method="post" action="/api/workspace/collections" data-collection-form data-concept="${esc(concept.public_id)}">
        <label class="field"><span>${esc(s(lang, "addToCollection"))}</span><select name="collection_id" data-collection-select disabled><option value="">${esc(s(lang, "chooseCollection"))}</option></select></label>
        <button class="button-quiet" type="submit" data-collection-submit disabled>${esc(s(lang, "addToCollectionButton"))}</button>
      </form>
      <p class="muted" data-collection-empty><a href="/account${wsLangQuery}">${esc(s(lang, "noCollectionsForConcept"))}</a></p>
      <form class="account-form" method="post" action="/api/workspace/concepts/${esc(concept.public_id)}/tags" data-workspace-form data-tag-form>
        <h3>${esc(s(lang, "addTagHeading"))}</h3>
        <p class="muted">${esc(s(lang, "tagPendingMsg"))}</p>
        <label class="field"><span>${esc(s(lang, "tagTextLabel"))}</span><input name="text" type="text" maxlength="80" required></label>
        <label class="field"><span>${esc(s(lang, "tagLangLabel"))}</span>
          <select name="lang">
            <option value="ar"${lang === "ar" ? " selected" : ""}>العربية</option>
            <option value="en"${lang === "en" ? " selected" : ""}>English</option>
            <option value="fr"${lang === "fr" ? " selected" : ""}>Français</option>
          </select>
        </label>
        <button class="button-quiet" type="submit">${esc(s(lang, "addTagButton"))}</button>
      </form>
      <form class="account-form" method="post" action="/api/change-requests" data-change-request-form>
        <h3>${esc(lang === "ar" ? "طلب تعديل على هذا المفهوم" : lang === "fr" ? "Demander une correction de cette fiche" : "Request a change to this concept")}</h3>
        <p class="muted">${esc(lang === "ar" ? "أرسل طلب تغيير للمراجعة. يبقى الطلب pending ولا يُنشر تلقائيًا أبدًا." : lang === "fr" ? "Envoyez une demande de correction. Elle reste en attente et n’est jamais publiée automatiquement." : "Send a change request for review. It stays pending and is never published automatically.")}</p>
        <input type="hidden" name="concept_public_id" value="${esc(concept.public_id)}">
        <label class="field"><span>${esc(lang === "ar" ? "نوع التغيير" : lang === "fr" ? "Type de changement" : "Change type")}</span>
          <select name="field">
            <option value="general">${esc(lang === "ar" ? "عام" : lang === "fr" ? "Général" : "General")}</option>
            <option value="labels">${esc(lang === "ar" ? "التسميات" : lang === "fr" ? "Libellés" : "Labels")}</option>
            <option value="definition">${esc(lang === "ar" ? "التعريف" : lang === "fr" ? "Définition" : "Definition")}</option>
            <option value="relations">${esc(lang === "ar" ? "العلاقات" : lang === "fr" ? "Relations" : "Relations")}</option>
            <option value="source">${esc(lang === "ar" ? "المصدر" : lang === "fr" ? "Source" : "Source")}</option>
            <option value="other">${esc(lang === "ar" ? "أخرى" : lang === "fr" ? "Autre" : "Other")}</option>
          </select>
        </label>
        <label class="field"><span>${esc(lang === "ar" ? "تفاصيل التغيير (10 أحرف على الأقل)" : lang === "fr" ? "Détails (10 caractères minimum)" : "Change details (at least 10 characters)")}</span><textarea name="details" rows="3" minlength="10" maxlength="2000" required></textarea></label>
        <button class="button-quiet" type="submit">${esc(lang === "ar" ? "إرسال طلب التغيير" : lang === "fr" ? "Envoyer la demande" : "Send change request")}</button>
      </form>
      <div class="message" data-workspace-message role="status" aria-live="polite"></div>
    </section>`;
  } else {
    workspaceHtml = `<section class="section workspace-actions" aria-label="${esc(s(lang, "workspaceArea"))}" data-workspace-concept="${esc(concept.public_id)}">
      <h2>${esc(s(lang, "workspaceHeading"))}</h2>
      <p><a class="button-primary" href="${loginHref}" data-save-login>${esc(s(lang, "saveFavorite"))}</a></p>
      <p class="muted"><a href="${loginHref}">${esc(s(lang, "loginToSaveFavorite"))}</a></p>
      <h3>${esc(s(lang, "addTagHeading"))}</h3>
      <p class="muted"><a href="${loginHref}">${esc(s(lang, "tagLoginRequired"))}</a></p>
    </section>`;
  }
  const pIdx = currentIdx2 >= 0 ? currentIdx2 : 0;
  const pPrev = pathNodes2[pIdx - 1] ?? null;
  const pNext = pathNodes2[pIdx + 1] ?? null;
  const pathBackHref = pathNodes2.length >= 2 ? "#pv-path-title" : "/#pv-desk-title";
  const pathNavHtml = `<nav class="pv-path-nav pv-path-top" aria-label="${esc(lang === "ar" ? "التنقل في المسار" : lang === "fr" ? "Navigation du parcours" : "Path navigation")}">
      ${pPrev ? `<a class="pv-btn-ghost" href="${esc(pPrev.href)}">← ${esc(s(lang, "prevStep"))} — ${esc(pPrev.label)}</a>` : ""}
      <a class="pv-btn-ghost" href="${esc(pathBackHref)}">${esc(lang === "ar" ? "العودة إلى المسار" : lang === "fr" ? "Retour au parcours" : "Back to path")}</a>
      ${pNext ? `<a class="pv-btn" href="${esc(pNext.href)}">${esc(s(lang, "nextStep"))} — ${esc(pNext.label)} →</a>` : ""}
    </nav>`;
  const langCompHtml = `<div class="pv-lang-comp" data-pv-lang-complete data-complete="${completeLangCount}">
      <span class="pv-lang-comp-title">${esc(lang === "ar" ? "اكتمال اللغات" : lang === "fr" ? "Complétude des langues" : "Language completeness")}: ${completeLangCount}/3</span>
      ${langStatus.map((s) => `<span class="pv-lang-chip ${s.complete ? "is-complete" : "is-missing"}" lang="${s.lang}">${esc(languageName(s.lang, lang))} ${s.complete ? "✓" : "—"}</span>`).join("")}
    </div>`;
  let body = `<div class="pv-wrap pv-page-in">
    <div class="pv-concept-layout">
    <div class="pv-concept-main">
    <p class="pv-back"><a href="/${lang === "ar" ? "" : "?lang=" + lang}">← ${esc(s(lang, "deskTitle"))}</a></p>
    <div class="pv-concept-head" data-concept-header role="group" aria-labelledby="pv-concept-title">
      <p class="pv-concept-code">${codeLink(concept.public_id)}</p>
      <h1 id="pv-concept-title">${esc(titleText)}</h1>
      <p class="pv-trilingual" lang="ar" dir="rtl">${esc(labels.find((l) => l.lang === "ar" && l.label_type === "preferred")?.text ?? "")} · <span lang="en" dir="ltr">${esc(labels.find((l) => l.lang === "en" && l.label_type === "preferred")?.text ?? "")}</span> · <span lang="fr">${esc(labels.find((l) => l.lang === "fr" && l.label_type === "preferred")?.text ?? "")}</span></p>
      <div class="pv-concept-trust">${trustBadgeHtml(lang, { state: trustState, updatedAt: concept.updated_at || null, sourceCount: footnotes.length })}</div>
      <p class="pv-col-heads"><span>${esc(s(lang, "colTree"))}</span> · <span>${esc(s(lang, "colGlossary"))}</span> · <span>${esc(s(lang, "colAtlas"))}</span> <span class="pv-state is-published">${esc(s(lang, "statusPublished"))}</span></p>
      <p class="pv-meta">${codeLink(concept.public_id)} · ${esc(conceptClassLabel(lang, concept.concept_class))} · ${esc(scopeLabel(lang, concept.scope))} · ${esc(s(lang, "countsPublished"))}</p>
      ${langCompHtml}
      ${actionsHtml}
      ${pathNavHtml}
    </div>
    <div class="pv-layer pv-layer-core" data-pv-layer="core">
    ${definitionHtml}
    <div class="pv-cat-row" id="pv-sec-labels"><span class="pv-cat-key">${esc(s(lang, "labelsSection"))}</span><div class="pv-cat-val">${labelsByLang}</div></div>
    ${notesHtml}
    </div>
    <div class="pv-cat-row pv-cite-row" id="pv-sec-cite"><span class="pv-cat-key">${esc(s(lang, "citeThis"))}</span><div class="pv-cat-val">${citeHtml}</div></div>
    ${relHtml ? `<section class="pv-layer pv-layer-relations" data-pv-layer="relations" aria-label="${esc(s(lang, "relations"))}"><div class="pv-cat-row" id="pv-sec-relations"><span class="pv-cat-key">${esc(s(lang, "relations"))} (${relations.length})</span><div class="pv-cat-val">${relHtml}</div></div></section>` : ""}
    ${tagsRowHtml}
    ${researchRowHtml}
    ${linguaHtml ? `<div class="pv-cat-row"><span class="pv-cat-key">${esc(lang === "ar" ? "اللغات" : lang === "fr" ? "Langues" : "Languages")}</span><div class="pv-cat-val">${linguaHtml}</div></div>` : ""}
    <div class="pv-cat-row"><span class="pv-cat-key">${esc(s(lang, "scopeRow"))}</span><div class="pv-cat-val"><p class="pv-cat-scope">${esc(scopeLabel(lang, concept.scope))}</p>${auditHtml}</div></div>
    ${footnotesHtml ? `<section class="pv-layer pv-layer-sources" data-pv-layer="sources" aria-label="${esc(s(lang, "sourcesRefs"))}"><div class="pv-cat-row" id="pv-sec-sources"><span class="pv-cat-key">${esc(s(lang, "sourcesRefs"))}</span><div class="pv-cat-val">${footnotesHtml}</div></div></section>` : ""}
    <div class="pv-cat-row"><span class="pv-cat-key">${esc(s(lang, "discoveryPath"))}</span><div class="pv-cat-val">
      <p class="pv-concept-actions"><button type="button" class="pv-btn" data-pv-discover data-pv-from="${esc(concept.public_id)}">${esc(s(lang, "discoverNearby"))}</button></p>
      <p class="pv-hint">${esc(s(lang, "pathHint"))}</p>
      ${discoveryPathHtml(lang, pathNodes2, pIdx)}
      <p><a href="/atlas?focus=${esc(concept.public_id)}">${esc(s(lang, "colAtlas"))} ←</a></p>
    </div></div>
    ${workspaceHtml}
    </div>
    ${tocHtml}
    </div>
  </div>`;
  body = linkifyCon(body);
  const originBase = SITE_URL.replace(/\/$/, "");
  const isPlaceholderSource = (value: unknown) => !value || /مستورد القاموس/.test(String(value));
  const citationBySource = new Map<string, Record<string, unknown>>();
  for (const ev of snapConcept.evidence ?? []) {
    for (const src of ev.sources ?? []) {
      if (!src.source_id || !src.title || citationBySource.has(src.source_id)) continue;
      const citation: Record<string, unknown> = { "@type": "CreativeWork", name: src.title };
      if (src.author && !isPlaceholderSource(src.author)) citation.author = { "@type": "Person", name: String(src.author) };
      if (src.publisher && !isPlaceholderSource(src.publisher)) citation.publisher = { "@type": "Organization", name: String(src.publisher) };
      if (typeof src.year === "number" && Number.isFinite(src.year) && src.year > 0) citation.datePublished = String(src.year);
      if (src.url && /^https?:\/\//i.test(src.url)) citation.url = src.url;
      if (src.identifier) citation.identifier = String(src.identifier);
      citationBySource.set(src.source_id, citation);
    }
  }
  const citations = [...citationBySource.values()];
  const baseCanonical = absolute(String(concept.canonical_url || `/c/${concept.public_id}`), SITE_URL);
  const pageCanonical = lang === "ar" ? baseCanonical : `${baseCanonical}?lang=${lang}`;
  const visibleDefinition = statements.find((r) => String(r.statement_type) === "definition" && String(r.lang) === lang)?.text;
  const articleSchema: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: titleText,
    inLanguage: lang,
    url: pageCanonical,
    mainEntityOfPage: pageCanonical,
    identifier: concept.public_id,
    about: { "@type": "DefinedTerm", name: titleText, identifier: concept.public_id, sameAs: baseCanonical, inLanguage: lang },
    publisher: { "@id": `${originBase}/#organization` },
    isPartOf: { "@id": `${originBase}/#website` }
  };
  if (visibleDefinition) articleSchema.description = String(visibleDefinition);
  const publishedDate = String(concept.publication_date ?? "").trim();
  if (publishedDate && !Number.isNaN(Date.parse(publishedDate))) articleSchema.datePublished = publishedDate;
  const modifiedDate = String(concept.updated_at ?? "").trim();
  if (modifiedDate && !Number.isNaN(Date.parse(modifiedDate))) articleSchema.dateModified = modifiedDate;
  if (citations.length) articleSchema.citation = citations;
  const homeLabel = lang === "ar" ? "الرئيسية" : lang === "fr" ? "Accueil" : "Home";
  const glossaryLabel = lang === "ar" ? "القاموس" : lang === "fr" ? "Glossaire" : "Glossary";
  const breadcrumb = breadcrumbSchema([
    { name: homeLabel, url: absolute(pathForLang("/", lang), SITE_URL) },
    { name: glossaryLabel, url: absolute(pathForLang("/glossary", lang), SITE_URL) },
    { name: titleText, url: pageCanonical }
  ]);
  const definedTerm = {
    "@context": "https://schema.org",
    "@type": "DefinedTerm",
    name: titleText,
    identifier: concept.public_id,
    url: new URL(String(concept.canonical_url), url.origin).href,
    inLanguage: lang,
    description: String(statements.find((r) => String(r.statement_type) === "definition")?.text ?? "")
  };
  const headExtra = [definedTerm, articleSchema, breadcrumb].map(jsonLdScript).join("\n");
  const response = html(shell(lang, theme, `${titleText} — ${s(lang, "heroTitle")}`, body, "\n  <script src=\"/workspace.js\" defer></script>", MODE, headExtra, `/c/${publicId}`, found ? found.user : null), 200, headers, MODE);
  return request.method === "HEAD" ? new Response(null, response) : response;
}

export async function statsApi(request: Request, env: Env): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();
  const snapshot = await snap(env);
  if (!snapshot) {
    const response = new Response(JSON.stringify({ error: { code: "snapshot_unavailable", message: "Catalogue snapshot is not available yet." } }), {
      status: 503,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
    });
    return request.method === "HEAD" ? new Response(null, response) : response;
  }
  const row = snapshot.stats;
  const body = JSON.stringify({
    concepts_published: Number(row?.concepts_published ?? 0),
    concepts_draft: Number(row?.concepts_draft ?? 0),
    labels_published: Number(row?.labels_published ?? 0),
    statements_published: Number(row?.statements_published ?? 0),
    statements_ai_draft_published: Number(row?.statements_ai_draft_published ?? 0),
    relations_approved: Number(row?.relations_approved ?? 0),
    relations_draft: Number(row?.relations_draft ?? 0),
    sources_published: Number(row?.sources ?? 0)
  });
  const response = new Response(body, {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=60" }
  });
  return request.method === "HEAD" ? new Response(null, response) : response;
}
