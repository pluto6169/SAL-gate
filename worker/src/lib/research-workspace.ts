// Research workspace inside Hypatia: deterministic dialogue state machine,
// real SAL Gate concept extraction, Boolean search strategies, project
// outputs (Profile, Brief, Concept Map, Literature Collection, Search
// Strategy, Research Plan), research memory and search reproducibility.
// Projects live in D1 research_projects (data_json). No AI key needed and no
// invented records: every literature row comes from the verified providers in
// research-sources.ts.

import { normalizeArabic } from "./arabic";
import { normalizeResearchText } from "./research";
import { snap, labelIn, definitionIn } from "./snapshot-read";
import type { Snapshot, SnapshotConcept } from "./snapshot";
import type { Language } from "./i18n";
import type { Env } from "../types";
import {
  EXTERNAL_SOURCES,
  PROVIDER_LABELS,
  fetchWorkspaceLiterature,
  type LiteratureQuery,
  type LiteratureResult,
  type ProviderRun,
  type Work
} from "./research-sources";
import {
  applyScreeningDecision,
  buildEvidenceGraph,
  buildMethodologyAdvice,
  formatMethodologyReply,
  isMethodologyQuestion,
  methodologyPrompt,
  normalizeScreening,
  type EvidenceGraph,
  type MethodologyAdvice,
  type ScreeningMap
} from "./research-advanced";
import {
  runBriefStep,
  runDirectionsStep,
  runTermsStep,
  type AiStepRecord
} from "./research-ai";
import {
  GENERIC_TOPIC_TOKENS,
  analyzeTopicTerms,
  templateTerms,
  translateTopic,
  type TopicAnalysis
} from "./research-topic";
import {
  approachLabel,
  formatLabel,
  type IdeationDirection,
  type ResearchTerms
} from "./prompts/research-ideation";

export type Stage = "start_topics" | "questions" | "topics" | "done";

export interface ResearchConcept {
  id: string;
  url: string;
  ar: string;
  en: string;
  fr: string;
  labels: Array<{ lang: string; text: string }>;
  approved: boolean | null; // research memory: null undecided, true adopted, false removed
}

export interface SearchQuery {
  database: string;
  provider: string;
  query: string;
  note: string;
  kind: "database" | "external";
  url?: string;
}

export interface SearchLogEntry {
  query: string;
  provider: string;
  sources: string[];
  filters: { language: string; page_size: number };
  executed_at: string;
  result_count: number;
}

export interface ProjectPlanStep { id: string; text: string; done: boolean }
export interface ProjectBrief { idea: string; problem: string; questions: string[]; objectives: string[] }
export interface ProjectProfile {
  topic: string;
  title: string;
  scope: { subject: string; technology: string; standard: string; setting: string; geography_time: string };
  discovery_plan: string[];
  outputs: string[];
}

export interface StudyDecision { decision: "selected" | "rejected"; at: string }
export interface EditEntry { at: string; what: string; from: string; to: string }

export interface ResearchProject {
  id: string;
  user_id: string;
  lang: Language;
  created_at: string;
  updated_at: string;
  stage: Stage;
  topic: string;
  answers: string[];
  proposed_topics: string[];
  chosen_topic: string;
  title_override: string;
  concepts: ResearchConcept[];
  queries: SearchQuery[];
  literature: Work[];
  providers: ProviderRun[];
  literature_fetched_at: string | null;
  literature_elapsed_ms: number | null;
  searches: SearchLogEntry[];
  memory: {
    terms_adopted: string[];
    terms_removed: string[];
    studies: Record<string, StudyDecision>;
    edits: EditEntry[];
    notes: Array<{ at: string; text: string }>;
  };
  plan: ProjectPlanStep[];
  profile: ProjectProfile;
  brief: ProjectBrief;
  // Model-assisted ideation (max 3 calls per project) and topic-driven search terms.
  directions: IdeationDirection[];
  search_terms: ResearchTerms | null;
  glossary_not_found: string[];
  ai_calls: number;
  ai_steps: Record<string, AiStepRecord>;
  // Literature screening decisions, evidence graph and methodology advisor.
  screening: ScreeningMap;
  evidence_graph: EvidenceGraph | null;
  methodology_advisor: MethodologyAdvice | null;
  deferred: { literature_screening: boolean; evidence_graph: boolean; methodology_advisor: boolean };
}

// --- D1 --------------------------------------------------------------------
interface ProjectRow { id: string; user_id: string; data_json: string; created_at: string; updated_at: string }

export async function getProject(env: Env, id: string): Promise<ResearchProject | null> {
  try {
    const row = await env.DB.prepare("SELECT id, user_id, data_json, created_at, updated_at FROM research_projects WHERE id = ?").bind(id).first<ProjectRow>();
    if (!row) return null;
    return normalizeProject(JSON.parse(row.data_json) as ResearchProject);
  } catch { return null; }
}

// Older saved projects used placeholder shapes (screening was an array).
// Keep all existing data and fill only the missing advanced fields.
function normalizeProject(p: ResearchProject): ResearchProject {
  p.screening = normalizeScreening(p.screening);
  if (p.evidence_graph === undefined) p.evidence_graph = null;
  if (p.methodology_advisor === undefined) p.methodology_advisor = null;
  if (!Array.isArray(p.directions)) p.directions = [];
  if (p.search_terms === undefined) p.search_terms = null;
  if (!Array.isArray(p.glossary_not_found)) p.glossary_not_found = [];
  if (typeof p.ai_calls !== "number") p.ai_calls = 0;
  if (!p.ai_steps || typeof p.ai_steps !== "object") p.ai_steps = {};
  if (!p.memory || typeof p.memory !== "object") p.memory = { terms_adopted: [], terms_removed: [], studies: {}, edits: [], notes: [] };
  p.memory.studies = p.memory.studies && typeof p.memory.studies === "object" ? p.memory.studies : {};
  p.memory.edits = Array.isArray(p.memory.edits) ? p.memory.edits : [];
  p.memory.notes = Array.isArray(p.memory.notes) ? p.memory.notes : [];
  p.deferred = { literature_screening: false, evidence_graph: false, methodology_advisor: false };
  return p;
}

export async function saveProject(env: Env, project: ResearchProject): Promise<void> {
  project.updated_at = new Date().toISOString();
  await env.DB.prepare("INSERT INTO research_projects (id, user_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at")
    .bind(project.id, project.user_id, JSON.stringify(project), project.created_at, project.updated_at).run();
}

export async function listProjects(env: Env, userId: string): Promise<Array<{ id: string; topic: string; stage: Stage; updated_at: string; lang: string }>> {
  try {
    const res = await env.DB.prepare("SELECT id, data_json, updated_at FROM research_projects WHERE user_id = ? ORDER BY updated_at DESC LIMIT 30").bind(userId).all<{ id: string; data_json: string; updated_at: string }>();
    const out: Array<{ id: string; topic: string; stage: Stage; updated_at: string; lang: string }> = [];
    for (const row of res.results ?? []) {
      try {
        const p = JSON.parse(row.data_json) as ResearchProject;
        out.push({ id: p.id, topic: p.chosen_topic || p.topic, stage: p.stage, updated_at: row.updated_at, lang: p.lang });
      } catch { /* skip broken row */ }
    }
    return out;
  } catch { return []; }
}

