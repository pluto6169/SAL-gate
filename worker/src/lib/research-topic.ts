// Topic-driven term analysis for the research workspace. Search queries,
// relevance phrases and fallback translations come from the chosen topic
// itself (its title and terms), never from the SAL Gate glossary. The
// glossary is only matched separately for term links (research-workspace.ts).
// A small LIS lexicon gives deterministic Arabic -> English/French fallback
// terms when the free model is not available; AI-extracted terms are merged
// when present.

import { normalizeArabic } from "./arabic";
import { normalizeResearchText } from "./research";
import type { ResearchTerms } from "./prompts/research-ideation";

export const TOPIC_LEXICON: Array<{ ar: string; en: string; fr: string }> = [
  { ar: "النماذج اللغوية الكبيرة", en: "large language models", fr: "grands modèles de langue" },
  { ar: "النماذج اللغوية الكبرى", en: "large language models", fr: "grands modèles de langue" },
  { ar: "نموذج لغوي كبير", en: "large language model", fr: "grand modèle de langue" },
  { ar: "الذكاء الاصطناعي", en: "artificial intelligence", fr: "intelligence artificielle" },
  { ar: "الفهرسة الوصفية", en: "descriptive cataloging", fr: "catalogage descriptif" },
  { ar: "الوصف الببليوجرافي", en: "bibliographic description", fr: "description bibliographique" },
  { ar: "البيانات الوصفية", en: "metadata", fr: "métadonnées" },
  { ar: "الميتاداتا", en: "metadata", fr: "métadonnées" },
  { ar: "البيانات الببليوجرافية", en: "bibliographic data", fr: "données bibliographiques" },
  { ar: "رؤوس الموضوعات", en: "subject headings", fr: "vedettes-matière" },
  { ar: "الفهرس العربي الموحد", en: "Arabic Union Catalog", fr: "catalogue arabe unifié" },
  { ar: "مارك 21", en: "MARC 21", fr: "MARC 21" },
  { ar: "مارك21", en: "MARC 21", fr: "MARC 21" },
  { ar: "MARC21", en: "MARC 21", fr: "MARC 21" },
  { ar: "معيار", en: "standard", fr: "norme" },
  { ar: "المكتبات الجامعية", en: "university libraries", fr: "bibliothèques universitaires" },
  { ar: "المكتبات العامة", en: "public libraries", fr: "bibliothèques publiques" },
  { ar: "المكتبات الرقمية", en: "digital libraries", fr: "bibliothèques numériques" },
  { ar: "المستودعات الرقمية", en: "digital repositories", fr: "dépôts numériques" },
  { ar: "الفهرسة", en: "cataloging", fr: "catalogage" },
  { ar: "الفهرس", en: "catalog", fr: "catalogue" },
  { ar: "الفهارس", en: "catalogs", fr: "catalogues" },
  { ar: "التصنيف", en: "classification", fr: "classification" },
  { ar: "التكشيف", en: "indexing", fr: "indexation" },
  { ar: "الاستخلاص", en: "abstracting", fr: "analyse documentaire" },
  { ar: "خدمات المعلومات", en: "information services", fr: "services d'information" },
  { ar: "الإعارة", en: "lending", fr: "prêt" },
  { ar: "الرقمنة", en: "digitization", fr: "numérisation" },
  { ar: "الوثائق", en: "documents", fr: "documents" },
  { ar: "الأرشيف", en: "archives", fr: "archives" },
  { ar: "التراث", en: "heritage", fr: "patrimoine" },
  { ar: "الوصول الحر", en: "open access", fr: "accès ouvert" },
  { ar: "البيانات المترابطة", en: "linked data", fr: "données liées" },
  { ar: "جودة", en: "quality", fr: "qualité" },
  { ar: "تقييم", en: "evaluation", fr: "évaluation" },
  { ar: "استخدام", en: "use", fr: "utilisation" },
  { ar: "إنشاء", en: "generation", fr: "génération" },
  { ar: "أثر", en: "impact", fr: "impact" },
  { ar: "دور", en: "role", fr: "rôle" },
  { ar: "واقع", en: "current state", fr: "état actuel" },
  { ar: "تحديات", en: "challenges", fr: "défis" },
  { ar: "المهارات", en: "skills", fr: "compétences" },
  { ar: "المستخدمين", en: "users", fr: "usagers" },
  { ar: "الباحثين", en: "researchers", fr: "chercheurs" },
];

