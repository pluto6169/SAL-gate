// /compass — a guided, step-by-step path over published SAL Gate data.
// No AI, no paid API and no external calls: every step is built from the
// published snapshot (concepts, definitions, approved relations, tags and
// cited sources). Progress is stored in the browser only (localStorage).

import { normalizeArabic } from "../lib/arabic";
import { escapeHtml as esc, document } from "../lib/html";
import { languageCookieHeader, siteLanguage, siteTheme, type Language, type Theme } from "../lib/i18n";
import { labelIn, snap } from "../lib/snapshot-read";
import { normalizeResearchText, researchTerms } from "../lib/research";
import { busyPage } from "./preview";
import type { Snapshot, SnapshotConcept } from "../lib/snapshot";
import type { Env } from "../types";
import { currentUser } from "../lib/accounts";

function tr(lang: Language, ar: string, en: string, fr: string): string {
  return lang === "en" ? en : lang === "fr" ? fr : ar;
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

function relationPriority(type: string): number {
  const order = ["broader", "narrower", "related", "part_of", "used_in", "supports", "precedes", "translation_of", "exact_match", "close_match", "use", "used_for"];
  const idx = order.indexOf(type.toLowerCase());
  return idx === -1 ? order.length : idx;
}

function conceptTitle(c: SnapshotConcept, lang: Language): string {
  return labelIn(c, lang) || labelIn(c, "ar") || labelIn(c, "en") || labelIn(c, "fr") || c.page_title || c.public_id;
}

function conceptHref(c: SnapshotConcept, langSuffix: string): string {
  return `${c.canonical_url || `/c/${c.public_id}`}${langSuffix}`;
}

function conceptTags(c: SnapshotConcept, snapshot: Snapshot): Array<{ key: string; label: string }> {
  const out: Array<{ key: string; label: string }> = [];
  const seen = new Set<string>();
  const add = (label: string, normalized?: string) => {
    const text = label.trim();
    if (!text) return;
    const key = normalizeArabic(normalized || text).trim();
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push({ key, label: text });
  };
  if (c.tags?.length) {
    for (const tg of c.tags) add(tg.text ?? tg.label ?? "", tg.text_normalized);
  } else {
    const tagById = new Map(snapshot.tags.map((tg) => [tg.id, tg]));
    for (const tc of snapshot.tag_concepts) {
      if (tc.public_id !== c.public_id) continue;
      const tg = tagById.get(tc.tag_id);
      if (tg) add(tg.text ?? tg.label ?? "", tg.text_normalized);
    }
  }
  return out;
}

function tokensOf(text: string): string[] {
  return normalizeResearchText(text).split(" ").filter((token) => token.length >= 3);
}

function definitionFor(c: SnapshotConcept, lang: Language): { text: string; lang: string } {
  for (const l of [lang, "ar", "en", "fr"]) {
    const st = c.statements.find((row) => row.type === "definition" && row.lang === l && (row.text ?? "").trim());
    if (st) return { text: String(st.text).trim(), lang: l };
  }
  return { text: "", lang: "" };
}

interface MatchEntry {
  concept: SnapshotConcept;
  title: string;
  url: string;
  definition: string;
  definitionLang: string;
  score: number;
}

function matchEntries(
  snapshot: Snapshot,
  topic: string,
  lang: Language,
  langSuffix: string,
  focus: SnapshotConcept | null,
  tagConcepts: Set<string>
): MatchEntry[] {
  if (focus) {
    const def = definitionFor(focus, lang);
    return [{
      concept: focus,
      title: conceptTitle(focus, lang),
      url: conceptHref(focus, langSuffix),
      definition: def.text,
      definitionLang: def.lang,
      score: 100
    }];
  }
  const terms = new Set(researchTerms(topic));
  if (!terms.size) {
    for (const token of normalizeResearchText(topic).split(" ")) if (token.length >= 2) terms.add(token);
  }
  const normalizedTopic = normalizeResearchText(topic);
  const scored = snapshot.concepts.map((c) => {
    const labelTokens = c.labels.flatMap((l) => tokensOf(l.text ?? ""));
    const tagList = conceptTags(c, snapshot);
    const tagTokens = tagList.flatMap((tg) => tokensOf(tg.label));
    const defTokens = c.statements.filter((st) => st.type === "definition").flatMap((st) => tokensOf(st.text ?? ""));
    let score = 0;
    for (const term of terms) {
      const matches = (tokens: string[]) => tokens.some((tok) => tok === term || tok.includes(term));
      if (matches(labelTokens)) score += 5;
      if (matches(tagTokens)) score += 3;
      if (matches(defTokens)) score += 1;
    }
    if (normalizedTopic && c.labels.some((l) => normalizeResearchText(l.text ?? "") === normalizedTopic)) score += 8;
    if (tagConcepts.has(c.public_id)) score += 12;
    return { c, score };
  }).filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || (b.c.relations?.length ?? 0) - (a.c.relations?.length ?? 0) || a.c.public_id.localeCompare(b.c.public_id))
    .slice(0, 3);

  return scored.map(({ c, score }) => {
    const def = definitionFor(c, lang);
    return {
      concept: c,
      title: conceptTitle(c, lang),
      url: conceptHref(c, langSuffix),
      definition: def.text,
      definitionLang: def.lang,
      score
    };
  });
}

interface RelatedItem {
  concept: SnapshotConcept;
  title: string;
  url: string;
  relType: string;
  fromTitle: string;
}

