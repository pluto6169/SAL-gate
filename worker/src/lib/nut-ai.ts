// Hypatia in Nut "research" mode: suggestion-only help for the research draft.
//
// Rules:
//   * Hypatia only suggests. Every suggestion (sub-question, idea, star,
//     relation, outline section) is returned to the user, who accepts or
//     rejects it. Nothing is written into the draft by the model, and the
//     model never writes paragraphs in the user's name.
//   * No invented data: a suggested star must be a real published SAL Gate
//     concept id from the snapshot; a relation must join two real workspace
//     items with a valid relation type; outline sections only reference real
//     stars. Anything else the model returns is dropped.
//   * Free Workers AI quota guard: 10 model calls per client per UTC day and
//     60 calls per day overall (nut_ai_usage). Cache hits
//     (research_ai_cache) do not spend quota. On an exhausted quota, a missing
//     binding or any model error the response falls back to deterministic
//     suggestions built from the real workspace and snapshot.
//   * The workspace content is not stored for AI: only a hash of it goes into
//     the cache key; the cached payload holds the validated suggestions.

import { GEN_MODEL, extractGenerationText } from "./rag";
import { resolveAiRunner } from "./rag-fake";
import { normalizeArabic } from "./arabic";
import { snap, labelIn } from "./snapshot-read";
import { clientIp, currentUser } from "./accounts";
import { apiError, json } from "./responses";
import type { Env } from "../types";

export const NUT_AI_PROMPT_VERSION = "nut-hypatia-v2";
export const NUT_AI_CLIENT_DAILY = 10;
export const NUT_AI_GLOBAL_DAILY = 60;
export const NUT_AI_MAX_BODY_BYTES = 16 * 1024;

const ITEM_TYPES = ["concept", "idea", "question", "source", "note"] as const;
const REL_TYPES = ["related", "broader", "narrower", "part-of", "supports", "conflicts"] as const;
const CONCEPT_RE = /^SAL-CON-[0-9]{6}$/;
const ITEM_RE = /^USR-[0-9]{6}$/;
const MAX_CANDIDATES = 12;

export type NutAiLang = "ar" | "en" | "fr";

function L(lang: NutAiLang, ar: string, en: string, fr: string): string {
  return lang === "en" ? en : lang === "fr" ? fr : ar;
}

function clip(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export interface NutAiItem {
  id: string;
  type: string;
  title: string;
  conceptId: string;
  notes: string;
}

export interface NutAiRelation {
  from: string;
  to: string;
  type: string;
}

export interface NutAiWorkspace {
  items: NutAiItem[];
  relations: NutAiRelation[];
  title: string;
  question: string;
  intro: string;
  conclusion: string;
  sections: string[];
  ideas: string[];
}

export interface NutAiCandidate {
  id: string;
  label: string;
}

export interface NutAiSuggestion {
  id: string;
  kind: "question" | "idea" | "star" | "relation" | "section";
  text?: string;
  conceptId?: string;
  label?: string;
  from?: string;
  to?: string;
  relationType?: string;
  fromTitle?: string;
  toTitle?: string;
  heading?: string;
  body?: string;
  itemIds?: string[];
  conceptIds?: string[];
}

// ---- request sanitising -----------------------------------------------------

export function sanitizeWorkspace(raw: unknown): NutAiWorkspace | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const w = raw as Record<string, unknown>;
  if (!Array.isArray(w.items)) return null;
  const items: NutAiItem[] = [];
  const seenItems = new Set<string>();
  for (const entry of w.items.slice(0, 80)) {
    if (!entry || typeof entry !== "object") continue;
    const it = entry as Record<string, unknown>;
    const id = clip(it.id, 20).toUpperCase();
    if (!ITEM_RE.test(id) || seenItems.has(id)) continue;
    const title = clip(it.title, 160);
    if (!title) continue;
    const type = ITEM_TYPES.includes(it.type as (typeof ITEM_TYPES)[number]) ? String(it.type) : "note";
    const conceptId = CONCEPT_RE.test(clip(it.conceptId, 14).toUpperCase()) ? clip(it.conceptId, 14).toUpperCase() : "";
    seenItems.add(id);
    items.push({ id, type, title, conceptId, notes: clip(it.notes, 800) });
  }
  const relations: NutAiRelation[] = [];
  if (Array.isArray(w.relations)) {
    for (const entry of w.relations.slice(0, 200)) {
      if (!entry || typeof entry !== "object") continue;
      const r = entry as Record<string, unknown>;
      const from = clip(r.from, 20).toUpperCase();
      const to = clip(r.to, 20).toUpperCase();
      const type = String(r.type ?? "");
      if (!seenItems.has(from) || !seenItems.has(to) || from === to) continue;
      if (!REL_TYPES.includes(type as (typeof REL_TYPES)[number])) continue;
      relations.push({ from, to, type });
    }
  }
  const research = w.research && typeof w.research === "object" && !Array.isArray(w.research)
    ? (w.research as Record<string, unknown>)
    : {};
  const sections: string[] = [];
  if (Array.isArray(research.sections)) {
    for (const s of research.sections.slice(0, 20)) {
      if (s && typeof s === "object") {
        const h = clip((s as Record<string, unknown>).heading, 160);
        if (h) sections.push(h);
      }
    }
  }
  const ideas: string[] = [];
  if (Array.isArray(research.ideas)) {
    for (const i of research.ideas.slice(0, 30)) {
      const tx = i && typeof i === "object" ? clip((i as Record<string, unknown>).text, 400) : "";
      if (tx) ideas.push(tx);
    }
  }
  return {
    items,
    relations,
    title: clip(w.title ?? research.title, 160),
    question: clip(w.question ?? research.question, 600),
    intro: clip(w.intro ?? research.intro, 600),
    conclusion: clip(w.conclusion ?? research.conclusion, 600),
    sections,
    ideas
  };
}

