// Workers AI for research ideation with a hard budget of 3 model calls per
// project. Every step's result is stored in the project (D1 data_json) and in
// the shared research_ai_cache table, so repeating a step reuses the saved
// result instead of calling the model again. On missing binding, exhausted
// free quota or any error the step falls back to deterministic templates and
// the page keeps working.

import { GEN_MODEL, extractGenerationText, type AiRunner } from "./rag";
import { resolveAiRunner } from "./rag-fake";
import { normalizeArabic } from "./arabic";
import {
  IDEATION_PROMPT_VERSION,
  briefSystemPrompt,
  briefUserPrompt,
  ideationSystemPrompt,
  ideationUserPrompt,
  parseBriefJson,
  parseDirectionsJson,
  parseTermsJson,
  templateBrief,
  templateDirections,
  termsSystemPrompt,
  termsUserPrompt,
  type IdeationDirection,
  type ResearchTerms
} from "./prompts/research-ideation";
import { analyzeTopicTerms, translateTopic } from "./research-topic";
import type { Language } from "./i18n";
import type { Env } from "../types";

export const MAX_AI_CALLS = 3;

export interface AiStepRecord<T = unknown> {
  at: string;
  source: "ai" | "cache" | "template";
  data: T;
  prompt_version?: string;
}

interface AiHost {
  ai_calls: number;
  ai_steps: Record<string, AiStepRecord>;
}

function trLang(lang: Language): "ar" | "en" {
  return lang === "en" ? "en" : "ar";
}

function cacheKey(step: string, lang: Language, input: string): string {
  const basis = `${IDEATION_PROMPT_VERSION}:${step}:${lang}:${normalizeArabic(input).toLowerCase()}`;
  let h = 2166136261;
  for (let i = 0; i < basis.length; i += 1) { h ^= basis.charCodeAt(i); h = Math.imul(h, 16777619); }
  return `ai:${step}:${(h >>> 0).toString(36)}`;
}

async function aiCacheGet(env: Env, key: string): Promise<AiStepRecord | null> {
  try {
    const row = await env.DB.prepare("SELECT payload_json FROM research_ai_cache WHERE cache_key = ?").bind(key).first<{ payload_json: string }>();
    if (!row) return null;
    const parsed = JSON.parse(row.payload_json) as { at?: string; source?: string; data?: unknown };
    if (!parsed || parsed.data === undefined) return null;
    return { at: parsed.at ?? new Date().toISOString(), source: parsed.source === "ai" ? "ai" : "cache", data: parsed.data, prompt_version: IDEATION_PROMPT_VERSION };
  } catch { return null; }
}

async function aiCachePut(env: Env, key: string, step: string, payload: AiStepRecord): Promise<void> {
  try {
    const now = new Date().toISOString();
    await env.DB.prepare("INSERT INTO research_ai_cache (cache_key, step, prompt_version, payload_json, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(cache_key) DO UPDATE SET payload_json = excluded.payload_json, created_at = excluded.created_at")
      .bind(key, step, IDEATION_PROMPT_VERSION, JSON.stringify(payload), now).run();
  } catch { /* cache table missing: the project copy still holds the result */ }
}

async function callModel(run: AiRunner, system: string, user: string, maxTokens: number): Promise<string> {
  const out = await run(GEN_MODEL, {
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
    chat_template_kwargs: { enable_thinking: false },
    max_tokens: maxTokens
  });
  return extractGenerationText(out);
}

interface StepOptions<T> {
  env: Env;
  host: AiHost;
  step: string;
  inputKey: string;
  lang: Language;
  system: string;
  user: string;
  maxTokens: number;
  parse: (text: string) => T | null;
  fallback: () => T;
}