// Words too generic to decide relevance alone.
export const GENERIC_TOPIC_TOKENS = new Set([
  "تقييم", "استخدام", "دراسة", "بحث", "مجلة", "المكتبات", "مكتبات", "الجامعية", "جامعية",
  "العامة", "عامة", "الوطنية", "وطنية", "أثر", "دور", "واقع", "تحديات", "تطوير", "تطبيق", "معيار", "إنشاء", "خدمات",
  "في", "من", "على", "عن", "إلى", "الى", "مع", "وفق", "حسب", "خلال", "بين", "أو", "او", "ثم",
  "هذا", "هذه", "التي", "الذي", "ما", "هل", "كيف", "لمدة", "لدى", "عبر", "نحو", "ضمن"
].map((w) => normalizeResearchText(w)).filter(Boolean));

// Setting-only phrases (libraries / repositories) do not pass a record on
// their own; a domain phrase (metadata, MARC 21, LLM, digitization, ...) must.
export const SETTING_PHRASES = ["المكتبات الجامعية", "المكتبات العامة", "المكتبات الرقمية", "المستودعات الرقمية", "المكتبات", "مكتبة"];
const DOMAIN_EN_RE = /metadata|marc|catalog|language model|llm|digitiz|lending|loan|repositor|index|classif|descriptive|bibframe|\brda\b|aacr|subject heading|authorit/i;
const DOMAIN_AR_RE = /بيانات الوصفية|الميتاداتا|الفهرسة|الفهرس|فهارس|مارك|رؤوس الموضوعات|النماذج اللغوية|نموذج لغوي|الذكاء الاصطناعي|الرقمنة|الإعارة|المستودعات|الوصف الببليوجرافي/i;
// Library / cataloguing / bibliographic context for broad domain words that
// are not enough on their own (AI, LLM, digitization, lending, bare "index").
const LIBRARY_CONTEXT_RE = /مكتب|مطالع|مستفيد|مخطوط|مستودع|ببليوجراف|وثائق|ارشيف|أرشيف|اثناء النشر|فهرسه تصنيف|انكلو|انجلو|\baacr\d*|\brda\b|مارك|\bmarc(?:21)?\b|ديوى|ديوي|رؤوس الموضوعات|\blibrar\w*|\blending\b|\bloan\w*|\bdigitiz\w*|\bcatalog\w*|\bindexing\b|\bbibliograph\w*|\bthesaur\w*|\bsubject heading\w*|\bbibframe\b/i;