// ---- real-concept candidates from the snapshot -----------------------------

function tokensOf(text: string): string[] {
  const norm = normalizeArabic(text).toLowerCase();
  const words = norm.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3);
  return Array.from(new Set(words)).slice(0, 100);
}

export function pickCandidates(
  concepts: Array<{ public_id: string; ar: string; en: string; fr: string }>,
  ws: NutAiWorkspace,
  lang: NutAiLang,
  max = MAX_CANDIDATES
): NutAiCandidate[] {
  const existing = new Set(ws.items.map((i) => i.conceptId).filter(Boolean));
  const pool = concepts.filter((c) => CONCEPT_RE.test(c.public_id) && !existing.has(c.public_id));
  const wsText = [
    ws.title, ws.question, ws.intro, ws.conclusion,
    ws.sections.join(" "), ws.ideas.join(" "),
    ws.items.map((i) => `${i.title} ${i.notes}`).join(" ")
  ].join(" ");
  const wanted = tokensOf(wsText);
  const wantedSet = new Set(wanted);
  if (!wantedSet.size) {
    return pool.slice(0, max).map((c) => ({ id: c.public_id, label: labelFor(c, lang) }));
  }
  const scored = pool.map((c, idx) => {
    const hay = new Set(tokensOf(`${c.ar} ${c.en} ${c.fr}`));
    let score = 0;
    for (const tok of hay) if (wantedSet.has(tok)) score += 1;
    return { c, score, idx };
  });
  scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
  const matched = scored.filter((s) => s.score > 0).slice(0, max);
  const list = matched.length ? matched : scored.slice(0, max);
  return list.map((s) => ({ id: s.c.public_id, label: labelFor(s.c, lang) }));
}

function labelFor(c: { ar: string; en: string; fr: string }, lang: NutAiLang): string {
  if (lang === "en") return c.en || c.ar || c.fr;
  if (lang === "fr") return c.fr || c.en || c.ar;
  return c.ar || c.en || c.fr;
}

// ---- prompts ----------------------------------------------------------------

