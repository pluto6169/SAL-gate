// /research — real research page fed by our published snapshot and free open
// sources (OpenAlex, Crossref, OpenLibrary, id.loc.gov LCSH, Wikidata).
// External payloads are cached in D1 research_cache for 7 days and served
// from there. Empty and failure states are explicit, with a retry link
// (?refresh=1) that bypasses the cache for a fresh attempt. No OCLC, no
// Dewey, no paid APIs, no keys.

import { normalizeArabic } from "../lib/arabic";
import { escapeHtml as esc, document } from "../lib/html";
import { languageCookieHeader, localizedDate, siteLanguage, siteTheme, t, type Language, type Theme } from "../lib/i18n";
import { labelIn, snap } from "../lib/snapshot-read";
import { busyPage } from "./preview";
import type { Snapshot, SnapshotConcept } from "../lib/snapshot";
import type { Env } from "../types";
import {
  collectResearch,
  conceptSearchTopic,
  similarFromConcept,
  similarFromQuery,
  similarFromTag,
  type ProviderOutcome,
  type ResearchItem,
  type ResearchOutcomes,
  type ResearchProvider,
  type SimilarItem
} from "../lib/research";

function tr(lang: Language, ar: string, en: string, fr: string): string {
  return lang === "en" ? en : lang === "fr" ? fr : ar;
}

function providerLabel(provider: ResearchProvider): string {
  switch (provider) {
    case "openalex": return "OpenAlex";
    case "crossref": return "Crossref";
    case "openlibrary": return "OpenLibrary";
    case "lcsh": return "id.loc.gov (LCSH)";
    case "wikidata": return "Wikidata";
    case "doaj": return "DOAJ";
    case "loc": return "Library of Congress";
  }
}

function relationLabel(lang: Language, type: string): string {
  const tpe = type.toLowerCase();
  const map: Record<string, [string, string, string]> = {
    broader: ["أعم", "Broader", "Plus large"],
    narrower: ["أخص", "Narrower", "Plus étroit"],
    related: ["ذات صلة", "Related", "Lié"],
    exact_match: ["تطابق تام", "Exact match", "Correspondance exacte"],
    close_match: ["تطابق قريب", "Close match", "Correspondance proche"],
    part_of: ["جزء من", "Part of", "Fait partie de"],
    used_in: ["مستخدم في", "Used in", "Utilisé dans"],
    supports: ["يدعم", "Supports", "Soutient"],
    precedes: ["يسبق", "Precedes", "Précède"],
    translation_of: ["ترجمة لـ", "Translation of", "Traduction de"],
    use: ["يستخدم", "Uses", "Utilise"],
    used_for: ["مستخدم لـ", "Used for", "Utilisé pour"]
  };
  const row = map[tpe];
  return row ? tr(lang, row[0], row[1], row[2]) : type;
}

function shortDate(value: string | null): string {
  if (!value) return "";
  const iso = /^\d{4}-\d{2}-\d{2}/.exec(value)?.[0];
  return iso ?? value;
}

function fmtFetched(lang: Language, value: string | null): string {
  if (!value) return "";
  return localizedDate(shortDate(value), lang);
}

function retryHref(current: URL, lang: Language, keep: { q?: string; concept?: string; tag?: string }): string {
  const params = new URLSearchParams();
  if (keep.q) params.set("q", keep.q);
  if (keep.concept) params.set("concept", keep.concept);
  if (keep.tag) params.set("tag", keep.tag);
  params.set("refresh", "1");
  if (lang !== "ar") params.set("lang", lang);
  return `/research?${params.toString()}`;
}

