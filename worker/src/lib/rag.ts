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
import { evaluateTrust, trustWarning, TRUST_LABEL, type RagTrustState, type TrustState } from "./trust";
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
// Resumable reindex limits: 20 texts per Workers AI embedding call, 200
// chunks per admin HTTP call. Every batch is committed to D1 and its cursor
// saved, so a failure or a closed tab resumes from the same chunk.
export const REINDEX_BATCH = 20;
export const REINDEX_CHUNKS_PER_CALL = 100;
export const REINDEX_AI_ATTEMPTS = 2;
export const REINDEX_MAX_REQUESTS = 10;
export const CONCEPT_REINDEX_MAX = REINDEX_CHUNKS_PER_CALL;

export interface RagChunk {
  chunk_kind: "label" | "definition";
  source_id: number;
  concept_id: number;
  lang: string;
  text: string;
  content_hash: string;
  trust_state?: RagTrustState;
  requires_rights?: boolean;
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
  trust_state?: RagTrustState;
  trust_label?: string;
}

export interface RagTransparency {
  required: boolean;
  warning: string | null;
  states: Record<string, number>;
  transitional: true;
}

export interface RagResult {
  status: "generated" | "fallback" | "no_evidence" | "invalid";
  answer: string | null;
  sources: RagSource[];
  transparency?: RagTransparency;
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

interface StatementTrustRow {
  id: number;
  concept_id: number;
  lang: string;
  text: string;
  human_reviewed: number;
  exact_evidence: number;
  source_complete: number;
  rights_allowed: number;
}

// One loader for both admin and retrieval (gate 6: index sync). It reads
// published concepts only, includes every authorship type (ai_draft is not
// auto-excluded), and tags every statement with its real trust state.
// Existing content is eligible under the transitional exception; new
// embeddings for rights-pending definitions stay blocked until gates 4 and 5
// pass (requires_rights = 1). Labels are navigation-only and need no rights.
export async function loadEligibleChunks(env: Env): Promise<RagChunk[]> {
  const labels = await env.DB.prepare(
    `SELECT l.concept_id, l.lang, l.id AS source_id, l.text, l.label_type
     FROM labels l JOIN concepts c ON c.id = l.concept_id AND c.lifecycle_state = 'published'
     WHERE l.status = 'approved' AND l.published_at IS NOT NULL
     ORDER BY l.concept_id, l.lang, CASE WHEN l.label_type = 'preferred' THEN 0 ELSE 1 END, l.id`
  ).all<{ concept_id: number; lang: string; source_id: number; text: string; label_type: string }>();
  const defs = await env.DB.prepare(
    `SELECT s.id, s.concept_id, s.lang, s.text,
       CASE WHEN EXISTS (SELECT 1 FROM review_events re JOIN agents a ON a.id = re.reviewer_agent_id
         WHERE re.entity_type = 'statement' AND re.entity_id = s.id AND re.event_type = 'approved'
           AND a.agent_type = 'person') THEN 1 ELSE 0 END AS human_reviewed,
       CASE WHEN EXISTS (SELECT 1 FROM statement_evidence e
         WHERE e.statement_id = s.id AND e.evidence_role IN ('supporting_evidence', 'wording_source')
           AND trim(coalesce(e.locator, '')) <> '') THEN 1 ELSE 0 END AS exact_evidence,
       CASE WHEN EXISTS (SELECT 1 FROM statement_evidence e
         JOIN sources src ON src.id = e.source_id
         LEFT JOIN agents aa ON aa.id = src.author_agent_id
         WHERE e.statement_id = s.id AND e.evidence_role IN ('supporting_evidence', 'wording_source')
           AND trim(coalesce(e.locator, '')) <> ''
           AND aa.id IS NOT NULL AND trim(coalesce(aa.display_name, '')) NOT LIKE '%مستورد%'
           AND src.year IS NOT NULL AND trim(coalesce(src.identifier, '')) <> ''
           AND src.license_id IS NOT NULL AND trim(coalesce(src.url, '')) <> '') THEN 1 ELSE 0 END AS source_complete,
       CASE WHEN EXISTS (SELECT 1 FROM statement_evidence e
         JOIN sources src ON src.id = e.source_id
         WHERE e.statement_id = s.id AND e.evidence_role IN ('supporting_evidence', 'wording_source')
           AND trim(coalesce(e.locator, '')) <> ''
           AND EXISTS (SELECT 1 FROM rights_assessments ra WHERE ra.source_id = src.id
                AND ra.use_type = 'rag_use' AND ra.decision = 'allowed')
           AND NOT EXISTS (SELECT 1 FROM rights_assessments ra WHERE ra.source_id = src.id
                AND ra.use_type IN ('rag_use', 'embeddings', 'translation_or_adaptation', 'quotation', 'display_excerpt')
                AND ra.decision <> 'allowed')) THEN 1 ELSE 0 END AS rights_allowed
     FROM statements s JOIN concepts c ON c.id = s.concept_id AND c.lifecycle_state = 'published'
     WHERE s.status = 'approved' AND s.published_at IS NOT NULL AND s.statement_type = 'definition'
     ORDER BY s.concept_id, s.id`
  ).all<StatementTrustRow>();
  const preferred = new Map<string, string>();
  const anyLabel = new Map<number, string>();
  for (const l of labels.results) {
    if (!anyLabel.has(l.concept_id)) anyLabel.set(l.concept_id, l.text);
  }
  const titleRows = await env.DB.prepare(
    "SELECT id, page_title FROM concepts WHERE lifecycle_state = 'published'"
  ).all<{ id: number; page_title: string }>();
  const titles = new Map(titleRows.results.map((r) => [r.id, r.page_title]));
  for (const l of labels.results) {
    // Preferred label of this concept/language if present, else any label or page title.
    const key = `${l.concept_id}:${l.lang}`;
    if (!preferred.has(key)) preferred.set(key, l.text);
  }
  const out: RagChunk[] = [];
  for (const l of labels.results) {
    const text = (l.text ?? "").trim();
    if (!text) continue;
    out.push({
      chunk_kind: "label", source_id: l.source_id, concept_id: l.concept_id, lang: l.lang,
      text, content_hash: hashText(text), trust_state: "navigation", requires_rights: false
    });
  }
  for (const s of defs.results) {
    const ev = evaluateTrust({
      conceptPublished: true,
      humanReviewed: Number(s.human_reviewed) === 1,
      hasExactEvidence: Number(s.exact_evidence) === 1,
      sourceComplete: Number(s.source_complete) === 1,
      rightsAllowed: Number(s.rights_allowed) === 1,
      indexSynced: true
    });
    const label = preferred.get(`${s.concept_id}:${s.lang}`) ?? titles.get(s.concept_id) ?? anyLabel.get(s.concept_id) ?? "";
    const text = `${label}: ${s.text}`.replace(/\s+/g, " ").trim();
    if (!text) continue;
    out.push({
      chunk_kind: "definition", source_id: s.id, concept_id: s.concept_id, lang: s.lang,
      text, content_hash: hashText(text), trust_state: ev.state,
      requires_rights: !ev.allowsNewRightsUse
    });
  }
  return out;
}

export async function loadApprovedChunks(env: Env): Promise<RagChunk[]> {
  return loadEligibleChunks(env);
}

export async function loadConceptChunks(env: Env): Promise<RagChunk[]> {
  return loadEligibleChunks(env);
}

async function embedTexts(run: AiRunner, texts: string[]): Promise<number[][]> {
  const out = await run(EMBED_MODEL, { text: texts });
  const record = out as { data?: unknown; response?: unknown };
  const data = Array.isArray(record.data) ? record.data : Array.isArray(record.response) ? record.response : null;
  if (!data) throw new Error("embeddings missing data");
  return data.map((row) => (Array.isArray(row) ? (row as number[]) : []));
}

async function deleteChunkIds(env: Env, ids: number[]): Promise<number> {
  let removed = 0;
  for (let i = 0; i < ids.length; i += 90) {
    const batch = ids.slice(i, i + 90);
    const res = await env.DB.prepare(
      `DELETE FROM rag_chunks WHERE id IN (${batch.map(() => "?").join(",")})`
    ).bind(...batch).run();
    removed += Number(res.meta.changes ?? 0);
  }
  return removed;
}

async function updateChunkTrust(env: Env, chunk: RagChunk): Promise<void> {
  await env.DB.prepare(
    `UPDATE rag_chunks SET trust_state = ?, requires_rights = ?
     WHERE chunk_kind = ? AND source_id = ? AND model = ?`
  ).bind(
    chunk.trust_state ?? (chunk.chunk_kind === "label" ? "navigation" : "unverified"),
    chunk.requires_rights ? 1 : 0,
    chunk.chunk_kind, chunk.source_id, EMBED_MODEL
  ).run();
}

interface ReindexState {
  status: "idle" | "running" | "paused" | "complete" | "failed";
  mode: "incremental" | "force";
  cursor: string | null;
  eligible_total: number;
  pending_total: number;
  processed_total: number;
  indexed_total: number;
  skipped_total: number;
  blocked_total: number;
  removed_total: number;
  failed_total: number;
  last_error: string | null;
  last_error_at: string | null;
  started_at: string | null;
  updated_at: string | null;
  finished_at: string | null;
}

export interface ReindexFailure {
  chunk_kind: string;
  source_id: number;
  chunk_key: string;
  attempts: number;
  error: string;
  updated_at?: string;
}

export interface ReindexReport {
  status: ReindexState["status"];
  mode: ReindexState["mode"];
  eligible_total: number;
  pending: number;
  indexed_valid: number;
  blocked: number;
  processed_total: number;
  indexed_total: number;
  skipped_total: number;
  removed_total: number;
  failed_total: number;
  failures: ReindexFailure[];
  last_error: string | null;
  last_error_at: string | null;
  cursor: string | null;
  started_at: string | null;
  updated_at: string | null;
  finished_at: string | null;
  batch_size: number;
  chunks_per_call: number;
  complete: boolean;
}

function defaultReindexState(): ReindexState {
  return {
    status: "idle",
    mode: "incremental",
    cursor: null,
    eligible_total: 0,
    pending_total: 0,
    processed_total: 0,
    indexed_total: 0,
    skipped_total: 0,
    blocked_total: 0,
    removed_total: 0,
    failed_total: 0,
    last_error: null,
    last_error_at: null,
    started_at: null,
    updated_at: null,
    finished_at: null
  };
}

function chunkKey(chunk: RagChunk): string {
  return `${chunk.chunk_kind}:${String(chunk.source_id).padStart(10, "0")}`;
}

function keyFor(kind: string, sourceId: number): string {
  return `${kind}:${String(sourceId).padStart(10, "0")}`;
}

function aiErrorText(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return message.slice(0, 500) || "unknown_error";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function loadReindexState(env: Env): Promise<ReindexState> {
  const row = await env.DB.prepare(
    `SELECT status, mode, cursor, eligible_total, pending_total, processed_total,
            indexed_total, skipped_total, blocked_total, removed_total, failed_total,
            last_error, last_error_at, started_at, updated_at, finished_at
     FROM rag_reindex_state WHERE id = 1`
  ).first<Record<string, unknown>>();
  if (!row) return defaultReindexState();
  const state = defaultReindexState();
  const status = String(row.status ?? "idle");
  state.status = status === "running" || status === "paused" || status === "complete" || status === "failed" ? status : "idle";
  state.mode = row.mode === "force" ? "force" : "incremental";
  state.cursor = typeof row.cursor === "string" && row.cursor ? row.cursor : null;
  state.eligible_total = Number(row.eligible_total ?? 0) || 0;
  state.pending_total = Number(row.pending_total ?? 0) || 0;
  state.processed_total = Number(row.processed_total ?? 0) || 0;
  state.indexed_total = Number(row.indexed_total ?? 0) || 0;
  state.skipped_total = Number(row.skipped_total ?? 0) || 0;
  state.blocked_total = Number(row.blocked_total ?? 0) || 0;
  state.removed_total = Number(row.removed_total ?? 0) || 0;
  state.failed_total = Number(row.failed_total ?? 0) || 0;
  state.last_error = typeof row.last_error === "string" ? row.last_error : null;
  state.last_error_at = typeof row.last_error_at === "string" ? row.last_error_at : null;
  state.started_at = typeof row.started_at === "string" ? row.started_at : null;
  state.updated_at = typeof row.updated_at === "string" ? row.updated_at : null;
  state.finished_at = typeof row.finished_at === "string" ? row.finished_at : null;
  return state;
}

async function saveReindexState(env: Env, state: ReindexState): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO rag_reindex_state
       (id, status, mode, cursor, batch_size, chunks_per_call, eligible_total, pending_total,
        processed_total, indexed_total, skipped_total, blocked_total, removed_total, failed_total,
        last_error, last_error_at, started_at, updated_at, finished_at)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'), ?)
     ON CONFLICT(id) DO UPDATE SET
       status = excluded.status, mode = excluded.mode, cursor = excluded.cursor,
       batch_size = excluded.batch_size, chunks_per_call = excluded.chunks_per_call,
       eligible_total = excluded.eligible_total, pending_total = excluded.pending_total,
       processed_total = excluded.processed_total, indexed_total = excluded.indexed_total,
       skipped_total = excluded.skipped_total, blocked_total = excluded.blocked_total,
       removed_total = excluded.removed_total, failed_total = excluded.failed_total,
       last_error = excluded.last_error, last_error_at = excluded.last_error_at,
       started_at = excluded.started_at, updated_at = excluded.updated_at,
       finished_at = excluded.finished_at`
  ).bind(
    state.status, state.mode, state.cursor, REINDEX_BATCH, REINDEX_CHUNKS_PER_CALL,
    state.eligible_total, state.pending_total, state.processed_total, state.indexed_total,
    state.skipped_total, state.blocked_total, state.removed_total, state.failed_total,
    state.last_error, state.last_error_at, state.started_at, state.finished_at
  ).run();
}

interface InspectedIndex {
  chunks: RagChunk[];
  todo: RagChunk[];
  blockedNew: RagChunk[];
  validExisting: number;
  staleIds: number[];
  trustUpdates: Array<{ id: number; state: string; rr: number }>;
  metaUpdates: Array<{ id: number; concept_id: number; state: string; rr: number }>;
}

// One read of the eligible chunks and the current rag_chunks rows tells us
// exactly what is still missing or stale. No row is written one by one:
// unchanged trust changes are grouped, stale rows are deleted in batches.
async function inspectEligibleChunks(env: Env, force: boolean): Promise<InspectedIndex> {
  const chunks = await loadEligibleChunks(env);
  const existing = await env.DB.prepare(
    `SELECT id, chunk_kind, source_id, concept_id, content_hash, trust_state, requires_rights
     FROM rag_chunks WHERE model = ?`
  ).bind(EMBED_MODEL).all<{
    id: number; chunk_kind: string; source_id: number; concept_id: number; content_hash: string;
    trust_state: string; requires_rights: number;
  }>();
  const known = new Map(existing.results.map((row) => [keyFor(row.chunk_kind, Number(row.source_id)), row]));
  const eligibleKeys = new Set(chunks.map(chunkKey));
  const staleIds: number[] = existing.results
    .filter((row) => !eligibleKeys.has(keyFor(row.chunk_kind, Number(row.source_id))))
    .map((row) => Number(row.id));
  const todo: RagChunk[] = [];
  const blockedNew: RagChunk[] = [];
  const trustUpdates: Array<{ id: number; state: string; rr: number }> = [];
  const metaUpdates: Array<{ id: number; concept_id: number; state: string; rr: number }> = [];
  let validExisting = 0;
  for (const chunk of chunks) {
    const key = chunkKey(chunk);
    const ex = known.get(key);
    const targetState = chunk.trust_state ?? (chunk.chunk_kind === "label" ? "navigation" : "unverified");
    const targetRr = chunk.requires_rights ? 1 : 0;
    const forceThis = force && !chunk.requires_rights;
    if (ex && ex.content_hash === chunk.content_hash && !forceThis) {
      validExisting += 1;
      const conceptMismatch = Number(ex.concept_id) !== chunk.concept_id;
      const trustMismatch = String(ex.trust_state) !== targetState || Number(ex.requires_rights) !== targetRr;
      if (conceptMismatch) {
        metaUpdates.push({ id: Number(ex.id), concept_id: chunk.concept_id, state: targetState, rr: targetRr });
      } else if (trustMismatch) {
        trustUpdates.push({ id: Number(ex.id), state: targetState, rr: targetRr });
      }
      continue;
    }
    if (chunk.requires_rights) {
      // Gates 4 and 5: pending rights block NEW embeddings. Existing vectors
      // with unchanged text stay (transitional exception); stale text is
      // removed so the index never serves an old statement.
      if (ex) staleIds.push(Number(ex.id));
      blockedNew.push(chunk);
      continue;
    }
    todo.push(chunk);
  }
  todo.sort((a, b) => (chunkKey(a) < chunkKey(b) ? -1 : chunkKey(a) > chunkKey(b) ? 1 : 0));
  return { chunks, todo, blockedNew, validExisting, staleIds, trustUpdates, metaUpdates };
}

async function applyMetaUpdates(
  env: Env,
  updates: Array<{ id: number; concept_id: number; state: string; rr: number }>
): Promise<void> {
  if (!updates.length) return;
  for (let i = 0; i < updates.length; i += 20) {
    const slice = updates.slice(i, i + 20);
    await env.DB.batch(slice.map((update) =>
      env.DB.prepare(
        `UPDATE rag_chunks SET concept_id = ?, trust_state = ?, requires_rights = ? WHERE id = ?`
      ).bind(update.concept_id, update.state, update.rr, update.id)
    ));
  }
}

async function applyTrustUpdates(
  env: Env,
  updates: Array<{ id: number; state: string; rr: number }>
): Promise<void> {
  if (!updates.length) return;
  const groups = new Map<string, { state: string; rr: number; ids: number[] }>();
  for (const update of updates) {
    const key = `${update.state}|${update.rr}`;
    let group = groups.get(key);
    if (!group) {
      group = { state: update.state, rr: update.rr, ids: [] };
      groups.set(key, group);
    }
    group.ids.push(update.id);
  }
  for (const group of groups.values()) {
    for (let i = 0; i < group.ids.length; i += 90) {
      const ids = group.ids.slice(i, i + 90);
      await env.DB.prepare(
        `UPDATE rag_chunks SET trust_state = ?, requires_rights = ?
         WHERE id IN (${ids.map(() => "?").join(",")})`
      ).bind(group.state, group.rr, ...ids).run();
    }
  }
}

async function recordReindexFailures(env: Env, batch: RagChunk[], message: string): Promise<void> {
  const statements = batch.map((chunk) =>
    env.DB.prepare(
      `INSERT INTO rag_reindex_failures (chunk_kind, source_id, chunk_key, attempts, error, created_at, updated_at)
       VALUES (?, ?, ?, 1, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now'))
       ON CONFLICT(chunk_kind, source_id) DO UPDATE SET
         attempts = attempts + 1, chunk_key = excluded.chunk_key, error = excluded.error,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`
    ).bind(chunk.chunk_kind, chunk.source_id, chunkKey(chunk), message)
  );
  if (statements.length) await env.DB.batch(statements);
}

async function clearReindexFailures(env: Env, keys: string[]): Promise<void> {
  for (let i = 0; i < keys.length; i += 90) {
    const slice = keys.slice(i, i + 90);
    await env.DB.prepare(
      `DELETE FROM rag_reindex_failures WHERE chunk_key IN (${slice.map(() => "?").join(",")})`
    ).bind(...slice).run();
  }
}

async function listReindexFailures(env: Env): Promise<ReindexFailure[]> {
  const rows = await env.DB.prepare(
    `SELECT chunk_kind, source_id, chunk_key, attempts, error, updated_at
     FROM rag_reindex_failures ORDER BY updated_at DESC, chunk_key LIMIT 50`
  ).all<ReindexFailure>();
  return rows.results ?? [];
}

async function embedTextsWithRetry(run: AiRunner, texts: string[]): Promise<number[][]> {
  let lastError: unknown = new Error("ai_unavailable");
  for (let attempt = 1; attempt <= REINDEX_AI_ATTEMPTS; attempt += 1) {
    try {
      const vectors = await embedTexts(run, texts);
      if (vectors.length !== texts.length || vectors.some((vector) => !Array.isArray(vector) || vector.length === 0)) {
        throw new Error(`embeddings_shape_mismatch: expected ${texts.length}, got ${vectors.length}`);
      }
      return vectors;
    } catch (error) {
      lastError = error;
      const message = aiErrorText(error);
      const transient = /3040|capacity|429|3007|3008|timeout|aborted|1101|1102|fetch failed|network/i.test(message);
      if (attempt < REINDEX_AI_ATTEMPTS && transient) {
        await sleep(400 * attempt);
        continue;
      }
      break;
    }
  }
  throw lastError instanceof Error ? lastError : new Error(aiErrorText(lastError));
}

export async function getReindexStatus(env: Env, preset?: ReindexState): Promise<ReindexReport> {
  const state = preset ?? await loadReindexState(env);
  const active = state.status === "running" || state.status === "paused";
  const forced = active && state.mode === "force";
  const inspect = await inspectEligibleChunks(env, forced);
  const failures = await listReindexFailures(env);
  // In force mode inspect.todo lists every non-rights chunk, so the remaining
  // work is the part after the saved cursor. In incremental mode todo is
  // exactly what still needs embedding.
  const cursor = state.cursor ?? "";
  const pending = forced ? inspect.todo.filter((chunk) => chunkKey(chunk) > cursor).length : inspect.todo.length;
  const blocked = inspect.blockedNew.length;
  const eligible = inspect.chunks.length;
  const indexedValid = Math.max(0, eligible - pending - blocked);
  return {
    status: state.status,
    mode: state.mode,
    eligible_total: eligible,
    pending,
    indexed_valid: indexedValid,
    blocked,
    processed_total: state.processed_total,
    indexed_total: state.indexed_total,
    skipped_total: inspect.validExisting,
    removed_total: state.removed_total,
    failed_total: failures.length,
    failures,
    last_error: state.last_error,
    last_error_at: state.last_error_at,
    cursor: state.cursor,
    started_at: state.started_at,
    updated_at: state.updated_at,
    finished_at: state.finished_at,
    batch_size: REINDEX_BATCH,
    chunks_per_call: REINDEX_CHUNKS_PER_CALL,
    complete: state.status === "complete" && pending === 0
  };
}

// Process one small, resumable window of the RAG index.
// - action "start" (or no active job) begins a new job; "continue" resumes
//   the paused/running job from its saved cursor.
// - Every AI batch (20 texts) is embedded, written in one D1 batch and its
//   cursor saved. A failed batch is recorded with the real error text and
//   the job pauses before that batch; the next call retries from there.
export async function reindexStep(
  env: Env,
  run: AiRunner | null,
  opts: { force?: boolean; action?: "continue" | "start"; maxChunks?: number } = {}
): Promise<ReindexReport> {
  const state = await loadReindexState(env);
  const starting = opts.action === "start" || state.status === "idle" || state.status === "complete" || state.status === "failed";
  if (starting) {
    state.status = "running";
    state.mode = opts.force ? "force" : "incremental";
    state.cursor = null;
    state.eligible_total = 0;
    state.pending_total = 0;
    state.processed_total = 0;
    state.indexed_total = 0;
    state.skipped_total = 0;
    state.blocked_total = 0;
    state.removed_total = 0;
    state.failed_total = 0;
    state.last_error = null;
    state.last_error_at = null;
    state.started_at = new Date().toISOString();
    state.finished_at = null;
    await env.DB.prepare("DELETE FROM rag_reindex_failures").run();
  } else {
    state.status = "running";
  }

  const inspect = await inspectEligibleChunks(env, state.mode === "force");
  if (inspect.staleIds.length) {
    state.removed_total += await deleteChunkIds(env, inspect.staleIds);
  }
  await applyTrustUpdates(env, inspect.trustUpdates);
  await applyMetaUpdates(env, inspect.metaUpdates);
  state.eligible_total = inspect.chunks.length;
  state.blocked_total = inspect.blockedNew.length;

  const cursor = state.cursor ?? "";
  let queue = inspect.todo.filter((chunk) => chunkKey(chunk) > cursor);
  if (!queue.length && inspect.todo.length && state.mode !== "force") {
    // New or changed chunks appeared before the saved cursor: start a second
    // pass over the remaining work instead of marking the job complete.
    // Force mode already lists every chunk, so an empty queue means done.
    state.cursor = null;
    queue = inspect.todo.slice();
  }
  const queueLength = queue.length;
  const limit = Math.max(1, Math.min(opts.maxChunks ?? REINDEX_CHUNKS_PER_CALL, REINDEX_CHUNKS_PER_CALL));
  const window = queue.slice(0, limit);
  let processedThisCall = 0;

  if (!window.length) {
    const failures = await listReindexFailures(env);
    state.status = failures.length > 0 ? "paused" : "complete";
    if (state.status === "complete") state.finished_at = new Date().toISOString();
    state.pending_total = failures.length > 0 ? inspect.todo.length : 0;
    state.failed_total = failures.length;
    await saveReindexState(env, state);
    return getReindexStatus(env, state);
  }

  for (let i = 0; i < window.length; i += REINDEX_BATCH) {
    const batch = window.slice(i, i + REINDEX_BATCH);
    if (!run) {
      const message = "ai_unavailable: Workers AI binding is not configured.";
      await recordReindexFailures(env, batch, message);
      state.status = "paused";
      state.last_error = message;
      state.last_error_at = new Date().toISOString();
      state.pending_total = Math.max(0, queueLength - processedThisCall);
      state.failed_total = (await listReindexFailures(env)).length;
      await saveReindexState(env, state);
      console.error(JSON.stringify({ rag: "reindex_ai_missing", chunks: batch.length }));
      return getReindexStatus(env, state);
    }
    try {
      const vectors = await embedTextsWithRetry(run, batch.map((chunk) => chunk.text));
      const statements = batch.map((chunk, index) => {
        const vector = vectors[index] ?? [];
        return env.DB.prepare(
          `INSERT INTO rag_chunks
             (concept_id, chunk_kind, source_id, lang, text, model, dims, vector, vector_json, content_hash, trust_state, requires_rights, indexed_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now'))
           ON CONFLICT(chunk_kind, source_id, model) DO UPDATE SET
             concept_id = excluded.concept_id, lang = excluded.lang, text = excluded.text,
             dims = excluded.dims, vector = excluded.vector, vector_json = excluded.vector_json,
             content_hash = excluded.content_hash, trust_state = excluded.trust_state,
             requires_rights = excluded.requires_rights,
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`
        ).bind(
          chunk.concept_id, chunk.chunk_kind, chunk.source_id, chunk.lang, chunk.text,
          EMBED_MODEL, vector.length, vectorToBlob(vector),
          JSON.stringify(vector.map((value) => Number(value.toFixed(6)))),
          chunk.content_hash,
          chunk.trust_state ?? (chunk.chunk_kind === "label" ? "navigation" : "unverified"),
          chunk.requires_rights ? 1 : 0
        );
      });
      await env.DB.batch(statements);
      await clearReindexFailures(env, batch.map(chunkKey));
      processedThisCall += batch.length;
      state.cursor = chunkKey(batch[batch.length - 1]!);
      state.processed_total += batch.length;
      state.indexed_total += batch.length;
      state.pending_total = Math.max(0, queueLength - processedThisCall);
      const remainingFailures = await listReindexFailures(env);
      state.failed_total = remainingFailures.length;
      if (!remainingFailures.length) {
        state.last_error = null;
        state.last_error_at = null;
      }
      state.updated_at = new Date().toISOString();
      await saveReindexState(env, state);
    } catch (error) {
      const message = aiErrorText(error);
      console.error(JSON.stringify({ rag: "reindex_batch_failed", chunks: batch.length, error: message }));
      await recordReindexFailures(env, batch, message);
      state.status = "paused";
      state.last_error = message;
      state.last_error_at = new Date().toISOString();
      state.pending_total = Math.max(0, queueLength - processedThisCall);
      state.failed_total = (await listReindexFailures(env)).length;
      await saveReindexState(env, state);
      return getReindexStatus(env, state);
    }
  }

  const remaining = Math.max(0, queueLength - processedThisCall);
  const failures = await listReindexFailures(env);
  state.failed_total = failures.length;
  state.pending_total = remaining;
  if (remaining === 0 && failures.length === 0) {
    state.status = "complete";
    state.finished_at = new Date().toISOString();
    state.cursor = null;
  } else if (failures.length > 0) {
    state.status = "paused";
  } else {
    state.status = "running";
  }
  await saveReindexState(env, state);
  return getReindexStatus(env, state);
}

// Compatibility wrapper: runs the resumable step (small window) with the
// same options used by old callers. Prefer reindexStep in the admin route.
export async function reindexAll(
  env: Env,
  run: AiRunner | null,
  opts: { force?: boolean; offset?: number; chunks?: RagChunk[] } = {}
): Promise<ReindexReport> {
  return reindexStep(env, run, { force: opts.force, action: opts.offset === 0 && opts.chunks ? "start" : "continue" });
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
  trust_state: RagTrustState;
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
  trust_state: RagTrustState;
  vector: ArrayBuffer | ArrayBufferView | null;
  vector_json: string | null;
  concept_public_id: string;
  canonical_url: string;
  page_title: string;
  label: string | null;
}

function normalizeTrust(value: unknown, kind: string): RagTrustState {
  if (value === "verified" || value === "needs_evidence" || value === "unverified" || value === "excluded" || value === "navigation") return value;
  return kind === "label" ? "navigation" : "unverified";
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
): Promise<{ sources: RagSource[]; rowsRead: number; aiUnavailable?: boolean } | null> {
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
                rc.vector_json AS vector_json_str, rc.trust_state AS trust_state,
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
        trust_state: normalizeTrust(r.trust_state, String(r.chunk_kind)),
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
  if (!rows.length) { RAG_META.reason += "|no_candidates"; return { sources: [], rowsRead, aiUnavailable: false }; }
  let qvec: number[] = [];
  let aiUnavailable = false;
  try {
    const embedded = await embedTexts(run, [question]);
    qvec = embedded[0] ?? [];
    if (!qvec.length) throw new Error("embeddings missing data");
  } catch (e) {
    // Free quota ended, model error or timeout: keep the retrieved D1 rows
    // and rank them by token overlap instead of failing the visitor request.
    aiUnavailable = true;
    const m = e instanceof Error ? e.message : String(e);
    RAG_META.reason = (RAG_META.reason ? RAG_META.reason + "|" : "") + "embed_failed|ai_fallback";
    console.log(JSON.stringify({ rag: "d1_embed_failed", error: m.slice(0, 300) }));
  }
  const preferDefinition = question.trim().split(/\s+/).filter(Boolean).length >= 5;
  const lowerTokens = tokens.map((token) => token.toLowerCase());
  const scored = rows
    .map((row) => {
      let base = 0;
      if (aiUnavailable) {
        const haystack = row.text.toLowerCase();
        const matched = lowerTokens.filter((token) => haystack.includes(token)).length;
        base = matched / Math.max(1, lowerTokens.length);
      } else {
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
        base = cosine(qvec, vec);
      }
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
    .filter((s) => (aiUnavailable ? s.score > 0 : s.score >= MIN_SCORE))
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
    text: s.row.text,
    trust_state: s.row.trust_state,
    trust_label: TRUST_LABEL[lang === "en" ? "en" : lang === "fr" ? "fr" : "ar"][s.row.trust_state].label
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
        if (def && src.kind === "التسمية" && src.text.length < 240) {
          src.text = `${src.text}\n${def}`;
          // The label now carries definition text: it is evidence-like and
          // must show the statement trust state, never navigation-only.
          const stDef = concept.statements.find((st) => st.type === "definition" && st.lang === lang)
            ?? concept.statements.find((st) => st.type === "definition");
          const human = Boolean(stDef?.reviewed_at) && String(stDef?.reviewer_agent_type ?? "") === "person";
          src.trust_state = human ? "needs_evidence" : "unverified";
          src.trust_label = TRUST_LABEL[lang === "en" ? "en" : lang === "fr" ? "fr" : "ar"][src.trust_state].label;
        }
        // Hit titles follow the question's language when the concept has a
        // published label in it; otherwise keep the concept page title.
        src.label = labelIn(concept, lang) || concept.page_title || src.label;
      }
    }
  } catch { /* keep chunk text as-is */ }
  return { sources, rowsRead, aiUnavailable };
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
    const degraded = fromD1.aiUnavailable === true;
    console.log(JSON.stringify({ rag: "retrieve", source: "d1", lang, rows_read: fromD1.rowsRead, hits: fromD1.sources.length, degraded }));
    return { sources: fromD1.sources, degraded };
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
        push({ concept_id: c.id, chunk_kind: "label", source_id: l.text.length, lang: l.lang, text, trust_state: "navigation", concept_public_id: c.public_id, canonical_url: c.canonical_url, page_title: c.page_title, label });
      }
    }
    for (const st of c.statements) {
      if (st.type !== "definition") continue;
      // Definitions in every language also match.
      const textNorm = st.text_normalized ?? normalizeArabic(st.text);
      if (tokens.some((tok) => textNorm.includes(tok))) {
        const humanReviewed = Boolean(st.reviewed_at) && String(st.reviewer_agent_type ?? "") === "person";
        push({ concept_id: c.id, chunk_kind: "definition", source_id: st.id, lang: st.lang, text: st.text, trust_state: humanReviewed ? "needs_evidence" : "unverified", concept_public_id: c.public_id, canonical_url: c.canonical_url, page_title: c.page_title, label });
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
    text: s.row.text,
    trust_state: s.row.trust_state,
    trust_label: TRUST_LABEL[lang === "en" ? "en" : lang === "fr" ? "fr" : "ar"][s.row.trust_state].label
  }));
  const degraded = !run || (fromD1 ? fromD1.aiUnavailable === true : RAG_META.reason.includes("ai_fallback"));
  console.log(JSON.stringify({ rag: "retrieve", source: "snapshot", lang, rows_read: RAG_META.rows_read, hits: sources.length, degraded }));
  return { sources, degraded };
}

function buildPrompt(question: string, sources: RagSource[], lang: string = "ar"): string {
  const block = sources.map((s) => {
    const state = s.trust_state ?? "unverified";
    const tag = state === "verified" ? "" : ` [${state === "navigation" ? "NAV" : state.toUpperCase()}]`;
    return `[${s.n}]${tag} (${s.label ?? s.page_title}) ${s.text}`;
  }).join("\n\n");
  if (lang === "en") {
    return [
      "You are the SAL Gate assistant. Answer in English only, in a short paragraph under 600 characters.",
      "Use only the passages below. A passage may be written in Arabic or French: read it and answer in English. Do not invent information.",
      "Put a reference like [1] after every fact taken from a passage, with the same number.",
      "Passages tagged UNVERIFIED or NEEDS_EVIDENCE are not human-reviewed and not confirmed. Do not call them verified, approved, or peer-reviewed. State clearly that they are under review/unconfirmed.",
      "If the passages are not enough, say: I did not find enough in the published content.",
      "",
      `User question: ${question}`,
      "",
      "Published passages (check trust tags):",
      block
    ].join("\n");
  }
  if (lang === "fr") {
    return [
      "Vous êtes l'assistant SAL Gate. Répondez en français uniquement, en un court paragraphe de moins de 600 caractères.",
      "Utilisez uniquement les passages ci-dessous. Un passage peut être en arabe ou en anglais : lisez-le et répondez en français. N'inventez rien.",
      "Placez une référence comme [1] après chaque fait tiré d'un passage.",
      "Les passages marqués UNVERIFIED ou NEEDS_EVIDENCE ne sont pas relus par un humain et ne sont pas confirmés. Ne dites jamais qu'ils sont vérifiés ou approuvés. Dites clairement qu'ils sont en révision.",
      "Si les passages ne suffisent pas, dites : je n'ai pas trouvé assez dans le contenu publié.",
      "",
      `Question : ${question}`,
      "",
      "Passages publiés (voir les étiquettes de confiance) :",
      block
    ].join("\n");
  }
  return [
    "أنت مساعد SAL Gate. أجب بالعربية فقط، في فقرة قصيرة لا تتجاوز 600 حرف.",
    "المقاطع التالية مرفقة كاملة بعد عنوان سؤال المستخدم. استخدمها مباشرة ولا تقل إنها غير مرفقة.",
    "استخدم فقط المعلومات في المقاطع التالية. لا تخترع معلومة غير موجودة فيها.",
    "ضع رقم مرجع مثل [1] بعد كل معلومة مأخوذة من مقطع، بنفس رقم المقطع.",
    "المقاطع الموسومة UNVERIFIED أو NEEDS_EVIDENCE غير مؤكدة ولم تُراجَع بشريًا؛ لا تصفها أبدًا بأنها «موثّقة» أو «معتمدة» أو «مراجعة علمية»، وقل بوضوح إنها قيد المراجعة.",
    "إذا ذكرت مفهومًا بلا مقطع يدعمه، احذفه من الإجابة.",
    "إذا لم تكفِ المقاطع للإجابة عن جزء من السؤال، قل صراحة ما الذي ينقص فقط لذلك الجزء، ثم أجب عن الباقي من المقاطع.",
    "",
    `سؤال المستخدم: ${question}`,
    "",
    "المقاطع المنشورة (راجع وسم حالة الثقة):",
    block
  ].join("\n");
}

function transparencyFor(sources: RagSource[], lang: string): RagTransparency {
  const uiLang = lang === "en" ? "en" : lang === "fr" ? "fr" : "ar";
  const states: Record<string, number> = {};
  for (const src of sources) {
    const st = src.trust_state ?? "unverified";
    states[st] = (states[st] ?? 0) + 1;
  }
  const warning = trustWarning(uiLang, sources.map((s) => s.trust_state ?? "unverified"));
  return { required: Boolean(warning), warning, states, transitional: true };
}

export async function askRag(env: Env, rawQuestion: string, runOverride?: AiRunner | null, lang: string = "ar"): Promise<RagResult> {
  const valid = validateQuestion(rawQuestion);
  if (!valid.ok) {
    return { status: "invalid", answer: null, sources: [], error: valid.error, question: rawQuestion };
  }
  const run = runOverride !== undefined ? runOverride : resolveAiRunner(env);
  RAG_META.lang = lang;
  const { sources, degraded } = await retrieveChunks(env, valid.question, run, lang);

  const transparency = transparencyFor(sources, lang);
  if (!sources.length) {
    const noEvidence = lang === "en"
      ? "No sufficient evidence is available in the published sources to answer this query."
      : lang === "fr"
        ? "Aucune preuve suffisante n'est disponible dans les sources publiées pour répondre à cette requête."
        : "لا يتوفر دليل كافٍ في المصادر المنشورة للإجابة عن هذا الاستعلام.";
    return {
      status: "no_evidence",
      answer: noEvidence,
      sources: [],
      transparency,
      question: valid.question
    };
  }

  if (!run || degraded) {
    return { status: "fallback", answer: null, sources, transparency, question: valid.question };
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
    if (!text) return { status: "fallback", answer: null, sources, transparency, question: valid.question };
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
    // Mandatory transparency: a non-verified answer always carries the warning
    // on the server side, even if the model omits it.
    if (transparency.warning && !answer.includes(transparency.warning)) {
      answer = `${transparency.warning}\n${answer}`.slice(0, MAX_ANSWER_CHARS + transparency.warning.length + 2);
    }
    return { status: "generated", answer, sources, transparency, question: valid.question };
  } catch {
    return { status: "fallback", answer: null, sources, transparency, question: valid.question };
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