function relatedItems(snapshot: Snapshot, entries: MatchEntry[], lang: Language, langSuffix: string): RelatedItem[] {
  const byPublic = new Map(snapshot.concepts.map((c) => [c.public_id, c]));
  const startIds = new Set(entries.map((e) => e.concept.public_id));
  const seen = new Set<string>();
  const out: RelatedItem[] = [];
  for (const entry of entries) {
    for (const rel of entry.concept.relations ?? []) {
      if (rel.other_id === entry.concept.public_id || startIds.has(rel.other_id) || seen.has(rel.other_id)) continue;
      const other = byPublic.get(rel.other_id);
      if (!other) continue;
      seen.add(rel.other_id);
      out.push({
        concept: other,
        title: conceptTitle(other, lang),
        url: conceptHref(other, langSuffix),
        relType: rel.type,
        fromTitle: entry.title
      });
    }
  }
  out.sort((a, b) => relationPriority(a.relType) - relationPriority(b.relType) || a.title.localeCompare(b.title, lang) || a.concept.public_id.localeCompare(b.concept.public_id));
  return out.slice(0, 8);
}

interface SourceItem {
  id: string;
  title: string;
  author: string | null;
  year: number | null;
  sourceType: string;
  url: string | null;
  locator: string | null;
  citedBy: string[];
}

function sourceItems(snapshot: Snapshot, entries: MatchEntry[], related: RelatedItem[], lang: Language): SourceItem[] {
  const byId = new Map(snapshot.sources.map((s) => [s.public_id, s]));
  const map = new Map<string, SourceItem>();
  const addFrom = (c: SnapshotConcept, title: string) => {
    for (const ev of c.evidence ?? []) {
      for (const ref of ev.sources ?? []) {
        const full = byId.get(ref.source_id);
        const id = ref.source_id;
        if (!id) continue;
        let item = map.get(id);
        if (!item) {
          item = {
            id,
            title: full?.title || ref.title || id,
            author: full?.author ?? ref.author ?? null,
            year: full?.year ?? ref.year ?? null,
            sourceType: full?.source_type || ref.source_type || "",
            url: full?.url ?? ref.url ?? null,
            locator: null,
            citedBy: []
          };
          map.set(id, item);
        }
        if (!item.citedBy.includes(title)) item.citedBy.push(title);
        const loc = (ref.locator ?? ev.locator ?? "").trim();
        if (loc && !item.locator) item.locator = loc;
      }
    }
  };
  for (const entry of entries) addFrom(entry.concept, entry.title);
  for (const rel of related) addFrom(rel.concept, rel.title);
  return [...map.values()].sort((a, b) => (b.citedBy.length - a.citedBy.length) || String(b.year ?? 0).localeCompare(String(a.year ?? 0)) || a.title.localeCompare(b.title, lang)).slice(0, 8);
}

function sourceTypeLabel(lang: Language, type: string): string {
  const tpe = type.toLowerCase();
  if (tpe === "book") return tr(lang, "كتاب", "Book", "Livre");
  if (tpe === "journal_article" || tpe === "article") return tr(lang, "مقال", "Article", "Article");
  if (tpe === "thesis") return tr(lang, "رسالة", "Thesis", "Thèse");
  if (tpe === "standard") return tr(lang, "معيار", "Standard", "Norme");
  if (tpe === "report") return tr(lang, "تقرير", "Report", "Rapport");
  return type || tr(lang, "مصدر", "Source", "Source");
}

interface Question {
  text: string;
  why: string;
}

function relationQuestion(lang: Language, a: string, b: string, rel: string): string {
  const r = rel.toLowerCase();
  if (r === "broader") return tr(lang, `ما الذي يضيفه المفهوم الأعم «${b}» إلى فهم «${a}»؟`, `What does the broader concept "${b}" add to the understanding of "${a}"?`, `Qu’apporte le concept plus large « ${b} » à la compréhension de « ${a} » ?`);
  if (r === "narrower") return tr(lang, `ما الفروع الأخص مثل «${b}» التي تفتحها «${a}» للبحث؟`, `Which narrower branches such as "${b}" does "${a}" open for research?`, `Quelles branches plus étroites comme « ${b} » « ${a} » ouvre-t-il à la recherche ?`);
  if (r === "related") return tr(lang, `كيف يتقاطع «${a}» مع «${b}» في الأدبيات، وأين يختلفان؟`, `Where do "${a}" and "${b}" overlap in the literature, and where do they differ?`, `Où « ${a} » et « ${b} » se recoupent-ils dans la littérature, et où diffèrent-ils ?`);
  if (r === "part_of") return tr(lang, `ما موقع «${a}» داخل «${b}»، وما الذي يترتب على ذلك؟`, `What is the place of "${a}" inside "${b}", and what follows from it?`, `Quelle est la place de « ${a} » dans « ${b} », et qu’en découle-t-il ?`);
  if (r === "used_in") return tr(lang, `كيف يُستخدم «${a}» في «${b}»، وما الأدلة المنشورة على ذلك؟`, `How is "${a}" used in "${b}", and what published evidence supports that?`, `Comment « ${a} » est-il utilisé dans « ${b} », et quelles preuves publiées l’appuient ?`);
  if (r === "supports") return tr(lang, `كيف يدعم «${a}» «${b}»، وما حدود هذا الدعم؟`, `How does "${a}" support "${b}", and what are the limits of that support?`, `Comment « ${a} » soutient-il « ${b} », et quelles en sont les limites ?`);
  if (r === "precedes") return tr(lang, `كيف يمهّد «${a}» لـ«${b}» زمنيًا أو منطقيًا؟`, `How does "${a}" prepare for "${b}" in time or logic?`, `Comment « ${a} » prépare-t-il « ${b} » dans le temps ou la logique ?`);
  if (r === "translation_of") return tr(lang, `ما الفروق الدلالية بين «${a}» و«${b}» عبر اللغتين؟`, `What semantic differences separate "${a}" and "${b}" across languages?`, `Quelles différences sémantiques séparent « ${a} » et « ${b} » entre les langues ?`);
  return tr(lang, `كيف ترتبط «${a}» بـ«${b}» من خلال علاقة «${relationLabel(lang, rel)}»؟`, `How does "${a}" connect to "${b}" through the "${relationLabel(lang, rel)}" relation?`, `Comment « ${a} » se relie-t-il à « ${b} » par la relation « ${relationLabel(lang, rel)} » ?`);
}