function sectionState(providers: ResearchProvider[], outcomes: ResearchOutcomes): { state: string; fetchedAt: string | null } {
  const list = providers.map((p) => outcomes[p]).filter(Boolean) as ProviderOutcome[];
  const states = list.map((o) => o.state);
  let state = "cache";
  if (states.some((s) => s === "live")) state = "live";
  else if (states.some((s) => s === "error" && !states.some((x) => x === "cache" || x === "stale"))) state = "error";
  else if (states.some((s) => s === "stale_error")) state = "stale_error";
  else if (states.some((s) => s === "stale")) state = "stale";
  const fetched = list.map((o) => o.fetchedAt).filter(Boolean).sort().pop() ?? null;
  return { state, fetchedAt: fetched };
}

function providerNotices(lang: Language, outcomes: ResearchOutcomes, retry: string): string {
  const failed = (Object.values(outcomes) as ProviderOutcome[]).filter((o) => o.state === "error" || o.state === "stale_error");
  if (!failed.length) return "";
  return `<div class="pv-research-errors" role="alert">${failed.map((o) => {
    const stale = o.state === "stale_error";
    const provider = esc(providerLabel(o.provider));
    const msg = esc(t(lang, "researchErrorProvider", { provider: providerLabel(o.provider) }));
    const staleNote = stale
      ? `<span class="pv-research-stale">${esc(t(lang, "researchStaleNotice", { date: fmtFetched(lang, o.fetchedAt) }))}</span>`
      : "";
    return `<p class="pv-research-error" data-provider-error="${esc(o.provider)}"><strong>${msg}</strong> ${staleNote} <a class="pv-btn-ghost" href="${esc(retry)}">${esc(t(lang, "researchRetry"))}</a></p>`;
  }).join("")}</div>`;
}