async function runStep<T>(opts: StepOptions<T>): Promise<AiStepRecord<T>> {
  const { env, host, step, lang } = opts;
  host.ai_steps = host.ai_steps && typeof host.ai_steps === "object" ? host.ai_steps : {};
  host.ai_calls = typeof host.ai_calls === "number" ? host.ai_calls : 0;
  // 1) Saved project result for this step: reuse, no model call.
  const existing = host.ai_steps[step] as AiStepRecord<T> | undefined;
  if (existing && existing.data !== undefined) return existing;
  // 2) Shared D1 cache for the same step + input + language.
  const key = cacheKey(step, lang, opts.inputKey);
  const cached = await aiCacheGet(env, key);
  if (cached) {
    const rec: AiStepRecord<T> = { at: cached.at, source: cached.source === "ai" ? "cache" : "cache", data: cached.data as T, prompt_version: IDEATION_PROMPT_VERSION };
    host.ai_steps[step] = rec as AiStepRecord;
    return rec;
  }
  // 3) Model call within the per-project budget.
  const run = resolveAiRunner(env);
  if (!run || host.ai_calls >= MAX_AI_CALLS) {
    const rec: AiStepRecord<T> = { at: new Date().toISOString(), source: "template", data: opts.fallback(), prompt_version: IDEATION_PROMPT_VERSION };
    host.ai_steps[step] = rec as AiStepRecord;
    return rec;
  }
  host.ai_calls += 1;
  try {
    const text = await callModel(run, opts.system, opts.user, opts.maxTokens);
    const parsed = opts.parse(text);
    if (parsed) {
      const rec: AiStepRecord<T> = { at: new Date().toISOString(), source: "ai", data: parsed, prompt_version: IDEATION_PROMPT_VERSION };
      host.ai_steps[step] = rec as AiStepRecord;
      await aiCachePut(env, key, step, rec);
      return rec;
    }
  } catch (e) {
    console.warn(`[research] AI step ${step} failed, using template: ${e instanceof Error ? e.message : String(e)}`);
  }
  const rec: AiStepRecord<T> = { at: new Date().toISOString(), source: "template", data: opts.fallback(), prompt_version: IDEATION_PROMPT_VERSION };
  host.ai_steps[step] = rec as AiStepRecord;
  return rec;
}

export async function runDirectionsStep(
  env: Env,
  host: AiHost,
  topic: string,
  answers: string[],
  lang: Language
): Promise<AiStepRecord<IdeationDirection[]>> {
  const l = trLang(lang);
  const inputKey = `${topic}|${answers.join(" ").slice(0, 160)}`;
  return runStep<IdeationDirection[]>({
    env, host, step: "directions", inputKey, lang,
    system: ideationSystemPrompt(l),
    user: ideationUserPrompt(topic, answers, l),
    maxTokens: 1500,
    parse: (text) => parseDirectionsJson(text, l, topic, (s) => translateTopic(s, "en")),
    fallback: () => templateDirections(topic, l, (s) => translateTopic(s, "en"), (s) => s)
  });
}

export async function runTermsStep(
  env: Env,
  host: AiHost,
  topic: string,
  lang: Language,
  keywords: { ar?: string[]; en?: string[] }
): Promise<AiStepRecord<ResearchTerms>> {
  const l = trLang(lang);
  return runStep<ResearchTerms>({
    env, host, step: "terms", inputKey: topic, lang,
    system: termsSystemPrompt(l),
    user: termsUserPrompt(topic, l, keywords),
    maxTokens: 420,
    parse: (text) => {
      const parsed = parseTermsJson(text);
      return parsed ? { ...parsed, source: "ai" as const } : null;
    },
    fallback: () => ({ ...analyzeTopicTerms(topic, null, keywords), source: "template" as const })
  });
}

export async function runBriefStep(
  env: Env,
  host: AiHost,
  topic: string,
  terms: ResearchTerms,
  lang: Language
): Promise<AiStepRecord<{ idea: string; problem: string; questions: string[]; objectives: string[] }>> {
  const l = trLang(lang);
  return runStep<{ idea: string; problem: string; questions: string[]; objectives: string[] }>({
    env, host, step: "brief", inputKey: topic, lang,
    system: briefSystemPrompt(l),
    user: briefUserPrompt(topic, terms, l),
    maxTokens: 520,
    parse: (text) => parseBriefJson(text),
    fallback: () => templateBrief(topic, terms, l)
  });
}
