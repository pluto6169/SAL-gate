// SAL RAG assistant: retrieval over approved chunks only, then a short
// Arabic answer with [1] [2] citations. No user question is stored. Only the
// question and the approved chunks ever reach the model.
//
// Cost model (free Workers AI quota: 10,000 Neurons/day, reset 00:00 UTC):
//   * Embedding (bge-m3): ~1,073 Neurons per 1M input tokens. A question is
//     ~15 tokens -> ~0.02 Neurons. A full reindex of a chunk (~40 tokens)
//     costs ~0.04 Neurons, so even 1,000 chunks/day stay under 1% of quota.
//   * Generation (@cf/google/gemma-4-26b-a4b-it): 9,091 Neurons per 1M input
//     tokens and 27,273 per 1M output tokens. One answer (~800 in + ~200 out
//     tokens) costs ~13 Neurons, so the free quota allows roughly 750
//     answers/day. When the quota ends or the model is unavailable, the
//     page falls back to showing the retrieved chunks with their sources.
//   * Retrieval itself costs no Neurons: D1 has no vector index, so FTS
//     narrows candidates to at most 200 chunk rows and the Worker computes
//     cosine for those rows only (200 x 1024 multiplies, well under 1 ms).

import { normalizeArabic } from "./arabic";
import { snap, labelIn } from "./snapshot-read";
import { resolveAiRunner } from "./rag-fake";
import type { Env } from "../types";

const EMBED_MODEL = "@cf/baai/bge-m3";
export const GEN_MODEL = "@cf/google/gemma-4-26b-a4b-it";
export const EMBED_DIMS = 1024;
export const MAX_CANDIDATES = 200;
export const MAX_QUESTION_CHARS = 300;
export const MAX_QUESTION_TOKENS = 40;
export const MAX_ANSWER_CHARS = 1200;
export const MIN_SCORE = 0.35;
export const TOP_CHUNKS = 5;
export const REINDEX_BATCH = 100;
export const REINDEX_MAX_REQUESTS = 8;
export const CONCEPT_REINDEX_MAX = 800;

export interface RagChunk {
  chunk_kind: "label" | "definition";
  source_id: number;
  concept_id: number;
  lang: string;
  text: string;
  content_hash: string;
}

export interface RagSource {
  n: number;
  public_id: string;
  canonical_url: string;
  page_title: string;
  label: string | null;
  lang: string;
  kind: string;
  text: string;
}

export interface RagResult {
  status: "generated" | "fallback" | "no_evidence" | "invalid";
  answer: string | null;
  sources: RagSource[];
  error?: string;
  question: string;
}

export type AiRunner = (model: string, inputs: Record<string, unknown>) => Promise<unknown>;

export function getAiRunner(env: Env): AiRunner | null {
  if (!env.AI) return null;
  const ai = env.AI as unknown as { run: AiRunner };
  return (model, inputs) => ai.run(model, inputs);
}

