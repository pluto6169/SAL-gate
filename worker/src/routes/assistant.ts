// Conversational assistant (Pluto, UX batch 3): navigation mode answers only
// from published content via the existing RAG retrieval (askRag), with concept
// citations. Think mode (ساعدني أفكر) may propose ideas, but every gap claim
// is checked against the same retrieval first, and the reply is badged as a
// machine suggestion. Free Workers AI quota only; when it ends the API
// returns {status:"busy"} and the UI sends the visitor to manual search.
// No paid API, no external fallback, no question stored server-side.

import { askRag, retrieveChunks, validateQuestion, GEN_MODEL, extractGenerationText } from "../lib/rag";
import { resolveAiRunner } from "../lib/rag-fake";
import { apiError, json, readJson } from "../lib/responses";
import { normalizeArabic } from "../lib/arabic";
import { esc, s, shell, type Row, all, one } from "./preview";
import type { Language } from "../lib/i18n";
import type { Env } from "../types";

const MODE = "prod" as const;
const MAX_TURNS = 12;
const THINK_MAX_TOKENS = 700;

interface ConceptHit { id: string; url: string; title: string }

// Real suggestions for a no-hit answer: prefix-based over published labels,
// same approach the desk zero-state uses. Returns at most 3 distinct concepts.
async function suggestionsFor(env: Env, question: string, lang: Language): Promise<ConceptHit[]> {
  const norm = normalizeArabic(question).replace(/[%_]/g, "");
  const words = norm.split(/\s+/).filter((w) => w.length >= 3);
  const cores = words.slice(0, 3).map((w) => w.slice(0, Math.max(3, w.length - 1)));
  if (!cores.length) return [];
  const conds = cores.map(() => "m.text_normalized LIKE ?").join(" OR ");
  const rows = await all<Row>(env, `
    SELECT DISTINCT c.public_id, c.canonical_url,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = ? AND label_type = 'preferred' AND status = 'approved' AND published_at IS NOT NULL) AS title,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'ar' AND label_type = 'preferred' AND status = 'approved' AND published_at IS NOT NULL) AS ar
    FROM concepts c JOIN labels m ON m.concept_id = c.id
    WHERE c.lifecycle_state = 'published'
      AND m.status = 'approved' AND m.published_at IS NOT NULL
      AND (${conds})
    ORDER BY (m.label_type = 'preferred') DESC, c.public_id LIMIT 3`,
    lang, ...cores.map((c) => `%${c}%`));
  return rows.map((r) => ({
    id: String(r.public_id),
    url: String(r.canonical_url ?? `/c/${r.public_id}`),
    title: String(r.title ?? r.ar ?? r.public_id)
  }));
}

function hitsFromSources(sources: { public_id: string; canonical_url: string; label: string | null; page_title: string }[]): ConceptHit[] {
  const seen = new Set<string>();
  const out: ConceptHit[] = [];
  for (const src of sources) {
    if (seen.has(src.public_id)) continue;
    seen.add(src.public_id);
    out.push({ id: src.public_id, url: src.canonical_url, title: src.label ?? src.page_title });
  }
  return out;
}

// Think mode: one generation call grounded in what retrieval actually found.
// The prompt forbids inventing coverage: gaps must refer to the found set.
// Direct published-content retrieval for navigation: the live rag_chunks
// index holds only a few rows, so when vector retrieval finds nothing
// usable we ground the answer in the same approved labels/definitions the
// search page uses (LIKE over normalized text, preferred-first). This is
// grounding, not generation: hits are real published concepts.
async function directHits(env: Env, question: string, lang: Language): Promise<ConceptHit[]> {
  const norm = normalizeArabic(question).replace(/[%_]/g, "");
  const words = norm.split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}]+|[^^\p{L}\p{N}]+$/gu, "")).filter((w) => w.length >= 2);
  const cores = [...new Set(words)].filter((w) => !["إيه", "ايه", "ما", "هو", "هي", "عن", "في", "بين", "أبدأ", "ابدا", "منين"].includes(w)).slice(0, 4);
  const needles = cores.length ? cores : [norm.slice(0, 12)].filter(Boolean);
  if (!needles.length) return [];
  const conds = needles.map(() => "m.text_normalized LIKE ?").join(" OR ");
  const rows = await all<Row>(env, `
    SELECT DISTINCT c.public_id, c.canonical_url,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = ? AND label_type = 'preferred' AND status = 'approved' AND published_at IS NOT NULL LIMIT 1) AS title,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'ar' AND label_type = 'preferred' AND status = 'approved' AND published_at IS NOT NULL LIMIT 1) AS ar
    FROM concepts c JOIN labels m ON m.concept_id = c.id
    WHERE c.lifecycle_state = 'published'
      AND m.status = 'approved' AND m.published_at IS NOT NULL
      AND (${conds})
    ORDER BY (m.label_type = 'preferred') DESC, c.public_id LIMIT 6`,
    lang, ...needles.map((n) => `%${n}%`));
  return rows.map((r) => ({ id: String(r.public_id), url: String(r.canonical_url ?? `/c/${r.public_id}`), title: String(r.title ?? r.ar ?? r.public_id) }));
}

