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
//   * Retrieval itself costs no Neurons: D1 has no vector index, so the
//     requested-language LIKE match narrows candidates to at most
//     RAG_CANDIDATE_LIMIT (60) rows and the Worker computes cosine for
//     those rows only (60 x 1024 multiplies, well under 1 ms).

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
export const TOP_CHUNKS = 8;
// Live retrieval reads the requested language only, with a small hard cap.
// No full-table scan per question: rows_read stays in the tens.
// 60 keeps the per-request CPU/memory inside free Worker limits even when
// every candidate carries a 1024-dim JSON vector; 120 intermittently
// tripped "Worker exceeded resource limits" (HTTP 503) on broad terms.
export const RAG_CANDIDATE_LIMIT = 60;
// Candidate concepts are picked first (token hits over every label language),
// then only their chunks are scored. 12 concepts stay inside the same
// per-request chunk budget as the old 60-row cap.
export const RAG_CANDIDATE_CONCEPTS = 12;
export const RAG_VECTOR_LIMIT = 40;
export const RAG_META = { rows_read: 0, lang: "ar", source: "none" as "d1" | "snapshot" | "none", reason: "" };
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

// Multilingual question tokenizer: Arabic, English and French stop words
// plus the words that only frame a question (what is / qu'est-ce que /
// ما هو / الفرق بين). Keeping these out of the candidate query is what
// stops "what" or "the" from filling the candidate cap with unrelated
// concepts in every language.
export const QUESTION_STOPWORDS = new Set<string>([
  // Arabic
  "ما", "ماذا", "هو", "هي", "عن", "في", "من", "الى", "إلى", "على", "بين", "كيف", "اين", "أين", "متي", "متى", "لماذا", "هل", "اشرح", "إشرح", "وضح", "عرف", "تعريف", "يعني", "الفرق", "هذا", "هذه", "ذلك", "التي", "الذي", "يا", "لو", "سمحت", "ممكن", "عايز", "عاوز", "وريني", "قولي", "ايه", "إيه", "تعني", "مقصود",
  // English
  "what", "is", "are", "was", "were", "the", "of", "and", "or", "to", "in", "on", "for", "a", "an", "between", "difference", "differences", "explain", "define", "definition", "meaning", "mean", "does", "do", "did", "how", "why", "when", "where", "which", "who", "about", "with", "by", "from", "as", "at", "it", "this", "that", "these", "those", "tell", "me", "can", "you", "please", "some", "any", "there",
  // French
  "qu", "est", "ce", "cet", "cette", "ces", "que", "quoi", "qui", "la", "le", "les", "des", "de", "du", "un", "une", "et", "ou", "à", "au", "aux", "en", "dans", "pour", "par", "sur", "entre", "différence", "difference", "explique", "expliquer", "expliquez", "signifie", "signifier", "définition", "definition", "comment", "pourquoi", "quel", "quelle", "quels", "quelles", "avec", "se", "sa", "son", "ses", "ne", "pas", "ceci", "cela", "d", "l", "s", "c", "n", "y",
]);

export function tokenizeQuestion(question: string): string[] {
  const lower = question.normalize("NFC").toLowerCase();
  return lower
    .split(/[^\p{L}\p{N}]+/u)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2 && !QUESTION_STOPWORDS.has(token));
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

// Two-level index: for every published concept and every language that
// has a preferred label, emit up to two chunks:
//   * label      — the preferred label text alone (for short name questions)
//   * definition — "<label>: <definition>" plus the scope note when present
//                  (for long/paraphrased questions)
// This keeps every chunk tied to exactly one concept page, so citations
// stay exact. A definition is published text only: ai_draft definitions
// are the museum's published definition text. If a concept or language
// has no definition, only its label chunk exists — nothing is invented.
// source_id for definition chunks is the statements.id of the definition
// row, so reindexAll's (chunk_kind, source_id, model) conflict key works
// in both force and hash-skip modes. Label chunks keep the labels.id.

