// Conversational assistant (Pluto, UX batch 3): navigation mode answers only
// from published content via the existing RAG retrieval (askRag), with concept
// citations. Think mode (ساعدني أفكر) may propose ideas, but every gap claim
// is checked against the same retrieval first, and the reply is badged as a
// machine suggestion. Free Workers AI quota only; when it ends the API
// returns {status:"busy"} and the UI sends the visitor to manual search.
// No paid API, no external fallback, no question stored server-side.

import { askRag, retrieveChunks, validateQuestion, tokenizeQuestion, GEN_MODEL, extractGenerationText, RAG_META } from "../lib/rag";
import { resolveAiRunner } from "../lib/rag-fake";
import { apiError, json, readJson } from "../lib/responses";
import { normalizeArabic } from "../lib/arabic";
import { esc, s, shell, warraqSvg } from "./preview";
import { snap, labelIn, definitionIn, anyDefinition } from "../lib/snapshot-read";
import type { Language } from "../lib/i18n";
import type { Env } from "../types";
import { currentUser } from "../lib/accounts";
import { trustWarning, TRUST_LABEL, type RagTrustState } from "../lib/trust";

const MODE = "prod" as const;
const MAX_TURNS = 12;
const THINK_MAX_TOKENS = 700;

interface ConceptHit { id: string; url: string; title: string; trust_state?: RagTrustState; trust_label?: string }