export function hasArabic(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

function norm(text: string): string {
  return normalizeResearchText(text).toLowerCase();
}

export function translateTopic(topic: string, lang: "en" | "fr" | "ar"): string {
  if (lang === "ar") return topic;
  let out = topic;
  const sorted = [...TOPIC_LEXICON].sort((a, b) => b.ar.length - a.ar.length);
  for (const entry of sorted) {
    const re = new RegExp(entry.ar.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    out = out.replace(re, ` ${entry[lang]} `);
  }
  // Drop remaining Arabic words (not translated), keep Latin/numbers.
  out = out
    .replace(/[\u0600-\u06FF]+/g, " ")
    .replace(/[،؛:：؟?]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s\-—]+|[\s\-—]+$/g, "")
    .trim();
  return out;
}

function topicTokens(topic: string): string[] {
  const out: string[] = [];
  for (const raw of topic.normalize("NFC").split(/[^\p{L}\p{N}]+/u)) {
    const token = raw.trim();
    if (!token) continue;
    const n = norm(token);
    if (n.length < 3 || GENERIC_TOPIC_TOKENS.has(n)) continue;
    if (!out.includes(token)) out.push(token);
  }
  return out;
}

export interface TopicAnalysis {
  ar: string[];
  en: string[];
  fr: string[];
  phrases: string[]; // normalized multi-word/short phrases for relevance
  corePhrases: string[]; // strict domain phrases (metadata, MARC, cataloging, ...)
  arabicDomainQueries: string[]; // raw Arabic domain phrases for repository/DOAJ searches
  tokens: string[]; // normalized topical tokens
  coreAr: string;
  coreEn: string;
  coreFr: string;
  libraryContext: boolean;
  source: "ai" | "cache" | "template";
}

// Build topic-driven terms. `aiTerms` (from the model) are merged with the
// deterministic lexicon/token extraction; `extraKeywords` come from the
// chosen direction (if any).
export function analyzeTopicTerms(
  topic: string,
  aiTerms: ResearchTerms | null,
  extraKeywords: { ar?: string[]; en?: string[] } = {}
): TopicAnalysis {
  const source: TopicAnalysis["source"] = aiTerms?.source === "ai" ? "ai" : aiTerms?.source === "cache" ? "cache" : "template";
  const topicNorm = norm(topic);
  const ar: string[] = [];
  const en: string[] = [];
  const fr: string[] = [];
  const add = (list: string[], value: string, max = 8) => {
    const v = value.replace(/\s+/g, " ").trim();
    if (v.length >= 2 && !list.includes(v) && list.length < max) list.push(v);
  };
  const sourceTokens = topicTokens(topic);
  if (aiTerms) {
    for (const t of aiTerms.ar) {
      const words = t.trim().split(/\s+/).length;
      // Keep meaningful Arabic search terms, but do not scatter single common
      // words (النماذج / اللغوية / المكتبات) that ruin relevance precision.
      if (words >= 2 || (t.trim().length >= 6 && !GENERIC_TOPIC_TOKENS.has(norm(t)))) add(ar, t);
    }
    for (const t of aiTerms.en) add(en, t);
    for (const t of aiTerms.fr) add(fr, t);
  }
  for (const t of extraKeywords.ar ?? []) add(ar, t);
  for (const t of extraKeywords.en ?? []) add(en, t);
  // Lexicon phrases actually present in the topic.
  const lexiconHits: Array<{ ar: string; en: string; fr: string }> = [];
  for (const entry of TOPIC_LEXICON) {
    if (entry.ar.length >= 3 && topicNorm.includes(norm(entry.ar))) {
      lexiconHits.push(entry);
      add(ar, entry.ar);
      add(en, entry.en);
      add(fr, entry.fr);
    }
  }
  for (const tok of sourceTokens) {
    add(ar, tok, 10);
    // Translate single token if lexicon has it; otherwise keep Arabic token only.
    const hit = TOPIC_LEXICON.find((x) => norm(x.ar) === norm(tok));
    if (hit) { add(en, hit.en); add(fr, hit.fr); }
  }
  // English translations of the whole topic as a fallback phrase.
  const wholeEn = translateTopic(topic, "en");
  const wholeFr = translateTopic(topic, "fr");
  if (wholeEn && !en.length) add(en, wholeEn);
  if (wholeFr && !fr.length) add(fr, wholeFr);

  const arabicDomainQueries: string[] = [];
  const coreAr = (arabicDomainQueries.slice(0, 2).join(" ") || lexiconHits.slice(0, 2).map((x) => x.ar).join(" ") || sourceTokens.slice(0, 3).join(" ") || topic).slice(0, 120);
  const coreEn = (lexiconHits.slice(0, 2).map((x) => x.en).join(" ") || (wholeEn || ar.slice(0, 2).join(" ")) || topic).slice(0, 120);
  const coreFr = (lexiconHits.slice(0, 2).map((x) => x.fr).join(" ") || (wholeFr || en.slice(0, 2).join(" ")) || topic).slice(0, 120);

  // Strict core phrases: topic domain lexicon hits (excluding setting-only
  // phrases) + filtered AI terms + English equivalents + closely related
  // domain concepts (MARC/LLM direction -> metadata & cataloging). These decide
  // whether a fetched record is really on-topic.
  const corePhrases = new Set<string>();
  const addDomainAr = (raw: string, en?: string) => {
    const n = norm(raw);
    if (n.length < 4 || settingNorms.has(n) || GENERIC_TOPIC_TOKENS.has(n)) return;
    corePhrases.add(n);
    if (en) { const e = norm(en); if (e.length >= 4) corePhrases.add(e); }
    if (!arabicDomainQueries.some((q) => norm(q) === n)) arabicDomainQueries.push(raw);
  };
  const settingNorms = new Set(SETTING_PHRASES.map(norm));
  for (const hit of lexiconHits) {
    addDomainAr(hit.ar, hit.en);
    if (hit.ar.includes("مارك")) {
      corePhrases.add("marc21"); corePhrases.add("marc 21");
    }
    if (hit.ar.includes("النماذج")) {
      corePhrases.add("نماذج اللغه الكبيره"); corePhrases.add("نماذج لغويه كبيره"); corePhrases.add("نماذج اللغويه الكبيره");
    }
  }
  // Related domain synonyms: only for clearly related LIS domains.
  const coreJoined = [...corePhrases].join(" ");
  if (/marc|مارك/.test(coreJoined)) {
    addDomainAr("البيانات الوصفية", "metadata");
    addDomainAr("الفهرسة الوصفية", "descriptive cataloging");
    addDomainAr("الفهرسة", "cataloging");
    addDomainAr("مارك 21", "marc 21");
    addDomainAr("مارك21");
    addDomainAr("الميتاداتا", "metadata");
    addDomainAr("الوصف الببليوجرافي", "bibliographic description");
    addDomainAr("الفهرسة الآلية", "automated cataloging");
    addDomainAr("الفهرسة الموضوعية", "subject cataloging");
    addDomainAr("الفهرس", "catalog");
    addDomainAr("الفهارس", "catalogs");
    addDomainAr("رؤوس الموضوعات", "subject headings");
    addDomainAr("الفهرس العربي الموحد", "arabic union catalog");
    addDomainAr("التكشيف", "indexing");
    addDomainAr("البيانات المترابطة", "linked data");
    corePhrases.add("marc21"); corePhrases.add("marc 21"); corePhrases.add("مارك21"); corePhrases.add("metadata");
  }
  if (/نماذج لغويه|نماذج اللغه|نماذج اللغويه|large language/.test(coreJoined)) {
    addDomainAr("النماذج اللغوية الكبيرة", "large language models");
    addDomainAr("نماذج اللغة الكبيرة", "large language models");
    corePhrases.add("llm"); corePhrases.add("llms"); corePhrases.add("large language models");
  }
  // Topic bigrams from the title itself, only when the lexicon found no
  // domain phrase (prevents generic bigrams like «زمن انتظار» from passing).
  const rawTokens = topic.normalize("NFC").split(/[^\p{L}\p{N}]+/u).map((t) => norm(t)).filter((t) => t.length >= 3 && !GENERIC_TOPIC_TOKENS.has(t));
  if (!lexiconHits.some((h) => !settingNorms.has(norm(h.ar)) && !GENERIC_TOPIC_TOKENS.has(norm(h.ar)))) {
    for (let i = 0; i + 1 < rawTokens.length; i += 1) {
      const a = rawTokens[i]!, b = rawTokens[i + 1]!;
      if (GENERIC_TOPIC_TOKENS.has(a) || GENERIC_TOPIC_TOKENS.has(b)) continue;
      const bg = `${a} ${b}`;
      if (!settingNorms.has(bg)) corePhrases.add(bg);
    }
    if (rawTokens.length >= 2) {
      const own = rawTokens.slice(0, 3).join(" ");
      if (own.length >= 5) corePhrases.add(own);
    }
  }
  for (const t of [...(aiTerms?.ar ?? []), ...(aiTerms?.en ?? [])]) {
    const n = norm(t);
    if (n.length < 4) continue;
    const domain = /[\u0600-\u06FF]/.test(t) ? DOMAIN_AR_RE.test(t) : DOMAIN_EN_RE.test(t);
    if (!domain || settingNorms.has(n) || GENERIC_TOPIC_TOKENS.has(n)) continue;
    if (n.includes(" ") || n.length >= 6) corePhrases.add(n);
  }

  const phrases = new Set<string>();
  for (const hit of lexiconHits) {
    const n = norm(hit.ar);
    if (n.length >= 4) phrases.add(n);
  }
  for (const t of ar) { const n = norm(t); if (n.length >= 4) phrases.add(n); }
  for (const t of en) { const n = norm(t); if (n.length >= 4) phrases.add(n); }
  const tokens = new Set<string>();
  for (const t of [...ar, ...sourceTokens]) {
    for (const part of norm(t).split(" ")) {
      if (part.length >= 3 && !GENERIC_TOPIC_TOKENS.has(part)) tokens.add(part);
    }
  }
  // Does the topic explicitly mention a library/repository setting? If yes,
  // broad metadata/cataloguing words need library context in the record too.
  const settingNormsFinal = new Set(SETTING_PHRASES.map(norm));
  const libraryContext = /مكتب|مستودع/.test(topic) || lexiconHits.some((h) => settingNormsFinal.has(norm(h.ar)));
  return {
    ar: ar.length ? ar : [topic],
    en: en.length ? en : [topic],
    fr: fr.length ? fr : (en.length ? en : [topic]),
    phrases: [...phrases].slice(0, 30),
    corePhrases: [...corePhrases].slice(0, 24),
    arabicDomainQueries: arabicDomainQueries.slice(0, 16),
    tokens: [...tokens].slice(0, 30),
    coreAr, coreEn, coreFr, libraryContext, source
  };
}

// Template term extraction (when no model output exists yet).
export function templateTerms(topic: string): ResearchTerms {
  const a = analyzeTopicTerms(topic, null);
  return { ar: a.ar.slice(0, 8), en: a.en.slice(0, 8), fr: a.fr.slice(0, 6), source: "template" };
}

// Relevance gate for fetched records: topic-driven, Arabic-aware, and
// tolerant of inflections. A record passes when a topic phrase occurs in its
// title/venue, OR at least two distinct topical tokens occur, OR two topical
// tokens occur with one of them rare (length >= 6). Generic words such as
// "libraries" or "study" do not pass a record on their own.
export function isTopicRelevant(work: { title: string; venue?: string | null }, analysis: { phrases?: string[]; corePhrases?: string[]; tokens?: string[]; libraryContext?: boolean }): boolean {
  const hay = norm(`${work.title} ${work.venue ?? ""}`);
  if (!hay) return false;
  const padded = ` ${hay} `;
  const compactHay = hay.replace(/\s+/g, "");
  const matchesPhrase = (p: string) => {
    if (!p) return false;
    const compact = p.replace(/\s+/g, "");
    return padded.includes(` ${p} `) || (p.length >= 7 && hay.includes(p)) || (compact.length >= 6 && compactHay.includes(compact));
  };
  const core = (analysis.corePhrases ?? []).map(norm).filter((p) => p.length >= 4);
  // Strict mode: a domain phrase from the topic must occur in title/venue.
  if (core.length) {
    const hits = core.filter(matchesPhrase);
    if (!hits.length) return false;
    const AMBIGUOUS = new Set([
      "اعاره", "رقمنه", "ميتاداتا", "ببليوجرافي",
      "نماذج لغويه كبيره", "نماذج اللغه الكبيره", "نماذج اللغويه الكبيره", "نماذج لغه كبيره",
      "ذكاء اصطناعي", "llm", "llms", "large language models", "artificial intelligence", "ai",
      "digitization", "lending", "فهرس", "فهارس", "فهرسه"
    ]);
    // A metadata-only match is too broad when the topic is tied to a library
    // setting (e.g. inscriptions/photos metadata is not MARC/cataloguing).
    if (analysis.libraryContext) AMBIGUOUS.add("بيانات وصفيه");
    if (hits.some((p) => !AMBIGUOUS.has(p))) return true;
    // Metadata + cataloguing/MARC together is already a clear LIS match even
    // when the title does not repeat a library word (e.g. a metadata-quality
    // study of scholarly journals).
    const catalogHit = hits.some((p) => /فهرس|فهارس|catalog/.test(p));
    const metadataHit = hits.some((p) => /بيانات وصفيه|ميتاداتا|مارك|marc|metadata/.test(p));
    if (catalogHit && metadataHit) return true;
    // Words like «الإعارة» (fiqh loan, Lend-Lease law), «الرقمنة», a lone
    // «ميتاداتا», bare «الفهرسة» (hadith isnad indexes) or AI/LLM papers
    // outside libraries are too broad alone. Require a library/cataloguing/
    // bibliographic context word in the record (title or venue).
    return LIBRARY_CONTEXT_RE.test(hay);
  }
  // Unknown topics without lexicon/AI domain phrases: require several topical
  // tokens (one rare) instead of a single generic word.
  let topicalHits = 0;
  let rareHit = false;
  for (const token of (analysis.tokens ?? []).map(norm)) {
    if (token.length < 4) continue;
    if (padded.includes(` ${token} `) || (token.length >= 5 && hay.includes(token))) {
      topicalHits += 1;
      if (token.length >= 6) rareHit = true;
    }
  }
  return (topicalHits >= 2 && rareHit) || topicalHits >= 3;
}