export async function loadConceptChunks(env: Env): Promise<RagChunk[]> {
  const rows = await env.DB.prepare(
    `WITH defs AS (
       SELECT concept_id, lang, id AS stmt_id, text FROM statements
       WHERE status = 'approved' AND published_at IS NOT NULL
         AND statement_type = 'definition'
     ), scope AS (
       SELECT concept_id, lang, text FROM statements
       WHERE status = 'approved' AND published_at IS NOT NULL
         AND statement_type = 'scope_note'
     )
     SELECT c.id AS concept_id, l.lang AS lang,
            l.id AS label_id, l.text AS label,
            (SELECT d.text FROM defs d WHERE d.concept_id = c.id AND d.lang = l.lang ORDER BY d.stmt_id LIMIT 1) AS definition,
            (SELECT d.stmt_id FROM defs d WHERE d.concept_id = c.id AND d.lang = l.lang ORDER BY d.stmt_id LIMIT 1) AS def_stmt_id,
            (SELECT s.text FROM scope s WHERE s.concept_id = c.id AND s.lang = l.lang ORDER BY s.text LIMIT 1) AS scope_note
     FROM labels l
     JOIN concepts c ON c.id = l.concept_id AND c.lifecycle_state = 'published'
     WHERE l.status = 'approved' AND l.published_at IS NOT NULL
     ORDER BY c.id, l.lang, l.id`
  ).all<{ concept_id: number; lang: string; label_id: number; label: string; definition: string | null; def_stmt_id: number | null; scope_note: string | null }>();
  const out: RagChunk[] = [];
  for (const r of rows.results) {
    const label = (r.label ?? "").trim();
    if (!label) continue;
    out.push({
      chunk_kind: "label",
      source_id: r.label_id,
      concept_id: r.concept_id,
      lang: r.lang,
      text: label,
      content_hash: hashText(label)
    });
    const definition = (r.definition ?? "").trim();
    if (definition && r.def_stmt_id != null) {
      const parts = [label + ":", definition];
      const scope = (r.scope_note ?? "").trim();
      if (scope) parts.push(scope);
      const text = parts.join(" ").replace(/\s+/g, " ").trim();
      if (text) {
        out.push({
          chunk_kind: "definition",
          source_id: r.def_stmt_id,
          concept_id: r.concept_id,
          lang: r.lang,
          text,
          content_hash: hashText(text)
        });
      }
    }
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

// Reindex one slice of the two-level concept chunks (used when the whole
// index is large: each call stays inside the request time limit and the
// daily free quota). Chunk keys are (chunk_kind, source_id, model).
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

interface D1CandidateRow {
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

// Live retrieval from rag_chunks (the index we built), requested lang only.
// Candidates come from normalized label/definition token hits so the row
// count stays small; vectors are then scored by cosine in the Worker.
// Returns null on any D1/AI failure so callers fall back to the snapshot.
async function retrieveFromD1(
  env: Env,
  question: string,
  lang: string,
  run: AiRunner | null
): Promise<{ sources: RagSource[]; rowsRead: number } | null> {
  RAG_META.reason = "";
  if (!run || !env.DB) { RAG_META.reason = (RAG_META.reason ? RAG_META.reason + "|" : "") + (!env.DB ? "no_db" : "no_runner"); console.log(JSON.stringify({ rag: "d1_no_runner", has_db: Boolean(env.DB), reason: RAG_META.reason })); return null; }
  // Raw tokens in the question's own spelling (rag_chunks.text keeps the
  // original diacritics/spelling), but with Arabic/English/French stop
  // words removed before the LIKE fan-out: "what/the/la/في/ما" otherwise
  // flood the candidate cap with unrelated concepts (cand=60, wrong rows).
  const tokens = tokenizeQuestion(question).slice(0, 6);
  if (!tokens.length) { RAG_META.reason = (RAG_META.reason ? RAG_META.reason + "|" : "") + "no_tokens"; return null; }
  const likes = tokens.map(() => `LOWER(rc.text) LIKE ?`).join(" OR ");
  const binds = tokens.map((t) => `%${t}%`);
  let rows: D1CandidateRow[] = [];
  let candidateConcepts = 0;
  try {
    // Step 1: candidate concepts by token hits over EVERY language and label
    // kind (preferred labels and alternatives, ar/en/fr together). The
    // question language no longer filters the index: an English question
    // pulls in the concept whose English label matches, even when that
    // concept only has an Arabic definition.
    const hitExpr = tokens.map(() => `(CASE WHEN LOWER(rc.text) LIKE ? THEN 1 ELSE 0 END)`).join(" + ");
    const labelExpr = tokens.map(() => `(CASE WHEN rc.chunk_kind = 'label' AND LOWER(rc.text) LIKE ? THEN 1 ELSE 0 END)`).join(" + ");
    const conceptRes = await env.DB.prepare(
      `SELECT rc.concept_id AS concept_id,
              SUM(${hitExpr}) AS token_hits,
              SUM(${labelExpr}) AS label_hits,
              MAX(CASE WHEN rc.lang = ? THEN 1 ELSE 0 END) AS same_lang
       FROM rag_chunks rc
       JOIN concepts c ON c.id = rc.concept_id AND c.lifecycle_state = 'published'
       WHERE rc.model = ? AND (${likes})
       GROUP BY rc.concept_id
       ORDER BY label_hits DESC, token_hits DESC, same_lang DESC, rc.concept_id
       LIMIT ?`
    ).bind(...binds, ...binds, lang, EMBED_MODEL, ...binds, RAG_CANDIDATE_CONCEPTS).all<Record<string, unknown>>();
    const conceptIds = (conceptRes.results ?? []).map((r) => Number(r.concept_id)).filter((n) => Number.isFinite(n));
    candidateConcepts = conceptIds.length;
    if (conceptIds.length) {
      // Step 2: chunks for those concepts: requested-language chunks plus
      // every label chunk (all languages) so a cross-language label still
      // gives a scoreable vector. Label text comes from the snapshot below.
      const ph = conceptIds.map(() => "?").join(", ");
      const res = await env.DB.prepare(
        `SELECT rc.concept_id, rc.chunk_kind, rc.source_id, rc.lang, rc.text,
                rc.vector_json AS vector_json_str,
                c.public_id AS concept_public_id, c.canonical_url, c.page_title
         FROM rag_chunks rc
         JOIN concepts c ON c.id = rc.concept_id AND c.lifecycle_state = 'published'
         WHERE rc.model = ? AND rc.concept_id IN (${ph})
           AND (rc.lang = ? OR rc.chunk_kind = 'label')
         ORDER BY rc.concept_id, rc.chunk_kind, rc.source_id`
      ).bind(EMBED_MODEL, ...conceptIds, lang).all<Record<string, unknown>>();
      rows = (res.results ?? []).map((r) => ({
        concept_id: Number(r.concept_id),
        chunk_kind: String(r.chunk_kind),
        source_id: Number(r.source_id),
        lang: String(r.lang),
        text: String(r.text),
        vector: null,
        vector_json: typeof r.vector_json_str === "string" ? r.vector_json_str : null,
        concept_public_id: String(r.concept_public_id),
        canonical_url: String(r.canonical_url),
        page_title: String(r.page_title),
        label: null
      }));
    }
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    RAG_META.reason = (RAG_META.reason ? RAG_META.reason + "|" : "") + "candidates_failed:" + m.slice(0, 200);
    console.log(JSON.stringify({ rag: "d1_candidates_failed", error: m.slice(0, 300), lang, tokens: tokens.length }));
    return null;
  }
  const rowsRead = rows.length;
  RAG_META.rows_read = rowsRead;
  RAG_META.reason = (RAG_META.reason ? RAG_META.reason + "|" : "") + `concepts=${candidateConcepts}` + `|cand=${rowsRead}`;
  console.log(JSON.stringify({ rag: "d1_candidates", lang, concepts: candidateConcepts, rows_read: rowsRead }));
  if (!rows.length) { RAG_META.reason += "|no_candidates"; return { sources: [], rowsRead }; }
  let qvec: number[] = [];
  try {
    const embedded = await embedTexts(run, [question]);
    qvec = embedded[0] ?? [];
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    RAG_META.reason = (RAG_META.reason ? RAG_META.reason + "|" : "") + "embed_failed:" + m.slice(0, 200);
    console.log(JSON.stringify({ rag: "d1_embed_failed", error: m.slice(0, 300) }));
    return null;
  }
  if (!qvec.length) { RAG_META.reason = (RAG_META.reason ? RAG_META.reason + "|" : "") + "embed_empty"; console.log(JSON.stringify({ rag: "d1_embed_empty" })); return null; }
  const preferDefinition = question.trim().split(/\s+/).filter(Boolean).length >= 5;
  const scored = rows
    .map((row) => {
      let vec: number[] = [];
      // vector_json first: the blob arrives as a view from D1 binding and
      // Float32Array(view) misreads it; JSON is unambiguous.
      if (row.vector_json) {
        try { vec = JSON.parse(row.vector_json) as number[]; } catch { vec = []; }
      }
      if (!vec.length && row.vector) {
        try {
          const buf = row.vector instanceof ArrayBuffer ? row.vector : row.vector.buffer.slice(row.vector.byteOffset, row.vector.byteOffset + row.vector.byteLength);
          vec = blobToVector(buf as ArrayBuffer);
        } catch { vec = []; }
      }
      const base = cosine(qvec, vec);
      // Two-level tie-break: a paraphrase/long question favours definition
      // chunks; a short name question favours label chunks. Small bonus so
      // cosine still decides real relevance.
      const bonus = preferDefinition
        ? (row.chunk_kind === "definition" ? 0.03 : 0)
        : (row.chunk_kind === "label" ? 0.03 : 0);
      // Small same-language bonus: when a concept has passages in both the
      // question's language and another one, cite the same-language passage
      // first. Never enough to pass an unrelated chunk over MIN_SCORE.
      const sameLang = row.lang === lang ? 0.02 : 0;
      return { row, score: base, rankScore: base + bonus + sameLang };
    })
    .filter((s) => s.score >= MIN_SCORE)
    .sort((a, b) => b.rankScore - a.rankScore)
    .slice(0, TOP_CHUNKS);
  RAG_META.reason = (RAG_META.reason ? RAG_META.reason + "|" : "") + "hits=" + scored.length + (rows.length ? " top=" + scored.map((s) => s.score.toFixed(2)).join("/") : "");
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
  console.log(JSON.stringify({ rag: "d1_scored", rows_read: rowsRead, hits: sources.length }));
  // Enrich only short label chunks with the published definition from the
  // snapshot, so generation cites real definitions with zero extra D1 reads.
  // Definition chunks already carry "<label>: <definition>", so never
  // append there (would duplicate the definition).
  try {
    const snapshot = await snap(env);
    if (snapshot) {
      for (const src of sources) {
        const concept = snapshot.concepts.find((c) => c.public_id === src.public_id);
        if (!concept) continue;
        const def = concept.statements.find((st) => st.type === "definition" && st.lang === lang)?.text
          ?? concept.statements.find((st) => st.type === "definition")?.text;
        if (def && src.kind === "التسمية" && src.text.length < 240) src.text = `${src.text}\n${def}`;
        // Hit titles follow the question's language when the concept has a
        // published label in it; otherwise keep the concept page title.
        src.label = labelIn(concept, lang) || concept.page_title || src.label;
      }
    }
  } catch { /* keep chunk text as-is */ }
  return { sources, rowsRead };
}

export async function retrieveChunks(
  env: Env,
  question: string,
  run: AiRunner | null,
  lang: string = "ar"
): Promise<{ sources: RagSource[]; degraded: boolean }> {
  const valid = validateQuestion(question);
  if (!valid.ok) return { sources: [], degraded: false };
  RAG_META.lang = lang;
  const fromD1 = await retrieveFromD1(env, valid.question, lang, run).catch(() => null);
  if (fromD1 && fromD1.sources.length) {
    RAG_META.rows_read = fromD1.rowsRead;
    RAG_META.source = "d1";
    console.log(JSON.stringify({ rag: "retrieve", source: "d1", lang, rows_read: fromD1.rowsRead, hits: fromD1.sources.length }));
    return { sources: fromD1.sources, degraded: false };
  }
  if (fromD1) RAG_META.rows_read = fromD1.rowsRead;
  if (!fromD1 && !RAG_META.reason) RAG_META.reason = "d1_null";
  if (fromD1 && !fromD1.sources.length) RAG_META.reason = (RAG_META.reason ? RAG_META.reason + "|" : "") + "below_threshold";
  // Fallback only: token match over the KV snapshot (no D1 reads).
  RAG_META.source = "snapshot";
  const snapshot = await snap(env);
  if (!snapshot) return { sources: [], degraded: true };
  // Same multilingual tokenizer as D1: ar/en/fr stop words are dropped and
  // Arabic spelling is normalized; 1-2 letter leftovers are ignored.
  const tokens = [...new Set(tokenizeQuestion(valid.question).map((t) => normalizeArabic(t)))].filter((t) => t.length >= 3);
  if (!tokens.length) {
    RAG_META.reason = (RAG_META.reason ? RAG_META.reason + "|" : "") + "snap_no_tokens";
    return { sources: [], degraded: !run };
  }
  const candidates: SnapCandidate[] = [];
  const seen = new Set<string>();
  const push = (cand: SnapCandidate) => {
    const key = `${cand.chunk_kind}:${cand.concept_id}:${normalizeArabic(cand.text).slice(0, 48)}`;
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push(cand);
  };
  for (const c of snapshot.concepts) {
    const label = labelIn(c, lang) || labelIn(c, "ar") || labelIn(c, "en") || c.page_title;
    for (const l of c.labels) {
      // Every label matches: all three languages, preferred and alternative.
      const textNorm = l.text_normalized ?? normalizeArabic(l.text);
      if (tokens.some((tok) => textNorm.includes(tok))) {
        // Attach the best published definition (same question language first,
        // then the label's language, then any) so generation has evidence
        // even when the only definition is Arabic and the label is English.
        const def = c.statements.find((st) => st.type === "definition" && st.lang === lang)?.text
          ?? c.statements.find((st) => st.type === "definition" && st.lang === l.lang)?.text
          ?? c.statements.find((st) => st.type === "definition")?.text;
        const text = def ? `${l.text}\n${def}` : l.text;
        push({ concept_id: c.id, chunk_kind: "label", source_id: l.text.length, lang: l.lang, text, concept_public_id: c.public_id, canonical_url: c.canonical_url, page_title: c.page_title, label });
      }
    }
    for (const st of c.statements) {
      if (st.type !== "definition") continue;
      // Definitions in every language also match.
      const textNorm = st.text_normalized ?? normalizeArabic(st.text);
      if (tokens.some((tok) => textNorm.includes(tok))) {
        push({ concept_id: c.id, chunk_kind: "definition", source_id: st.id, lang: st.lang, text: st.text, concept_public_id: c.public_id, canonical_url: c.canonical_url, page_title: c.page_title, label });
      }
    }
  }
  const scored = candidates
    .map((row) => {
      const textNorm = normalizeArabic(row.text);
      let overlap = 0;
      for (const tok of tokens) if (textNorm.includes(tok)) overlap += 1;
      const kindBonus = row.chunk_kind === "label" ? 0.1 : 0;
      const langBonus = row.lang === lang ? 0.04 : 0;
      const score = overlap / Math.max(1, tokens.length) + kindBonus + langBonus;
      return { row, score };
    })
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
  const degraded = !run;
  console.log(JSON.stringify({ rag: "retrieve", source: "snapshot", lang, rows_read: RAG_META.rows_read, hits: sources.length }));
  return { sources, degraded };
}

function buildPrompt(question: string, sources: RagSource[], lang: string = "ar"): string {
  const block = sources.map((s) => `[${s.n}] (${s.label ?? s.page_title}) ${s.text}`).join("\n\n");
  if (lang === "en") {
    return [
      "You are the SAL Gate assistant. Answer in English only, in a short paragraph under 600 characters.",
      "Use only the passages below. A passage may be written in Arabic or French: read it and answer in English. Do not invent information.",
      "Put a reference like [1] after every fact taken from a passage, with the same number.",
      "If the passages are not enough, say: I did not find enough in the approved content.",
      "",
      `User question: ${question}`,
      "",
      "Approved passages:",
      block
    ].join("\n");
  }
  if (lang === "fr") {
    return [
      "Vous êtes l'assistant SAL Gate. Répondez en français uniquement, en un court paragraphe de moins de 600 caractères.",
      "Utilisez uniquement les passages ci-dessous. Un passage peut être en arabe ou en anglais : lisez-le et répondez en français. N'inventez rien.",
      "Placez une référence comme [1] après chaque fait tiré d'un passage.",
      "Si les passages ne suffisent pas, dites : je n'ai pas trouvé assez dans le contenu approuvé.",
      "",
      `Question : ${question}`,
      "",
      "Passages approuvés :",
      block
    ].join("\n");
  }
  return [
    "أنت مساعد SAL Gate. أجب بالعربية فقط، في فقرة قصيرة لا تتجاوز 600 حرف.",
    "المقاطع التالية مرفقة كاملة بعد عنوان سؤال المستخدم. استخدمها مباشرة ولا تقل إنها غير مرفقة.",
    "استخدم فقط المعلومات في المقاطع التالية. لا تخترع معلومة غير موجودة فيها.",
    "ضع رقم مرجع مثل [1] بعد كل معلومة مأخوذة من مقطع، بنفس رقم المقطع.",
    "إذا ذكرت مفهومًا بلا مقطع يدعمه، احذفه من الإجابة.",
    "إذا لم تكفِ المقاطع للإجابة عن جزء من السؤال، قل صراحة ما الذي ينقص فقط لذلك الجزء، ثم أجب عن الباقي من المقاطع.",
    "",
    `سؤال المستخدم: ${question}`,
    "",
    "المقاطع المعتمدة:",
    block
  ].join("\n");
}

export async function askRag(env: Env, rawQuestion: string, runOverride?: AiRunner | null, lang: string = "ar"): Promise<RagResult> {
  const valid = validateQuestion(rawQuestion);
  if (!valid.ok) {
    return { status: "invalid", answer: null, sources: [], error: valid.error, question: rawQuestion };
  }
  const run = runOverride !== undefined ? runOverride : resolveAiRunner(env);
  RAG_META.lang = lang;
  const { sources, degraded } = await retrieveChunks(env, valid.question, run, lang);

  if (!sources.length) {
    const noEvidence = lang === "en"
      ? "I did not find enough approved content to answer this question. Try another word from the glossary or use search."
      : lang === "fr"
        ? "Je n'ai pas trouvé assez de contenu approuvé pour répondre à cette question. Essayez un autre mot du glossaire ou la recherche."
        : "لم أجد في المحتوى المعتمد معلومات كافية للإجابة عن هذا السؤال. جرّب كلمة أخرى من القاموس أو البحث.";
    return {
      status: "no_evidence",
      answer: noEvidence,
      sources: [],
      question: valid.question
    };
  }

  if (!run || degraded) {
    return { status: "fallback", answer: null, sources, question: valid.question };
  }

  try {
    const system = lang === "en"
      ? "You are a precise assistant. Answer only from the passages, in English, and cite source numbers like [1]."
      : lang === "fr"
        ? "Vous êtes un assistant précis. Répondez uniquement à partir des passages, en français, et citez les numéros de source comme [1]."
        : "أنت مساعد عربي دقيق. أجب من المقاطع فقط وبأرقام المراجع.";
    const out = await run(GEN_MODEL, {
      messages: [
        { role: "system", content: system },
        { role: "user", content: buildPrompt(valid.question, sources, lang) }
      ],
      // Gemma 4 thinks by default and burns the token budget on reasoning;
      // turn thinking off so the answer itself fits.
      chat_template_kwargs: { enable_thinking: false },
      max_tokens: 800
    });
    const text = extractGenerationText(out);
    if (!text) return { status: "fallback", answer: null, sources, question: valid.question };
    let answer = [...text].slice(0, MAX_ANSWER_CHARS).join("");
    // The model sometimes answers from the passages without the [n] marker
    // (or writes (n)). Keep a grounded non-refusal answer citable: convert
    // (n) to [n], or attach [1] (the top scored source) when no marker exists.
    // Refusal wording is never touched, so the gap stays honest.
    if (!/\[\d+\]/.test(answer)) {
      const converted = answer.replace(/\((\d+)\)/g, "[$1]");
      if (/\[\d+\]/.test(converted)) answer = converted;
      else if (answer.length >= 24 && !/لا توجد معلومات|لا تتوفر معلومات|لا تحتوي|لا تتضمن|لا يوجد|لا توجد|لا تتوفر|لا يذكر|لم يذكر|لم تذكر المقاطع|تفتقر المقاطع|لا توجد في المقاطع|لا تتوفر في المقاطع|غير موجود|لم أجد|ما لقيتش|no information|did not find|not enough|not mentioned|je n'ai pas trouvé|ne contient pas|pas assez/i.test(answer)) {
        answer = `${answer} [1]`;
      }
    }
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

