// Research ideation prompts — the single place for the Workers AI prompts
// used by the Hypatia research workspace. Arabic and English versions with
// three strong research-title examples each. The model returns short JSON;
// all other steps (fixed questions, terms fallback, Boolean queries, fetching,
// dedupe, ordering) are plain code in research-workspace.ts.
//
// Budget: at most 3 model calls per project (see research-ai.ts):
//   1) research_ideation — 5 narrower research directions + titles ar/en
//   2) research_terms    — Arabic/English/French search terms for the topic
//   3) research_brief    — short idea/problem/questions/objectives
// When the free quota ends or the model fails, deterministic templates below
// produce the same shape so the page never breaks.

export const IDEATION_PROMPT_VERSION = "ideation-v1";

export type DirectionApproach = "specific_question" | "comparison" | "applied_context" | "gap" | "case_study";
export type TitleFormat = "descriptive" | "question" | "comparative" | "applied";

export interface IdeationDirection {
  id: string;
  approach: DirectionApproach;
  format: TitleFormat;
  title: string; // title in the project language
  title_en: string; // English counterpart (always present)
  question: string;
  keywords_ar: string[];
  keywords_en: string[];
}

export interface ResearchTerms {
  ar: string[];
  en: string[];
  fr: string[];
  source?: "ai" | "cache" | "template";
}

export interface ResearchBriefTemplate {
  idea: string;
  problem: string;
  questions: string[];
  objectives: string[];
}

export const APPROACHES: DirectionApproach[] = ["specific_question", "comparison", "applied_context", "gap", "case_study"];

export const IDEATION_EXAMPLES: Array<{ ar: string; en: string }> = [
  {
    ar: "أثر الفهرسة الاجتماعية في جودة البيانات الوصفية بالمستودعات الرقمية: دراسة حالة مكتبة جامعة",
    en: "Social tagging and metadata quality in digital repositories: a university library case study",
  },
  {
    ar: "الفجوة بين مهارات الذكاء الاصطناعي ومناهج علم المعلومات: مقارنة بين برامج عربية وأجنبية",
    en: "The gap between artificial-intelligence skills and information-science curricula: a comparison of Arab and international programmes",
  },
  {
    ar: "إلى أي مدى تحقق معايير الوصف الببليوجرافي اتساق الكتالوج الآلي في المكتبات العامة؟",
    en: "To what extent do bibliographic description standards ensure catalogue consistency in public libraries?",
  },
];

function examplesBlock(lang: "ar" | "en"): string {
  return IDEATION_EXAMPLES.map((ex, i) => `${i + 1}) ${lang === "ar" ? ex.ar : `${ex.en} — ${ex.ar}`}`).join("\n");
}

// --- Prompt 1: narrower directions -----------------------------------------
export function ideationSystemPrompt(lang: "ar" | "en"): string {
  if (lang === "en") {
    return [
      "You are a research-ideation assistant for library and information science.",
      "Propose 5 narrow research directions for the user's topic. Each direction must use a DIFFERENT research style:",
      "1) specific_question — one precise answerable question",
      "2) comparison — compare two contexts, systems or populations",
      "3) applied_context — apply the topic in a defined setting",
      "4) gap — name a problem or gap in the literature",
      "5) case_study — a bounded case study",
      "Each direction needs a research title in a DIFFERENT title format (descriptive, question, comparative, applied),",
      "an Arabic title too (all 5 directions must have an English title AND an Arabic title), one short guiding question,",
      "and 2-4 Arabic keywords plus 2-4 English keywords.",
      "Do not use a glossary or a fixed list of concepts. Be creative and independent of any uploaded data.",
      "Strong title examples:",
      examplesBlock("en"),
      'Answer with JSON ONLY, no prose: {"directions":[{"approach":"specific_question","format":"question","title_ar":"...","title_en":"...","question":"...","keywords_ar":["..."],"keywords_en":["..."]}]}',
      "All five items must be present; approaches and formats must differ.",
    ].join("\n");
  }
  return [
    "أنت مساعد لاقتراح أفكار بحثية في علم المكتبات والمعلومات.",
    "اقترح 5 اتجاهات بحثية أضيق للموضوع الذي يكتبه الباحث. كل اتجاه يستخدم أسلوب بحث مختلفًا:",
    "1) specific_question — سؤال محدد قابل للإجابة",
    "2) comparison — مقارنة بين سياقين أو نظامين أو فئتين",
    "3) applied_context — تطبيق الموضوع في سياق محدد",
    "4) gap — مشكلة أو فجوة في الأدبيات",
    "5) case_study — دراسة حالة محدودة النطاق",
    "لكل اتجاه عنوان بحثي بصيغة مختلفة (وصفي، سؤالي، مقارن، تطبيقي)، وعنوان عربي وعنوان إنجليزي مقابل،",
    "وسؤال إرشادي قصير، و2-4 كلمات مفتاحية عربية و2-4 كلمات مفتاحية إنجليزية.",
    "لا تعتمد على قاموس أو قائمة مفاهيم ثابتة. كن مبدعًا ومستقلًا عن أي بيانات مرفوعة.",
    "أمثلة لعناوين بحثية قوية:",
    examplesBlock("ar"),
    'أجب بـ JSON فقط بلا شرح: {"directions":[{"approach":"specific_question","format":"question","title_ar":"...","title_en":"...","question":"...","keywords_ar":["..."],"keywords_en":["..."]}]}',
    "يجب أن تكون الاتجاهات الخمسة موجودة، وأن تختلف الأساليب والصيغ.",
  ].join("\n");
}

