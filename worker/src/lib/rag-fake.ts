// Local-only fake AI binding for tests. Active only when RAG_FAKE_AI is set
// (worker/.dev.vars, which is gitignored) AND ENVIRONMENT is not
// "production". Never set RAG_FAKE_AI in production: it would return canned
// text instead of real model output. The fake vectors are a pure function
// of the text (word hashes), so identical texts get cosine 1 and different
// texts stay below the retrieval threshold unless they share words.

import type { AiRunner } from "./rag";
import { hashText } from "./rag";
import { normalizeArabic } from "./arabic";

const TEST_MODELS = new Set(["@cf/baai/bge-m3", "@cf/google/gemma-4-26b-a4b-it"]);
// Local-only reindex resume hook: a chunk carrying [[ai-fail-twice]] fails
// its embedding for the first two calls (one invocation with two retries),
// then succeeds, so tests can verify pause -> recorded failure -> resume.
const transientFailCount = new Map<string, number>();

function fakeVector(text: string, dims = 256): number[] {
  const normalizedText = normalizeArabic(text);
  const words = normalizedText.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const vector = new Array<number>(dims).fill(0);
  const seeds = words.length ? words : [normalizedText];
  for (const word of seeds) {
    // Every word contributes to ALL dims via a deterministic hash walk, so
    // identical words always align and cosine stays high only when texts
    // share words. Different words decorrelate quickly.
    let h = parseInt(hashText(word).slice(0, 8), 16);
    const weight = 1;
    for (let d = 0; d < dims; d += 1) {
      h = (Math.imul(h ^ (h >>> 7), 2654435761) >>> 0);
      const v = ((h % 2000) / 1000) - 1;
      vector[d] = (vector[d] ?? 0) + weight * v;
    }
    // Rare long words (the test markers) also stamp a strong slot so a
    // shared marker dominates the cosine even in long definitions.
    if (word.length >= 8) {
      const slot = parseInt(hashText(word).slice(8, 16), 16) % dims;
      vector[slot] = (vector[slot] ?? 0) + 12;
    }
  }
  return vector;
}