function buildQuestions(snapshot: Snapshot, entries: MatchEntry[], related: RelatedItem[], lang: Language): Question[] {
  const byPublic = new Map(snapshot.concepts.map((c) => [c.public_id, c]));
  const out: Question[] = [];
  const seen = new Set<string>();
  const push = (text: string, why: string) => {
    const clean = text.trim();
    if (!clean || seen.has(clean) || out.length >= 6) return;
    seen.add(clean);
    out.push({ text: clean, why });
  };

  // 1) Relation questions, using different relation types first.
  const pairs: Array<{ a: string; b: string; rel: string }> = [];
  for (const entry of entries) {
    for (const rel of entry.concept.relations ?? []) {
      if (rel.other_id === entry.concept.public_id) continue;
      const other = byPublic.get(rel.other_id);
      if (!other) continue;
      pairs.push({ a: entry.title, b: conceptTitle(other, lang), rel: rel.type });
    }
  }
  pairs.sort((x, y) => relationPriority(x.rel) - relationPriority(y.rel) || x.a.localeCompare(y.a, lang) || x.b.localeCompare(y.b, lang));
  const usedTypes = new Set<string>();
  const relationLimit = 4;
  for (const pair of pairs) {
    if (out.length >= relationLimit) break;
    if (usedTypes.has(pair.rel.toLowerCase())) continue;
    usedTypes.add(pair.rel.toLowerCase());
    const rel = relationLabel(lang, pair.rel);
    push(
      relationQuestion(lang, pair.a, pair.b, pair.rel),
      tr(lang, `من علاقة «${rel}» المنشورة بين «${pair.a}» و«${pair.b}».`, `From the published "${rel}" relation between "${pair.a}" and "${pair.b}".`, `De la relation publiée « ${rel} » entre « ${pair.a} » et « ${pair.b} ».`)
    );
  }
  for (const pair of pairs) {
    if (out.length >= relationLimit) break;
    const rel = relationLabel(lang, pair.rel);
    push(
      relationQuestion(lang, pair.a, pair.b, pair.rel),
      tr(lang, `من علاقة «${rel}» المنشورة بين «${pair.a}» و«${pair.b}».`, `From the published "${rel}" relation between "${pair.a}" and "${pair.b}".`, `De la relation publiée « ${rel} » entre « ${pair.a} » et « ${pair.b} ».`)
    );
  }

  // 2) Tag questions from real tags on the matched concepts.
  const tagGroups = new Map<string, { label: string; entries: MatchEntry[] }>();
  for (const entry of entries) {
    for (const tg of conceptTags(entry.concept, snapshot)) {
      const group = tagGroups.get(tg.key) ?? { label: tg.label, entries: [] };
      if (!group.entries.some((x) => x.concept.public_id === entry.concept.public_id)) group.entries.push(entry);
      tagGroups.set(tg.key, group);
    }
  }
  let tagCount = 0;
  for (const group of tagGroups.values()) {
    if (tagCount >= 2 || out.length >= 6) break;
    if (group.entries.length >= 2) {
      const a = group.entries[0]!.title;
      const b = group.entries[1]!.title;
      push(
        tr(lang, `ما الأسئلة المشتركة التي يفتحها وسم «${group.label}» بين «${a}» و«${b}»؟`, `What shared questions does the tag "${group.label}" open between "${a}" and "${b}"?`, `Quelles questions communes le mot-clé « ${group.label} » ouvre-t-il entre « ${a} » et « ${b} » ?`),
        tr(lang, `من الوسم المشترك «${group.label}» بين «${a}» و«${b}».`, `From the shared tag "${group.label}" between "${a}" and "${b}".`, `Du mot-clé partagé « ${group.label} » entre « ${a} » et « ${b} ».`)
      );
      tagCount += 1;
    } else if (group.entries.length === 1) {
      const a = group.entries[0]!.title;
      push(
        tr(lang, `كيف يمكن أن يوجّه وسم «${group.label}» دراسة «${a}»؟`, `How can the tag "${group.label}" guide the study of "${a}"?`, `Comment le mot-clé « ${group.label} » peut-il guider l’étude de « ${a} » ?`),
        tr(lang, `من الوسم «${group.label}» المرتبط بـ«${a}».`, `From the tag "${group.label}" linked to "${a}".`, `Du mot-clé « ${group.label} » lié à « ${a} ».`)
      );
      tagCount += 1;
    }
  }

  // 3) Deterministic fallbacks from the matched concepts themselves.
  if (entries.length >= 2) {
    const a = entries[0]!.title;
    const b = entries[1]!.title;
    push(
      tr(lang, `ما أوجه التشابه والاختلاف البحثية بين «${a}» و«${b}»؟`, `What are the research similarities and differences between "${a}" and "${b}"?`, `Quelles sont les ressemblances et différences de recherche entre « ${a} » et « ${b} » ?`),
      tr(lang, `من مقارنة المفهومين الأساسيين في المسار.`, `From comparing the two core concepts in the path.`, `De la comparaison des deux concepts de base du parcours.`)
    );
  }
  if (entries.length && out.length < 3) {
    const a = entries[0]!.title;
    push(
      tr(lang, `ما الأسس النظرية التي يقوم عليها تعريف «${a}»؟`, `What theoretical basis supports the definition of "${a}"?`, `Quel fondement théorique soutient la définition de « ${a} » ?`),
      tr(lang, `من التعريف المنشور لـ«${a}».`, `From the published definition of "${a}".`, `De la définition publiée de « ${a} ».`)
    );
    push(
      tr(lang, `ما الأدبيات التي يمكن أن توسّع تعريف «${a}»؟`, `Which literature can expand the definition of "${a}"?`, `Quelle littérature peut élargir la définition de « ${a} » ?`),
      tr(lang, `من المفهوم الأساسي في المسار.`, `From the core concept in the path.`, `Du concept de base du parcours.`)
    );
  }
  return out.slice(0, 6);
}