async function thinkReply(env: Env, question: string, lang: Language): Promise<Response> {
  const run = resolveAiRunner(env);
  const { sources, degraded } = await retrieveChunks(env, question, run);
  let hits = hitsFromSources(sources);
  if (!hits.length) hits = await directHits(env, question, lang);
  if (!run || degraded) {
    // No free model call possible: still useful — report the grounded coverage.
    return json({
      ok: true, mode: "think", status: hits.length ? "coverage" : "no_evidence",
      answer: null, hits, busy: !run
    });
  }
  if (!hits.length) {
    const sugg = await suggestionsFor(env, question, lang);
    return json({ ok: true, mode: "think", status: "no_evidence", answer: null, hits: sugg });
  }
  const block = sources.map((src) => `[${src.n}] (${src.label ?? src.page_title}) ${src.text}`).join("\n\n");
  const sys = lang === "en"
    ? "You help a visitor think about a research gap in library and information science. You are proposing machine suggestions, not published content. Never claim academic authority. Ground every coverage claim in the passages: say what the museum covers (with [n] refs) and what it does not cover. End with strengths, weaknesses and proposed research questions about the visitor's idea."
    : lang === "fr"
      ? "Vous aidez un visiteur à réfléchir à une lacune de recherche en sciences de l'information. Vous proposez des suggestions automatiques, pas du contenu publié. Ne prétendez jamais à une autorité académique. Appuyez chaque affirmation de couverture sur les passages : dites ce que le musée couvre (avec [n]) et ce qu'il ne couvre pas. Terminez par forces, faiblesses et questions de recherche proposées sur l'idée du visiteur."
      : "أنت تساعد زائرًا على التفكير في فجوة بحثية في علم المكتبات والمعلومات. أنت تقترح اقتراحات آلية، لا محتوى منشور. لا تدّعِ مرجعية أكاديمية أبدًا. ابنِ كل ادعاء تغطية على المقاطع: قل ما يغطيه المتحف (بأرقام [n]) وما لا يغطيه. اختم بنقاط قوة وضعف وأسئلة بحثية مقترحة حول فكرة الزائر.";
  try {
    const out = await run(GEN_MODEL, {
      messages: [
        { role: "system", content: sys },
        { role: "user", content: `سؤال/فكرة الزائر: ${question}\n\nالمقاطع الموثقة من المحتوى المنشور (المرجع الوحيد للتغطية):\n${block}` }
      ],
      chat_template_kwargs: { enable_thinking: false },
      max_tokens: THINK_MAX_TOKENS
    });
    const text = extractGenerationText(out);
    if (!text) return json({ ok: true, mode: "think", status: "coverage", answer: null, hits });
    return json({ ok: true, mode: "think", status: "generated", answer: text.slice(0, 2000), hits });
  } catch {
    return json({ ok: true, mode: "think", status: "coverage", answer: null, hits, busy: true });
  }
}

export async function assistantApi(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "POST") return apiError(405, "method_not_allowed", "Use POST.");
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const value = body.value as { q?: unknown; mode?: unknown; lang?: unknown; turn?: unknown };
  const q = typeof value.q === "string" ? value.q : "";
  const lang: Language = value.lang === "en" || value.lang === "fr" ? value.lang : "ar";
  const mode = value.mode === "think" ? "think" : "navigate";
  const turn = typeof value.turn === "number" ? value.turn : 0;
  if (turn >= MAX_TURNS) {
    return json({ ok: false, status: "limit", error: "turn_limit" }, 429);
  }
  const valid = validateQuestion(q);
  if (!valid.ok) return json({ ok: false, status: "invalid", error: valid.error }, 400);

  if (mode === "think") return thinkReply(env, valid.question, lang);

  // Navigate mode: existing RAG path (retrieval + short cited answer).
  // The live vector index is nearly empty (2 chunks), so when RAG finds
  // nothing usable we ground on direct published-label retrieval instead:
  // real concept hits, no invented definition, no generated claim.
  const result = await askRag(env, valid.question);
  if (result.status === "invalid") return json({ ok: false, status: "invalid", error: result.error ?? "invalid" }, 400);
  let hits = hitsFromSources(result.sources);
  const modelSaidNoInfo = result.status === "generated" && /ما لقيتش|لم أجد|لا توجد معلومة/.test(result.answer ?? "");
  if (!hits.length || modelSaidNoInfo) {
    const direct = await directHits(env, valid.question, lang);
    if (direct.length) return json({ ok: true, mode, status: "direct", answer: null, hits: direct });
  }
  if (result.status === "no_evidence") {
    const sugg = await suggestionsFor(env, valid.question, lang);
    return json({ ok: true, mode, status: "no_evidence", answer: null, hits: sugg });
  }
  if (result.status === "fallback") {
    // Free model unavailable/quota ended: no paid fallback — say so, keep hits.
    return json({ ok: true, mode, status: "busy", answer: null, hits });
  }
  return json({ ok: true, mode, status: "generated", answer: result.answer, hits });
}