export function fakeAiRunner(mode: string): AiRunner {
  return async (model: string, inputs: Record<string, unknown>) => {
    if (!TEST_MODELS.has(model)) throw new Error(`unknown model ${model}`);
    if (mode === "fail") throw new Error("fake ai unavailable");
    if (model === "@cf/baai/bge-m3") {
      const raw = inputs.text;
      const texts = Array.isArray(raw) ? raw.map(String) : [String(raw ?? "")];
      if (texts.some((t) => t.includes("[[ai-fail]]"))) throw new Error("3040: Capacity temporarily exceeded, please try again.");
      const markerTexts = texts.filter((t) => t.includes("[[ai-fail-twice]]"));
      if (markerTexts.length) {
        const key = markerTexts.join("\u0000");
        const count = transientFailCount.get(key) ?? 0;
        if (count < 2) {
          transientFailCount.set(key, count + 1);
          throw new Error("3040: Capacity temporarily exceeded, please try again.");
        }
      }
      return { shape: [texts.length, 256], data: texts.map((t) => fakeVector(t)), pooling: "mean" };
    }
    // Generation: echo a short Arabic answer that cites the first chunk.
    const messages = (inputs.messages as Array<{ content?: unknown }> | undefined) ?? [];
    const userText = String(messages[1]?.content ?? "");
    // Research ideation test hooks (local fake only): "[[ai-fail]]" simulates
    // an exhausted quota / failing model so the template fallback is tested.
    if (userText.includes("[[ai-fail]]")) throw new Error("fake ai quota exhausted");
    const topicLine = /^TOPIC:\s*(.+)$/m.exec(userText)?.[1]?.trim() ?? "";
    const langLine = /^LANG:\s*(ar|en)/m.exec(userText)?.[1] ?? "ar";
    if (userText.includes('"task":"nut_research"') || userText.includes('"task":"nut_outline"')) {
      const nutTitle = /^TITLE:\s*(.+)$/m.exec(userText)?.[1]?.trim() ?? "";
      const nutQuestion = /^QUESTION:\s*(.+)$/m.exec(userText)?.[1]?.trim() ?? "";
      const nutTopic = nutTitle && nutTitle !== "-" ? nutTitle : (nutQuestion && nutQuestion !== "-" ? nutQuestion : (langLine === "en" ? "your research topic" : "موضوعك البحثي"));
      const nutItems = [...userText.matchAll(/^- (USR-\d{6}) \| [^|]+ \| (.+?)(?: \| concept: .*)?$/gm)].map((m) => ({ id: m[1]!, title: m[2]!.trim() }));
      const nutCands = [...userText.matchAll(/^- (SAL-CON-\d{6}) \| (.+)$/gm)].map((m) => ({ id: m[1]!, label: m[2]!.trim() }));
      const nutEn = langLine === "en";
      if (userText.includes('"task":"nut_outline"')) {
        const sections: Array<{ heading: string; itemIds: string[]; conceptIds: string[] }> = [];
        if (nutItems[0]) sections.push({ heading: nutEn ? `${nutItems[0].title}: first axis` : `${nutItems[0].title}: المحور الأول`, itemIds: [nutItems[0].id], conceptIds: nutCands[0] ? [nutCands[0].id] : [] });
        if (nutItems[1]) sections.push({ heading: nutEn ? `${nutItems[1].title}: second axis` : `${nutItems[1].title}: المحور الثاني`, itemIds: [nutItems[1].id], conceptIds: [] });
        if (!sections.length && nutCands[0]) sections.push({ heading: nutEn ? "Suggested stars" : "نجوم مقترحة", itemIds: [], conceptIds: nutCands.slice(0, 2).map((c) => c.id) });
        return { response: JSON.stringify({ sections }) };
      }
      return { response: JSON.stringify({
        questions: [
          nutEn ? `How does ${nutTopic} change in practice?` : `كيف يتغير ${nutTopic} في الممارسة؟`,
          nutEn ? `Which factors shape ${nutTopic}?` : `ما العوامل التي تشكل ${nutTopic}؟`
        ],
        ideas: [nutEn ? `Compare ${nutTopic} with current practice.` : `مقارنة ${nutTopic} بالممارسة الحالية.`],
        stars: nutCands.slice(0, 2).map((c) => c.id),
        relations: nutItems.length >= 2 ? [{ from: nutItems[0]!.id, to: nutItems[1]!.id, type: "related" }] : []
      }) };
    }
    if (userText.includes('"task":"research_ideation"')) {
      const arTopic = /[\u0600-\u06FF]/.test(topicLine) ? topicLine : "موضوع بحثي في المكتبات";
      const enTopic = /[\u0600-\u06FF]/.test(topicLine) ? "the chosen research topic" : topicLine || "a research topic";
      const approaches = ["specific_question", "comparison", "applied_context", "gap", "case_study"];
      const formats = ["question", "comparative", "applied", "descriptive", "applied"];
      const directions = approaches.map((approach, i) => ({
        approach, format: formats[i],
        title_ar: `${arTopic} — اتجاه ${i + 1}`,
        title_en: `${enTopic} — direction ${i + 1}`,
        question: langLine === "en" ? `Guiding question ${i + 1} on ${enTopic}?` : `سؤال إرشادي ${i + 1} حول ${arTopic}؟`,
        keywords_ar: ["البيانات الوصفية", "الفهرسة", "المكتبات الجامعية"],
        keywords_en: ["metadata", "cataloging", "university libraries"]
      }));
      return { response: JSON.stringify({ directions }) };
    }
    if (userText.includes('"task":"research_terms"')) {
      if (/marc|البيانات الوصفية|الفهرسة/i.test(topicLine)) {
        return { response: JSON.stringify({
          ar: ["البيانات الوصفية", "الفهرسة الوصفية", "مارك 21", "النماذج اللغوية", "المكتبات الجامعية"],
          en: ["metadata", "descriptive cataloging", "MARC 21", "large language models", "university libraries"],
          fr: ["métadonnées", "catalogage descriptif", "MARC 21", "grands modèles de langue", "bibliothèques universitaires"]
        }) };
      }
      if (/رقمن|الإعارة|إعارة/i.test(topicLine)) {
        return { response: JSON.stringify({
          ar: ["الرقمنة", "الإعارة", "المكتبات العامة", "خدمات المكتبات"],
          en: ["digitization", "lending services", "public libraries"],
          fr: ["numérisation", "services de prêt", "bibliothèques publiques"]
        }) };
      }
      // Generic fallback: derive terms from the topic words themselves.
      const words = topicLine.replace(/\[\[[^\]]+\]\]/g, "").split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4).slice(0, 5);
      const isAr = /[\u0600-\u06FF]/.test(topicLine);
      return { response: JSON.stringify({ ar: isAr ? words : [], en: isAr ? [] : words, fr: [] }) };
    }
    if (userText.includes('"task":"research_brief"')) {
      const t = topicLine.slice(0, 110);
      const en = langLine === "en";
      return { response: JSON.stringify({
        idea: en ? `This project examines ${t} in detail.` : `يبحث هذا المشروع في ${t}، ويحدد المفاهيم والمصادر اللازمة لتحليله.`,
        problem: en ? `Which gaps limit ${t}?` : `ما الفجوة التي تحدد ${t}؟`,
        questions: en ? [`What is ${t}?`, "Which factors matter?", "Which recommendations fit?"] : [`ما واقع ${t}؟`, "ما العوامل المؤثرة؟", "ما التوصيات المناسبة؟"],
        objectives: en ? ["Describe the topic", "Collect real literature", "Propose a plan"] : ["توصيف الموضوع", "جمع الأدبيات الحقيقية", "اقتراح خطة بحث"]
      }) };
    }
    const firstLine = userText.split("\n").find((line) => line.startsWith("[1]")) ?? "[1]";
    return { response: `بناءً على المقاطع المعتمدة: ${firstLine.slice(0, 120)} [1]` };
  };
}

export function resolveAiRunner(env: { AI?: unknown; ENVIRONMENT?: string; RAG_FAKE_AI?: string }): AiRunner | null {
  const fake = env.RAG_FAKE_AI;
  if (fake && env.ENVIRONMENT !== "production") {
    return fakeAiRunner(fake === "fail" ? "fail" : "ok");
  }
  const ai = env.AI as { run?: AiRunner } | undefined;
  if (!ai || typeof ai.run !== "function") return null;
  return (model, inputs) => ai.run!(model, inputs);
}