function readyTopics(snapshot: Snapshot, lang: Language, langQuery: string): string {
  const tags = [...snapshot.tags]
    .filter((tg) => (tg.concept_count ?? 0) > 0 && (tg.text ?? tg.label ?? "").trim())
    .sort((a, b) => (b.concept_count ?? 0) - (a.concept_count ?? 0) || String(a.text ?? a.label ?? "").localeCompare(String(b.text ?? b.label ?? ""), lang))
    .slice(0, 6);
  if (!tags.length) return "";
  return `<ul class="pv-compass-chips" data-compass-ready-topics>${tags.map((tg) => {
    const text = String(tg.text ?? tg.label ?? "").trim();
    const norm = tg.text_normalized ?? normalizeArabic(text);
    return `<li><a class="pv-chip" href="/compass?tag=${encodeURIComponent(norm)}${langQuery}">${esc(text)}</a></li>`;
  }).join("")}</ul>`;
}

function popularConcepts(snapshot: Snapshot, lang: Language, langQuery: string): string {
  const picks = [...snapshot.concepts]
    .sort((a, b) => (b.relations?.length ?? 0) - (a.relations?.length ?? 0) || a.public_id.localeCompare(b.public_id))
    .slice(0, 6);
  if (!picks.length) return "";
  return `<ul class="pv-compass-chips" data-compass-popular-concepts>${picks.map((c) => `<li><a class="pv-chip" href="/compass?concept=${esc(c.public_id)}${langQuery}">${esc(conceptTitle(c, lang))}</a></li>`).join("")}</ul>`;
}

function emptyStateHtml(lang: Language, snapshot: Snapshot, langQuery: string, message: string): string {
  const topics = readyTopics(snapshot, lang, langQuery);
  const concepts = popularConcepts(snapshot, lang, langQuery);
  return `<section class="pv-compass-empty" data-compass-empty role="status">
      <p><strong>${esc(message)}</strong></p>
      ${topics ? `<p class="pv-compass-suggest-head">${esc(tr(lang, "جرّب موضوعًا جاهزًا من الوسوم المنشورة:", "Try a ready topic from the published tags:", "Essayez un sujet prêt à partir des mots-clés publiés :"))}</p>${topics}` : ""}
      ${concepts ? `<p class="pv-compass-suggest-head">${esc(tr(lang, "أو ابدأ من مفهوم منشور:", "Or start from a published concept:", "Ou partez d’un concept publié :"))}</p>${concepts}` : ""}
      ${!topics && !concepts ? `<p class="pv-hint">${esc(tr(lang, "لا توجد مفاهيم أو وسوم منشورة بعد.", "No published concepts or tags yet.", "Aucun concept ni mot-clé publié pour le moment."))}</p>` : ""}
    </section>`;
}

function stepHead(lang: Language, num: number, id: string, title: string, doneLabel: string, todoLabel: string): string {
  return `<div class="pv-compass-step-head">
      <span class="pv-compass-step-num" aria-hidden="true">${num}</span>
      <h2>${esc(title)}</h2>
      <button type="button" class="pv-compass-done" data-compass-done="${esc(id)}" aria-pressed="false" data-done-label="${esc(doneLabel)}" data-todo-label="${esc(todoLabel)}">${esc(todoLabel)}</button>
    </div>`;
}

function whyHtml(lang: Language, text: string): string {
  return `<p class="pv-compass-why"><strong>${esc(tr(lang, "لماذا هذا هنا؟", "Why is this here?", "Pourquoi est-ce ici ?"))}</strong> ${esc(text)}</p>`;
}