export function ideationUserPrompt(topic: string, answers: string[], lang: "ar" | "en"): string {
  const answerText = answers.filter(Boolean).join(" | ").slice(0, 500);
  return [
    '"task":"research_ideation"',
    `LANG: ${lang}`,
    `TOPIC: ${topic}`,
    `ANSWERS: ${answerText || (lang === "ar" ? "غير محددة" : "not specified")}`,
    lang === "ar" ? "أعد 5 اتجاهات مختلفة بصيغة JSON فقط." : "Return 5 different directions as JSON only.",
  ].join("\n");
}

// --- Prompt 2: search terms -------------------------------------------------
export function termsSystemPrompt(lang: "ar" | "en"): string {
  if (lang === "en") {
    return [
      "You extract search terms for a research topic in library and information science.",
      "Give 4-8 Arabic terms, 4-8 English terms and 3-6 French terms. Use short noun phrases, no stop words, no Boolean operators.",
      'Answer with JSON ONLY: {"ar":["..."],"en":["..."],"fr":["..."]}',
    ].join("\n");
  }
  return [
    "أنت تستخرج مصطلحات البحث لموضوع في علم المكتبات والمعلومات.",
    "أعطِ 4-8 مصطلحات عربية و4-8 مصطلحات إنجليزية و3-6 مصطلحات فرنسية. استخدم عبارات اسمية قصيرة بلا كلمات وقف ولا معاملات Boolean.",
    'أجب بـ JSON فقط: {"ar":["..."],"en":["..."],"fr":["..."]}',
  ].join("\n");
}

export function termsUserPrompt(topic: string, lang: "ar" | "en", keywords: { ar?: string[]; en?: string[] } = {}): string {
  const hint = [...(keywords.ar ?? []), ...(keywords.en ?? [])].filter(Boolean).slice(0, 10).join(", ");
  return [
    '"task":"research_terms"',
    `LANG: ${lang}`,
    `TOPIC: ${topic}`,
    `TOPIC_KEYWORDS: ${hint}`,
    lang === "ar" ? "أعد المصطلحات بصيغة JSON فقط." : "Return terms as JSON only.",
  ].join("\n");
}

// --- Prompt 3: research brief ----------------------------------------------
export function briefSystemPrompt(lang: "ar" | "en"): string {
  if (lang === "en") {
    return [
      "You write a short research brief for a library and information science project.",
      "Return: idea (1 sentence), problem (1 question), 3 research questions, 3 objectives. Keep it specific to the topic. No invented facts or citations.",
      'Answer with JSON ONLY: {"idea":"...","problem":"...","questions":["...","...","..."],"objectives":["...","...","..."]}',
    ].join("\n");
  }
  return [
    "أنت تكتب موجزًا بحثيًا قصيرًا لمشروع في علم المكتبات والمعلومات.",
    "أعد: الفكرة (جملة واحدة)، المشكلة (سؤال واحد)، 3 أسئلة بحثية، 3 أهداف. اجعله محددًا بالموضوع. لا تختلق حقائق أو مراجع.",
    'أجب بـ JSON فقط: {"idea":"...","problem":"...","questions":["...","...","..."],"objectives":["...","...","..."]}',
  ].join("\n");
}

export function briefUserPrompt(topic: string, terms: { ar?: string[]; en?: string[] }, lang: "ar" | "en"): string {
  return [
    '"task":"research_brief"',
    `LANG: ${lang}`,
    `TOPIC: ${topic}`,
    `TERMS_AR: ${(terms.ar ?? []).join(", ")}`,
    `TERMS_EN: ${(terms.en ?? []).join(", ")}`,
    lang === "ar" ? "أعد الموجز بصيغة JSON فقط." : "Return the brief as JSON only.",
  ].join("\n");
}

// --- Parsing (defensive; any invalid shape returns null -> template) --------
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

function strArr(v: unknown, max = 8): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((x) => (typeof x === "string" ? x.trim() : "")).filter(Boolean).slice(0, max);
}

