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
import { esc, s, shell } from "./preview";
import { snap, labelIn } from "../lib/snapshot-read";
import type { Language } from "../lib/i18n";
import type { Env } from "../types";

const MODE = "prod" as const;
const MAX_TURNS = 12;
const THINK_MAX_TOKENS = 700;

interface ConceptHit { id: string; url: string; title: string }

// Real suggestions for a no-hit answer: prefix-based over published labels,
// same approach the desk zero-state uses. Returns at most 3 distinct concepts.
async function suggestionsFor(env: Env, question: string, lang: Language): Promise<ConceptHit[]> {
  const snapshot = await snap(env);
  if (!snapshot) return [];
  const norm = normalizeArabic(question).replace(/[%_]/g, "");
  const words = norm.split(/\s+/).filter((w) => w.length >= 3);
  const cores = words.slice(0, 3).map((w) => w.slice(0, Math.max(3, w.length - 1)));
  if (!cores.length) return [];
  const seen = new Set<string>();
  const out: ConceptHit[] = [];
  for (const c of snapshot.concepts) {
    if (seen.has(c.public_id)) continue;
    const hit = c.labels.some((l) => {
      const textNorm = l.text_normalized ?? normalizeArabic(l.text);
      return cores.some((core) => textNorm.includes(core));
    });
    if (!hit) continue;
    seen.add(c.public_id);
    out.push({ id: c.public_id, url: c.canonical_url, title: labelIn(c, lang) || labelIn(c, "ar") || c.page_title });
    if (out.length >= 3) break;
  }
  return out;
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
  const snapshot = await snap(env);
  if (!snapshot) return [];
  const norm = normalizeArabic(question).replace(/[%_]/g, "");
  const words = norm.split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")).filter((w) => w.length >= 2);
  const cores = [...new Set(words)].filter((w) => !["إيه", "ايه", "ما", "هو", "هي", "عن", "في", "بين", "أبدأ", "ابدا", "منين"].includes(w)).slice(0, 4);
  const needles = cores.length ? cores : [norm.slice(0, 12)].filter(Boolean);
  if (!needles.length) return [];
  const scored: Array<{ c: (typeof snapshot.concepts)[number]; pref: boolean }> = [];
  for (const c of snapshot.concepts) {
    let pref = false;
    let hit = false;
    for (const l of c.labels) {
      const textNorm = l.text_normalized ?? normalizeArabic(l.text);
      if (needles.some((n) => textNorm.includes(n))) {
        hit = true;
        if (l.type === "preferred") pref = true;
      }
    }
    if (hit) scored.push({ c, pref });
  }
  scored.sort((a, b) => Number(b.pref) - Number(a.pref) || a.c.public_id.localeCompare(b.c.public_id));
  return scored.slice(0, 6).map(({ c }) => ({ id: c.public_id, url: c.canonical_url, title: labelIn(c, lang) || labelIn(c, "ar") || c.page_title }));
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
  <details class="pv-assistant-info">
    <summary>${esc(tr(lang, "عن هذا المساعد", "About this assistant", "À propos de cet assistant"))}</summary>
    <div class="pv-assistant-info-body">
      <p><strong>${esc(tr(lang, "من أين تأتي الإجابات؟", "Where do answers come from?", "D'où viennent les réponses ?"))}</strong> ${esc(tr(lang, "الإجابات مبنية حصرًا على محتوى المتحف المنشور (التسميات والتعريفات). كل إجابة تأتي بروابط إلى مفاهيم منشورة محددة تستطيع فتحها والتحقق منها. إن لم يجد المساعد محتوى منشورًا قريبًا من سؤالك، سيقول ذلك صراحة ويقترح مفاهيم حقيقية قريبة بدل أن يختلق تعريفًا.", "Answers are built only from the museum's published content (labels and definitions). Every answer comes with links to specific published concepts you can open and check. If the assistant finds no published content close to your question, it says so plainly and suggests real nearby concepts instead of inventing a definition.", "Les réponses reposent uniquement sur le contenu publié du musée (libellés et définitions). Chaque réponse comporte des liens vers des concepts publiés précis à ouvrir et vérifier. Si l'assistant ne trouve aucun contenu publié proche, il le dit franchement et propose des concepts réels proches au lieu d'inventer une définition."))}</p>
      <p><strong>${esc(tr(lang, "إنه اقتراح آلي، لا رأي بشري.", "It is a machine suggestion, not a human opinion.", "C'est une suggestion automatique, pas un avis humain."))}</strong> ${esc(tr(lang, "المساعد يقرأ المحتوى المنشور ويقترح الإجابة أو الفكرة. المحتوى نفسه مسودة آلية تحت المراجعة، فافترض دائمًا أن الإجابة تحتاج تحققًا من المفاهيم المرتبطة بها. وضع «ساعدني أفكر» يضيف اقتراحات بحثية، ويُعلَم بشارة قرمزية مختلفة لأنه ليس محتوى منشورًا.", "The assistant reads published content and proposes an answer or an idea. The content itself is a machine draft under review, so always treat an answer as needing a check against its linked concepts. The “help me think” mode adds research suggestions and carries a different crimson badge because it is not published content.", "L'assistant lit le contenu publié et propose une réponse ou une idée. Le contenu lui-même est un brouillon automatique en relecture ; vérifiez donc toujours la réponse dans les concepts liés. Le mode « aidez-moi à réfléchir » ajoute des suggestions de recherche, signalées par un badge cramoisi distinct car ce n'est pas du contenu publié."))}</p>
      <p><strong>${esc(tr(lang, "الحصة مجانية ومحدودة.", "The quota is free and limited.", "Le quota est gratuit et limité."))}</strong> ${esc(tr(lang, "يعمل المساعد على حصة مجانية محدودة كل يوم. إن نفدت الحصة، سيقول «المساعد مشغول دلوقتي، جرّب البحث» ويوجّهك إلى البحث اليدوي في الصفحة الرئيسية — ولن يتحول أبدًا إلى خدمة مدفوعة أو خارجية. المحادثة تبقى في متصفحك فقط ولا تُصدَّر ولا تُشارَك.", "The assistant runs on a limited free daily quota. If the quota runs out, it says “the assistant is busy right now, try search” and points you to manual search on the home page — it never switches to a paid or external service. The conversation stays in your browser only; it is never exported or shared.", "L'assistant fonctionne sur un quota gratuit quotidien limité. Si le quota s'épuise, il affiche « l'assistant est occupé, essayez la recherche » et vous renvoie à la recherche manuelle — il ne passe jamais à un service payant ou externe. La conversation reste dans votre navigateur, sans export ni partage."))}</p>
    </div>
  </details>
</div>`;
  const html = shell(lang, theme, tr(lang, "المساعد", "Assistant", "Assistant"), body, `<script src="/assistant.js" defer></script>`, MODE);
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" } });
}