// Real suggestions for a no-hit answer: prefix-based over published labels,
// same approach the desk zero-state uses. Returns at most 3 distinct concepts.
async function suggestionsFor(env: Env, question: string, lang: Language): Promise<ConceptHit[]> {
  const snapshot = await snap(env);
  if (!snapshot) return [];
  // Multilingual tokens: Arabic/English/French stop words are dropped, so
  // "what/the/la/ما/في" never pull in unrelated labels as suggestions.
  const words = [...new Set(tokenizeQuestion(question).map((w) => normalizeArabic(w)))].filter((w) => w.length >= 3);
  // Strip definite article / common endings so "المصطلحي" matches "مصطلح"
  // and "التحالف" matches "اتحاد". Without this, q7 returns empty hits.
  const stem = (w: string): string => {
    let s = w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
    s = s.replace(/^ال/, "");
    s = s.replace(/(ي|ه|ة|ات)$/, "");
    return s.length >= 3 ? s : w;
  };
  const cores = [...new Set(words.flatMap((w) => [w, stem(w)]).filter((w) => w.length >= 3))].slice(0, 6);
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

interface RagChunkOut {
  n: number;
  public_id: string;
  url: string;
  title: string;
  lang: string;
  kind: string;
  text: string;
  trust_state?: RagTrustState;
  trust_label?: string;
}

function chunksFromSources(sources: { n: number; public_id: string; canonical_url: string; label: string | null; page_title: string; lang: string; kind: string; text: string; trust_state?: RagTrustState; trust_label?: string }[]): RagChunkOut[] {
  return sources.map((src) => ({
    n: src.n,
    public_id: src.public_id,
    url: src.canonical_url,
    title: src.label ?? src.page_title,
    lang: src.lang,
    kind: src.kind,
    text: src.text,
    trust_state: src.trust_state,
    trust_label: src.trust_label
  }));
}

function hitsFromSources(sources: { public_id: string; canonical_url: string; label: string | null; page_title: string; trust_state?: RagTrustState; trust_label?: string }[]): ConceptHit[] {
  const seen = new Set<string>();
  const out: ConceptHit[] = [];
  for (const src of sources) {
    if (seen.has(src.public_id)) continue;
    seen.add(src.public_id);
    out.push({
      id: src.public_id, url: src.canonical_url, title: src.label ?? src.page_title,
      trust_state: src.trust_state, trust_label: src.trust_label
    });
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
  const words = [...new Set(tokenizeQuestion(question).map((w) => normalizeArabic(w)))].filter((w) => w.length >= 2);
  const cores = words.slice(0, 4);
  const needles = cores.length ? cores : [norm.slice(0, 12)].filter(Boolean);
  if (!needles.length) return [];
  const scored: Array<{ c: (typeof snapshot.concepts)[number]; pref: boolean; matched: number; exact: boolean }> = [];
  for (const c of snapshot.concepts) {
    let pref = false;
    let matched = 0;
    let exact = false;
    const hitTokens = new Set<string>();
    for (const l of c.labels) {
      const textNorm = l.text_normalized ?? normalizeArabic(l.text);
      // Match needles against the label text only (all languages, preferred
      // and alternative labels).
      for (const n of needles) {
        if (textNorm.includes(n)) {
          hitTokens.add(n);
          if (l.type === "preferred") pref = true;
          if (textNorm === norm) exact = true;
 }
 }
    }
    matched = hitTokens.size;
    if (matched > 0) scored.push({ c, pref, matched, exact });
 }
  scored.sort((a, b) => Number(b.exact) - Number(a.exact) || b.matched - a.matched || Number(b.pref) - Number(a.pref) || a.c.public_id.localeCompare(b.c.public_id));
  return scored.slice(0, 6).map(({ c }) => ({ id: c.public_id, url: c.canonical_url, title: labelIn(c, lang) || labelIn(c, "ar") || c.page_title }));
}

async function thinkReply(env: Env, question: string, lang: Language): Promise<Response> {
  const run = resolveAiRunner(env);
  const { sources, degraded } = await retrieveChunks(env, question, run, lang);
  let hits = hitsFromSources(sources);
  if (!hits.length) hits = await directHits(env, question, lang);
  const warning = trustWarning(lang, sources.map((s) => s.trust_state ?? "unverified"));
  const transparency = { required: Boolean(warning), warning, transitional: true as const };
    const meta = { rows_read: RAG_META.rows_read, rag_source: RAG_META.source, rag_reason: RAG_META.reason, transparency };
  if (!run || degraded) {
    // No free model call possible: still useful — report the grounded coverage.
    return json({
      ok: true, mode: "think", status: hits.length ? "coverage" : "no_evidence",
      answer: null, hits, busy: !run, ...meta
 });
 }
  if (!hits.length) {
    const sugg = await suggestionsFor(env, question, lang);
    return json({ ok: true, mode: "think", status: "no_evidence", answer: null, hits: sugg, ...meta });
 }
  const block = sources.length
    ? sources.map((src) => `[${src.n}] (${src.label ?? src.page_title}) ${src.text}`).join("\n\n")
    : hits.map((h, i) => `[${i + 1}] (${h.title}) ${h.title}`).join("\n\n");
  const sys = lang === "en"
    ? "You help a visitor think about a research gap in library and information science. You are proposing machine suggestions, not published content. Never claim academic authority. Ground every coverage claim in the passages: say what the museum covers (with [n] refs) and what it does not cover. End with strengths, weaknesses and proposed research questions about the visitor's idea."
    : lang === "fr"
      ? "Vous aidez un visiteur à réfléchir à une lacune de recherche en sciences de l'information. Vous proposez des suggestions automatiques, pas du contenu publié. Ne prétendez jamais à une autorité académique. Appuyez chaque affirmation de couverture sur les passages : dites ce que le musée couvre (avec [n]) et ce qu'il ne couvre pas. Terminez par forces, faiblesses et questions de recherche proposées sur l'idée du visiteur."
      : "أنت تساعد زائرًا على التفكير في فجوة بحثية في علم المكتبات والمعلومات. أنت تقترح اقتراحات آلية، لا محتوى منشور. لا تدّعِ مرجعية أكاديمية أبدًا. المقاطع مرفقة في رسالة المستخدم كاملة تحت عنوان «المقاطع الموثقة». لا تقل أبدًا إنها غير مرفقة ولا تطلب إرفاقها. ابنِ كل ادعاء تغطية على المقاطع: قل ما يغطيه المتحف (بأرقام [n]) وما لا يغطيه. اختم بنقاط قوة وضعف وأسئلة بحثية مقترحة حول فكرة الزائر.";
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
    if (!text) return json({ ok: true, mode: "think", status: "coverage", answer: null, hits, ...meta });
    const answer = warning ? `${warning}\n${text}`.slice(0, 2200) : text.slice(0, 2000);
    return json({ ok: true, mode: "think", status: "generated", answer, hits, ...meta });
 } catch {
    return json({ ok: true, mode: "think", status: "coverage", answer: null, hits, busy: true, ...meta });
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

  // Navigate mode: primary retrieval is the rag_chunks index (requested
  // lang only, capped). Token match over the snapshot is fallback only.
  const result = await askRag(env, valid.question, undefined, lang);
  const sources = chunksFromSources(result.sources);
  const meta = { rows_read: RAG_META.rows_read, rag_source: RAG_META.source, rag_reason: RAG_META.reason, transparency: result.transparency, sources };
  if (result.status === "invalid") return json({ ok: false, status: "invalid", error: result.error ?? "invalid" }, 400);
  let hits = hitsFromSources(result.sources);
  // Reject generated text when the model itself reports a gap, or when it
  // produced no citation at all (ungrounded). q7 wording مثال: "لا تحتوي
  // المقاطع المرفقة على معلومات..." must be caught here.
  const hasCitation = /\[\d+\]/.test(result.answer ?? "");
  const modelSaidNoInfo = result.status === "generated" && !hasCitation && (/لا توجد معلومات|لا تتوفر معلومات|لا تحتوي|لا تتضمن|لا يوجد|لا توجد|لا تتوفر|لا يذكر|لم يذكر|لم تذكر المقاطع|تفتقر المقاطع|لا توجد في المقاطع|لا تتوفر في المقاطع|غير موجود|لم أجد|ما لقيتش|no information|did not find|not mentioned|je n'ai pas trouvé|ne contient pas/i.test(result.answer ?? "") || !hasCitation);
  if (!hits.length && result.status !== "generated") {
    const direct = await directHits(env, valid.question, lang);
    if (direct.length) return json({ ok: true, mode, status: "direct", answer: null, hits: direct, ...meta });
    const sugg = await suggestionsFor(env, valid.question, lang);
    return json({ ok: true, mode, status: "no_evidence", answer: null, hits: sugg, ...meta });
 }
  if (modelSaidNoInfo) {
    // The model refused or omitted citations even though retrieval returned
    // real published sources (typical when the only definition is in another
    // language). Keep the grounded concepts instead of hiding them: direct
    // hits say plainly "found published concepts close to your question".
    if (hits.length) return json({ ok: true, mode, status: "direct", answer: null, hits, ...meta });
    // No sources at all: say so and offer nearby real concepts.
    const sugg = await suggestionsFor(env, valid.question, lang);
    return json({ ok: true, mode, status: "no_evidence", answer: null, hits: sugg, ...meta });
 }
  if (result.status === "no_evidence") {
    const sugg = await suggestionsFor(env, valid.question, lang);
    return json({ ok: true, mode, status: "no_evidence", answer: null, hits: sugg, ...meta });
 }
  if (result.status === "fallback") {
    // Free model unavailable/quota ended: real chunks, no invented answer.
    return json({ ok: true, mode, status: "direct", answer: null, hits, busy: true, ...meta });
 }
  return json({ ok: true, mode, status: "generated", answer: result.answer, hits, ...meta });
}

function tr(lang: Language, ar: string, en: string, fr: string): string {
  return lang === "en" ? en : lang === "fr" ? fr : ar;
}


export interface AssistantExample { question: string; concept_id: string; title: string }

export function buildAssistantExamples(
  snapshot: NonNullable<Awaited<ReturnType<typeof snap>>>,
  lang: Language,
  limit = 6
): AssistantExample[] {
  const withDefinition = snapshot.concepts.filter((c) => definitionIn(c, lang) || anyDefinition(c));
  const related = withDefinition.filter((c) => (c.relations?.length ?? 0) > 0);
  // Prefer relation-rich concepts for examples, but a fresh/small catalogue
  // (no relations yet) still gets real example questions from documented
  // concepts instead of an empty examples block.
  const pool = related.length ? related : (withDefinition.length ? withDefinition : snapshot.concepts);
  const pick = pool
    .sort((a, b) => (b.relations?.length ?? 0) - (a.relations?.length ?? 0) || a.public_id.localeCompare(b.public_id))
    .slice(0, 12);
  const out: AssistantExample[] = [];
  const seen = new Set<string>();
  for (const c of pick) {
    const title = labelIn(c, lang) || labelIn(c, "ar") || c.page_title;
    if (!title || seen.has(title)) continue;
    seen.add(title);
    const question =
      lang === "en" ? `What is ${title}?`
      : lang === "fr" ? `Qu'est-ce que le ${title} ?`
      : `ما ${title}؟`;
    out.push({ question, concept_id: c.public_id, title });
    if (out.length >= limit) break;
  }
  return out;
}

export async function assistantPage(request: Request, env: Env, url: URL): Promise<Response> {
  const langParam = url.searchParams.get("lang");
  const lang: Language = langParam === "en" || langParam === "fr" ? langParam : langParam === "ar" ? "ar" : "ar";
  const theme = (request.headers.get("cookie") ?? "").match(/sal-theme=(dark|light)/)?.[1] ?? "dark";
  const snapshot = await snap(env);
  const examples = snapshot ? buildAssistantExamples(snapshot, lang) : [];
  const examplesHtml = examples.length
    ? `<div class="pv-chat-examples" data-assistant-examples>
      <p class="pv-chat-examples-title">${esc(tr(lang, "أمثلة أسئلة من مفاهيم حقيقية", "Example questions from real concepts", "Questions d'exemple sur de vrais concepts"))}</p>
      <ol class="pv-chat-examples-list">${examples.map((ex) => `<li><button type="button" class="pv-chat-example" data-example-question="${esc(ex.question)}" data-example-concept="${esc(ex.concept_id)}">${esc(ex.question)}</button></li>`).join("")}</ol>
    </div>`
    : "";
  const body = `
<div class="pv-wrap pv-assistant-page">
  <p class="pv-back-line"><a class="pv-back" href="${lang === "ar" ? "/" : "/?lang=" + lang}">← ${esc(s(lang, "deskTitle"))}</a></p>
  <div class="pv-assistant-hero">
    <figure class="pv-assistant-fig">${warraqSvg(lang, "hero")}</figure>
    <div>
  <h1 class="pv-assitant-h1">${esc(tr(lang, "مساعد المتحف", "Museum assistant", "Assistant du musée"))}</h1>
  <p class="pv-dek">${esc(tr(lang, "اسأل عن أي مفهوم، أو اطلب أن يرشدك لقسم. كل إجابة مبنية على المحتوى المنشور، مع روابط للمفاهيم.", "Ask about any concept, or ask to be taken to a section. Every answer is built from published content, with concept links.", "Posez une question sur un concept, ou demandez une orientation. Chaque réponse repose sur le contenu publié, avec des liens vers les concepts."))}</p>
    </div>
  </div>
  <div id="pv-chat" class="pv-chat" data-lang="${esc(lang)}" data-initial-mode="${url.searchParams.get("mode") === "research" ? "research" : "navigate"}" data-project="${esc(url.searchParams.get("project") ?? "")}">
    <p class="pv-chat-howline">${esc(tr(lang, "أُرفق بكل إجابة إشارة إلى مصدرها وحالة ثقتها، وإذا لم يرد دليل كافٍ أصرّح بوضوح بغياب الدليل بدل الافتراض. يُنصح بالتحقق من المصدر الأصلي قبل الاقتباس النهائي.", "Every answer links to its source and trust state; when evidence is missing, I state that clearly rather than extrapolating. Always verify the primary source before final citation.", "Chaque réponse indique sa source et son état de confiance ; en l'absence de preuve suffisante, je l'indique explicitement sans extrapoler. Vérifiez la source primaire avant toute citation finale."))}</p>
    <p class="pv-chat-warning" role="note" data-trust-warning>${esc(tr(lang, "تنبيه: معظم المحتوى المنشور حاليًا قيد المراجعة ولم تُراجعه مراجعة بشرية موثقة بعد. نحن نعمل باستثناء انتقالي مؤقت يسمح بالاسترجاع مع تحذير ظاهر على كل إجابة؛ البيانات غير المؤكدة لا تُعدّ «موثّقة» ولا تُنسب إلى مراجعة علمية معتمدة.", "Warning: most published content is under review and has not been human-reviewed yet. A temporary transitional exception allows retrieval with a visible warning on every answer; unverified data is never called verified or peer-reviewed.", "Avertissement : la plupart du contenu publié est en révision et n'a pas encore été relu par un humain. Une exception transitoire permet la récupération avec un avertissement visible sur chaque réponse ; les données non vérifiées ne sont jamais présentées comme vérifiées."))}</p>
    ${examplesHtml}
    <div class="pv-chat-modes" role="group" aria-label="${esc(tr(lang, "وضع المساعد", "Assistant mode", "Mode de l’assistant"))}">
      <button type="button" class="pv-chat-mode is-on" data-mode="navigate" aria-pressed="true">${esc(tr(lang, "تنقل وبحث", "Navigate & search", "Navigation et recherche"))}</button>
      <button type="button" class="pv-chat-mode" data-mode="think" aria-pressed="false">${esc(tr(lang, "ساعدني أفكر", "Help me think", "Aidez-moi à réfléchir"))}</button>
      <button type="button" class="pv-chat-mode" data-mode="research" aria-pressed="false">${esc(tr(lang, "البحث العلمي", "Research", "Recherche scientifique"))}</button>
    </div>
    <p class="pv-chat-research-hint" id="pv-chat-research-hint" hidden>${esc(tr(lang, "وضع البحث العلمي: اكتب موضوعك بالعربي أو الإنجليزي، أو اطلب مني اقتراح موضوع. هسألك أسئلة قصيرة، أضيّق الموضوع، أستخرج المفاهيم من قاموس SAL Gate، وأجيب دراسات حقيقية (العربي أولًا) في ملف بحث محفوظ بحسابك.", "Research mode: write your topic in Arabic or English, or ask me to suggest one. I will ask short questions, narrow the topic, extract SAL Gate glossary concepts and fetch real studies (Arabic first) into a research file saved to your account.", "Mode recherche : écrivez votre sujet en arabe ou en anglais, ou demandez-moi une proposition. Je poserai de courtes questions, préciserai le sujet, extrairai les concepts du glossaire SAL Gate et récupérerai de vraies études (arabe d'abord) dans un dossier enregistré sur votre compte."))}</p>
    <div class="pv-chat-log" id="pv-chat-log" role="log" aria-live="polite" aria-label="${esc(tr(lang, "المحادثة", "Conversation", "Conversation"))}"></div>
    <p class="pv-chat-typing" id="pv-chat-typing" hidden>${esc(tr(lang, "جارٍ الكتابة…", "Writing…", "Écriture…"))}</p>
    <form class="pv-chat-form" id="pv-chat-form">
      <label class="pv-sr" for="pv-chat-input">${esc(tr(lang, "سؤالك للمساعد", "Your question for the assistant", "Votre question pour l’assistant"))}</label>
      <input id="pv-chat-input" class="pv-chat-input" type="text" autocomplete="off" maxlength="300" placeholder="${esc(tr(lang, "مثال: أرني شيئًا عن الفهرسة، أو ما الفرق بين التصنيف والفهرسة؟", "Example: show me something on cataloguing, or what is the difference between classification and cataloguing?", "Exemple : montrez-moi quelque chose sur le catalogage"))}">
      <button type="submit" class="pv-btn" id="pv-chat-send">${esc(tr(lang, "اسأل", "Ask", "Demander"))}</button>
      <button type="button" class="pv-btn-ghost" id="pv-chat-stop" hidden>${esc(tr(lang, "إيقاف", "Stop", "Arrêter"))}</button>
    </form>
    <p class="pv-chat-counter" id="pv-chat-counter"></p>
    <button type="button" class="pv-btn-ghost pv-chat-new" id="pv-chat-new" hidden>${esc(tr(lang, "محادثة جديدة", "New conversation", "Nouvelle conversation"))}</button>
    <p class="pv-chat-note">${esc(tr(lang, "مسودة آلية — بانتظار المراجعة العلمية البشرية.", "Automated draft — pending human scholarly review.", "Brouillon automatisé — en attente de révision scientifique humaine."))}</p>
  </div>
  <details class="pv-assistant-info">
    <summary>${esc(tr(lang, "عن هذا المساعد", "About this assistant", "À propos de cet assistant"))}</summary>
    <div class="pv-assistant-info-body">
      <p><strong>${esc(tr(lang, "نبذة تاريخية", "Historical note", "Repère historique"))}</strong> ${esc(tr(lang, "هيباتيا السكندرية (حوالي 355–415 م) عالمة رياضيات وفلسفة وفلك من الإسكندرية، عُرفت بالدقة والمنهج والتدريس. يُشار إليها شعبيًا في بعض التفسيرات الفنية للوحة «مدرسة أثينا» لرافائيل، لكن ذلك ليس إجماعًا مؤكدًا لدى جميع مؤرخي الفن؛ لذا تعتمدها المنصة رمزًا إرشاديًا لا ادعاءً تاريخيًا قاطعًا.", "Hypatia of Alexandria (c. 355-415 CE) was a mathematician, philosopher, and astronomer of Alexandria renowned for rigor and scholarship. Popular readings sometimes associate her with a figure in Raphael's School of Athens, though art historians do not treat that attribution as consensus; here she serves as an editorial guide rather than a historical claim.", "Hypatie d'Alexandrie (v. 355-415 apr. J.-C.) était mathématicienne, philosophe et astronome à Alexandrie, réputée pour sa rigueur. Certaines lectures populaires l'associent à une figure de L'École d'Athènes de Raphaël, sans consensus des historiens de l'art ; elle agit ici comme repère éditorial, non comme affirmation historique."))}</p>
      <p><strong>${esc(tr(lang, "حدود الاستشهاد", "Citation limits", "Limites de citation"))}</strong> ${esc(tr(lang, "أُرفق بكل إجابة إشارة إلى مصدرها وحالة مراجعتها، وإذا لم يرد دليل كافٍ أصرّح بوضوح بغياب الدليل بدل الافتراض. يُنصح بالتحقق من المصدر الأصلي قبل الاقتباس النهائي.", "Every answer links to its source and review status; when evidence is missing, I state that clearly rather than extrapolating. Always verify the primary source before final citation.", "Chaque réponse indique sa source et son statut de révision ; en l'absence de preuve suffisante, je l'indique explicitement sans extrapoler. Vérifiez la source primaire avant toute citation finale."))}</p>
      <p><strong>${esc(tr(lang, "حالة المحتوى", "Content status", "Statut du contenu"))}</strong> ${esc(tr(lang, "لا يُسمّى أي بيان «موثّقًا» إلا إذا استوفى البوابات الست: مفهوم منشور، مراجعة بشرية مسجلة، دليل دقيق، مصدر مكتمل، حقوق مسموحة، وفهرس متزامن. المعروض اليوم في الغالب غير مؤكد أو قيد المراجعة ويظهر معه تحذير صريح؛ الاستثناء الانتقالي مؤقت وينتهي باستكمال المصادر والحقوق.", "A statement is called verified only when it meets all six gates: published concept, recorded human review, exact evidence, complete source, allowed rights and synced index. Most current content is unverified or under review and carries an explicit warning; the transitional exception is temporary and ends when sources and rights are complete.", "Un énoncé n'est dit vérifié que s'il satisfait aux six portes : concept publié, révision humaine enregistrée, preuve exacte, source complète, droits autorisés et index synchronisé. La plupart du contenu actuel est non vérifié ou en révision et porte un avertissement explicite ; l'exception transitoire est temporaire."))}</p>
      <p><strong>${esc(tr(lang, "من أين تأتي الإجابات؟", "Where do answers come from?", "D'où viennent les réponses ?"))}</strong> ${esc(tr(lang, "الإجابات مبنية حصرًا على محتوى المتحف المنشور (التسميات والتعريفات). كل إجابة تأتي بروابط إلى مفاهيم منشورة محددة تستطيع فتحها والتحقق منها. إن لم يجد المساعد محتوى منشورًا قريبًا من سؤالك، سيقول ذلك صراحة ويقترح مفاهيم حقيقية قريبة بدل أن يختلق تعريفًا.", "Answers are built only from the museum's published content (labels and definitions). Every answer comes with links to specific published concepts you can open and check. If the assistant finds no published content close to your question, it says so plainly and suggests real nearby concepts instead of inventing a definition.", "Les réponses reposent uniquement sur le contenu publié du musée (libellés et définitions). Chaque réponse comporte des liens vers des concepts publiés précis à ouvrir et vérifier. Si l'assistant ne trouve aucun contenu publié proche, il le dit franchement et propose des concepts réels proches au lieu d'inventer une définition."))}</p>
      <p><strong>${esc(tr(lang, "إنه اقتراح آلي، لا رأي بشري.", "It is a machine suggestion, not a human opinion.", "C'est une suggestion automatique, pas un avis humain."))}</strong> ${esc(tr(lang, "المساعد يقرأ المحتوى المنشور ويقترح الإجابة أو الفكرة. المحتوى نفسه مسودة آلية — بانتظار المراجعة العلمية البشرية، فافترض دائمًا أن الإجابة تحتاج تحققًا من المفاهيم المرتبطة بها. وضع «ساعدني أفكر» يضيف اقتراحات بحثية، ويُعلَم بشارة قرمزية مختلفة لأنه ليس محتوى منشورًا.", "The assistant reads published content and proposes an answer or an idea. The content itself is an automated draft — pending human scholarly review, so always treat an answer as needing a check against its linked concepts. The “help me think” mode adds research suggestions and carries a different crimson badge because it is not published content.", "L'assistant lit le contenu publié et propose une réponse ou une idée. Le contenu lui-même est un brouillon automatisé — en attente de révision scientifique humaine ; vérifiez donc toujours la réponse dans les concepts liés. Le mode « aidez-moi à réfléchir » ajoute des suggestions de recherche, signalées par un badge cramoisi distinct car ce n'est pas du contenu publié."))}</p>
      <p><strong>${esc(tr(lang, "الحصة مجانية ومحدودة.", "The quota is free and limited.", "Le quota est gratuit et limité."))}</strong> ${esc(tr(lang, "يعمل المساعد على حصة مجانية محدودة كل يوم. إن نفدت الحصة، سيقول «المساعد مشغول الآن، استخدم البحث» ويوجّهك إلى البحث اليدوي في الصفحة الرئيسية — ولن يتحول أبدًا إلى خدمة مدفوعة أو خارجية. تبقى المحادثة في متصفحك فقط ولا تُصدَّر ولا تُشارَك.", "The assistant runs on a limited free daily quota. If the quota runs out, it says “the assistant is busy right now, try search” and points you to manual search on the home page — it never switches to a paid or external service. The conversation stays in your browser only; it is never exported or shared.", "L'assistant fonctionne sur un quota gratuit quotidien limité. Si le quota s'épuise, il affiche « l'assistant est occupé, essayez la recherche » et vous renvoie à la recherche manuelle — il ne passe jamais à un service payant ou externe. La conversation reste dans votre navigateur, sans export ni partage."))}</p>
    </div>
  </details>
</div>`;
  const found = await currentUser(request, env);
  const html = shell(lang, theme, tr(lang, "هيباتيا", "Hypatia", "Hypatie"), body, "", MODE, "", "/assistant", found ? found.user : null);
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" } });
}