function str(v: unknown): string { return typeof v === "string" ? v.trim() : ""; }

const APPROACH_SET = new Set<string>(APPROACHES);
const FORMAT_SET = new Set<string>(["descriptive", "question", "comparative", "applied"]);

export function parseDirectionsJson(
  text: string,
  lang: "ar" | "en",
  topic: string,
  translateToEnglish: (s: string) => string
): IdeationDirection[] | null {
  const obj = extractJson(text) as { directions?: unknown } | null;
  if (!obj || !Array.isArray(obj.directions)) return null;
  const out: IdeationDirection[] = [];
  const seenApproach = new Set<string>();
  for (const raw of obj.directions) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const rawApproach = str(r.approach);
    const approach = (APPROACH_SET.has(rawApproach) ? rawApproach : "specific_question") as DirectionApproach;
    if (seenApproach.has(approach)) continue;
    const rawFormat = str(r.format);
    const format = (FORMAT_SET.has(rawFormat) ? rawFormat : defaultFormat(approach)) as TitleFormat;
    const titleAr = str(r.title_ar) || (str(r.title) && /[\u0600-\u06FF]/.test(str(r.title)) ? str(r.title) : "");
    const titleEn = str(r.title_en) || (str(r.title) && !/[\u0600-\u06FF]/.test(str(r.title)) ? str(r.title) : "");
    const title = lang === "ar" ? (titleAr || titleEn) : (titleEn || titleAr);
    if (!title) continue;
    const titleEnFinal = titleEn || (lang === "en" ? title : translateToEnglish(title));
    if (!titleEnFinal) continue;
    const question = str(r.question) || (lang === "ar" ? `كيف يمكن دراسة: ${title}؟` : `How can we study: ${title}?`);
    out.push({
      id: approach,
      approach,
      format,
      title: title.slice(0, 220),
      title_en: titleEnFinal.slice(0, 220),
      question: question.slice(0, 320),
      keywords_ar: strArr(r.keywords_ar, 6),
      keywords_en: strArr(r.keywords_en, 6),
    });
    seenApproach.add(approach);
    if (out.length >= 5) break;
  }
  // Need at least 4 valid directions; otherwise use the template.
  return out.length >= 4 ? out : null;
}

export function parseTermsJson(text: string): { ar: string[]; en: string[]; fr: string[] } | null {
  const obj = extractJson(text) as Record<string, unknown> | null;
  if (!obj) return null;
  const ar = strArr(obj.ar, 10);
  const en = strArr(obj.en, 10);
  const fr = strArr(obj.fr, 8);
  if (ar.length + en.length < 3) return null;
  return { ar, en, fr };
}

export function parseBriefJson(text: string): ResearchBriefTemplate | null {
  const obj = extractJson(text) as Record<string, unknown> | null;
  if (!obj) return null;
  const idea = str(obj.idea);
  const problem = str(obj.problem);
  const questions = strArr(obj.questions, 5);
  const objectives = strArr(obj.objectives, 5);
  if (idea.length < 10 || problem.length < 8 || questions.length < 2 || objectives.length < 2) return null;
  return {
    idea: idea.slice(0, 500),
    problem: problem.slice(0, 500),
    questions: questions.slice(0, 5),
    objectives: objectives.slice(0, 5),
  };
}

// --- Labels ----------------------------------------------------------------
export function approachLabel(lang: "ar" | "en" | "fr", approach: string): string {
  const map: Record<string, [string, string, string]> = {
    specific_question: ["سؤال محدد", "Specific question", "Question précise"],
    comparison: ["مقارنة", "Comparison", "Comparaison"],
    applied_context: ["تطبيق في سياق محدد", "Application in a specific context", "Application dans un contexte précis"],
    gap: ["مشكلة/فجوة في الأدبيات", "Problem/gap in the literature", "Problème/lacune dans la littérature"],
    case_study: ["دراسة حالة", "Case study", "Étude de cas"],
  };
  const row = map[approach];
  return row ? (lang === "ar" ? row[0] : lang === "en" ? row[1] : row[2]) : approach;
}

export function formatLabel(lang: "ar" | "en" | "fr", format: string): string {
  const map: Record<string, [string, string, string]> = {
    descriptive: ["وصفي", "Descriptive", "Descriptif"],
    question: ["سؤالي", "Question", "Interrogatif"],
    comparative: ["مقارن", "Comparative", "Comparatif"],
    applied: ["تطبيقي", "Applied", "Appliqué"],
  };
  const row = map[format];
  return row ? (lang === "ar" ? row[0] : lang === "en" ? row[1] : row[2]) : format;
}

function defaultFormat(approach: DirectionApproach): TitleFormat {
  switch (approach) {
    case "specific_question": return "question";
    case "comparison": return "comparative";
    case "applied_context": return "applied";
    case "gap": return "descriptive";
    case "case_study": return "applied";
  }
}