function newProjectId(): string {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  const d = new Date();
  const ym = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  return `RP-${ym}-${rand}`;
}

// --- Text helpers ----------------------------------------------------------
function tr(lang: Language, ar: string, en: string, fr: string): string { return lang === "en" ? en : lang === "fr" ? fr : ar; }

export function cleanTopicText(raw: string): string {
  return raw
    .replace(/^\s*(?:\d+[.)\-:]|[-•*])\s*/u, "")
    .replace(/^["'«»“”]+|["'«»“”]+$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
}

// --- SAL Gate concept extraction (real snapshot labels only) ---------------
// Hint aliases map topic vocabulary (ar/en/fr) to a snapshot concept. The
// concept id, URL and labels always come from the live snapshot.
const CONCEPT_HINTS: Array<{ key: string; aliases: string[] }> = [
  { key: "ai", aliases: ["الذكاء الاصطناعي", "الذكاء الإصطناعي", "artificial intelligence", "intelligence artificielle"] },
  { key: "llm", aliases: ["النماذج اللغوية الكبيرة", "نموذج لغوي كبير", "النموذج اللغوي الكبير", "large language models", "large language model", "llm", "llms", "grands modèles de langue", "grand modèle de langue", "modèles de langue"] },
  { key: "desc_catalog", aliases: ["الفهرسة الوصفية", "الوصف الببليوجرافي", "descriptive cataloging", "descriptive cataloguing", "catalogage descriptif"] },
  { key: "marc21", aliases: ["مارك 21", "مارك21", "marc 21", "marc21", "marc"] },
  { key: "metadata", aliases: ["البيانات الوصفية", "البيانات الببليوجرافية", "metadata", "métadonnées", "metadonnees"] }
];
const CONCEPT_ORDER = ["ai", "llm", "desc_catalog", "marc21", "metadata"];

function normLabel(text: string): string {
  return normalizeArabic(text).replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim();
}

function conceptLabel(c: SnapshotConcept, lang: string): string {
  const labels = c.labels ?? [];
  const pref = labels.find((l) => l.lang === lang && l.type === "preferred") ?? labels.find((l) => l.lang === lang);
  return pref?.text?.trim() ?? "";
}

function matchHint(snapshot: Snapshot, aliases: string[]): SnapshotConcept | null {
  const needles = aliases.map(normLabel).filter((n) => n.length >= 2);
  let best: { c: SnapshotConcept; score: number } | null = null;
  for (const c of snapshot.concepts) {
    let score = 0;
    for (const l of c.labels ?? []) {
      const ln = normLabel(l.text_normalized ?? l.text ?? "");
      if (!ln) continue;
      for (const n of needles) {
        if (ln === n) score = Math.max(score, 5);
        else if (n.length >= 4 && (ln.includes(n) || n.includes(ln))) score = Math.max(score, 3);
      }
    }
    if (score > 0 && (!best || score > best.score || (score === best.score && c.public_id < best.c.public_id))) best = { c, score };
  }
  return best && best.score >= 3 ? best.c : null;
}

function toResearchConcept(c: SnapshotConcept): ResearchConcept {
  const ar = conceptLabel(c, "ar");
  const en = conceptLabel(c, "en");
  const fr = conceptLabel(c, "fr");
  return {
    id: c.public_id,
    url: c.canonical_url || `/c/${c.public_id}`,
    ar: ar || labelIn(c, "ar") || c.page_title,
    en: en || labelIn(c, "en"),
    fr: fr || labelIn(c, "fr"),
    labels: (c.labels ?? []).map((l) => ({ lang: l.lang, text: l.text })),
    approved: null
  };
}

// Glossary matching: helps with term links ONLY when the topic text really
// contains a published SAL Gate label. The topic itself drives search and
// ideation; unmatched topic terms are reported plainly to the researcher.
function matchHintInTopic(snapshot: Snapshot, aliases: string[], topicNorm: string): SnapshotConcept | null {
  // The topic must mention one of this hint's aliases; then the snapshot
  // alias table resolves the real SAL Gate concept (e.g. Arabic plural topic
  // wording -> singular/English published label).
  const mentioned = aliases.map(normLabel).some((n) => n.length >= 3 && topicNorm.includes(n));
  if (!mentioned) return null;
  return matchHint(snapshot, aliases);
}

export interface GlossaryMatch { concepts: ResearchConcept[]; not_found: string[] }

export function glossaryMatch(snapshot: Snapshot | null, topic: string): GlossaryMatch {
  if (!snapshot) return { concepts: [], not_found: [] };
  const topicNorm = normLabel(topic);
  const found = new Map<string, SnapshotConcept>();
  for (const hint of CONCEPT_HINTS) {
    const c = matchHintInTopic(snapshot, hint.aliases, topicNorm);
    if (c) found.set(hint.key, c);
  }
  // Related glossary links only when the parent concept itself matched in the
  // topic: LLM -> AI, and metadata + MARC 21 -> descriptive cataloging.
  if (found.has("llm") && !found.has("ai")) {
    const c = matchHint(snapshot, CONCEPT_HINTS.find((h) => h.key === "ai")!.aliases);
    if (c) found.set("ai", c);
  }
  if (found.has("metadata") && found.has("marc21") && !found.has("desc_catalog")) {
    const c = matchHint(snapshot, CONCEPT_HINTS.find((h) => h.key === "desc_catalog")!.aliases);
    if (c) found.set("desc_catalog", c);
  }
  // Any other published concept whose label occurs in the topic text.
  const seenIds = new Set<string>([...found.values()].map((c) => c.public_id));
  let extra = 0;
  for (const c of snapshot.concepts) {
    if (extra >= 4 || seenIds.has(c.public_id)) continue;
    const hit = (c.labels ?? []).some((l) => {
      const raw = (l.text ?? "").trim();
      const ln = normLabel(raw);
      // Multi-word labels (or long single labels) only; avoid generic single
      // words such as «البيانات» pulling an unrelated concept.
      return ln.length >= 5 && (/\s/.test(raw) || ln.length >= 12) && topicNorm.includes(ln);
    });
    if (!hit) continue;
    seenIds.add(c.public_id);
    found.set(`extra:${c.public_id}`, c);
    extra += 1;
  }
  const out: ResearchConcept[] = [];
  const ordered: SnapshotConcept[] = [];
  for (const key of CONCEPT_ORDER) {
    const c = found.get(key);
    if (c) ordered.push(c);
  }
  for (const [key, c] of found) if (key.startsWith("extra:")) ordered.push(c);
  const emitted = new Set<string>();
  for (const c of ordered) {
    if (emitted.has(c.public_id)) continue;
    emitted.add(c.public_id);
    out.push(toResearchConcept(c));
  }
  // Plainly name topic terms that are NOT in the glossary. Matching ignores
  // spaces and also checks the term's English/French translation (so an Arabic
  // plural topic term can still cover an English/singular published label).
  const analysis = analyzeTopicTerms(topic, null);
  const compact = (s: string) => normLabel(s).replace(/\s+/g, "");
  const labelCompacts = out
    .flatMap((c) => [...c.labels.map((l) => l.text), c.ar, c.en, c.fr])
    .map(compact)
    .filter((s) => s.length >= 2);
  const notFound: string[] = [];
  for (const term of analysis.ar) {
    const t = compact(term);
    if (t.length < 4 || GENERIC_TOPIC_TOKENS.has(normLabel(term).replace(/\s+/g, ""))) continue;
    // Report main topic phrases, not scattered single common words.
    if (!/\s/.test(term.trim()) && t.length < 8) continue;
    const tEn = compact(translateTopic(term, "en"));
    const tFr = compact(translateTopic(term, "fr"));
    const covered = labelCompacts.some((l) =>
      l.includes(t) || t.includes(l) ||
      (tEn.length >= 4 && (l.includes(tEn) || tEn.includes(l))) ||
      (tFr.length >= 4 && (l.includes(tFr) || tFr.includes(l)))
    );
    if (!covered && !notFound.includes(term)) notFound.push(term);
    if (notFound.length >= 5) break;
  }
  // If no glossary concept matched at all, report the main topic terms as
  // plainly missing from the glossary.
  if (!notFound.length && (!out.length || notFound.length === 0)) {
    const fallback = normLabel(topic).split(" ").filter((w) => w.length >= 5 && !GENERIC_TOPIC_TOKENS.has(w)).slice(0, 3);
    if (!out.length) notFound.push(...fallback);
  }
  return { concepts: out, not_found: notFound };
}

// Extract concepts for a topic from the published snapshot.
export function extractConcepts(snapshot: Snapshot | null, topic: string): ResearchConcept[] {
  return glossaryMatch(snapshot, topic).concepts;
}

// Concept map: concepts + their published relations (from the snapshot).
export interface ConceptMapEdge { from: string; to: string; type: string; from_title: string; to_title: string }
export function conceptMap(snapshot: Snapshot | null, concepts: ResearchConcept[], lang: Language): ConceptMapEdge[] {
  if (!snapshot || !concepts.length) return [];
  const ids = new Set(concepts.map((c) => c.id));
  const byPublic = new Map(snapshot.concepts.map((c) => [c.public_id, c]));
  const title = (id: string) => {
    const c = byPublic.get(id);
    if (!c) return id;
    const rc = concepts.find((x) => x.id === id);
    if (rc) return (lang === "en" ? rc.en : lang === "fr" ? rc.fr : rc.ar) || rc.ar || rc.en || id;
    return labelIn(c, lang) || labelIn(c, "ar") || labelIn(c, "en") || c.page_title;
  };
  const edges: ConceptMapEdge[] = [];
  const seen = new Set<string>();
  for (const c of snapshot.concepts) {
    if (!ids.has(c.public_id)) continue;
    for (const rel of c.relations ?? []) {
      const other = rel.other_id;
      const key = [c.public_id, other].sort().join("|") + rel.type;
      if (seen.has(key)) continue;
      seen.add(key);
      if (ids.has(other) || edges.length < 20) {
        edges.push({ from: c.public_id, to: other, type: rel.type, from_title: title(c.public_id), to_title: title(other) });
      }
    }
  }
  return edges.slice(0, 24);
}

// --- Search strategy -------------------------------------------------------
function quoteTerm(term: string): string {
  const t = term.trim();
  if (!t) return "";
  return /\s/.test(t) ? `"${t}"` : t;
}

function groupedBoolean(terms: string[]): string {
  const clean = terms.map(quoteTerm).filter(Boolean);
  if (!clean.length) return "";
  if (clean.length === 1) return clean[0]!;
  if (clean.length === 2) return `${clean[0]} AND ${clean[1]}`;
  // Last group: standards (MARC); first group: technologies (first two terms);
  // middle group: context terms. All groups ANDed, terms ORed inside a group.
  const marc = clean.filter((t) => /marc|مارك/i.test(t));
  const rest = clean.filter((t) => !marc.includes(t));
  const groups: string[] = [];
  if (rest.length >= 3) {
    groups.push(`(${rest.slice(0, 2).join(" OR ")})`);
    groups.push(`(${rest.slice(2).join(" OR ")})`);
  } else {
    groups.push(`(${rest.join(" OR ")})`);
  }
  if (marc.length) groups.push(`(${marc.join(" OR ")})`);
  return groups.join(" AND ");
}

function doajBoolean(terms: string[]): string {
  terms = terms.slice(0, 4);
  if (!terms.length) return "";
  const marc = terms.filter((t) => /marc/i.test(t));
  const rest = terms.filter((t) => !marc.includes(t));
  const groups: string[] = [];
  if (rest.length >= 3) {
    groups.push(`(${rest.slice(0, 2).map((t) => `bibjson.title:${quoteTerm(t)}`).join(" OR ")})`);
    groups.push(`(${rest.slice(2).map((t) => `bibjson.title:${quoteTerm(t)} OR bibjson.keywords:${quoteTerm(t)}`).join(" OR ")})`);
  } else if (rest.length) {
    groups.push(`(${rest.map((t) => `bibjson.title:${quoteTerm(t)} OR bibjson.keywords:${quoteTerm(t)}`).join(" OR ")})`);
  }
  if (marc.length) groups.push(`(${marc.map((t) => `bibjson.title:${quoteTerm(t)} OR bibjson.all:${quoteTerm(t)}`).join(" OR ")})`);
  return groups.join(" AND ");
}

// Boolean strategy built from the CHOSEN TOPIC's own terms (and the optional
// direction keywords), not from glossary concepts.
export function buildQueries(topic: string, analysis: TopicAnalysis, lang: Language): SearchQuery[] {
  const en = analysis.en.slice(0, 5);
  const ar = analysis.ar.slice(0, 5);
  const fr = analysis.fr.slice(0, 5);
  const enBool = groupedBoolean(en) || quoteTerm(topic);
  const arBool = groupedBoolean(ar) || quoteTerm(topic);
  const frBool = groupedBoolean(fr.length ? fr : en) || quoteTerm(topic);
  const plainEn = (en.length ? en : [topic]).join(" ");
  const plainAr = (ar.length ? ar : [topic]).join(" ");
  const plainFr = (fr.length ? fr : en).join(" ");
  const note = (s: string) => s;
  const db = (database: string, provider: string, query: string, n: string): SearchQuery => ({ database, provider, query, note: n, kind: "database" });
  const dspaceNote = note(tr(lang, "بحث DSpace Discovery", "DSpace discovery search", "Recherche DSpace"));
  return [
    db("OpenAlex", "openalex", enBool, note(tr(lang, "صيغة Boolean في حقل search", "Boolean in the search field", "Booléen dans le champ search"))),
    db("Crossref", "crossref", plainEn, note(tr(lang, "terms فقط — Crossref لا يدعم Boolean في query", "plain terms — Crossref query does not accept Boolean", "termes simples — Crossref n'accepte pas le booléen"))),
    db("DOAJ", "doaj", doajBoolean(en) || plainEn, note(tr(lang, "صيغة DOAJ للحقول", "DOAJ field syntax", "Syntaxe de champs DOAJ"))),
    db("OpenAIRE", "openaire", enBool, note(tr(lang, "كلمات مفتاحية بصيغة Boolean", "keywords, Boolean accepted", "mots-clés, booléen accepté"))),
    db("QSpace (Qatar University)", "qspace", arBool, dspaceNote),
    db("UST Yemen Repository", "ust", arBool, dspaceNote),
    db("Toubkal (IMIST)", "toubkal", arBool, dspaceNote),
    db("An-Najah Repository", "najah", arBool, dspaceNote),
    db("AUB ScholarWorks", "aub", arBool, dspaceNote),
    db("Tlemcen DSpace", "tlemcen", arBool, dspaceNote),
    db("Batna DSpace", "batna", arBool, dspaceNote),
    db("Annaba DSpace", "annaba", arBool, dspaceNote),
    db("Chlef DSpace", "chlef", arBool, dspaceNote),
    db("Tiaret DSpace", "tiaret", arBool, dspaceNote),
    db("SBA DSpace (Sidi Bel Abbès)", "sba", arBool, dspaceNote),
    db("Setif2 DSpace (Sétif 2)", "setif2", arBool, dspaceNote),
    db("Boumerdes DSpace", "boumerdes", arBool, dspaceNote),
    db("Abu Dhabi University Repository", "adu", arBool, dspaceNote),
    db("NDLTD", "ndltd", arBool, note(tr(lang, "بحث اتحاد الأطروحات", "union catalogue of theses", "catalogue commun des thèses"))),
    db("Internet Archive", "archive", enBool, note(tr(lang, "بحث متقدم بصيغة Boolean", "advanced search, Boolean accepted", "recherche avancée, booléen accepté"))),
    db("theses.fr", "thesesfr", frBool, note(tr(lang, "الأطروحات الفرنسية", "French theses", "thèses françaises"))),
    db("Open Library", "openlibrary", plainEn, note(tr(lang, "بحث نصي", "text search", "recherche textuelle")))
  ];
}

export function externalSearchLinks(topic: string, analysis: TopicAnalysis, lang: Language): SearchQuery[] {
  const ar = analysis.ar.slice(0, 3).join(" ") || topic;
  const en = analysis.en.slice(0, 3).join(" ") || topic;
  return EXTERNAL_SOURCES.map((src) => {
    const q = src.arabic ? ar : en;
    return {
      database: src.label, provider: src.id, query: q, kind: "external" as const,
      url: src.url(q), note: tr(lang, "رابط بحث خارجي جاهز (المصدر بلا واجهة برمجية)", "ready external search link (no machine API)", "lien de recherche externe prêt (pas d'API)")
    };
  });
}

// Literature fetch queries. Each provider gets a short, high-precision query
// tuned to how its engine matches (long concatenated queries returned
// unrelated rows on DSpace/DOAJ in live tests). The Boolean strategy shown
// on the page (buildQueries) stays the full ready-to-paste form.
export function literatureQueries(topic: string, analysis: TopicAnalysis, directionKeywords: { ar?: string[]; en?: string[] } = {}): LiteratureQuery {
  const arTerms = [...new Set([...analysis.ar, ...(directionKeywords.ar ?? [])].map((t) => t.trim()).filter((t) => t.length >= 4))];
  const enTerms = [...new Set([...analysis.en, ...(directionKeywords.en ?? [])].map((t) => t.trim()).filter((t) => t.length >= 2))];
  const arPrimary = (arTerms[0] || topic).slice(0, 120);
  const enPrimary = (analysis.coreEn || enTerms.slice(0, 2).join(" ") || topic).slice(0, 120);
  const frPrimary = (analysis.coreFr || analysis.fr.slice(0, 2).join(" ") || enPrimary).slice(0, 120);
  // Arabic passes: distinct topic phrases (not glossary labels) for title-field
  // and repository searches. Up to 5 short phrases.
  const seenAr = new Set<string>();
  const arabicTitleQueries: string[] = [];
  for (const t of [...(analysis.arabicDomainQueries ?? []), ...arTerms, analysis.coreAr]) {
    const raw = t.trim();
    const k = normalizeResearchText(raw).toLowerCase();
    if (raw.length < 4 || seenAr.has(k)) continue;
    seenAr.add(k);
    arabicTitleQueries.push(raw);
    if (arabicTitleQueries.length >= 14) break;
  }
  const phrases = new Set<string>(analysis.phrases);
  for (const t of [...arTerms, ...enTerms]) {
    const n = normalizeResearchText(t).toLowerCase();
    if (n.length >= 4) phrases.add(n);
  }
  return {
    ar: arPrimary,
    en: enPrimary,
    fr: frPrimary,
    phrases: [...phrases],
    corePhrases: analysis.corePhrases,
    tokens: analysis.tokens,
    libraryContext: analysis.libraryContext,
    arabicTitleQueries,
    arabicQueries: arabicTitleQueries,
    perProvider: {
      openaire: enPrimary,
      qspace: arPrimary,
      ust: arPrimary,
      toubkal: arPrimary,
      najah: arPrimary,
      aub: arPrimary,
      tlemcen: arPrimary,
      batna: arPrimary,
      annaba: arPrimary,
      chlef: arPrimary,
      tiaret: arPrimary,
      ndltd: enPrimary,
      archive: enPrimary,
      thesesfr: frPrimary
    }
  };
}

// --- Narrower topics -------------------------------------------------------
const CHOOSE_RE = /(ساعدني|ساعدنى|اقترح|اقترحي|اختيار موضوع|اختر لي|عايز موضوع|أريد موضوع|عاوز موضوع|help me (choose|pick|select)|suggest (a )?topic|propose (a )?topic|aidez[- ]moi à choisir|proposez[- ]moi un sujet)/i;

export function isHelpChoose(text: string): boolean {
  return CHOOSE_RE.test(text) || cleanTopicText(text).length < 8;
}

export function askQuestionsText(lang: Language): string {
  return tr(
    lang,
    "تمام. قبل ما أضيّق الموضوع، محتاج 3 إجابات قصيرة:\n1) تخصصك الدقيق؟\n2) المستوى والغرض (ماجستير / دكتوراه / بحث منشور)؟\n3) البيئة والنطاق الجغرافي (مثلًا: مكتبة جامعية في مصر)؟",
    "Good. Before narrowing the topic, I need 3 short answers:\n1) Your exact specialisation?\n2) Level and purpose (master's / PhD / published research)?\n3) Setting and geographic scope (e.g. a university library in Egypt)?",
    "Bien. Avant de préciser le sujet, 3 réponses courtes :\n1) Votre spécialité exacte ?\n2) Niveau et objectif (master / doctorat / recherche publiée) ?\n3) Contexte et périmètre géographique (ex. bibliothèque universitaire en Égypte) ?"
  );
}

// Creative start topics: independent of the glossary (no fixed concept list),
// 3 different styles so a visitor can start even on a topic with no glossary
// match.
export function buildStartTopics(_snapshot: Snapshot | null, lang: Language): string[] {
  return [
    tr(lang, "أثر الرقمنة في جودة خدمات الإعارة بالمكتبات العامة", "The impact of digitization on lending-service quality in public libraries", "L'effet de la numérisation sur la qualité des services de prêt dans les bibliothèques publiques"),
    tr(lang, "جودة البيانات الوصفية في المستودعات الرقمية الجامعية: دراسة مقارنة", "Metadata quality in university digital repositories: a comparative study", "La qualité des métadonnées dans les dépôts numériques universitaires : étude comparative"),
    tr(lang, "الفجوة بين مهارات الذكاء الاصطناعي ومناهج علم المعلومات", "The gap between artificial-intelligence skills and information-science curricula", "Le décalage entre compétences en intelligence artificielle et cursus en sciences de l'information")
  ];
}

// --- Brief / profile / plan ------------------------------------------------
function subjectPhrase(topic: string, lang: Language): string {
  const clean = cleanTopicText(topic).replace(/[.:،]+$/u, "");
  return clean.slice(0, 150);
}

export function buildBrief(topic: string, lang: Language): ProjectBrief {
  const t = subjectPhrase(topic, lang);
  return {
    idea: tr(lang, `يبحث هذا المشروع في ${t}، ويحدد المفاهيم والمصادر التي تسمح بقياس الموضوع وصفياً وتحليلياً.`, `This project examines ${t}, and identifies the concepts and sources needed to describe and analyse it.`, `Ce projet examine ${t} et identifie les concepts et les sources nécessaires pour le décrire et l'analyser.`),
    problem: tr(lang, `ما مدى كفاية الممارسات والأدوات الحالية في ${t}؟ وما الفجوة التي يمكن أن تسدها الدراسة؟`, `How adequate are current practices and tools for ${t}, and what gap can the study fill?`, `Dans quelle mesure les pratiques et outils actuels répondent-ils à ${t}, et quelle lacune l'étude peut-elle combler ?`),
    questions: [
      tr(lang, `ما الواقع الحالي لـ${t}؟`, `What is the current state of ${t}?`, `Quel est l'état actuel de ${t} ?`),
      tr(lang, `ما العوامل المؤثرة في جودة النتائج ضمن ${t}؟`, `Which factors affect the quality of outcomes in ${t}?`, `Quels facteurs influencent la qualité des résultats dans ${t} ?`),
      tr(lang, `ما التوصيات العملية لتطوير ${t}؟`, `What practical recommendations can improve ${t}?`, `Quelles recommandations pratiques peuvent améliorer ${t} ?`)
    ],
    objectives: [
      tr(lang, "توصيف مصطلحات الموضوع العربية والإنجليزية وضبط حدودها الاصطلاحية.", "Define the topic's Arabic and English terms and their boundaries.", "Définir les termes arabes et anglais du sujet et leurs frontières."),
      tr(lang, "جمع الأدبيات العربية والأجنبية وتصنيفها وفق محاور التحليل.", "Collect Arabic and international literature and classify it by analysis axis.", "Collecter la littérature arabe et internationale et la classer par axe d'analyse."),
      tr(lang, "اقتراح خطة بحث قابلة للتعديل وأدوات جمع البيانات المناسبة.", "Propose an editable research plan and suitable data-collection tools.", "Proposer un plan de recherche modifiable et des outils de collecte adaptés.")
    ]
  };
}

export function buildProfile(topic: string, analysis: TopicAnalysis, concepts: ResearchConcept[], queries: SearchQuery[], answers: string[], lang: Language): ProjectProfile {
  const topicText = `${topic} ${analysis.en.join(" ")} ${analysis.fr.join(" ")}`;
  const topicField = (re: RegExp, fallback: string) => {
    const hit = [...analysis.ar, ...analysis.en, ...analysis.fr].find((t) => re.test(t));
    if (hit) return hit;
    return re.test(topicText) ? subjectPhrase(topic, lang) : fallback;
  };
  const setting = answers.join(" — ").slice(0, 200) || tr(lang, "غير محدد بعد", "not specified yet", "non précisé");
  const hasLibrary = /مكتبات|libraries|bibliothèques|repository|مستودعات/i.test(topicText);
  return {
    topic,
    title: tr(lang, `«${subjectPhrase(topic, lang)}»: دراسة تقييمية`, `"${subjectPhrase(topic, lang)}": an evaluative study`, `« ${subjectPhrase(topic, lang)} » : étude évaluative`),
    scope: {
      subject: subjectPhrase(topic, lang),
      technology: topicField(/ذكاء|لغوي|نماذج|رقمنة|intelligence|language|llm|digital|digitization|numérisation/i, tr(lang, "غير محدد", "not specified", "non précisé")),
      standard: topicField(/marc|مارك|معيار|standard|norme/i, tr(lang, "غير محدد", "not specified", "non précisé")),
      setting: hasLibrary
        ? tr(lang, "المكتبات ومراكز المعلومات", "Libraries and information centres", "Bibliothèques et centres d'information")
        : tr(lang, "يُحدد من إجابات الباحث", "defined from the researcher's answers", "défini à partir des réponses du chercheur"),
      geography_time: setting
    },
    discovery_plan: [
      tr(lang, "تحليل الموضوع المختار إلى مصطلحات عربية وإنجليزية وفرنسية وبناء اتجاهات أضيق.", "Analyse the chosen topic into Arabic, English and French terms and build narrower directions.", "Analyser le sujet retenu en termes arabes, anglais et français et construire des axes plus précis."),
      tr(lang, "مطابقة مصطلحات الموضوع مع قاموس SAL Gate عند التطابق فقط، ثم تشغيل استعلامات Boolean على قواعد البيانات الموثّقة (عربي أولًا).", "Match topic terms to the SAL Gate glossary only on a real match, then run Boolean queries on the verified databases (Arabic first).", "Associer les termes au glossaire SAL Gate uniquement en cas de correspondance, puis lancer les requêtes booléennes sur les bases vérifiées (arabe d'abord)."),
      tr(lang, "إزالة التكرار (DOI ثم handle ثم العنوان+السنة+المؤلف) وحفظ القرارات في ذاكرة المشروع.", "Deduplicate (DOI, then handle, then title+year+author) and save decisions in project memory.", "Dédoublonner (DOI, handle, puis titre+année+auteur) et enregistrer les décisions."),
      tr(lang, "تصفية النتائج لغويًا ومراجعة الروابط والمصادر ثم حفظ الخطة.", "Filter by language, review links and sources, then save the plan.", "Filtrer par langue, vérifier les liens et sources, puis enregistrer le plan.")
    ],
    outputs: [
      tr(lang, "الملف البحثي (Research Profile)", "Research Profile", "Profil de recherche"),
      tr(lang, "الموجز البحثي (Research Brief)", "Research Brief", "Note de synthèse"),
      tr(lang, "خريطة المفاهيم (Concept Map)", "Concept Map", "Carte conceptuelle"),
      tr(lang, "مجموعة الأدبيات (Literature Collection)", "Literature Collection", "Collection bibliographique"),
      tr(lang, "استراتيجية البحث (Search Strategy)", "Search Strategy", "Stratégie de recherche"),
      tr(lang, "خطة البحث (Research Plan)", "Research Plan", "Plan de recherche")
    ]
  };
}

export function buildPlan(concepts: ResearchConcept[], lang: Language): ProjectPlanStep[] {
  const compact = (t: string) => t.replace(/\s+/g, " ").trim();
  const steps = [
    tr(lang, "صياغة الإشكالية والأسئلة والأهداف في ضوء المفاهيم المعتمدة.", "Formulate the problem, questions and objectives around the adopted concepts.", "Formuler la problématique, les questions et les objectifs autour des concepts retenus."),
    tr(lang, "إعداد جدول تحليل الأدبيات: المحور، المصدر، اللغة، نوع الدراسة.", "Prepare a literature analysis matrix: axis, source, language, study type.", "Préparer une matrice d'analyse : axe, source, langue, type d'étude."),
    tr(lang, "مراجعة الدراسات المحفوظة في مجموعة الأدبيات واختيار الأنسب.", "Review the saved studies in the literature collection and select the most relevant.", "Examiner les études enregistrées et retenir les plus pertinentes."),
    tr(lang, "تحديد أداة جمع البيانات (استبيان/مقابلة/تحليل وثائق) وعينة الدراسة.", "Choose the data-collection tool (survey/interview/document analysis) and study sample.", "Choisir l'outil de collecte (enquête/entretien/analyse documentaire) et l'échantillon."),
    tr(lang, "إعداد خطة زمنية مبدئية وعرض النتائج ومناقشتها والتوصيات.", "Draft a timeline, then present results, discussion and recommendations.", "Établir un calendrier, puis présenter résultats, discussion et recommandations.")
  ];
  return steps.map((text, i) => ({ id: `p${i + 1}`, text: compact(text), done: false }));
}

// --- Project bootstrap & memory --------------------------------------------
export function createProject(id: string, userId: string, lang: Language): ResearchProject {
  const now = new Date().toISOString();
  return {
    id, user_id: userId, lang, created_at: now, updated_at: now, stage: "questions",
    topic: "", answers: [], proposed_topics: [], chosen_topic: "", title_override: "",
    concepts: [], queries: [], literature: [], providers: [],
    literature_fetched_at: null, literature_elapsed_ms: null, searches: [],
    memory: { terms_adopted: [], terms_removed: [], studies: {}, edits: [], notes: [] },
    plan: [], profile: { topic: "", title: "", scope: { subject: "", technology: "", standard: "", setting: "", geography_time: "" }, discovery_plan: [], outputs: [] },
    brief: { idea: "", problem: "", questions: [], objectives: [] },
    directions: [], search_terms: null, glossary_not_found: [], ai_calls: 0, ai_steps: {},
    screening: {}, evidence_graph: null, methodology_advisor: null,
    deferred: { literature_screening: false, evidence_graph: false, methodology_advisor: false }
  };
}

function syncAdoptedTerms(p: ResearchProject): void {
  p.memory.terms_adopted = p.concepts.filter((c) => c.approved === true).map((c) => c.id);
  p.memory.terms_removed = p.concepts.filter((c) => c.approved === false).map((c) => c.id);
}

export function recordEdit(p: ResearchProject, what: string, from: string, to: string): void {
  p.memory.edits.push({ at: new Date().toISOString(), what, from: from.slice(0, 200), to: to.slice(0, 200) });
  if (p.memory.edits.length > 60) p.memory.edits = p.memory.edits.slice(-60);
}

// Apply a memory action from the workspace page. Returns an error code or null.
export function applyProjectAction(p: ResearchProject, action: string, value: Record<string, unknown>): string | null {
  switch (action) {
    case "study_decision": {
      const key = typeof value.key === "string" ? value.key : "";
      const decision = value.decision === "selected" || value.decision === "rejected" ? value.decision : null;
      if (!key || !p.literature.some((w) => w.key === key)) return "unknown_study";
      if (!decision) delete p.memory.studies[key];
      else p.memory.studies[key] = { decision, at: new Date().toISOString() };
      return null;
    }
    case "screening_decision": {
      return applyScreeningDecision(p, value, (what, from, to) => recordEdit(p, what, from, to));
    }
    case "term_decision": {
      const id = typeof value.id === "string" ? value.id : "";
      const c = p.concepts.find((x) => x.id === id);
      if (!c) return "unknown_term";
      c.approved = value.approved === true ? true : value.approved === false ? false : null;
      syncAdoptedTerms(p);
      return null;
    }
    case "update_title": {
      const title = typeof value.title === "string" ? cleanTopicText(value.title) : "";
      if (!title) return "empty_title";
      recordEdit(p, "title", p.title_override || p.profile.title, title);
      p.title_override = title;
      p.profile.title = title;
      return null;
    }
    case "update_plan_item": {
      const id = typeof value.id === "string" ? value.id : "";
      const step = p.plan.find((s) => s.id === id);
      if (!step) return "unknown_plan_item";
      const text = typeof value.text === "string" ? value.text.replace(/\s+/g, " ").trim().slice(0, 500) : "";
      if (!text) return "empty_step";
      recordEdit(p, `plan:${id}`, step.text, text);
      step.text = text;
      if (typeof value.done === "boolean") step.done = value.done;
      return null;
    }
    case "add_note": {
      const text = typeof value.text === "string" ? value.text.replace(/\s+/g, " ").trim().slice(0, 500) : "";
      if (!text) return "empty_note";
      p.memory.notes.push({ at: new Date().toISOString(), text });
      if (p.memory.notes.length > 40) p.memory.notes = p.memory.notes.slice(-40);
      return null;
    }
    default: return "unknown_action";
  }
}

// --- Chat (Hypatia research mode) ------------------------------------------
export interface ChatChoice { label: string; value: string }
export interface ChatLink { label: string; href: string }
export interface ChatReply {
  ok: true;
  project_id: string;
  stage: Stage;
  reply: string;
  choices: ChatChoice[];
  links: ChatLink[];
  summary: { concepts: number; literature: number; arabic: number; queries: number };
}
export type ChatOutcome = ChatReply | { ok: false; status: string; message: string };

function workspaceLink(lang: Language): string {
  return lang === "ar" ? "" : `?lang=${lang}`;
}
function linkWithProject(projectId: string, lang: Language): string {
  const q = new URLSearchParams();
  q.set("project", projectId);
  if (lang !== "ar") q.set("lang", lang);
  return `/research?${q.toString()}`;
}

function summaryOf(p: ResearchProject): ChatReply["summary"] {
  return {
    concepts: p.concepts.length,
    literature: p.literature.length,
    arabic: p.literature.filter((w) => w.language === "ar").length,
    queries: p.queries.length
  };
}

function finalizeLiterature(p: ResearchProject, lit: LiteratureResult, queries: LiteratureQuery, lang: Language): void {
  p.literature = lit.items;
  p.providers = lit.providers;
  p.literature_fetched_at = lit.fetched_at;
  p.literature_elapsed_ms = lit.elapsed_ms;
  const sources = lit.providers.filter((r) => r.state !== "skipped").map((r) => r.id);
  const now = lit.fetched_at;
  p.searches.push({
    query: queries.en || queries.ar,
    provider: "all",
    sources,
    filters: { language: "all", page_size: 10 },
    executed_at: now,
    result_count: lit.items.length
  });
  for (const run of lit.providers) {
    p.searches.push({
      query: queries.perProvider?.[run.id] ?? (["thesesfr"].includes(run.id) ? (queries.fr || queries.en) : queries.en || queries.ar),
      provider: run.id,
      sources: [run.id],
      filters: { language: "all", page_size: 6 },
      executed_at: run.fetched_at ?? now,
      result_count: run.count
    });
  }
  if (p.searches.length > 120) p.searches = p.searches.slice(-120);
}

export async function researchChat(
  env: Env,
  user: { id: string | number },
  input: { q: string; lang: Language; project_id?: string | null },
  waitUntil?: (p: Promise<unknown>) => void
): Promise<ChatOutcome> {
  const q = input.q.replace(/\s+/g, " ").trim().slice(0, 1200);
  const lang = input.lang;
  if (!q) return { ok: false, status: "invalid", message: tr(lang, "اكتب موضوعك أو سؤالك أولًا.", "Write your topic or question first.", "Écrivez d'abord votre sujet ou question.") };
  let project: ResearchProject | null = null;
  if (input.project_id) {
    project = await getProject(env, input.project_id);
    if (project && String(project.user_id) !== String(user.id)) return { ok: false, status: "forbidden", message: "Not your project." };
    if (!project) project = null;
  }
  const snapshot = await snap(env);

  // New project: either the first topic or a request for Hypatia to suggest one.
  if (!project) {
    project = createProject(newProjectId(), String(user.id), lang);
    const text = cleanTopicText(q);
    if (isHelpChoose(q)) {
      const picks = buildStartTopics(snapshot, lang);
      project.stage = "start_topics";
      project.topic = "";
      project.proposed_topics = picks;
      await saveProject(env, project);
      return {
        ok: true, project_id: project.id, stage: project.stage,
        reply: tr(lang, "دي 3 موضوعات مبدئية مقترحة (مستقلة عن قاموس المفاهيم). اختر واحدًا أو اكتب موضوعك بنفسك:", "Here are 3 starter topics (independent of the glossary). Pick one or write your own topic:", "Voici 3 sujets de départ (indépendants du glossaire). Choisissez-en un ou écrivez le vôtre :"),
        choices: picks.map((t) => ({ label: t, value: t })),
        links: [], summary: summaryOf(project)
      };
    }
    project.topic = text;
    project.stage = "questions";
    await saveProject(env, project);
    return {
      ok: true, project_id: project.id, stage: project.stage,
      reply: `${tr(lang, `سجّلت الموضوع: «${text}».`, `Saved the topic: "${text}".`, `Sujet enregistré : « ${text} ».`)}\n\n${askQuestionsText(lang)}`,
      choices: [], links: [], summary: summaryOf(project)
    };
  }

  // Existing project: continue the dialogue by stage.
  if (project.stage === "start_topics") {
    const picked = cleanTopicText(q);
    const exact = project.proposed_topics.find((t) => normLabel(t) === normLabel(picked));
    if (!exact && picked.length < 8) {
      await saveProject(env, project);
      return { ok: true, project_id: project.id, stage: project.stage, reply: tr(lang, "اختر أحد الموضوعات المقترحة أو اكتب موضوعًا كاملًا.", "Pick one of the suggested topics or write a full topic.", "Choisissez un sujet proposé ou écrivez un sujet complet."), choices: project.proposed_topics.map((t) => ({ label: t, value: t })), links: [], summary: summaryOf(project) };
    }
    project.topic = exact || picked;
    if (exact && exact !== picked) recordEdit(project, "topic", picked, exact);
    project.stage = "questions";
    project.proposed_topics = [];
    await saveProject(env, project);
    return { ok: true, project_id: project.id, stage: project.stage, reply: `${tr(lang, `تمام، الموضوع: «${project.topic}».`, `Topic: "${project.topic}".`, `Sujet : « ${project.topic} ».`)}\n\n${askQuestionsText(lang)}`, choices: [], links: [], summary: summaryOf(project) };
  }

  if (project.stage === "questions") {
    project.answers.push(q.slice(0, 400));
    // Model call 1/3: 4-5 narrower directions with different approaches and
    // title formats + English counterpart. Saved in the project and reused.
    const dirStep = await runDirectionsStep(env, project, project.topic, project.answers, lang);
    project.directions = dirStep.data;
    project.proposed_topics = project.directions.map((d) => d.title);
    project.stage = "topics";
    await saveProject(env, project);
    const numbered = project.directions.map((d, i) => `${i + 1}) [${approachLabel(lang, d.approach)} · ${formatLabel(lang, d.format)}] ${d.title}\n   EN: ${d.title_en}`).join("\n");
    const sourceNote = dirStep.source === "template"
      ? `\n\n${tr(lang, "ملاحظة: الموديل غير متاح مؤقتًا (الحصة المجانية أو خطأ مؤقت)، لذا استخدمت قوالب محلية مستقلة عن القاموس.", "Note: the model is temporarily unavailable (free quota or temporary error), so local templates independent of the glossary were used.", "Note : le modèle est temporairement indisponible (quota gratuit ou erreur), des modèles locaux indépendants du glossaire ont été utilisés.")}`
      : "";
    return {
      ok: true, project_id: project.id, stage: project.stage,
      reply: `${tr(lang, "شكرًا. دي 5 اتجاهات بحثية أضيق بأساليب بحث وصيغ عناوين مختلفة، مع عنوان إنجليزي مقابل. اختر واحدة أو عدّلها واكتب صيغتك:", "Thanks. Here are 5 narrower research directions with different research styles and title formats, each with an English counterpart. Pick one or edit it:", "Merci. Voici 5 axes de recherche plus précis avec des styles et formats de titre différents, chacun avec un titre anglais. Choisissez-en un ou modifiez-le :")}
${numbered}${sourceNote}`,
      choices: project.directions.map((d) => ({ label: `${d.title} — ${d.title_en}`, value: d.title })),
      links: [], summary: summaryOf(project)
    };
  }

  if (project.stage === "topics") {
    const picked = cleanTopicText(q);
    const exact = project.directions.find((d) => normLabel(d.title) === normLabel(picked)) ?? null;
    const chosen = exact?.title || picked;
    if (chosen.length < 8) {
      await saveProject(env, project);
      return { ok: true, project_id: project.id, stage: project.stage, reply: tr(lang, "الموضوع قصير جدًا. اختر صيغة مقترحة أو اكتب موضوعًا أوضح.", "The topic is too short. Pick a suggested version or write a clearer topic.", "Le sujet est trop court. Choisissez une version proposée ou précisez-le."), choices: project.directions.map((d) => ({ label: `${d.title} — ${d.title_en}`, value: d.title })), links: [], summary: summaryOf(project) };
    }
    project.chosen_topic = chosen;
    if (!exact) recordEdit(project, "topic", project.proposed_topics[0] ?? project.topic, chosen);
    const keywords = { ar: exact?.keywords_ar ?? [], en: exact?.keywords_en ?? [] };
    // Model call 2/3: topic terms (Arabic/English/French). Reused from D1 if present.
    const termsStep = await runTermsStep(env, project, chosen, lang, keywords);
    const terms: ResearchTerms = { ...termsStep.data, source: termsStep.source === "ai" ? "ai" : termsStep.source === "cache" ? "cache" : "template" };
    project.search_terms = terms;
    const analysis = analyzeTopicTerms(chosen, terms, keywords);
    // Glossary is only a helper on a real match; search uses topic terms above.
    const glossary = glossaryMatch(snapshot, chosen);
    project.concepts = glossary.concepts;
    project.glossary_not_found = glossary.not_found;
    project.queries = buildQueries(chosen, analysis, lang);
    project.profile = buildProfile(chosen, analysis, project.concepts, project.queries, project.answers, lang);
    if (project.title_override) project.profile.title = project.title_override;
    // Model call 3/3: short research brief; template on failure.
    const briefStep = await runBriefStep(env, project, chosen, terms, lang);
    project.brief = briefStep.data;
    project.plan = buildPlan(project.concepts, lang);
    project.stage = "done";
    const lq = literatureQueries(chosen, analysis, keywords);
    await saveProject(env, project);
    let lit: LiteratureResult;
    try {
      lit = await fetchWorkspaceLiterature(env, lq, { waitUntil });
    } catch (e) {
      lit = { items: [], providers: [], fetched_at: new Date().toISOString(), elapsed_ms: 0 };
      console.warn(`[research] workspace literature failed: ${e instanceof Error ? e.message : String(e)}`);
    }
    finalizeLiterature(project, lit, lq, lang);
    project.evidence_graph = buildEvidenceGraph(project, snapshot, lang);
    await saveProject(env, project);
    const names = project.concepts.map((c) => (lang === "en" ? c.en : lang === "fr" ? c.fr : c.ar) || c.en || c.ar).filter(Boolean);
    const glossaryLine = project.concepts.length
      ? `${names.join(lang === "ar" ? "، " : ", ")}`
      : tr(lang, "المفاهيم غير موجودة في قاموس SAL Gate؛ أكملت البحث بمصطلحات الموضوع العربية والإنجليزية.", "These concepts are not in the SAL Gate glossary; search continued with the topic's Arabic and English terms.", "Ces concepts ne figurent pas dans le glossaire SAL Gate ; la recherche a continué avec les termes arabes et anglais du sujet.");
    const notFoundLine = project.glossary_not_found.length
      ? `\n• ${tr(lang, "غير موجود في القاموس", "Not in the glossary", "Absent du glossaire")}: ${project.glossary_not_found.join(lang === "ar" ? "، " : ", ")}`
      : "";
    const arCount = lit.items.filter((w) => w.language === "ar").length;
    const reply = tr(
      lang,
      `خلصت ملفك البحثي:\n• قاموس SAL Gate (ربط عند التطابق فقط): ${glossaryLine}${notFoundLine}\n• استعلامات Boolean جاهزة لـ ${project.queries.length} قاعدة بيانات مبنية على مصطلحات الموضوع\n• الدراسات السابقة: ${lit.items.length} سجل من ${lit.providers.filter((r) => r.count > 0).length} مصدر (العربي أولًا: ${arCount})\nافتح «الدراسات السابقة» مباشرة من الرابط تحت، أو عدّل وافحص الدراسات في ملف البحث.`,
      `Your research file is ready:\n• SAL Gate glossary (linked on real matches only): ${glossaryLine}${notFoundLine}\n• Ready Boolean queries for ${project.queries.length} databases built from the topic terms\n• Previous studies: ${lit.items.length} records from ${lit.providers.filter((r) => r.count > 0).length} sources (Arabic first: ${arCount})\nOpen “Previous studies” directly from the link below, or edit and screen them in the research file.`,
      `Votre dossier de recherche est prêt :\n• Glossaire SAL Gate (lié uniquement en cas de correspondance) : ${glossaryLine}${notFoundLine}\n• Requêtes booléennes prêtes pour ${project.queries.length} bases à partir des termes du sujet\n• Études précédentes : ${lit.items.length} notices de ${lit.providers.filter((r) => r.count > 0).length} sources (arabe d'abord : ${arCount})\nOuvrez « Études précédentes » depuis le lien ci-dessous, ou modifiez et triez les études dans le dossier.`
    );
    return {
      ok: true, project_id: project.id, stage: project.stage, reply,
      choices: [{ label: tr(lang, "اقترح لي المنهجية المناسبة", "Suggest suitable methodologies", "Proposez des méthodologies"), value: methodologyPrompt(lang) }],
      links: [
        { label: tr(lang, "الدراسات السابقة", "Previous studies", "Études précédentes"), href: `${linkWithProject(project.id, lang)}#ws-literature` },
        { label: tr(lang, "افتح ملف البحث", "Open research file", "Ouvrir le dossier"), href: linkWithProject(project.id, lang) }
      ],
      summary: summaryOf(project)
    };
  }

  // done: methodology questions get the Methodology Advisor; other messages
  // become research-memory notes (not chat history).
  if (isMethodologyQuestion(q)) {
    const prev = project.methodology_advisor;
    const advice = buildMethodologyAdvice(project, snapshot, q, lang);
    project.methodology_advisor = advice;
    recordEdit(project, "methodology", prev ? `${prev.sufficiency}:${prev.references.length}` : "", `${advice.sufficiency}:${advice.references.length}`);
    project.memory.notes.push({ at: advice.at, text: tr(lang, `سؤال منهجية: ${q.slice(0, 280)}`, `Methodology question: ${q.slice(0, 280)}`, `Question méthodologie : ${q.slice(0, 280)}`) });
    if (project.memory.notes.length > 40) project.memory.notes = project.memory.notes.slice(-40);
    await saveProject(env, project);
    return {
      ok: true, project_id: project.id, stage: project.stage,
      reply: formatMethodologyReply(advice),
      choices: [],
      links: [
        { label: tr(lang, "قسم المنهجية في ملف البحث", "Methodology section in the research file", "Section méthodologie du dossier"), href: linkWithProject(project.id, lang) },
        ...advice.references.slice(0, 4).map((r) => ({ label: `${r.source_label}: ${r.title.slice(0, 60)}`, href: r.record_url }))
      ],
      summary: summaryOf(project)
    };
  }
  const note = q.slice(0, 500);
  project.memory.notes.push({ at: new Date().toISOString(), text: note });
  recordEdit(project, "note", "", note);
  await saveProject(env, project);
  return {
    ok: true, project_id: project.id, stage: project.stage,
    reply: tr(lang, "سجّلت ملاحظتك في ذاكرة البحث داخل المشروع.", "Saved your note in the project's research memory.", "Note enregistrée dans la mémoire de recherche du projet."),
    choices: [], links: [{ label: tr(lang, "افتح ملف البحث", "Open research file", "Ouvrir le dossier"), href: linkWithProject(project.id, lang) }],
    summary: summaryOf(project)
  };
}

export { definitionIn, PROVIDER_LABELS, workspaceLink };