function systemPrompt(lang: "ar" | "en"): string {
  if (lang === "ar") {
    return [
      "أنت هيباتيا في SAL Gate، في وضع «بحث» داخل مساحة «نوت».",
      "أنت تقترح فقط أسئلة فرعية وأفكارًا ونجومًا (مفاهيم من القائمة المعطاة) وعلاقات بين عناصر المستخدم. المستخدم يقبل أو يرفض كل اقتراح.",
      "لا تختلق مفاهيم أو أكواد أو مراجع، ولا تكتب فقرات باسم المستخدم.",
      "استخدم فقط معرّفات النجوم من قائمة CANDIDATES ومعرّفات العناصر من قائمة ITEMS.",
      "في نص الأسئلة والأفكار وعناوين المحاور اكتب أسماء المفاهيم بلغتها، لا أكواد SAL-CON.",
      'أجب بـ JSON فقط.'
    ].join("\n");
  }
  return [
    "You are Hypatia in SAL Gate, in \"research\" mode inside the Nut workspace.",
    "You only suggest sub-questions, ideas, stars (concepts from the given list) and relations between the user's items. The user accepts or rejects each one.",
    "Never invent concepts, codes or references, and never write paragraphs in the user's name.",
    "Use only star ids from CANDIDATES and item ids from ITEMS.",
    "In question, idea and section-heading text write concept names in the requested language, not SAL-CON codes.",
    "Answer with JSON only."
  ].join("\n");
}

function promptLines(ws: NutAiWorkspace, candidates: NutAiCandidate[], lang: NutAiLang, task: "nut_research" | "nut_outline"): string[] {
  const lines = [
    `"task":"${task}"`,
    `LANG: ${lang}`,
    `TITLE: ${ws.title || "-"}`,
    `QUESTION: ${ws.question || "-"}`,
    `INTRO: ${ws.intro || "-"}`,
    `CONCLUSION: ${ws.conclusion || "-"}`,
    `SECTIONS: ${ws.sections.join(" | ") || "-"}`,
    `IDEAS: ${ws.ideas.join(" | ") || "-"}`,
    "ITEMS:"
  ];
  for (const it of ws.items) {
    lines.push(`- ${it.id} | ${it.type} | ${it.title}${it.conceptId ? ` | concept: ${it.conceptId}` : ""}`);
  }
  if (!ws.items.length) lines.push("- none");
  lines.push("EXISTING_RELATIONS:");
  for (const r of ws.relations) lines.push(`- ${r.from} | ${r.to} | ${r.type}`);
  if (!ws.relations.length) lines.push("- none");
  lines.push("CANDIDATES:");
  for (const c of candidates) lines.push(`- ${c.id} | ${c.label}`);
  if (!candidates.length) lines.push("- none");
  return lines;
}

function userPromptResearch(ws: NutAiWorkspace, candidates: NutAiCandidate[], lang: NutAiLang): string {
  const lines = promptLines(ws, candidates, lang, "nut_research");
  lines.push(
    L(lang,
      'اقترح: أسئلة فرعية (3 كحد أقصى)، أفكارًا (4 كحد أقصى)، نجومًا من CANDIDATES (3 كحد أقصى)، وعلاقات بين عناصر ITEMS (3 كحد أقصى، النوع من: related, broader, narrower, part-of, supports, conflicts).',
      "Suggest: sub-questions (max 3), ideas (max 4), stars from CANDIDATES (max 3), and relations between ITEMS (max 3; type in related, broader, narrower, part-of, supports, conflicts).",
      "Suggérez : sous-questions (3 max), idées (4 max), étoiles issues de CANDIDATES (3 max) et relations entre ITEMS (3 max ; type parmi related, broader, narrower, part-of, supports, conflicts)."
    ),
    'JSON: {"questions":["..."],"ideas":["..."],"stars":["SAL-CON-000000"],"relations":[{"from":"USR-000000","to":"USR-000000","type":"related"}]}'
  );
  return lines.join("\n");
}

function userPromptOutline(ws: NutAiWorkspace, candidates: NutAiCandidate[], lang: NutAiLang): string {
  const lines = promptLines(ws, candidates, lang, "nut_outline");
  lines.push(
    L(lang,
      'اقترح هيكلًا مبدئيًا للمسودة من النجوم الموجودة في ITEMS (وأضف نجومًا من CANDIDATES عند الحاجة). كل قسم: عنوان + معرّفات العناصر أو النجوم التي يضمها فقط. لا تكتب أي نص من عندك.',
      "Suggest an initial draft outline built from the stars in ITEMS (and add stars from CANDIDATES when useful). Each section: heading plus the ids of the items or stars it contains only. Do not write any prose of your own.",
      "Proposez un plan initial du brouillon construit à partir des étoiles de ITEMS (et des étoiles de CANDIDATES si utile). Chaque section : un titre et les identifiants des éléments ou étoiles qu’elle contient uniquement. N’écrivez aucun texte de votre cru."
    ),
    'JSON: {"sections":[{"heading":"...","itemIds":["USR-000000"],"conceptIds":[]}]}'
  );
  return lines.join("\n");
}