// --- Template fallbacks (no AI, or quota ended) ----------------------------
// Arabic-first templates with an English counterpart; all five approaches and
// four title formats are always present.
export function templateDirections(
  topic: string,
  lang: "ar" | "en",
  translateToEnglish: (s: string) => string,
  translateToArabic: (s: string) => string
): IdeationDirection[] {
  const base = topic.replace(/\s+/g, " ").trim().slice(0, 170) || (lang === "ar" ? "موضوع بحثي في علم المكتبات والمعلومات" : "a research topic in library and information science");
  const enBase = (lang === "en" ? base : translateToEnglish(base)) || base;
  const arBase = (lang === "ar" ? base : translateToArabic(base)) || base;
  const gen: Array<{ approach: DirectionApproach; format: TitleFormat; ar: string; en: string; qAr: string; qEn: string }> = [
    {
      approach: "specific_question", format: "question",
      ar: `ما واقع ${arBase} وما العوامل المؤثرة فيه؟`,
      en: `What is the current state of ${enBase}, and which factors affect it?`,
      qAr: `ما واقع ${arBase} في السياق المحدد للدراسة؟`,
      qEn: `What is the current state of ${enBase} in the study setting?`
    },
    {
      approach: "comparison", format: "comparative",
      ar: `${arBase}: دراسة مقارنة بين سياقين`,
      en: `${enBase}: a comparative study of two contexts`,
      qAr: `كيف يختلف ${arBase} بين سياقين مختلفين؟`,
      qEn: `How does ${enBase} differ across two contexts?`
    },
    {
      approach: "applied_context", format: "applied",
      ar: `${arBase} — تطبيق ميداني في بيئة مؤسسية محددة`,
      en: `${enBase}: a field application in a defined institutional setting`,
      qAr: `كيف يُطبَّق ${arBase} عمليًا في بيئة مؤسسية محددة؟`,
      qEn: `How can ${enBase} be applied in a defined institutional setting?`
    },
    {
      approach: "gap", format: "descriptive",
      ar: `${arBase}: الفجوة البحثية واتجاهات التطوير`,
      en: `${enBase}: research gaps and directions for improvement`,
      qAr: `ما الفجوة في الأدبيات حول ${arBase}؟`,
      qEn: `What gap exists in the literature on ${enBase}?`
    },
    {
      approach: "case_study", format: "applied",
      ar: `${arBase} — دراسة حالة`,
      en: `${enBase}: a case study`,
      qAr: `ماذا يكشف ${arBase} في حالة دراسة محددة؟`,
      qEn: `What does ${enBase} reveal in a bounded case study?`
    },
  ];
  return gen.map((g) => ({
    id: g.approach,
    approach: g.approach,
    format: g.format,
    title: (lang === "ar" ? g.ar : g.en).slice(0, 220),
    title_en: g.en.slice(0, 220),
    question: (lang === "ar" ? g.qAr : g.qEn).slice(0, 320),
    keywords_ar: [arBase.slice(0, 80)],
    keywords_en: [enBase.slice(0, 110)]
  }));
}

export function templateBrief(topic: string, terms: { ar?: string[]; en?: string[]; fr?: string[] }, lang: "ar" | "en"): ResearchBriefTemplate {
  const t = topic.replace(/\s+/g, " ").trim().slice(0, 150);
  const ar = lang === "ar";
  return {
    idea: ar
      ? `يبحث هذا المشروع في ${t}، ويحدد المفاهيم والمصادر والأدلة اللازمة لوصفه وتحليله.`
      : `This project examines ${t}, and identifies the concepts, sources and evidence needed to describe and analyse it.`,
    problem: ar
      ? `ما مدى كفاية الممارسات والأدوات الحالية في ${t}؟ وما الفجوة التي يمكن أن تسدها الدراسة؟`
      : `How adequate are current practices and tools for ${t}, and what gap can the study fill?`,
    questions: ar
      ? [`ما الواقع الحالي لـ${t}؟`, "ما العوامل المؤثرة في جودة النتائج؟", "ما التوصيات العملية للتطوير؟"]
      : [`What is the current state of ${t}?`, "Which factors affect the quality of outcomes?", "What practical recommendations can improve it?"],
    objectives: ar
      ? ["توصيف المفاهيم الأساسية وضبط حدودها الاصطلاحية.", "جمع الأدبيات العربية والأجنبية وتصنيفها وفق محاور التحليل.", "اقتراح خطة بحث قابلة للتعديل وأدوات جمع البيانات المناسبة."]
      : ["Define the core concepts and their boundaries.", "Collect Arabic and international literature and classify it by analysis axis.", "Propose an editable research plan and suitable data-collection tools."]
  };
}