export async function compassPage(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Use GET.", { status: 405, headers: { "content-type": "text/plain; charset=utf-8", allow: "GET, HEAD" } });
  }
  const lang = siteLanguage(request, url);
  const theme: Theme = siteTheme(request);
  const headers: Record<string, string> = { "cache-control": "private, no-store", vary: "Cookie" };
  const explicit = url.searchParams.get("lang");
  if (explicit === "ar" || explicit === "en" || explicit === "fr") headers["set-cookie"] = languageCookieHeader(lang);
  const langSuffix = lang === "ar" ? "" : `?lang=${lang}`;
  const langQuery = lang === "ar" ? "" : `&lang=${lang}`;

  const snapshot = await snap(env);
  if (!snapshot) {
    const busy = busyPage(lang, theme);
    return request.method === "HEAD" ? new Response(null, busy) : busy;
  }

  const qRaw = (url.searchParams.get("q") ?? "").trim().slice(0, 120);
  const conceptParam = (url.searchParams.get("concept") ?? "").trim().toUpperCase();
  const tagParamRaw = (url.searchParams.get("tag") ?? "").trim();
  const tagNormalized = tagParamRaw ? normalizeArabic(decodeURIComponent(tagParamRaw)) : "";

  type Mode = "start" | "query" | "concept" | "tag";
  let mode: Mode = "start";
  let topic = "";
  let focus: SnapshotConcept | null = null;
  let tagConcepts = new Set<string>();
  let errorMessage = "";
  let invalidQuery = false;

  if (conceptParam) {
    mode = "concept";
    const concept = /^SAL-CON-[0-9]{6}$/.test(conceptParam) ? snapshot.concepts.find((c) => c.public_id === conceptParam) : undefined;
    if (!concept) errorMessage = tr(lang, "المفهوم المطلوب غير منشور أو غير موجود.", "The requested concept is not published or does not exist.", "Le concept demandé n’est pas publié ou n’existe pas.");
    else {
      focus = concept;
      topic = conceptTitle(concept, lang);
    }
  } else if (tagParamRaw) {
    mode = "tag";
    const matched = snapshot.tags.find((tg) => (tg.text_normalized ?? normalizeArabic(tg.text ?? tg.label ?? "")) === tagNormalized);
    if (!matched || !tagNormalized) {
      errorMessage = tr(lang, "الوسم المطلوب غير موجود في البيانات المنشورة.", "The requested tag is not in the published data.", "Le mot-clé demandé n’est pas dans les données publiées.");
    } else {
      topic = String(matched.text ?? matched.label ?? tagParamRaw).trim();
      const tagId = matched.id;
      for (const tc of snapshot.tag_concepts) if (tc.tag_id === tagId) tagConcepts.add(tc.public_id);
      if (!tagConcepts.size) errorMessage = tr(lang, "هذا الوسم غير مرتبط بأي مفهوم منشور بعد.", "This tag is not linked to any published concept yet.", "Ce mot-clé n’est lié à aucun concept publié pour le moment.");
    }
  } else if (qRaw) {
    mode = "query";
    if ([...qRaw].length < 2) invalidQuery = true;
    else topic = qRaw;
  }

  const entries = mode === "start" || errorMessage || invalidQuery
    ? []
    : matchEntries(snapshot, topic, lang, langSuffix, focus, tagConcepts);

  const hasPath = entries.length > 0;
  const related = hasPath ? relatedItems(snapshot, entries, lang, langSuffix) : [];
  const sources = hasPath ? sourceItems(snapshot, entries, related, lang) : [];
  const questions = hasPath ? buildQuestions(snapshot, entries, related, lang) : [];

  const params = new URLSearchParams();
  if (mode === "query" && qRaw) params.set("q", qRaw);
  if (mode === "concept" && conceptParam) params.set("concept", conceptParam);
  if (mode === "tag" && tagParamRaw) params.set("tag", tagParamRaw);
  params.set("lang", lang);
  const shareUrl = `${url.origin}/compass?${params.toString()}`;
  const researchHref = mode === "concept"
    ? `/research?concept=${encodeURIComponent(conceptParam)}&lang=${lang}`
    : mode === "tag"
      ? `/research?tag=${encodeURIComponent(tagParamRaw)}&lang=${lang}`
      : `/research?q=${encodeURIComponent(topic)}&lang=${lang}`;

  const pathKey = mode === "concept" ? `concept:${conceptParam}` : mode === "tag" ? `tag:${tagNormalized}` : `q:${normalizeResearchText(topic) || topic}`;
  const doneLabel = tr(lang, "تمت الخطوة", "Step done", "Étape terminée");
  const todoLabel = tr(lang, "علّم الخطوة كمنجزة", "Mark step done", "Marquer l’étape terminée");

  const parts: string[] = [];
  parts.push(`<nav class="crumbs"><a href="/${lang === "ar" ? "" : "?lang=" + lang}">${esc(tr(lang, "الرئيسية", "Home", "Accueil"))}</a> / <span class="muted">${esc(tr(lang, "البوصلة", "Compass", "Boussole"))}</span>${topic && hasPath ? ` / <span class="muted">${esc(topic)}</span>` : ""}</nav>`);
  parts.push(`<section class="pv-compass-hero">
      <h1>${esc(tr(lang, "البوصلة: مسار إرشاد خطوة بخطوة", "Compass: a step-by-step guided path", "Boussole : un parcours guidé pas à pas"))}</h1>
      <p class="pv-dek">${esc(tr(lang, "أدخل موضوعًا أو اختر مفهومًا منشورًا، وستحصل على مسار مرتّب من بيانات SAL Gate المنشورة فقط: تعريفات، علاقات معتمدة، مصادر، وأسئلة بحثية. كل خطوة تقول لك لماذا هي هنا.", "Enter a topic or choose a published concept to get an ordered path built only from published SAL Gate data: definitions, approved relations, sources and research questions. Every step says why it is here.", "Saisissez un sujet ou choisissez un concept publié pour obtenir un parcours ordonné construit uniquement à partir des données publiées de SAL Gate : définitions, relations approuvées, sources et questions de recherche. Chaque étape indique pourquoi elle est là."))}</p>
      <form class="pv-research-form pv-compass-form" method="get" action="/compass" role="search">
        <label for="compass-q">${esc(tr(lang, "موضوع البحث أو الدراسة", "Research or study topic", "Sujet de recherche ou d’étude"))}</label>
        <input id="compass-q" name="q" type="search" minlength="2" maxlength="120" value="${esc(qRaw)}" placeholder="${esc(tr(lang, "مثال: المكتبات الرقمية", "Example: digital libraries", "Exemple : bibliothèques numériques"))}" autocomplete="off">
        ${lang === "ar" ? "" : `<input type="hidden" name="lang" value="${esc(lang)}">`}
        <button type="submit" class="pv-btn">${esc(tr(lang, "ابنِ المسار", "Build the path", "Construire le parcours"))}</button>
      </form>
    </section>`);

  if (mode === "start") {
    const topics = readyTopics(snapshot, lang, langQuery);
    const concepts = popularConcepts(snapshot, lang, langQuery);
    parts.push(`<section class="pv-compass-start" data-compass-start>
        <h2>${esc(tr(lang, "موضوعات جاهزة", "Ready topics", "Sujets prêts"))}</h2>
        <p class="pv-hint">${esc(tr(lang, "اختر وسمًا منشورًا أو مفهومًا منشورًا لتبدأ مسارًا فوريًا.", "Choose a published tag or a published concept to start a path right away.", "Choisissez un mot-clé publié ou un concept publié pour commencer un parcours immédiat."))}</p>
        ${topics || `<p class="pv-compass-empty" role="status">${esc(tr(lang, "لا توجد وسوم منشورة بعد.", "No published tags yet.", "Aucun mot-clé publié pour le moment."))}</p>`}
        ${concepts ? `<h2>${esc(tr(lang, "ابدأ من مفهوم منشور", "Start from a published concept", "Partir d’un concept publié"))}</h2>${concepts}` : ""}
      </section>`);
  } else if (errorMessage) {
    parts.push(`<div class="error-box" role="alert"><strong>${esc(errorMessage)}</strong></div>`);
    parts.push(emptyStateHtml(lang, snapshot, langQuery, tr(lang, "لم نجد مسارًا لهذا الاختيار.", "We could not find a path for this choice.", "Nous n’avons pas trouvé de parcours pour ce choix.")));
  } else if (invalidQuery) {
    parts.push(`<div class="error-box" role="alert"><strong>${esc(tr(lang, "اكتب حرفين على الأقل لبناء المسار.", "Type at least two letters to build the path.", "Saisissez au moins deux lettres pour construire le parcours."))}</strong></div>`);
    parts.push(emptyStateHtml(lang, snapshot, langQuery, tr(lang, "الموضوع قصير جدًا.", "The topic is too short.", "Le sujet est trop court.")));
  } else if (!hasPath) {
    parts.push(emptyStateHtml(lang, snapshot, langQuery, tr(lang, `لا توجد مفاهيم منشورة مطابقة لموضوع «${topic}».`, `No published concepts match the topic "${topic}".`, `Aucun concept publié ne correspond au sujet « ${topic} ».`)));
  } else {
    parts.push(`<section class="pv-compass-share" data-compass-share-section>
        <label for="compass-share-url">${esc(tr(lang, "رابط المسار", "Path link", "Lien du parcours"))}</label>
        <div class="pv-research-share-row">
          <input id="compass-share-url" class="pv-research-share-url" type="text" readonly value="${esc(shareUrl)}" data-compass-share-url="${esc(shareUrl)}">
          <button type="button" class="pv-btn-ghost" data-compass-share data-share-url="${esc(shareUrl)}" data-copied="${esc(tr(lang, "تم نسخ رابط المسار", "Path link copied", "Lien du parcours copié"))}" data-failed="${esc(tr(lang, "تعذّر نسخ الرابط", "Could not copy the link", "Impossible de copier le lien"))}">${esc(tr(lang, "نسخ رابط المسار", "Copy path link", "Copier le lien du parcours"))}</button>
          <span class="pv-research-copy-done" role="status" hidden>${esc(tr(lang, "تم نسخ رابط المسار", "Path link copied", "Lien du parcours copié"))}</span>
        </div>
      </section>`);

    parts.push(`<div class="pv-compass-progress" data-compass-progress>
        <p><strong><span data-compass-progress-done>0</span> / <span data-compass-progress-total>5</span></strong> ${esc(tr(lang, "خطوات مكتملة", "steps completed", "étapes terminées"))}</p>
        <div class="pv-compass-bar" aria-hidden="true"><i data-compass-bar></i></div>
        <button type="button" class="pv-btn-ghost" data-compass-reset>${esc(tr(lang, "ابدأ من جديد", "Start over", "Recommencer"))}</button>
      </div>`);

    parts.push(`<div class="pv-compass-path" data-compass data-compass-key="${esc(pathKey)}">`);

    // Step 1 — start here.
    const startItems = entries.map((entry) => {
      const def = entry.definition
        ? `<p class="pv-compass-def" lang="${esc(entry.definitionLang)}" dir="${entry.definitionLang === "ar" ? "rtl" : "ltr"}" data-compass-definition>${esc(entry.definition)}</p>`
        : `<p class="pv-compass-def pv-compass-missing">${esc(tr(lang, "لا يوجد تعريف منشور لهذا المفهوم.", "No published definition for this concept.", "Aucune définition publiée pour ce concept."))}</p>`;
      return `<li class="pv-compass-concept" data-compass-concept="${esc(entry.concept.public_id)}">
          <a href="${esc(entry.url)}" dir="auto">${esc(entry.title)}</a> <span class="pv-research-id">${esc(entry.concept.public_id)}</span>
          ${def}
        </li>`;
    }).join("");
    parts.push(`<section class="pv-compass-step" data-compass-step-id="start" data-compass-step="1">
        ${stepHead(lang, 1, "start", tr(lang, "ابدأ من هنا", "Start here", "Commencez ici"), doneLabel, todoLabel)}
        ${whyHtml(lang, tr(lang, `مفاهيم منشورة تطابق موضوع «${topic}» في التسميات أو الوسوم أو التعريفات.`, `Published concepts match the topic "${topic}" in labels, tags or definitions.`, `Des concepts publiés correspondent au sujet « ${topic} » dans les libellés, mots-clés ou définitions.`))}
        <ul class="pv-compass-concepts">${startItems}</ul>
      </section>`);

    // Step 2 — build the picture.
    const relatedHtml = related.length
      ? `<ul class="pv-compass-related">${related.map((rel) => `<li data-compass-related="${esc(rel.concept.public_id)}" data-compass-relation="${esc(rel.relType)}">
            <a href="${esc(rel.url)}" dir="auto">${esc(rel.title)}</a> <span class="pv-compass-rel-badge">${esc(relationLabel(lang, rel.relType))}</span> <span class="pv-research-id">${esc(rel.concept.public_id)}</span>
            <p class="pv-compass-why">${esc(tr(lang, `لماذا هذا هنا؟ علاقة «${relationLabel(lang, rel.relType)}» منشورة مع «${rel.fromTitle}».`, `Why is this here? A published "${relationLabel(lang, rel.relType)}" relation with "${rel.fromTitle}".`, `Pourquoi est-ce ici ? Relation publiée « ${relationLabel(lang, rel.relType)} » avec « ${rel.fromTitle} ».`))}</p>
          </li>`).join("")}</ul>`
      : `<p class="pv-compass-empty" role="status">${esc(tr(lang, "لا توجد علاقات منشورة مباشرة لهذه المفاهيم بعد.", "No direct published relations for these concepts yet.", "Aucune relation publiée directe pour ces concepts pour le moment."))}</p>`;
    parts.push(`<section class="pv-compass-step" data-compass-step-id="related" data-compass-step="2">
        ${stepHead(lang, 2, "related", tr(lang, "كوّن الصورة", "Build the picture", "Construisez le tableau"), doneLabel, todoLabel)}
        ${whyHtml(lang, tr(lang, "المفاهيم المرتبطة مباشرة من العلاقات المعتمدة المنشورة، مع نوع كل علاقة.", "Directly related concepts from published approved relations, with each relation type.", "Concepts directement liés par les relations approuvées publiées, avec le type de chaque relation."))}
        ${relatedHtml}
      </section>`);

    // Step 3 — read more.
    const sourcesHtml = sources.length
      ? `<ul class="pv-compass-sources">${sources.map((src) => {
          const meta = [src.author, src.year ? String(src.year) : "", sourceTypeLabel(lang, src.sourceType)].filter(Boolean).join(" · ");
          const loc = src.locator ? ` <span class="pv-compass-locator">${esc(src.locator)}</span>` : "";
          return `<li data-compass-source="${esc(src.id)}">
            <a href="/sources/${esc(src.id)}${esc(langSuffix)}" dir="auto">${esc(src.title)}</a>
            ${meta ? `<span class="pv-research-meta">${esc(meta)}</span>` : ""}${loc}
            ${src.url ? ` <a class="pv-research-open" href="${esc(src.url)}" target="_blank" rel="noopener">${esc(tr(lang, "فتح المصدر", "Open source", "Ouvrir la source"))}</a>` : ""}
            <p class="pv-compass-why">${esc(tr(lang, `لماذا هذا هنا؟ مصدر منشور يستشهد به ${src.citedBy.map((x) => `«${x}»`).join("، ")}.`, `Why is this here? A published source cited by ${src.citedBy.map((x) => `"${x}"`).join(", ")}.`, `Pourquoi est-ce ici ? Source publiée citée par ${src.citedBy.map((x) => `« ${x} »`).join(", ")}.`))}</p>
          </li>`;
        }).join("")}</ul>`
      : `<p class="pv-compass-empty" role="status">${esc(tr(lang, "لا توجد مصادر منشورة مرتبطة بهذه المفاهيم بعد.", "No published sources are linked to these concepts yet.", "Aucune source publiée n’est liée à ces concepts pour le moment."))}</p>`;
    parts.push(`<section class="pv-compass-step" data-compass-step-id="sources" data-compass-step="3">
        ${stepHead(lang, 3, "sources", tr(lang, "اقرأ أكثر", "Read more", "Lisez davantage"), doneLabel, todoLabel)}
        ${whyHtml(lang, tr(lang, "مصادر منشورة من مكتبة SAL Gate تستشهد بها المفاهيم في المسار.", "Published sources from the SAL Gate library cited by the concepts in the path.", "Sources publiées de la bibliothèque SAL Gate citées par les concepts du parcours."))}
        ${sourcesHtml}
        <p class="pv-compass-research-link"><a class="pv-btn" href="${esc(researchHref)}" data-compass-research-link>${esc(tr(lang, "افتح البحث في Research بنفس الموضوع", "Open Research with the same topic", "Ouvrir Research avec le même sujet"))}</a></p>
      </section>`);

    // Step 4 — try it yourself.
    const questionsHtml = questions.length
      ? `<ol class="pv-compass-questions">${questions.map((q) => `<li data-compass-question><p>${esc(q.text)}</p><p class="pv-compass-why">${esc(tr(lang, `لماذا هذا هنا؟ ${q.why}`, `Why is this here? ${q.why}`, `Pourquoi est-ce ici ? ${q.why}`))}</p></li>`).join("")}</ol>`
      : `<p class="pv-compass-empty" role="status">${esc(tr(lang, "لا توجد أسئلة كافية بعد.", "Not enough data for questions yet.", "Pas encore assez de données pour des questions."))}</p>`;
    parts.push(`<section class="pv-compass-step" data-compass-step-id="questions" data-compass-step="4">
        ${stepHead(lang, 4, "questions", tr(lang, "جرّب بنفسك", "Try it yourself", "Essayez vous-même"), doneLabel, todoLabel)}
        ${whyHtml(lang, tr(lang, "أسئلة بحثية ونقاط تفكير مبنية على علاقات ووسوم فعلية، مع تنويع أنواع العلاقات.", "Research questions and thinking points built from real relations and tags, using different relation types.", "Questions de recherche et points de réflexion construits à partir de relations et de mots-clés réels, en variant les types de relations."))}
        ${questionsHtml}
      </section>`);

    // Step 5 — next step.
    const primary = entries[0]!;
    const nextConcept = related[0] ?? null;
    const nextItems: string[] = [];
    if (nextConcept) {
      nextItems.push(`<li data-compass-next="concept"><a href="/compass?concept=${esc(nextConcept.concept.public_id)}${esc(langQuery)}">${esc(tr(lang, `افتح مسار «${nextConcept.title}»`, `Open the path for "${nextConcept.title}"`, `Ouvrir le parcours de « ${nextConcept.title} »`))}</a><p class="pv-compass-why">${esc(tr(lang, `لماذا هذا هنا؟ مفهوم مرتبط ظهر في خطوة «كوّن الصورة» عبر علاقة «${relationLabel(lang, nextConcept.relType)}».`, `Why is this here? A related concept from the "Build the picture" step through the "${relationLabel(lang, nextConcept.relType)}" relation.`, `Pourquoi est-ce ici ? Concept lié de l’étape « Construisez le tableau » par la relation « ${relationLabel(lang, nextConcept.relType)} ».`))}</p></li>`);
    }
    nextItems.push(`<li data-compass-next="cite"><a href="${esc(primary.url)}#pv-sec-cite">${esc(tr(lang, `استشهد بمفهوم «${primary.title}»`, `Cite the concept "${primary.title}"`, `Citer le concept « ${primary.title} »`))}</a><p class="pv-compass-why">${esc(tr(lang, "لماذا هذا هنا؟ بطاقة المفهوم فيها صيغ استشهاد جاهزة (APA 7 / MLA 9 / Chicago / Harvard / IEEE / BibTeX).", "Why is this here? The concept page has ready citation styles (APA 7 / MLA 9 / Chicago / Harvard / IEEE / BibTeX).", "Pourquoi est-ce ici ? La fiche du concept propose des styles de citation prêts (APA 7 / MLA 9 / Chicago / Harvard / IEEE / BibTeX)."))}</p></li>`);
    nextItems.push(`<li data-compass-next="atlas"><a href="/atlas${esc(langQuery)}">${esc(tr(lang, "استكشف الأطلس", "Explore the Atlas", "Explorer l’Atlas"))}</a><p class="pv-compass-why">${esc(tr(lang, "لماذا هذا هنا؟ شبكة العلاقات الكاملة بين المفاهيم المنشورة.", "Why is this here? The full relation network between published concepts.", "Pourquoi est-ce ici ? Le réseau complet des relations entre concepts publiés."))}</p></li>`);
    nextItems.push(`<li data-compass-next="tree"><a href="/tree/${esc(primary.concept.public_id)}${esc(langQuery)}">${esc(tr(lang, `موضع «${primary.title}» في الشجرة`, `Place of "${primary.title}" in the Tree`, `Place de « ${primary.title} » dans l’Arbre`))}</a><p class="pv-compass-why">${esc(tr(lang, "لماذا هذا هنا؟ موقع المفهوم بين الأعم والأخص في شجرة المعرفة.", "Why is this here? The concept's place between broader and narrower concepts in the knowledge tree.", "Pourquoi est-ce ici ? La place du concept entre plus large et plus étroit dans l’arbre des connaissances."))}</p></li>`);
    parts.push(`<section class="pv-compass-step" data-compass-step-id="next" data-compass-step="5">
        ${stepHead(lang, 5, "next", tr(lang, "الخطوة التالية", "Next step", "Étape suivante"), doneLabel, todoLabel)}
        ${whyHtml(lang, tr(lang, "اقتراحات تكمّل المسار من بيانات SAL Gate المنشورة: مفهوم آخر، استشهاد، أطلس أو شجرة.", "Suggestions that continue the path from published SAL Gate data: another concept, a citation, the Atlas or the Tree.", "Suggestions pour continuer le parcours à partir des données publiées de SAL Gate : un autre concept, une citation, l’Atlas ou l’Arbre."))}
        <ul class="pv-compass-next">${nextItems.join("")}</ul>
      </section>`);

    parts.push(`</div>`);
  }

  const body = `<div class="pv-wrap pv-research pv-compass">\n${parts.join("\n")}\n</div>`;
  const found = await currentUser(request, env);
  const html = document({
    title: `${tr(lang, "البوصلة", "Compass", "Boussole")} — SAL Gate`,
    description: tr(lang, "مسار إرشاد خطوة بخطوة مبني من بيانات SAL Gate المنشورة.", "A step-by-step guided path built from published SAL Gate data.", "Un parcours guidé pas à pas construit à partir des données publiées de SAL Gate."),
    canonical: `${url.origin}/compass`,
    robots: "index, follow",
    ogType: "website",
    body,
    lang,
    theme,
    user: found ? found.user : null,
    currentPath: "/compass"
  });
  const response = new Response(html, { status: 200, headers: { "content-type": "text/html; charset=utf-8", ...headers } });
  return request.method === "HEAD" ? new Response(null, response) : response;
}