function extractJson(text: string): unknown {
  if (!text) return null;
  let t = text.trim();
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(t);
  if (fence) t = fence[1]!.trim();
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try { return JSON.parse(t.slice(start, end + 1)); } catch { return null; }
}

// ---- validation (drops anything invented) ----------------------------------

function capList(value: unknown, maxItems: number, maxChars: number): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const v of value) {
    const s = clip(v, maxChars);
    if (!s || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function validateSuggestions(
  rawObj: unknown,
  ws: NutAiWorkspace,
  candidates: NutAiCandidate[]
): NutAiSuggestion[] | null {
  if (!rawObj || typeof rawObj !== "object" || Array.isArray(rawObj)) return null;
  const obj = rawObj as Record<string, unknown>;
  const itemById = new Map(ws.items.map((it) => [it.id, it]));
  const candById = new Map(candidates.map((c) => [c.id, c]));
  const out: NutAiSuggestion[] = [];
  let n = 0;
  const push = (s: Omit<NutAiSuggestion, "id">) => {
    n += 1;
    out.push({ id: `sug-${n}`, ...s });
  };
  // Turn any real candidate code in readable text into its published label.
  const humanize = (s: string) => s.replace(/SAL-CON-[0-9]{6}/g, (m) => candById.get(m)?.label ?? m);
  for (const q of capList(obj.questions, 3, 300)) push({ kind: "question", text: humanize(q) });
  for (const idea of capList(obj.ideas, 4, 400)) push({ kind: "idea", text: humanize(idea) });
  // Stars: only real published concepts from the candidate list.
  const starSeen = new Set<string>();
  if (Array.isArray(obj.stars)) {
    for (const entry of obj.stars) {
      const rawId = typeof entry === "string" ? entry : (entry && typeof entry === "object" ? (entry as Record<string, unknown>).conceptId : "");
      const id = clip(rawId, 14).toUpperCase();
      if (!candById.has(id) || starSeen.has(id)) continue;
      starSeen.add(id);
      push({ kind: "star", conceptId: id, label: candById.get(id)!.label });
      if (starSeen.size >= 3) break;
    }
  }
  // Relations: only between two real workspace items, valid type, no duplicates.
  const relSeen = new Set(ws.relations.map((r) => `${r.from}|${r.to}|${r.type}`));
  let relCount = 0;
  if (Array.isArray(obj.relations)) {
    for (const entry of obj.relations) {
      if (relCount >= 3) break;
      if (!entry || typeof entry !== "object") continue;
      const r = entry as Record<string, unknown>;
      const from = clip(r.from, 20).toUpperCase();
      const to = clip(r.to, 20).toUpperCase();
      const type = String(r.type ?? "related").trim().toLowerCase();
      if (!itemById.has(from) || !itemById.has(to) || from === to) continue;
      if (!REL_TYPES.includes(type as (typeof REL_TYPES)[number])) continue;
      const key = `${from}|${to}|${type}`;
      if (relSeen.has(key)) continue;
      relSeen.add(key);
      relCount += 1;
      push({
        kind: "relation",
        from,
        to,
        relationType: type,
        fromTitle: itemById.get(from)!.title,
        toTitle: itemById.get(to)!.title
      });
    }
  }
  return out.length ? out : null;
}

function outlineBody(
  ws: NutAiWorkspace,
  candidates: NutAiCandidate[],
  itemIds: string[],
  conceptIds: string[]
): string {
  const itemById = new Map(ws.items.map((it) => [it.id, it]));
  const candById = new Map(candidates.map((c) => [c.id, c]));
  const lines: string[] = [];
  for (const id of itemIds) {
    const it = itemById.get(id);
    if (it) lines.push(`• ${it.title}`);
  }
  for (const id of conceptIds) {
    const c = candById.get(id);
    if (c) lines.push(`• ${c.label} (${c.id})`);
  }
  return lines.join("\n");
}

export function validateOutline(
  rawObj: unknown,
  ws: NutAiWorkspace,
  candidates: NutAiCandidate[]
): NutAiSuggestion[] | null {
  if (!rawObj || typeof rawObj !== "object" || Array.isArray(rawObj)) return null;
  const obj = rawObj as Record<string, unknown>;
  if (!Array.isArray(obj.sections)) return null;
  const itemIdsAll = new Set(ws.items.map((it) => it.id));
  const candIdsAll = new Set(candidates.map((c) => c.id));
  const candById = new Map(candidates.map((c) => [c.id, c]));
  const out: NutAiSuggestion[] = [];
  let n = 0;
  for (const entry of obj.sections.slice(0, 6)) {
    if (!entry || typeof entry !== "object") continue;
    const s = entry as Record<string, unknown>;
    const heading = clip(s.heading, 120).replace(/SAL-CON-[0-9]{6}/g, (m) => candById.get(m)?.label ?? m);
    if (!heading) continue;
    const itemIds = Array.isArray(s.itemIds)
      ? Array.from(new Set(s.itemIds.map((x) => clip(x, 20).toUpperCase()).filter((x) => itemIdsAll.has(x))))
      : [];
    const conceptIds = Array.isArray(s.conceptIds)
      ? Array.from(new Set(s.conceptIds.map((x) => clip(x, 14).toUpperCase()).filter((x) => candIdsAll.has(x))))
      : [];
    if (!itemIds.length && !conceptIds.length) continue;
    n += 1;
    out.push({
      id: `sug-${n}`,
      kind: "section",
      heading,
      body: outlineBody(ws, candidates, itemIds, conceptIds),
      itemIds,
      conceptIds
    });
    if (out.length >= 5) break;
  }
  return out.length ? out : null;
}

// ---- deterministic fallbacks (real data only) ------------------------------

export function fallbackSuggest(ws: NutAiWorkspace, candidates: NutAiCandidate[], lang: NutAiLang): NutAiSuggestion[] {
  const out: NutAiSuggestion[] = [];
  let n = 0;
  const push = (s: Omit<NutAiSuggestion, "id">) => { n += 1; out.push({ id: `sug-${n}`, ...s }); };
  const topic = ws.title || ws.question || ws.items[0]?.title || L(lang, "موضوعك البحثي", "your research topic", "votre sujet de recherche");
  const titles = ws.items.map((i) => i.title);
  const qs: string[] = [];
  if (ws.question) {
    qs.push(L(lang,
      `ما المفاهيم الفرعية التي يساعد فهمها في الإجابة عن: ${ws.question}؟`,
      `Which sub-concepts help answer: ${ws.question}?`,
      `Quels sous-concepts aident à répondre à : ${ws.question} ?`));
  } else {
    qs.push(L(lang,
      `ما المفاهيم الأساسية التي تفسر ${topic}؟`,
      `Which key concepts explain ${topic}?`,
      `Quels concepts clés expliquent ${topic} ?`));
  }
  if (titles.length >= 2) {
    qs.push(L(lang,
      `كيف يرتبط «${titles[0]}» بـ«${titles[1]}» في ${topic}؟`,
      `How does "${titles[0]}" relate to "${titles[1]}" in ${topic}?`,
      `Comment « ${titles[0]} » est-il lié à « ${titles[1]} » dans ${topic} ?`));
  } else if (ws.items.length === 1) {
    qs.push(L(lang,
      `ما أثر «${titles[0]}» في ${topic}؟`,
      `What is the effect of "${titles[0]}" on ${topic}?`,
      `Quel est l’effet de « ${titles[0]} » sur ${topic} ?`));
  }
  if (candidates.length) {
    qs.push(L(lang,
      `ما علاقة «${candidates[0]!.label}» بـ${topic}؟`,
      `How is "${candidates[0]!.label}" related to ${topic}?`,
      `Quel est le lien entre « ${candidates[0]!.label} » et ${topic} ?`));
  }
  for (const q of qs.slice(0, 3)) push({ kind: "question", text: q });

  const ideas: string[] = [];
  if (titles.length >= 2) {
    ideas.push(L(lang,
      `تحليل «${titles[0]}» من خلال ربطه بـ«${titles[1]}».`,
      `Analyse "${titles[0]}" by linking it to "${titles[1]}".`,
      `Analyser « ${titles[0]} » en le reliant à « ${titles[1]} ».`));
  } else if (titles.length === 1) {
    ideas.push(L(lang,
      `توسيع «${titles[0]}» بملاحظات ومصادر موثوقة حول ${topic}.`,
      `Expand "${titles[0]}" with notes and reliable sources about ${topic}.`,
      `Développer « ${titles[0]} » avec des notes et des sources fiables sur ${topic}.`));
  } else {
    ideas.push(L(lang,
      `ابدأ بجمع نجوم من لوحة المصطلحات حول ${topic}.`,
      `Start by collecting stars from the terms panel about ${topic}.`,
      `Commencez par ajouter des étoiles du panneau des termes sur ${topic}.`));
  }
  if (candidates.length) {
    ideas.push(L(lang,
      `اختبار صلة «${candidates[0]!.label}» بالموضوع كنجم مقترح.`,
      `Test how "${candidates[0]!.label}" fits the topic as a suggested star.`,
      `Tester la pertinence de « ${candidates[0]!.label} » comme étoile suggérée.`));
  }
  if (ws.question) {
    ideas.push(L(lang,
      `تقسيم السؤال البحثي إلى محاور قابلة للبحث.`,
      `Break the research question into researchable sections.`,
      `Découper la question de recherche en sections traitables.`));
  }
  for (const idea of ideas.slice(0, 4)) push({ kind: "idea", text: idea });

  for (const c of candidates.slice(0, 3)) push({ kind: "star", conceptId: c.id, label: c.label });

  const existing = new Set(ws.relations.map((r) => `${r.from}|${r.to}`));
  const existingRev = new Set(ws.relations.map((r) => `${r.to}|${r.from}`));
  let relCount = 0;
  for (let i = 0; i < ws.items.length && relCount < 3; i += 1) {
    for (let j = i + 1; j < ws.items.length && relCount < 3; j += 1) {
      const a = ws.items[i]!;
      const b = ws.items[j]!;
      if (existing.has(`${a.id}|${b.id}`) || existingRev.has(`${a.id}|${b.id}`)) continue;
      push({ kind: "relation", from: a.id, to: b.id, relationType: "related", fromTitle: a.title, toTitle: b.title });
      relCount += 1;
    }
  }
  return out;
}

export function fallbackOutline(ws: NutAiWorkspace, candidates: NutAiCandidate[], lang: NutAiLang): NutAiSuggestion[] {
  const out: NutAiSuggestion[] = [];
  let n = 0;
  const push = (s: Omit<NutAiSuggestion, "id">) => { n += 1; out.push({ id: `sug-${n}`, ...s }); };
  if (!ws.items.length) {
    if (candidates.length) {
      push({
        kind: "section",
        heading: L(lang, "نجوم مقترحة للبدء", "Suggested stars to start", "Étoiles suggérées pour commencer"),
        body: outlineBody(ws, candidates, [], candidates.slice(0, 4).map((c) => c.id)),
        itemIds: [],
        conceptIds: candidates.slice(0, 4).map((c) => c.id)
      });
    }
    return out;
  }
  const content = ws.items.filter((i) => i.type !== "source").slice(0, 4);
  const sources = ws.items.filter((i) => i.type === "source");
  for (const it of content) {
    push({
      kind: "section",
      heading: it.title,
      body: outlineBody(ws, candidates, [it.id], []),
      itemIds: [it.id],
      conceptIds: []
    });
  }
  if (sources.length) {
    push({
      kind: "section",
      heading: L(lang, "المصادر", "Sources", "Sources"),
      body: outlineBody(ws, candidates, sources.map((s) => s.id).slice(0, 8), []),
      itemIds: sources.map((s) => s.id).slice(0, 8),
      conceptIds: []
    });
  }
  return out;
}

// ---- quota + cache ----------------------------------------------------------

function fnv(value: string): string {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) { h ^= value.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

interface Usage {
  used: number;
  globalUsed: number;
}

async function readUsage(env: Env, clientKey: string, day: string): Promise<Usage> {
  try {
    const mine = await env.DB.prepare("SELECT calls FROM nut_ai_usage WHERE client_key = ? AND day = ?")
      .bind(clientKey, day).first<{ calls: number }>();
    const all = await env.DB.prepare("SELECT COALESCE(SUM(calls), 0) AS total FROM nut_ai_usage WHERE day = ?")
      .bind(day).first<{ total: number }>();
    return { used: Number(mine?.calls ?? 0), globalUsed: Number(all?.total ?? 0) };
  } catch {
    return { used: 0, globalUsed: 0 };
  }
}

async function bumpUsage(env: Env, clientKey: string, day: string): Promise<void> {
  try {
    await env.DB.prepare(
      `INSERT INTO nut_ai_usage (client_key, day, calls, updated_at) VALUES (?, ?, 1, ?)
       ON CONFLICT(client_key, day) DO UPDATE SET calls = calls + 1, updated_at = excluded.updated_at`
    ).bind(clientKey, day, new Date().toISOString()).run();
  } catch { /* quota table missing: the global cap still protects the binding above */ }
}

async function cacheGet(env: Env, key: string): Promise<NutAiSuggestion[] | null> {
  try {
    const row = await env.DB.prepare("SELECT payload_json FROM research_ai_cache WHERE cache_key = ?")
      .bind(key).first<{ payload_json: string }>();
    if (!row) return null;
    const parsed = JSON.parse(row.payload_json) as { suggestions?: unknown };
    return Array.isArray(parsed?.suggestions) ? (parsed.suggestions as NutAiSuggestion[]) : null;
  } catch { return null; }
}

async function cachePut(env: Env, key: string, step: string, suggestions: NutAiSuggestion[]): Promise<void> {
  try {
    await env.DB.prepare(
      `INSERT INTO research_ai_cache (cache_key, step, prompt_version, payload_json, created_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(cache_key) DO UPDATE SET payload_json = excluded.payload_json, created_at = excluded.created_at`
    ).bind(key, step, NUT_AI_PROMPT_VERSION, JSON.stringify({ suggestions }), new Date().toISOString()).run();
  } catch { /* cache table missing: the suggestion is still returned */ }
}

function cacheKeyFor(action: string, lang: NutAiLang, ws: NutAiWorkspace, candidates: NutAiCandidate[]): string {
  const signature = JSON.stringify({
    items: ws.items.map((i) => [i.id, i.type, i.title, i.conceptId, i.notes]),
    relations: ws.relations.map((r) => [r.from, r.to, r.type]),
    title: ws.title, question: ws.question, intro: ws.intro, conclusion: ws.conclusion,
    sections: ws.sections, ideas: ws.ideas,
    candidates: candidates.map((c) => c.id)
  });
  return `nut:${action}:${lang}:${fnv(signature)}`;
}

async function callModel(run: NonNullable<ReturnType<typeof resolveAiRunner>>, system: string, user: string, maxTokens: number): Promise<string> {
  const out = await run(GEN_MODEL, {
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
    chat_template_kwargs: { enable_thinking: false },
    max_tokens: maxTokens
  });
  return extractGenerationText(out);
}

interface ConceptRow { public_id: string; ar: string; en: string; fr: string }

async function loadConceptRows(env: Env): Promise<ConceptRow[] | null> {
  const snapshot = await snap(env);
  if (!snapshot) return null;
  return snapshot.concepts
    .filter((c) => CONCEPT_RE.test(c.public_id))
    .map((c) => ({
      public_id: c.public_id,
      ar: labelIn(c, "ar") || c.page_title || c.public_id,
      en: labelIn(c, "en") || "",
      fr: labelIn(c, "fr") || ""
    }));
}

export async function nutHypatiaApi(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") {
    return apiError(405, "method_not_allowed", "Use POST.");
  }
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > NUT_AI_MAX_BODY_BYTES) {
    return apiError(413, "payload_too_large", "Workspace summary is too large.");
  }
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return apiError(400, "invalid_json", "Body must be valid JSON."); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return apiError(400, "invalid_json", "Body must be a JSON object.");
  const b = body as Record<string, unknown>;
  const action = b.action === "outline" ? "outline" : b.action === "suggest" ? "suggest" : null;
  if (!action) return apiError(400, "invalid_action", "action must be suggest or outline.");
  const lang: NutAiLang = b.lang === "en" ? "en" : b.lang === "fr" ? "fr" : "ar";
  const ws = sanitizeWorkspace(b.workspace);
  if (!ws) return apiError(400, "invalid_workspace", "Workspace summary must carry an items array.");
  if (action === "outline" && ws.items.length === 0) {
    return apiError(400, "no_items", "Add at least one star (item) to the sky before asking for an outline.");
  }
  const concepts = await loadConceptRows(env);
  if (!concepts) return apiError(503, "snapshot_unavailable", "The catalogue is temporarily unavailable. Try again shortly.");
  const candidates = pickCandidates(concepts, ws, lang);

  const found = await currentUser(request, env);
  const clientKey = found ? `u:${found.user.id}` : `ip:${fnv(clientIp(request))}`;
  const day = todayUtc();
  const key = cacheKeyFor(action, lang, ws, candidates);
  const step = action === "suggest" ? "nut_research" : "nut_outline";

  const notice = L(lang,
    "اقتراحات من هيباتيا — راجعها واقبل أو ارفض ما تشاء. هيباتيا تقترح فقط ولا تكتب فقرات باسمك، ولا تضيف شيئًا إلى المسودة من تلقاء نفسها.",
    "Suggestions from Hypatia — review them and accept or reject each one. Hypatia only suggests: it never writes paragraphs in your name and never adds anything to the draft by itself.",
    "Suggestions d’Hypatie — examinez-les et acceptez ou refusez chacune. Hypatie ne fait que suggérer : elle n’écrit jamais de paragraphes en votre nom et n’ajoute rien au brouillon d’elle-même."
  );

  const quotaPayload = (usage: Usage) => ({
    limit: NUT_AI_CLIENT_DAILY,
    used: usage.used,
    remaining: Math.max(0, NUT_AI_CLIENT_DAILY - usage.used),
    global_limit: NUT_AI_GLOBAL_DAILY,
    global_used: usage.globalUsed,
    global_remaining: Math.max(0, NUT_AI_GLOBAL_DAILY - usage.globalUsed),
    resets: "00:00 UTC"
  });

  // 1) Cache hit: same workspace summary + language + action. No quota used.
  const cached = await cacheGet(env, key);
  const usage0 = await readUsage(env, clientKey, day);
  if (cached && cached.length) {
    return json({
      ok: true, action, source: "cache", suggestions: cached,
      quota: quotaPayload(usage0), quota_exhausted: false, notice, prompt_version: NUT_AI_PROMPT_VERSION
    }, 200, { "cache-control": "no-store" });
  }

  // 2) Quota check: per-client/day and overall/day caps guard the free AI quota.
  const exhausted = usage0.used >= NUT_AI_CLIENT_DAILY || usage0.globalUsed >= NUT_AI_GLOBAL_DAILY;
  const run = exhausted ? null : resolveAiRunner(env);
  const fallback = () => (action === "suggest" ? fallbackSuggest(ws, candidates, lang) : fallbackOutline(ws, candidates, lang));

  if (!run || exhausted) {
    return json({
      ok: true, action, source: "fallback", suggestions: fallback(),
      quota: quotaPayload(usage0), quota_exhausted: exhausted, notice, prompt_version: NUT_AI_PROMPT_VERSION
    }, 200, { "cache-control": "no-store" });
  }

  // 3) Model call within quota. Count it before waiting on the binding.
  await bumpUsage(env, clientKey, day);
  const usageAfter: Usage = { used: usage0.used + 1, globalUsed: usage0.globalUsed + 1 };
  const l: "ar" | "en" = lang === "ar" ? "ar" : "en";
  const user = action === "suggest" ? userPromptResearch(ws, candidates, lang) : userPromptOutline(ws, candidates, lang);
  let suggestions: NutAiSuggestion[] | null = null;
  try {
    const text = await callModel(run, systemPrompt(l), user, action === "suggest" ? 700 : 500);
    const parsed = extractJson(text);
    suggestions = action === "suggest"
      ? validateSuggestions(parsed, ws, candidates)
      : validateOutline(parsed, ws, candidates);
  } catch (e) {
    console.warn(`[nut-ai] model call failed, using fallback: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (suggestions && suggestions.length) {
    await cachePut(env, key, step, suggestions);
    return json({
      ok: true, action, source: "ai", suggestions,
      quota: quotaPayload(usageAfter), quota_exhausted: false, notice, prompt_version: NUT_AI_PROMPT_VERSION
    }, 200, { "cache-control": "no-store" });
  }
  return json({
    ok: true, action, source: "fallback", suggestions: fallback(),
    quota: quotaPayload(usageAfter), quota_exhausted: false, notice, prompt_version: NUT_AI_PROMPT_VERSION
  }, 200, { "cache-control": "no-store" });
}