function tr(lang: Language, ar: string, en: string, fr: string): string {
  return lang === "en" ? en : lang === "fr" ? fr : ar;
}

export async function assistantPage(request: Request, env: Env, url: URL): Promise<Response> {
  const langParam = url.searchParams.get("lang");
  const lang: Language = langParam === "en" || langParam === "fr" ? langParam : langParam === "ar" ? "ar" : "ar";
  const theme = (request.headers.get("cookie") ?? "").match(/sal-theme=(dark|light)/)?.[1] ?? "dark";
  const body = `
<div class="pv-wrap pv-assistant-page">
  <p class="pv-back-line"><a class="pv-back" href="${lang === "ar" ? "/" : "/?lang=" + lang}">← ${esc(s(lang, "deskTitle"))}</a></p>
  <h1 class="pv-assitant-h1">${esc(tr(lang, "مساعد المتحف", "Museum assistant", "Assistant du musée"))}</h1>
  <p class="pv-dek">${esc(tr(lang, "اسأل عن أي مفهوم، أو اطلب أن يرشدك لقسم. كل إجابة مبنية على المحتوى المنشور، مع روابط للمفاهيم.", "Ask about any concept, or ask to be taken to a section. Every answer is built from published content, with concept links.", "Posez une question sur un concept, ou demandez une orientation. Chaque réponse repose sur le contenu publié, avec des liens vers les concepts."))}</p>
  <div id="pv-chat" class="pv-chat" data-lang="${esc(lang)}">
    <div class="pv-chat-modes" role="group" aria-label="${esc(tr(lang, "وضع المساعد", "Assistant mode", "Mode de l’assistant"))}">
      <button type="button" class="pv-chat-mode is-on" data-mode="navigate" aria-pressed="true">${esc(tr(lang, "تنقل وبحث", "Navigate & search", "Navigation et recherche"))}</button>
      <button type="button" class="pv-chat-mode" data-mode="think" aria-pressed="false">${esc(tr(lang, "ساعدني أفكر", "Help me think", "Aidez-moi à réfléchir"))}</button>
    </div>
    <div class="pv-chat-log" id="pv-chat-log" role="log" aria-live="polite" aria-label="${esc(tr(lang, "المحادثة", "Conversation", "Conversation"))}"></div>
    <p class="pv-chat-typing" id="pv-chat-typing" hidden>${esc(tr(lang, "بيكتب…", "Writing…", "Écriture…"))}</p>
    <form class="pv-chat-form" id="pv-chat-form">
      <label class="pv-sr" for="pv-chat-input">${esc(tr(lang, "سؤالك للمساعد", "Your question for the assistant", "Votre question pour l’assistant"))}</label>
      <input id="pv-chat-input" class="pv-chat-input" type="text" autocomplete="off" maxlength="300" placeholder="${esc(tr(lang, "مثال: وريني حاجة عن الفهرسة، أو إيه الفرق بين التصنيف والفهرسة؟", "Example: show me something on cataloguing, or what is the difference between classification and cataloguing?", "Exemple : montrez-moi quelque chose sur le catalogage"))}">
      <button type="submit" class="pv-btn" id="pv-chat-send">${esc(tr(lang, "اسأل", "Ask", "Demander"))}</button>
      <button type="button" class="pv-btn-ghost" id="pv-chat-stop" hidden>${esc(tr(lang, "إيقاف", "Stop", "Arrêter"))}</button>
    </form>
    <p class="pv-chat-counter" id="pv-chat-counter"></p>
    <p class="pv-chat-note">${esc(tr(lang, "مبني على محتوى منشور · مسودة آلية تحت المراجعة", "Built from published content · machine draft under review", "Basé sur le contenu publié · brouillon automatique en relecture"))}</p>
  </div>
</div>`;
  void one;
  const html = shell(lang, theme, tr(lang, "المساعد", "Assistant", "Assistant"), body, `<script src="/assistant.js" defer></script>`, MODE);
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" } });
}