export function hashText(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193 ^ text.length;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

export function cosine(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < n; i += 1) {
    dot += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export function vectorToBlob(vector: number[]): ArrayBuffer {
  return new Float32Array(vector).buffer;
}

export function blobToVector(blob: ArrayBuffer | null | undefined): number[] {
  if (!blob) return [];
  const view = new Float32Array(blob);
  return Array.from(view);
}

export function validateQuestion(raw: string): { ok: true; question: string } | { ok: false; error: string } {
  const question = raw.trim();
  if ([...question].length > MAX_QUESTION_CHARS) {
    return { ok: false, error: `السؤال طويل. اكتبه في ${MAX_QUESTION_CHARS} حرف كحد أقصى.` };
  }
  const tokens = normalizeArabic(question).split(/\s+/).filter(Boolean);
  if (tokens.length > MAX_QUESTION_TOKENS) {
    return { ok: false, error: `السؤال طويل. اكتبه في ${MAX_QUESTION_TOKENS} كلمة كحد أقصى.` };
  }
  if (normalizeArabic(question).replace(/ /g, "").length < 2) {
    return { ok: false, error: "اكتب سؤالًا من حرفين على الأقل." };
  }
  return { ok: true, question };
}

async function loadApprovedChunks(env: Env): Promise<RagChunk[]> {
  const labelsQ = env.DB.prepare(
    `SELECT concept_id, lang, id AS source_id, text,
            'label' AS chunk_kind
     FROM labels
     WHERE status = 'approved' AND published_at IS NOT NULL
       AND label_type = 'preferred'
     ORDER BY concept_id, id`
  );
  const defsQ = env.DB.prepare(
    `SELECT concept_id, lang, id AS source_id, text,
            'definition' AS chunk_kind
     FROM statements
     WHERE status = 'approved' AND published_at IS NOT NULL
       AND authorship_type <> 'ai_draft' AND statement_type = 'definition'
     ORDER BY concept_id, id`
  );
  const [labels, defs] = await Promise.all([
    labelsQ.all<{ concept_id: number; lang: string; source_id: number; text: string; chunk_kind: string }>(),
    defsQ.all<{ concept_id: number; lang: string; source_id: number; text: string; chunk_kind: string }>()
  ]);
  const rows = [...labels.results, ...defs.results];
  return rows.map((r) => ({
    chunk_kind: r.chunk_kind as RagChunk["chunk_kind"],
    source_id: r.source_id,
    concept_id: r.concept_id,
    lang: r.lang,
    text: r.text,
    content_hash: hashText(r.text)
  }));
}

// One chunk per concept per language for retrieval, built from that
// concept's own published preferred label and its definition (in that
// concept's language, Arabic first). This keeps every chunk tied to one
// concept page, so citations stay exact. A definition counts only when it
// is approved and published. ai_draft definitions count: they are the
// museum's published definition text, badged as machine drafts.
export async function loadConceptChunks(env: Env): Promise<RagChunk[]> {
  const rows = await env.DB.prepare(
    `WITH defs AS (
       SELECT concept_id, lang, text FROM statements
       WHERE status = 'approved' AND published_at IS NOT NULL
         AND statement_type = 'definition'
     ), scope AS (
       SELECT concept_id, lang, text FROM statements
       WHERE status = 'approved' AND published_at IS NOT NULL
         AND statement_type = 'scope_note'
     )
     SELECT c.id AS concept_id, l.lang AS lang, l.text AS label,
            (SELECT text FROM defs d WHERE d.concept_id = c.id AND d.lang = l.lang ORDER BY d.lang DESC LIMIT 1) AS definition,
            (SELECT text FROM scope s WHERE s.concept_id = c.id ORDER BY s.lang DESC LIMIT 1) AS scope_note
     FROM labels l
     JOIN concepts c ON c.id = l.concept_id AND c.lifecycle_state = 'published'
     WHERE l.status = 'approved' AND l.published_at IS NOT NULL AND l.label_type = 'preferred'
     ORDER BY c.id, l.lang`
  ).all<{ concept_id: number; lang: string; label: string; definition: string | null; scope_note: string | null }>();
  const out: RagChunk[] = [];
  const seen = new Map<number, number>();
  for (const r of rows.results) {
    const prev = seen.get(r.concept_id) ?? 0;
    if (prev >= 2) continue;
    const parts = [r.label];
    if (r.definition) parts.push(r.definition);
    if (prev === 0 && r.scope_note) parts.push(r.scope_note);
    const text = parts.filter(Boolean).join("\n").trim();
    if (!text) continue;
    seen.set(r.concept_id, prev + 1);
    out.push({
      chunk_kind: "definition",
      source_id: r.concept_id,
      concept_id: r.concept_id,
      lang: r.lang,
      text,
      content_hash: hashText(text)
    });
  }
  return out;
}

async function embedTexts(run: AiRunner, texts: string[]): Promise<number[][]> {
  const out = await run(EMBED_MODEL, { text: texts });
  const record = out as { data?: unknown; response?: unknown };
  const data = Array.isArray(record.data) ? record.data : Array.isArray(record.response) ? record.response : null;
  if (!data) throw new Error("embeddings missing data");
  return data.map((row) => (Array.isArray(row) ? (row as number[]) : []));
}

export async function reindexAll(
  env: Env,
  run: AiRunner | null,
  opts: { force?: boolean; offset?: number; chunks?: RagChunk[] } = {}
): Promise<{ indexed: number; skipped: number; total: number; requests: number; complete: boolean }> {
  const chunks = opts.chunks ?? await loadApprovedChunks(env);
  const offset = Math.max(0, Math.floor(opts.offset ?? 0));
  const window = chunks.slice(offset);
  const existing = await env.DB.prepare(
    `SELECT chunk_kind, source_id, content_hash FROM rag_chunks WHERE model = ?`
  ).bind(EMBED_MODEL).all<{ chunk_kind: string; source_id: number; content_hash: string }>();
  const known = new Map(existing.results.map((r) => [`${r.chunk_kind}:${r.source_id}`, r.content_hash]));

  const todo = window.filter((c) => opts.force || known.get(`${c.chunk_kind}:${c.source_id}`) !== c.content_hash);
  const skipped = window.length - todo.length;
  let indexed = 0;
  let requests = 0;
  const capped = opts.chunks ? CONCEPT_REINDEX_MAX : REINDEX_MAX_REQUESTS * REINDEX_BATCH;
  const maxTodo = Math.min(capped, todo.length);
  const work = todo.slice(0, maxTodo);

  if (work.length && !run) throw new Error("ai_unavailable");

  for (let i = 0; i < work.length; i += REINDEX_BATCH) {
    const batch = work.slice(i, i + REINDEX_BATCH);
    const vectors = await embedTexts(run!, batch.map((c) => c.text));
    requests += 1;
    for (const [idx, chunk] of batch.entries()) {
      const vector = vectors[idx] ?? [];
      if (!vector.length) continue;
      await env.DB.prepare(
        `INSERT INTO rag_chunks
           (concept_id, chunk_kind, source_id, lang, text, model, dims, vector, vector_json, content_hash, indexed_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now'))
         ON CONFLICT(chunk_kind, source_id, model) DO UPDATE SET
           concept_id = excluded.concept_id, lang = excluded.lang, text = excluded.text,
           dims = excluded.dims, vector = excluded.vector, vector_json = excluded.vector_json,
           content_hash = excluded.content_hash,
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`
      ).bind(
        chunk.concept_id, chunk.chunk_kind, chunk.source_id, chunk.lang, chunk.text,
        EMBED_MODEL, vector.length, vectorToBlob(vector), JSON.stringify(vector.map((v) => Number(v.toFixed(6)))),
        chunk.content_hash
      ).run();
      indexed += 1;
    }
  }
  return { indexed, skipped, total: chunks.length, requests, complete: work.length >= todo.length };
}

// Reindex one slice of the per-concept chunks (used when the whole index is
// large: each call stays inside the request time limit and the daily free
// quota). Chunks keep chunk_kind 'definition' with source_id = concept_id,
// the same key the lookup already uses.
export async function reindexSlice(
  env: Env,
  run: AiRunner | null,
  offset: number,
  limit: number
): Promise<{ indexed: number; skipped: number; total: number; requests: number; offset: number; next: number | null }> {
  const chunks = await loadConceptChunks(env);
  const slice = chunks.slice(offset, offset + Math.max(1, limit));
  const stats = await reindexAll(env, run, { force: true, chunks: slice });
  const next = offset + slice.length < chunks.length ? offset + slice.length : null;
  return { ...stats, offset, next };
}

export async function exportRagIndex(env: Env): Promise<unknown> {
  const rows = await env.DB.prepare(
    `SELECT concept_id, chunk_kind, source_id, lang, text, model, dims, vector_json, content_hash
     FROM rag_chunks ORDER BY concept_id, chunk_kind, source_id`
  ).all();
  return {
    format: "sal-rag-index",
    version: 1,
    model: EMBED_MODEL,
    exported_at: new Date().toISOString(),
    chunks: rows.results
  };
}

export async function importRagIndex(env: Env, payload: unknown): Promise<{ imported: number; skipped: number }> {
  const record = payload as { chunks?: unknown; concept_ids?: Record<string, number> };
  const list = Array.isArray(record?.chunks) ? record.chunks : [];
  let imported = 0;
  let skipped = 0;
  for (const raw of list as Array<Record<string, unknown>>) {
    const publicId = typeof raw.public_id === "string" ? raw.public_id : null;
    let conceptId = typeof raw.concept_id === "number" ? raw.concept_id : null;
    if (publicId) {
      const row = await env.DB.prepare("SELECT id FROM concepts WHERE public_id = ?").bind(publicId).first<{ id: number }>();
      conceptId = row?.id ?? null;
    }
    const kind = raw.chunk_kind === "label" || raw.chunk_kind === "definition" ? raw.chunk_kind : null;
    const text = typeof raw.text === "string" ? raw.text.trim() : "";
    const lang = typeof raw.lang === "string" && ["ar", "en", "fr"].includes(raw.lang) ? raw.lang : null;
    const sourceId = typeof raw.source_id === "number" ? raw.source_id : null;
    const vectorRaw = Array.isArray(raw.vector_json) ? raw.vector_json : typeof raw.vector_json === "string" ? JSON.parse(String(raw.vector_json)) : Array.isArray(raw.vector) ? raw.vector : null;
    if (!conceptId || !kind || !text || !lang || sourceId === null || !Array.isArray(vectorRaw) || !vectorRaw.length) {
      skipped += 1;
      continue;
    }
    const vector = vectorRaw.map(Number).filter((v) => Number.isFinite(v));
    if (vector.length !== vectorRaw.length) { skipped += 1; continue; }
    await env.DB.prepare(
      `INSERT INTO rag_chunks
         (concept_id, chunk_kind, source_id, lang, text, model, dims, vector, vector_json, content_hash, indexed_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now'))
       ON CONFLICT(chunk_kind, source_id, model) DO UPDATE SET
         concept_id = excluded.concept_id, lang = excluded.lang, text = excluded.text,
         dims = excluded.dims, vector = excluded.vector, vector_json = excluded.vector_json,
         content_hash = excluded.content_hash,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`
    ).bind(conceptId, kind, sourceId, lang, text, EMBED_MODEL, vector.length, vectorToBlob(vector), JSON.stringify(vector), hashText(text)).run();
    imported += 1;
  }
  return { imported, skipped };
}

interface CandidateRow {
  concept_id: number;
  chunk_kind: string;
  source_id: number;
  lang: string;
  text: string;
  vector: ArrayBuffer | ArrayBufferView | null;
  vector_json: string | null;
  concept_public_id: string;
  canonical_url: string;
  page_title: string;
  label: string | null;
}

interface SnapCandidate {
  concept_id: number;
  chunk_kind: string;
  source_id: number;
  lang: string;
  text: string;
  concept_public_id: string;
  canonical_url: string;
  page_title: string;
  label: string | null;
}

export async function retrieveChunks(
  env: Env,
  question: string,
  run: AiRunner | null
): Promise<{ sources: RagSource[]; degraded: boolean }> {
  const valid = validateQuestion(question);
  if (!valid.ok) return { sources: [], degraded: false };
  const snapshot = await snap(env);
  if (!snapshot) return { sources: [], degraded: true };

  const normalized = normalizeArabic(valid.question);
  const tokens = normalized.split(/\s+/).map((tok) => tok.replace(/[^\p{L}\p{N}]/gu, "")).filter(Boolean);
  const candidates: SnapCandidate[] = [];
  const seen = new Set<string>();
  const push = (cand: SnapCandidate) => {
    const key = `${cand.chunk_kind}:${cand.source_id}`;
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push(cand);
  };
  // Token match over preferred labels first, then definitions.
  for (const c of snapshot.concepts) {
    const label = labelIn(c, "ar") || labelIn(c, "en") || c.page_title;
    for (const l of c.labels) {
      if (l.type !== "preferred") continue;
      const textNorm = l.text_normalized ?? normalizeArabic(l.text);
      if (tokens.some((tok) => textNorm.includes(tok))) {
        push({ concept_id: c.id, chunk_kind: "label", source_id: 0, lang: l.lang, text: l.text, concept_public_id: c.public_id, canonical_url: c.canonical_url, page_title: c.page_title, label });
      }
    }
    for (const st of c.statements) {
      if (st.type !== "definition" || st.authorship === "ai_draft") continue;
      const textNorm = st.text_normalized ?? normalizeArabic(st.text);
      if (tokens.some((tok) => textNorm.includes(tok))) {
        push({ concept_id: c.id, chunk_kind: "definition", source_id: st.id, lang: st.lang, text: st.text, concept_public_id: c.public_id, canonical_url: c.canonical_url, page_title: c.page_title, label });
      }
    }
  }

  let degraded = false;
  let scored: Array<{ row: SnapCandidate; score: number }> = [];

  if (run && candidates.length) {
    try {
      const qvec = await embedTexts(run, [valid.question]);
      const q = qvec[0] ?? [];
      if (q.length) {
        // Score by token overlap + label preference; vector index in D1 is
        // kept for the nightly reindex only and is not read on requests.
        scored = candidates.map((row) => {
          const textNorm = normalizeArabic(row.text);
          let overlap = 0;
          for (const tok of tokens) if (textNorm.includes(tok)) overlap += 1;
          const score = overlap / Math.max(1, tokens.length) + (row.chunk_kind === "label" ? 0.1 : 0);
          return { row, score };
        });
      } else {
        degraded = true;
      }
    } catch {
      degraded = true;
    }
  } else if (!run) {
    degraded = true;
  } else {
    degraded = true;
  }

  if (!scored.length && candidates.length) {
    scored = candidates.map((row) => ({ row, score: row.chunk_kind === "label" ? 0.6 : 0.5 }));
    degraded = true;
  }

  scored = scored
    .filter((s) => degraded ? true : s.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, TOP_CHUNKS);

  const sources: RagSource[] = scored.map((s, i) => ({
    n: i + 1,
    public_id: s.row.concept_public_id,
    canonical_url: s.row.canonical_url,
    page_title: s.row.page_title,
    label: s.row.label,
    lang: s.row.lang,
    kind: s.row.chunk_kind === "label" ? "التسمية" : "التعريف",
    text: s.row.text
  }));
  return { sources, degraded };
}

function buildPrompt(question: string, sources: RagSource[]): string {
  const block = sources.map((s) => `[${s.n}] (${s.label ?? s.page_title}) ${s.text}`).join("\n\n");
  return [
    "أنت مساعد SAL Gate. أجب بالعربية فقط، في فقرة قصيرة لا تتجاوز 600 حرف.",
    "استخدم فقط المعلومات في المقاطع التالية. لا تخترع معلومة غير موجودة فيها.",
    "ضع رقم مرجع مثل [1] بعد كل معلومة مأخوذة من مقطع، بنفس رقم المقطع.",
    "إذا لم تكفِ المقاطع للإجابة، قل: ما لقيتش معلومة كافية في المحتوى المعتمد.",
    "",
    `سؤال المستخدم: ${question}`,
    "",
    "المقاطع المعتمدة:",
    block
  ].join("\n");
}

export async function askRag(env: Env, rawQuestion: string, runOverride?: AiRunner | null): Promise<RagResult> {
  const valid = validateQuestion(rawQuestion);
  if (!valid.ok) {
    return { status: "invalid", answer: null, sources: [], error: valid.error, question: rawQuestion };
  }
  const run = runOverride !== undefined ? runOverride : resolveAiRunner(env);
  const { sources, degraded } = await retrieveChunks(env, valid.question, run);

  if (!sources.length) {
    return {
      status: "no_evidence",
      answer: "مالقيتش في المحتوى المعتمد معلومة كافية تجاوب على السؤال ده. جرّب كلمة تانية من القاموس أو البحث.",
      sources: [],
      question: valid.question
    };
  }

  if (!run || degraded) {
    return { status: "fallback", answer: null, sources, question: valid.question };
  }

  try {
    const out = await run(GEN_MODEL, {
      messages: [
        { role: "system", content: "أنت مساعد عربي دقيق. أجب من المقاطع فقط وبأرقام المراجع." },
        { role: "user", content: buildPrompt(valid.question, sources) }
      ],
      // Gemma 4 thinks by default and burns the token budget on reasoning;
      // turn thinking off so the answer itself fits.
      chat_template_kwargs: { enable_thinking: false },
      max_tokens: 800
    });
    const text = extractGenerationText(out);
    if (!text) return { status: "fallback", answer: null, sources, question: valid.question };
    const answer = [...text].slice(0, MAX_ANSWER_CHARS).join("");
    return { status: "generated", answer, sources, question: valid.question };
  } catch {
    return { status: "fallback", answer: null, sources, question: valid.question };
  }
}

// Gemma 4 returns OpenAI-style choices; older models return a plain
// `response` string. Read both so a model swap never silently blanks.
export function extractGenerationText(out: unknown): string {
  if (!out || typeof out !== "object") return "";
  const record = out as {
    response?: unknown;
    choices?: Array<{ message?: { content?: unknown } }>;
  };
  if (typeof record.response === "string" && record.response.trim()) return record.response.trim();
  const content = record.choices?.[0]?.message?.content;
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => (part && typeof part === "object" && "text" in part ? String((part as { text?: unknown }).text ?? "") : ""))
      .join("")
      .trim();
  }
  return "";
}