function dedupeItems(items: ResearchItem[]): ResearchItem[] {
  const seen = new Set<string>();
  const out: ResearchItem[] = [];
  for (const item of items) {
    // Classifications from LCSH and Wikidata are both kept even when their
    // headings coincide (two different authority links are useful).
    const key = item.kind === "classification"
      ? `${item.provider}:${item.title.trim().toLowerCase()}`
      : item.doi ? `doi:${item.doi.toLowerCase()}` : `title:${item.title.trim().toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function itemHtml(lang: Language, item: ResearchItem): string {
  const authors = item.authors.length ? `<span class="pv-research-authors" dir="auto">${esc(item.authors.join(", "))}</span>` : "";
  const year = item.year ? `<span class="pv-research-year">${esc(item.year)}</span>` : "";
  const venue = item.venue ? `<span class="pv-research-venue" dir="auto">${esc(item.venue)}</span>` : "";
  const doi = item.doi ? `<a class="pv-research-doi" href="https://doi.org/${esc(item.doi)}" target="_blank" rel="noopener">DOI: ${esc(item.doi)}</a>` : "";
  const meta = [authors, year, venue].filter(Boolean).join(" · ");
  const subjects = item.subjects?.length
    ? `<p class="pv-research-desc pv-research-subjects" dir="auto">${esc(item.subjects.slice(0, 6).join(" · "))}</p>`
    : "";
  return `<li class="pv-research-item" data-provider="${esc(item.provider)}" data-kind="${esc(item.kind)}">
        <a class="pv-research-item-title" href="${esc(item.url)}" target="_blank" rel="noopener" dir="auto">${esc(item.title)}</a>
        <p class="pv-research-meta">${meta ? meta + " · " : ""}<span class="pv-research-badge">${esc(providerLabel(item.provider))}</span>${doi ? " · " + doi : ""} <a class="pv-research-open" href="${esc(item.url)}" target="_blank" rel="noopener">${esc(t(lang, "researchOpenExternal"))}</a></p>
        ${subjects}
      </li>`;
}

function classificationHtml(lang: Language, item: ResearchItem): string {
  const scheme = item.scheme ?? providerLabel(item.provider);
  const descAr = /[\u0600-\u06FF]/.test(item.description ?? "");
  const desc = item.description ? `<p class="pv-research-desc" lang="${descAr ? "ar" : "en"}" dir="${descAr ? "rtl" : "ltr"}">${esc(item.description)}</p>` : "";
  return `<li class="pv-research-item" data-provider="${esc(item.provider)}" data-kind="classification">
        <a class="pv-research-item-title" href="${esc(item.url)}" target="_blank" rel="noopener" dir="auto">${esc(item.title)}</a>
        <p class="pv-research-meta"><span class="pv-research-badge">${esc(scheme)}</span>${item.authority_id ? ` · <span class="pv-research-id">${esc(item.authority_id)}</span>` : ""} · <a class="pv-research-open" href="${esc(item.url)}" target="_blank" rel="noopener">${esc(t(lang, "researchOpenExternal"))}</a></p>
        ${desc}
      </li>`;
}

function listSection(
  lang: Language,
  id: string,
  titleKey: "researchPapersTitle" | "researchBooksTitle" | "researchClassificationsTitle",
  emptyKey: "researchPapersEmpty" | "researchBooksEmpty" | "researchClassificationsEmpty",
  items: ResearchItem[],
  providers: ResearchProvider[],
  outcomes: ResearchOutcomes,
  renderItem: (lang: Language, item: ResearchItem) => string
): string {
  const st = sectionState(providers, outcomes);
  const fetchedLabel = st.fetchedAt ? `<span class="pv-research-fetched">${esc(t(lang, "researchFetchedAt", { date: fmtFetched(lang, st.fetchedAt) }))}</span>` : "";
  const body = items.length
    ? `<ul class="pv-research-list">${items.map((item) => renderItem(lang, item)).join("")}</ul>`
    : `<p class="pv-research-empty" role="status">${esc(t(lang, emptyKey))}</p>`;
  return `<section class="pv-research-section" id="${esc(id)}" data-research-section="${esc(id)}" data-research-cache="${esc(st.state)}"${st.fetchedAt ? ` data-research-fetched="${esc(st.fetchedAt)}"` : ""}>
      <div class="pv-research-section-head"><h2>${esc(t(lang, titleKey))}</h2>${fetchedLabel}</div>
      ${body}
    </section>`;
}

function similarLabel(lang: Language, item: SimilarItem): string {
  if (item.reason_kind === "relation") return t(lang, "researchSimilarRelation", { detail: relationLabel(lang, item.reason_detail) });
  if (item.reason_kind === "tag") return t(lang, "researchSimilarTag", { detail: item.reason_detail });
  return t(lang, "researchSimilarTopic");
}

function similarHtml(lang: Language, items: SimilarItem[]): string {
  if (!items.length) return `<p class="pv-research-empty" role="status">${esc(t(lang, "researchSimilarEmpty"))}</p>`;
  return `<ul class="pv-research-similar-list">${items.map((item) => `<li class="pv-research-similar" data-similar-kind="${esc(item.reason_kind)}">
          <a href="${esc(item.url)}">${esc(item.title)}</a> <span class="pv-research-badge">${esc(similarLabel(lang, item))}</span>
          <span class="pv-research-id">${esc(item.public_id)}</span>
        </li>`).join("")}</ul>`;
}

export async function researchPage(request: Request, env: Env, url: URL, ctx?: ExecutionContext): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Use GET.", { status: 405, headers: { "content-type": "text/plain; charset=utf-8", allow: "GET, HEAD" } });
  }
  const lang = siteLanguage(request, url);
  const theme: Theme = siteTheme(request);
  const headers: Record<string, string> = { "cache-control": "private, no-store", vary: "Cookie" };
  const explicit = url.searchParams.get("lang");
  if (explicit === "ar" || explicit === "en" || explicit === "fr") headers["set-cookie"] = languageCookieHeader(lang);
  const langSuffix = lang === "ar" ? "" : `?lang=${lang}`;

  const snapshot = await snap(env);
  const conceptParam = (url.searchParams.get("concept") ?? "").trim();
  const tagParamRaw = (url.searchParams.get("tag") ?? "").trim();
  const qRaw = (url.searchParams.get("q") ?? "").trim().slice(0, 120);
  const force = ["1", "true", "yes"].includes((url.searchParams.get("refresh") ?? "").toLowerCase());
  const langQuery = lang === "ar" ? "" : `&lang=${lang}`;

  if (conceptParam && !snapshot) {
    const busy = busyPage(lang, theme);
    return request.method === "HEAD" ? new Response(null, busy) : busy;
  }

  // Context resolution: concept, tag, direct question, or start state.
  let mode: "concept" | "tag" | "query" | "start" = "start";
  let topic = "";
  let heading = "";
  let contextTitle = "";
  let contextHref = "";
  let contextBackLabel = "";
  let similar: SimilarItem[] = [];
  let contextError = "";
  let invalidQuery = false;

  if (conceptParam) {
    mode = "concept";
    const code = conceptParam.toUpperCase();
    const concept = /^SAL-CON-[0-9]{6}$/.test(code) ? snapshot?.concepts.find((c) => c.public_id === code) : undefined;
    if (!concept) {
      contextError = t(lang, "researchNotFoundConcept");
    } else {
      contextTitle = labelIn(concept, lang) || labelIn(concept, "ar") || labelIn(concept, "en") || concept.page_title;
      topic = conceptSearchTopic(concept);
      heading = t(lang, "researchForConcept", { title: contextTitle });
      contextHref = `${concept.canonical_url || `/c/${concept.public_id}`}${langSuffix}`;
      contextBackLabel = t(lang, "researchOpenConcept");
      similar = similarFromConcept(snapshot as Snapshot, concept, lang, langSuffix);
    }
  } else if (tagParamRaw) {
    mode = "tag";
    const normalized = normalizeArabic(decodeURIComponent(tagParamRaw));
    const matched = snapshot?.tags.find((tg) => (tg.text_normalized ?? normalizeArabic(tg.text ?? tg.label ?? "")) === normalized);
    if (!snapshot || !normalized || !matched) {
      contextError = t(lang, "researchNotFoundTag");
    } else {
      const tagText = matched.text ?? matched.label ?? tagParamRaw;
      topic = tagText;
      heading = t(lang, "researchForTag", { tag: tagText });
      contextHref = `/tags/${encodeURIComponent(matched.text_normalized ?? normalized)}${langSuffix}`;
      contextBackLabel = t(lang, "researchOpenTag");
      similar = similarFromTag(snapshot, tagText, normalized, lang, langSuffix);
    }
  } else if (qRaw) {
    mode = "query";
    if ([...qRaw].length < 2) {
      invalidQuery = true;
    } else {
      topic = qRaw;
      similar = snapshot ? similarFromQuery(snapshot, qRaw, lang, langSuffix) : [];
    }
  }

  const outcomes: ResearchOutcomes | null = topic
    ? await collectResearch(env, topic, { force }, ctx && typeof ctx.waitUntil === "function" ? (p) => ctx.waitUntil(p) : undefined)
    : null;

  const retry = retryHref(url, lang, { q: mode === "query" ? qRaw : undefined, concept: mode === "concept" ? conceptParam : undefined, tag: mode === "tag" ? tagParamRaw : undefined });
  const langHidden = lang === "ar" ? "" : `<input type="hidden" name="lang" value="${esc(lang)}">`;

  const parts: string[] = [];
  parts.push(`<nav class="crumbs"><a href="/${lang === "ar" ? "" : "?lang=" + lang}">${esc(t(lang, "home"))}</a> / <span class="muted">${esc(t(lang, "researchCrumb"))}</span>${contextTitle ? ` / <span class="muted">${esc(contextTitle)}</span>` : ""}</nav>`);
  parts.push(`<section class="pv-research-hero">`);
  parts.push(`  <h1>${esc(t(lang, "researchTitle"))}</h1>`);
  parts.push(`  <p class="pv-dek">${esc(t(lang, "researchIntro"))}</p>`);
  parts.push(`  <form class="pv-research-form" method="get" action="/research" role="search">
    <label for="research-q">${esc(t(lang, "researchSearchLabel"))}</label>
    <input id="research-q" name="q" type="search" minlength="2" maxlength="120" value="${esc(qRaw)}" placeholder="${esc(t(lang, "researchSearchPlaceholder"))}" autocomplete="off">
    ${langHidden}
    <button type="submit" class="pv-btn">${esc(t(lang, "researchSearchButton"))}</button>
  </form>`);
  if (contextError) {
    parts.push(`  <div class="error-box" role="alert"><strong>${esc(contextError)}</strong></div>`);
  } else if (invalidQuery) {
    parts.push(`  <div class="error-box" role="alert"><strong>${esc(t(lang, "researchInvalid"))}</strong></div>`);
  } else if (heading) {
    parts.push(`  <div class="pv-research-context">
    <p class="pv-research-context-title"><strong>${esc(heading)}</strong>${contextHref ? ` <a class="pv-btn-ghost" href="${esc(contextHref)}">${esc(contextBackLabel)}</a>` : ""}</p>
    ${topic ? `<p class="pv-research-topic">${esc(t(lang, "researchSearchTopic", { topic }))}</p>` : ""}
  </div>`);
  }
  parts.push(`</section>`);

  if (mode === "start" || (!topic && !contextError && !invalidQuery)) {
    const suggestions = ["تقنيات معالجة اللغة الطبيعية في المكتبات", "التكشيف والاستخلاص", "المكتبات الرقمية", "information retrieval"];
    parts.push(`<section class="pv-research-section" data-research-section="start">
      <h2>${esc(t(lang, "researchStartTitle"))}</h2>
      <p class="pv-hint">${esc(t(lang, "researchStartIntro"))}</p>
      <p class="pv-research-suggest-head">${esc(t(lang, "researchStartSuggested"))}</p>
      <ul class="pv-research-chips">${suggestions.map((sg) => `<li><a class="pv-chip" href="/research?q=${encodeURIComponent(sg)}${langQuery}">${esc(sg)}</a></li>`).join("")}</ul>`);
    if (snapshot && snapshot.concepts.length) {
      const picks = [...snapshot.concepts]
        .sort((a, b) => (b.relations?.length ?? 0) - (a.relations?.length ?? 0) || a.public_id.localeCompare(b.public_id))
        .slice(0, 8);
      parts.push(`  <p class="pv-research-suggest-head">${esc(t(lang, "researchStartConcepts"))}</p>
      <ul class="pv-research-similar-list">${picks.map((c) => `<li class="pv-research-similar"><a href="/research?concept=${esc(c.public_id)}${langQuery}">${esc(labelIn(c, lang) || labelIn(c, "ar") || c.page_title)}</a> <span class="pv-research-id">${esc(c.public_id)}</span></li>`).join("")}</ul>`);
    }
    parts.push(`</section>`);
  }

  if (outcomes && topic && !contextError && !invalidQuery) {
    parts.push(providerNotices(lang, outcomes, retry));
    const fetchedDates = (Object.values(outcomes) as ProviderOutcome[]).map((o) => o.fetchedAt).filter(Boolean).sort();
    const latestFetch = fetchedDates.length ? fetchedDates[fetchedDates.length - 1]! : null;
    const liveProviders = (Object.values(outcomes) as ProviderOutcome[]).filter((o) => o.state === "live").length;

    // 1) Similar topics from our own published data.
    if (mode !== "query" || similar.length) {
      parts.push(`<section class="pv-research-section" id="research-similar" data-research-section="similar">
        <div class="pv-research-section-head"><h2>${esc(t(lang, "researchSimilarTitle"))}</h2></div>
        ${similarHtml(lang, similar)}
      </section>`);
    }

    const openalex = outcomes.openalex.items;
    const crossref = outcomes.crossref.items;
    const openlibrary = outcomes.openlibrary.items;
    const lcsh = outcomes.lcsh.items;
    const wikidata = outcomes.wikidata.items;
    const doaj = outcomes.doaj.items;
    const loc = outcomes.loc.items;
    const papers = dedupeItems([
      ...doaj.filter((i) => i.kind === "paper"),
      ...openalex.filter((i) => i.kind === "paper"),
      ...crossref.filter((i) => i.kind === "paper")
    ]);
    const books = dedupeItems([
      ...openlibrary.filter((i) => i.kind === "book"),
      ...loc.filter((i) => i.kind === "book"),
      ...openalex.filter((i) => i.kind === "book"),
      ...crossref.filter((i) => i.kind === "book")
    ]);
    const classifications = dedupeItems([...lcsh, ...wikidata]);
    const allItems = [...papers, ...books, ...classifications];
    const failedCount = (Object.values(outcomes) as ProviderOutcome[]).filter((o) => o.state === "error").length;
    if (!allItems.length && failedCount === 0) {
      parts.push(`<div class="pv-research-section"><p class="pv-research-empty" role="status"><strong>${esc(t(lang, "researchNoExternal"))}</strong></p></div>`);
    }

    parts.push(`<div class="pv-research-grid">`);
    parts.push(listSection(lang, "research-papers", "researchPapersTitle", "researchPapersEmpty", papers, ["doaj", "openalex", "crossref"], outcomes, itemHtml));
    parts.push(listSection(lang, "research-books", "researchBooksTitle", "researchBooksEmpty", books, ["openlibrary", "loc", "openalex", "crossref"], outcomes, itemHtml));
    parts.push(listSection(lang, "research-classifications", "researchClassificationsTitle", "researchClassificationsEmpty", classifications, ["lcsh", "wikidata"], outcomes, classificationHtml));
    parts.push(`</div>`);

    const dates = (Object.values(outcomes) as ProviderOutcome[]).map((o) => o.fetchedAt).filter(Boolean).map((v) => shortDate(String(v)));
    const uniqDates = [...new Set(dates)].sort();
    parts.push(`<section class="pv-research-foot" data-research-outcomes="${esc(JSON.stringify(Object.fromEntries(RESEARCH_ORDER.map((p) => [p, { state: outcomes[p].state, fetched_at: outcomes[p].fetchedAt, items: outcomes[p].items.length, error: outcomes[p].error }]))))}">
      <p class="pv-hint">${esc(t(lang, "researchCachedNotice"))}</p>
      ${latestFetch ? `<p class="pv-research-fetched">${esc(t(lang, "researchFetchedAt", { date: uniqDates.map((d) => localizedDate(d, lang)).join(" · ") }))} ${liveProviders ? `· <span data-research-live-count="${liveProviders}"></span>` : ""}</p>` : ""}
      <p class="pv-research-actions"><a class="pv-btn-ghost" href="${esc(retry)}">${esc(t(lang, "researchRefresh"))}</a></p>
      <p class="pv-research-note">${esc(t(lang, "researchExternalNote"))}</p>
    </section>`);
  }

  const body = `<div class="pv-wrap pv-research">\n${parts.join("\n")}\n</div>`;
  const html = document({
    title: `${t(lang, "researchTitle")} — SAL Gate`,
    description: t(lang, "researchDesc"),
    canonical: `${url.origin}/research`,
    robots: "index, follow",
    ogType: "website",
    body,
    lang,
    theme,
    currentPath: "/research"
  });
  const response = new Response(html, { status: 200, headers: { "content-type": "text/html; charset=utf-8", ...headers } });
  return request.method === "HEAD" ? new Response(null, response) : response;
}

const RESEARCH_ORDER: ResearchProvider[] = ["openalex", "crossref", "openlibrary", "lcsh", "wikidata", "doaj", "loc"];
