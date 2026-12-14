import { normalizeArabic } from "../lib/arabic";
import { apiError, json } from "../lib/responses";
import type { Env } from "../types";

// Trilingual dictionary import v2. This module sits beside the v1 importer in
// ./import-export.ts, which stays untouched. One concept here is ONE row in
// concepts with preferred labels and statements in ar/en/fr; never three
// single-language concepts. Everything lands unpublished: concepts draft,
// labels pending, statements draft ai_draft, relations draft, source rights
// pending. terminological_status is maturity only; `established` never means
// reviewed or approved.
//
// All routes require the owner token (requireOwner runs in index.ts before
// this handler). Batch limits follow the package files: at most 75 concepts
// or 500 relations per request, and a 5 MiB body cap like v1.

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_SOURCES = 200;
const MAX_CONCEPTS = 75;
const MAX_RELATIONS = 500;
const LANGS = ["ar", "en", "fr"] as const;
type Lang = (typeof LANGS)[number];
const LANG_SET = new Set<string>(LANGS);
const CLASSES = new Set(["field", "process", "tool", "data", "principle"]);
const TERMINOLOGICAL = new Set(["established", "emerging", "contested", "unreviewed"]);
const SOURCE_TYPES = new Set([
  "book", "journal_article", "report", "standard",
  "thesis", "website", "dataset", "other"
]);
const LABEL_TYPES = new Set([
  "preferred", "alternative", "abbreviation", "variant", "deprecated", "hidden"
]);
const STATEMENT_TYPES = new Set([
  "definition", "scope_note", "usage_note", "editorial_note", "example"
]);
const AUTHORSHIP = new Set([
  "original", "quoted", "adapted", "synthesized", "translation", "ai_draft"
]);
const EVIDENCE_TYPES = new Set(["direct_quote", "paraphrase", "data", "figure"]);
const EVIDENCE_ROLES = new Set(["wording_source", "supporting_evidence", "context"]);
const RELATION_TYPES_V2 = new Set(["broader", "related", "use", "used_for"]);
const SENSITIVE_USES = [
  "quotation", "display_excerpt", "translation_or_adaptation",
  "embeddings", "rag_use", "redistribution_or_export"
] as const;

const IMPORT_AGENT = "مستورد القاموس v2";

type Phase = "sources" | "concepts" | "relations";

interface RowError {
  row: number;
  code: string;
  message: string;
  external_key?: string;
}

interface PreparedSource {
  row: number;
  externalKey: string;
  scheme: string;
  identifier: string;
  title: string;
  organization: string | null;
  year: number | null;
  sourceType: string;
  identifierText: string | null;
  url: string;
  sourceNote: string | null;
}

interface PreparedLabel {
  lang: Lang;
  labelType: string;
  text: string;
}

interface PreparedEvidence {
  sourceExternalKey: string;
  evidenceType: string;
  evidenceRole: string;
  locator: string;
  note: string | null;
}

interface PreparedStatement {
  lang: Lang;
  statementType: string;
  authorshipType: string;
  sourceLang: string | null;
  text: string;
  noteType: string | null;
  evidence: PreparedEvidence[];
}

interface PreparedConcept {
  row: number;
  externalKey: string;
  scheme: string;
  identifier: string;
  pageTitle: string;
  scope: string;
  conceptClass: string;
  terminologicalStatus: string;
  translationReviewStatus: string;
  classificationReviewStatus: string;
  editorialSourceStatus: string | null;
  sourceTranslationStatus: string | null;
  conceptClassStatus: string | null;
  sourceRelease: string | null;
  sourceDictionaryVersion: string | null;
  sourceReviewNote: string | null;
  labels: PreparedLabel[];
  statements: PreparedStatement[];
  preferredByLang: Map<Lang, string>;
}

interface PreparedRelation {
  row: number;
  fromExternalKey: string;
  toExternalKey: string;
  relationType: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function splitKey(externalKey: string): { scheme: string; identifier: string } | null {
  const at = externalKey.indexOf(":");
  if (at <= 0 || at === externalKey.length - 1) return null;
  return { scheme: externalKey.slice(0, at), identifier: externalKey.slice(at + 1) };
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(input)
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (isRecord(value)) {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

async function readBatchPayload(
  request: Request,
  phase: Phase
): Promise<
  | { response: Response }
  | {
      batchId: string;
      sourceRelease: string | null;
      checksum: string;
      items: Record<string, unknown>[];
    }
> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_BYTES) {
    return {
      response: apiError(413, "payload_too_large", `Batch body must be at most 5 MiB.`)
    };
  }
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > MAX_BYTES) {
    return {
      response: apiError(413, "payload_too_large", `Batch body must be at most 5 MiB.`)
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { response: apiError(400, "invalid_json", "Batch body must be valid JSON.") };
  }
  if (!isRecord(parsed)) {
    return { response: apiError(400, "invalid_batch", "Batch body must be a JSON object.") };
  }
  if (parsed.format !== "sal-gate-import-v2") {
    return {
      response: apiError(
        400,
        "invalid_format",
        `format must be sal-gate-import-v2. This endpoint is not the v1 importer.`
      )
    };
  }
  if (parsed.phase !== phase) {
    return {
      response: apiError(
        400,
        "invalid_phase",
        `phase must be ${phase} for this endpoint.`
      )
    };
  }
  const batchId = text(parsed.batch_id);
  if (!batchId || batchId.length > 200) {
    return {
      response: apiError(400, "invalid_batch", "batch_id is required (max 200 chars).")
    };
  }
  const listKey = phase === "sources" ? "sources" : phase === "concepts" ? "concepts" : "relations";
  const list = parsed[listKey];
  if (!Array.isArray(list) || list.length === 0) {
    return {
      response: apiError(400, "empty_batch", `${listKey} must be a non-empty array.`)
    };
  }
  const items: Record<string, unknown>[] = [];
  for (const item of list) {
    if (!isRecord(item)) {
      return {
        response: apiError(400, "invalid_batch", `Every ${listKey} item must be an object.`)
      };
    }
    items.push(item);
  }
  const checksum = await sha256Hex(stableStringify(parsed));
  return {
    batchId,
    sourceRelease: text(parsed.source_release) || null,
    checksum,
    items
  };
}

async function ensureImportAgent(env: Env): Promise<number> {
  const existing = await env.DB.prepare(
    "SELECT id FROM agents WHERE display_name = ? ORDER BY id LIMIT 1"
  )
    .bind(IMPORT_AGENT)
    .first<{ id: number }>();
  if (existing) return existing.id;
  const result = await env.DB.prepare(
    `INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
     SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
            'organization', ?, ?
     FROM agents`
  )
    .bind(IMPORT_AGENT, normalizeArabic(IMPORT_AGENT))
    .run();
  return Number(result.meta.last_row_id);
}

interface LedgerResult {
  alreadyApplied: boolean;
  checksumMismatch: boolean;
}

async function readLedger(
  env: Env,
  batchId: string,
  phase: Phase,
  checksum: string
): Promise<LedgerResult> {
  const row = await env.DB.prepare(
    "SELECT checksum, status FROM import_batches WHERE batch_id = ? AND phase = ?"
  )
    .bind(batchId, phase)
    .first<{ checksum: string; status: string }>();
  if (!row) return { alreadyApplied: false, checksumMismatch: false };
  if (row.checksum !== checksum) return { alreadyApplied: false, checksumMismatch: true };
  return { alreadyApplied: row.status === "completed", checksumMismatch: false };
}

async function writeLedger(
  env: Env,
  input: {
    batchId: string;
    phase: Phase;
    checksum: string;
    sourceRelease: string | null;
    status: "completed" | "rejected";
    counters: Record<string, unknown>;
    errors: RowError[] | null;
    actorAgentId: number;
  }
): Promise<void> {
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO import_batches (batch_id, phase, checksum, source_release, status,
                                 dry_run, counters_json, errors_json, actor_agent_id,
                                 created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)
     ON CONFLICT (batch_id, phase) DO UPDATE SET
       checksum = excluded.checksum,
       source_release = excluded.source_release,
       status = excluded.status,
       counters_json = excluded.counters_json,
       errors_json = excluded.errors_json,
       actor_agent_id = excluded.actor_agent_id,
       updated_at = excluded.updated_at`
  )
    .bind(
      input.batchId,
      input.phase,
      input.checksum,
      input.sourceRelease,
      input.status,
      JSON.stringify(input.counters),
      input.errors ? JSON.stringify(input.errors) : null,
      input.actorAgentId,
      now,
      now
    )
    .run();
}

// ---------------------------------------------------------------------------
// Sources
// ---------------------------------------------------------------------------

function validateSources(
  items: Record<string, unknown>[]
): { prepared: PreparedSource[]; errors: RowError[]; warnings: RowError[] } {
  const prepared: PreparedSource[] = [];
  const errors: RowError[] = [];
  const warnings: RowError[] = [];
  const seenKeys = new Map<string, number>();
  const seenUrls = new Map<string, number>();

  items.forEach((item, index) => {
    const row = index + 1;
    const problems: string[] = [];
    const externalKey = text(item.external_key);
    const parts = externalKey ? splitKey(externalKey) : null;
    if (!externalKey) problems.push("external_key is required.");
    else if (!parts) problems.push("external_key must look like scheme:identifier.");

    const title = text(item.title);
    if (!title) problems.push("title is required.");
    if (title.length > 400) problems.push("title must be at most 400 characters.");

    const sourceType = text(item.source_type);
    if (!SOURCE_TYPES.has(sourceType)) problems.push("source_type is not a known source type.");

    interface ParsedUrl { ok: boolean; href: string }
    let parsedUrl: ParsedUrl = { ok: false, href: "" };
    const rawUrl = text(item.url);
    if (!rawUrl) problems.push("url is required.");
    else {
      try {
        const url = new URL(rawUrl);
        if (!/^https?:$/.test(url.protocol)) throw new Error("scheme");
        parsedUrl = { ok: true, href: url.href };
      } catch {
        problems.push("url must be an http(s) URL.");
      }
    }

    let year: number | null = null;
    if (item.year !== null && item.year !== undefined && item.year !== "") {
      const parsed = Number(item.year);
      if (!Number.isInteger(parsed) || parsed < 1400 || parsed > 2200) {
        problems.push("year must be an integer between 1400 and 2200.");
      } else year = parsed;
    }

    if (problems.length) {
      errors.push({ row, code: "invalid_source", message: problems.join(" "), external_key: externalKey || undefined });
      return;
    }

    const dupKey = seenKeys.get(externalKey);
    if (dupKey) {
      errors.push({
        row,
        code: "duplicate_external_key",
        message: `external_key ${externalKey} repeats row ${dupKey}.`,
        external_key: externalKey
      });
      return;
    }
    seenKeys.set(externalKey, row);

    const dupUrl = seenUrls.get(parsedUrl.href);
    if (dupUrl) {
      warnings.push({
        row,
        code: "duplicate_url",
        message: `url already used by row ${dupUrl}: ${parsedUrl.href}`,
        external_key: externalKey
      });
    }
    seenUrls.set(parsedUrl.href, row);

    prepared.push({
      row,
      externalKey,
      scheme: parts!.scheme,
      identifier: parts!.identifier,
      title,
      organization: text(item.organization) || null,
      year,
      sourceType,
      identifierText: item.identifier === null || item.identifier === undefined ? null : text(item.identifier) || null,
      url: parsedUrl.href,
      sourceNote: text(item.source_note) || null
    });
  });

  return { prepared, errors, warnings };
}

async function sourceKnown(env: Env, externalKey: string): Promise<boolean> {
  return (await sourcePublicId(env, externalKey)) !== null;
}

async function sourcePublicId(env: Env, externalKey: string): Promise<string | null> {
  const parts = splitKey(externalKey);
  if (!parts) return null;
  const row = await env.DB.prepare(
    `SELECT s.public_id FROM source_identifiers si
     JOIN sources s ON s.id = si.source_id
     WHERE si.scheme = ? AND si.identifier = ?`
  )
    .bind(parts.scheme, parts.identifier)
    .first<{ public_id: string }>();
  return row?.public_id ?? null;
}

async function importSourcesPhase(env: Env, payload: Awaited<ReturnType<typeof readBatchPayload>> & { items: Record<string, unknown>[] }, dryRun: boolean): Promise<Response> {
  const { batchId, sourceRelease, checksum, items } = payload as {
    batchId: string;
    sourceRelease: string | null;
    checksum: string;
    items: Record<string, unknown>[];
  };
  if (items.length > MAX_SOURCES) {
    return apiError(400, "too_many_rows", `At most ${MAX_SOURCES} sources per batch; got ${items.length}.`);
  }

  const { prepared, errors, warnings } = validateSources(items);
  for (const item of prepared) {
    if (await sourceKnown(env, item.externalKey)) {
      warnings.push({
        row: item.row,
        code: "already_exists",
        message: `source ${item.externalKey} already exists; it will be skipped, not overwritten.`,
        external_key: item.externalKey
      });
    }
  }

  const counters = {
    total: items.length,
    valid: prepared.length,
    sources: prepared.length,
    skipped_existing: 0
  };

  if (errors.length) {
    if (!dryRun) {
      const actorId = await ensureImportAgent(env);
      await writeLedger(env, {
        batchId, phase: "sources", checksum, sourceRelease,
        status: "rejected", counters, errors, actorAgentId: actorId
      });
    }
    if (dryRun) return json({ dryRun: true, phase: "sources", batch_id: batchId, checksum, total: items.length, valid: prepared.length, invalid: errors.length, errors, warnings, counters });
    return apiError(400, "batch_rejected", "Batch rejected. Nothing was written.", { batch_id: batchId, errors, warnings, counters });
  }

  if (dryRun) {
    return json({
      dryRun: true, phase: "sources", batch_id: batchId, checksum,
      total: items.length, valid: prepared.length, invalid: 0,
      errors: [], warnings, counters,
      preview: prepared.map((p) => ({ row: p.row, external_key: p.externalKey, title: p.title }))
    });
  }

  const ledger = await readLedger(env, batchId, "sources", checksum);
  if (ledger.checksumMismatch) {
    return apiError(409, "batch_checksum_mismatch", `batch_id ${batchId} was already used with a different checksum.`, { batch_id: batchId });
  }

  const agentId = await ensureImportAgent(env);
  const statements: D1PreparedStatement[] = [];
  const itemsOut: Array<Record<string, unknown>> = [];
  let inserted = 0;
  let skipped = 0;
  let nextNumber: number | null = null;

  const maxRow = await env.DB.prepare(
    "SELECT COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) AS n FROM sources"
  ).first<{ n: number }>();
  nextNumber = Number(maxRow?.n ?? 0);

  for (const item of prepared) {
    if (await sourceKnown(env, item.externalKey)) {
      skipped += 1;
      itemsOut.push({
        row: item.row,
        external_key: item.externalKey,
        public_id: await sourcePublicId(env, item.externalKey),
        status: "skipped_existing"
      });
      continue;
    }
    nextNumber += 1;
    const publicId = `SAL-SRC-${String(nextNumber).padStart(6, "0")}`;
    statements.push(
      env.DB.prepare(
        `INSERT INTO sources (public_id, title, publisher_agent_id, year, source_type,
                              identifier, url, access_note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        publicId,
        item.title,
        item.organization ? agentId : null,
        item.year,
        item.sourceType,
        item.identifierText,
        item.url,
        item.sourceNote
      )
    );
    statements.push(
      env.DB.prepare(
        `INSERT INTO source_identifiers (source_id, scheme, identifier, external_key)
         VALUES ((SELECT id FROM sources WHERE public_id = ?), ?, ?, ?)`
      ).bind(publicId, item.scheme, item.identifier, item.externalKey)
    );
    for (const useType of SENSITIVE_USES) {
      statements.push(
        env.DB.prepare(
          `INSERT OR IGNORE INTO rights_assessments (source_id, use_type, decision)
           VALUES ((SELECT id FROM sources WHERE public_id = ?), ?, 'pending')`
        ).bind(publicId, useType)
      );
    }
    statements.push(
      env.DB.prepare(
        `INSERT INTO revisions (entity_type, entity_id, revision_no, actor_agent_id, summary, after_json)
         VALUES ('source', (SELECT id FROM sources WHERE public_id = ?), 1, ?, 'source imported (v2)', ?)`
      ).bind(
        publicId,
        agentId,
        JSON.stringify({ public_id: publicId, external_key: item.externalKey })
      )
    );
    inserted += 1;
    itemsOut.push({ row: item.row, external_key: item.externalKey, public_id: publicId, status: "inserted" });
  }

  if (statements.length) await env.DB.batch(statements);

  const finalCounters = { total: items.length, sources: inserted, inserted, skipped_existing: skipped, identifiers: inserted };
  await writeLedger(env, {
    batchId, phase: "sources", checksum, sourceRelease,
    status: "completed", counters: finalCounters, errors: null, actorAgentId: agentId
  });

  return json(
    {
      dryRun: false, phase: "sources", batch_id: batchId, checksum,
      total: items.length, imported: inserted, skipped_existing: skipped,
      errors: [], warnings, counters: finalCounters, items: itemsOut
    },
    201
  );
}

// ---------------------------------------------------------------------------
// Concepts
// ---------------------------------------------------------------------------

function validateConcepts(
  items: Record<string, unknown>[]
): { prepared: PreparedConcept[]; errors: RowError[]; warnings: RowError[] } {
  const prepared: PreparedConcept[] = [];
  const errors: RowError[] = [];
  const warnings: RowError[] = [];
  const seenKeys = new Map<string, number>();
  const preferredSeen = new Map<string, { row: number; externalKey: string }>();

  items.forEach((item, index) => {
    const row = index + 1;
    const problems: string[] = [];
    const externalKey = text(item.external_key);
    const parts = externalKey ? splitKey(externalKey) : null;
    if (!externalKey) problems.push("external_key is required.");
    else if (!parts) problems.push("external_key must look like scheme:identifier.");

    const pageTitle = text(item.page_title);
    if (!pageTitle) problems.push("page_title is required.");
    if (pageTitle.length > 300) problems.push("page_title must be at most 300 characters.");

    const scope = text(item.scope) || "general";
    if (scope.length > 100) problems.push("scope must be at most 100 characters.");

    const conceptClass = text(item.concept_class);
    if (!CLASSES.has(conceptClass)) problems.push("concept_class must be field, process, tool, data or principle.");

    const terminological = text(item.terminological_status);
    if (!TERMINOLOGICAL.has(terminological)) {
      problems.push("terminological_status must be established, emerging, contested or unreviewed.");
    }

    // Labels
    const labelsRaw = Array.isArray(item.labels) ? (item.labels as unknown[]) : [];
    const labels: PreparedLabel[] = [];
    const preferredByLang = new Map<Lang, string>();
    let preferredCount = 0;
    for (const rawLabel of labelsRaw) {
      if (!isRecord(rawLabel)) { problems.push("each label must be an object."); continue; }
      const lang = text(rawLabel.lang) as Lang;
      const labelType = text(rawLabel.label_type);
      const labelText = text(rawLabel.text);
      if (!LANG_SET.has(lang)) problems.push("label lang must be ar, en or fr.");
      else if (!LABEL_TYPES.has(labelType)) problems.push("label_type is not known.");
      else if (!labelText) problems.push("label text is required.");
      else if (labelText.length > 500) problems.push("label text must be at most 500 characters.");
      else {
        labels.push({ lang, labelType, text: labelText });
        if (labelType === "preferred") {
          preferredCount += 1;
          if (preferredByLang.has(lang)) problems.push(`two preferred labels for lang ${lang}.`);
          else preferredByLang.set(lang, labelText);
        }
      }
    }
    for (const lang of LANGS) {
      if (!preferredByLang.has(lang)) problems.push(`missing preferred label for ${lang}.`);
    }

    // Statements
    const statementsRaw = Array.isArray(item.statements) ? (item.statements as unknown[]) : [];
    const statements: PreparedStatement[] = [];
    const definitionLangs = new Set<string>();
    for (const rawStmt of statementsRaw) {
      if (!isRecord(rawStmt)) { problems.push("each statement must be an object."); continue; }
      const lang = text(rawStmt.lang) as Lang;
      const statementType = text(rawStmt.statement_type);
      const authorship = text(rawStmt.authorship_type);
      const stmtText = text(rawStmt.text);
      const sourceLangRaw = rawStmt.source_lang;
      const sourceLang = sourceLangRaw === null || sourceLangRaw === undefined || sourceLangRaw === "" ? null : text(sourceLangRaw);
      if (!LANG_SET.has(lang)) problems.push("statement lang must be ar, en or fr.");
      else if (!STATEMENT_TYPES.has(statementType)) problems.push("statement_type is not known.");
      else if (!AUTHORSHIP.has(authorship)) problems.push("authorship_type is not known.");
      else if (!stmtText) problems.push("statement text is required.");
      else if (stmtText.length > 5000) problems.push("statement text must be at most 5000 characters.");
      else if (authorship === "translation" && (!sourceLang || !LANG_SET.has(sourceLang))) {
        problems.push("a translation statement needs source_lang.");
      } else {
        const evidence: PreparedEvidence[] = [];
        const evRaw = Array.isArray(rawStmt.evidence) ? (rawStmt.evidence as unknown[]) : [];
        for (const rawEv of evRaw) {
          if (!isRecord(rawEv)) { problems.push("each evidence item must be an object."); continue; }
          const srcKey = text(rawEv.source_external_key);
          const evType = text(rawEv.evidence_type);
          const evRole = text(rawEv.evidence_role);
          if (!srcKey || !splitKey(srcKey)) problems.push("evidence source_external_key must look like scheme:identifier.");
          else if (!EVIDENCE_TYPES.has(evType)) problems.push("evidence_type is not known.");
          else if (!EVIDENCE_ROLES.has(evRole)) problems.push("evidence_role is not known.");
          else evidence.push({
            sourceExternalKey: srcKey,
            evidenceType: evType,
            evidenceRole: evRole,
            locator: text(rawEv.locator),
            note: text(rawEv.note) || null
          });
        }
        statements.push({
          lang, statementType, authorshipType: authorship,
          sourceLang, text: stmtText,
          noteType: text(rawStmt.note_type) || null,
          evidence
        });
        if (statementType === "definition") definitionLangs.add(lang);
      }
    }
    for (const lang of LANGS) {
      if (!definitionLangs.has(lang)) problems.push(`missing definition statement for ${lang}.`);
    }

    const sourceKeysRaw = Array.isArray(item.source_external_keys)
      ? (item.source_external_keys as unknown[]).map((v) => text(v)).filter(Boolean)
      : [];

    if (problems.length) {
      errors.push({ row, code: "invalid_concept", message: problems.join(" "), external_key: externalKey || undefined });
      return;
    }

    const dupKey = seenKeys.get(externalKey);
    if (dupKey) {
      errors.push({
        row, code: "duplicate_external_key",
        message: `external_key ${externalKey} repeats row ${dupKey}.`,
        external_key: externalKey
      });
      return;
    }
    seenKeys.set(externalKey, row);

    // Preferred-label collisions across concepts in this batch: warn, never merge.
    for (const lang of LANGS) {
      const prefText = preferredByLang.get(lang)!;
      const mapKey = `${lang}:${normalizeArabic(prefText)}`;
      const prev = preferredSeen.get(mapKey);
      if (prev && prev.externalKey !== externalKey) {
        warnings.push({
          row,
          code: "preferred_label_collision",
          message: `preferred label "${prefText}" (${lang}) also used by ${prev.externalKey} (row ${prev.row}). Recorded as a collision; no auto-merge.`,
          external_key: externalKey
        });
      } else if (!prev) {
        preferredSeen.set(mapKey, { row, externalKey });
      }
    }

    prepared.push({
      row,
      externalKey,
      scheme: parts!.scheme,
      identifier: parts!.identifier,
      pageTitle,
      scope,
      conceptClass,
      terminologicalStatus: terminological,
      translationReviewStatus: text(item.translation_review_status) || "pending",
      classificationReviewStatus: text(item.classification_review_status) || "pending",
      editorialSourceStatus: text(item.editorial_source_status) || null,
      sourceTranslationStatus: text(item.source_translation_status) || null,
      conceptClassStatus: text(item.concept_class_status) || null,
      sourceRelease: text(item.source_dictionary_release) || null,
      sourceDictionaryVersion: text(item.source_dictionary_release) || null,
      sourceReviewNote: text(item.source_review_note) || null,
      labels,
      statements,
      preferredByLang
    });
    void sourceKeysRaw;
    void preferredCount;
  });

  return { prepared, errors, warnings };
}

async function conceptKnown(env: Env, externalKey: string): Promise<boolean> {
  return (await conceptPublicId(env, externalKey)) !== null;
}

// Batch lookups (chunked IN) so a 75-concept batch costs a handful of
// subrequests, not one per evidence/label/known-check. Chunked at 40 pairs
// (80 params): D1 allows at most 100 bound parameters per query, and a
// 75-concept batch sends 150 params in one chunk at 100 — that was the
// live HTTP 500 above ~50 concepts (50×2=100 params still passed).
const LOOKUP_CHUNK = 40;

async function knownSourceKeySet(env: Env, prepared: PreparedConcept[]): Promise<Set<string>> {
  const keys = new Set<string>();
  for (const concept of prepared) {
    for (const stmt of concept.statements) {
      for (const ev of stmt.evidence) keys.add(ev.sourceExternalKey);
    }
  }
  const found = new Set<string>();
  const list = [...keys];
  const SRC_CHUNK = 40;
  for (let i = 0; i < list.length; i += SRC_CHUNK) {
    const chunk = list.slice(i, i + SRC_CHUNK);
    const placeholders = chunk.map(() => "?").join(",");
    const rows = await env.DB.prepare(
      `SELECT scheme, identifier FROM source_identifiers WHERE (scheme, identifier) IN (VALUES ${chunk.map(() => "(?,?)").join(",")})`
    )
      .bind(...chunk.flatMap((key) => {
        const parts = splitKey(key)!;
        return [parts.scheme, parts.identifier];
      }))
      .all<{ scheme: string; identifier: string }>();
    void placeholders;
    for (const row of rows.results ?? []) found.add(`${row.scheme}:${row.identifier}`);
  }
  return found;
}

async function knownConceptKeySet(env: Env, externalKeys: string[]): Promise<Set<string>> {
  const found = new Set<string>();
  const keys = [...new Set(externalKeys)];
  for (let i = 0; i < keys.length; i += LOOKUP_CHUNK) {
    const chunk = keys.slice(i, i + LOOKUP_CHUNK);
    const rows = await env.DB.prepare(
      `SELECT scheme, identifier FROM concept_identifiers WHERE (scheme, identifier) IN (VALUES ${chunk.map(() => "(?,?)").join(",")})`
    )
      .bind(...chunk.flatMap((key) => {
        const parts = splitKey(key)!;
        return [parts.scheme, parts.identifier];
      }))
      .all<{ scheme: string; identifier: string }>();
    for (const row of rows.results ?? []) found.add(`${row.scheme}:${row.identifier}`);
  }
  return found;
}

async function preferredLabelCollisions(
  env: Env,
  prepared: PreparedConcept[],
  existingConceptKeys: Set<string>
): Promise<RowError[]> {
  const out: RowError[] = [];
  const wanted = new Map<string, { lang: string; normalized: string }>();
  for (const concept of prepared) {
    if (existingConceptKeys.has(concept.externalKey)) continue;
    for (const lang of LANGS) {
      const normalized = normalizeArabic(concept.preferredByLang.get(lang)!);
      wanted.set(`${lang}\u0000${normalized}`, { lang, normalized });
    }
  }
  if (!wanted.size) return out;
  const found = new Map<string, string>();
  const entries = [...wanted.values()];
  // text_normalized norms reach ~300 params on a 75-concept batch; chunk at
  // 40 pairs (80 params) to stay well under any parameter cap.
  const LABEL_CHUNK = 40;
  for (let i = 0; i < entries.length; i += LABEL_CHUNK) {
    const chunk = entries.slice(i, i + LABEL_CHUNK);
    const rows = await env.DB.prepare(
      `SELECT l.lang AS lang, l.text_normalized AS normalized, c.public_id AS public_id
       FROM labels l JOIN concepts c ON c.id = l.concept_id
       WHERE l.label_type = 'preferred'
         AND (l.lang, l.text_normalized) IN (VALUES ${chunk.map(() => "(?,?)").join(",")})`
    )
      .bind(...chunk.flatMap((e) => [e.lang, e.normalized]))
      .all<{ lang: string; normalized: string; public_id: string }>();
    for (const row of rows.results ?? []) found.set(`${row.lang}\u0000${row.normalized}`, row.public_id);
  }
  for (const concept of prepared) {
    if (existingConceptKeys.has(concept.externalKey)) continue;
    for (const lang of LANGS) {
      const pref = concept.preferredByLang.get(lang)!;
      const key = `${lang}\u0000${normalizeArabic(pref)}`;
      const publicId = found.get(key);
      if (publicId) {
        out.push({
          row: concept.row,
          code: "preferred_label_collision_existing",
          message: `preferred label "${pref}" (${lang}) already exists on ${publicId}. Recorded as a collision; no auto-merge.`,
          external_key: concept.externalKey
        });
      }
    }
  }
  return out;
}

async function conceptPublicId(env: Env, externalKey: string): Promise<string | null> {
  const parts = splitKey(externalKey);
  if (!parts) return null;
  const row = await env.DB.prepare(
    `SELECT c.public_id FROM concept_identifiers ci
     JOIN concepts c ON c.id = ci.concept_id
     WHERE ci.scheme = ? AND ci.identifier = ?`
  )
    .bind(parts.scheme, parts.identifier)
    .first<{ public_id: string }>();
  return row?.public_id ?? null;
}

async function importConceptsPhase(env: Env, payload: { batchId: string; sourceRelease: string | null; checksum: string; items: Record<string, unknown>[] }, dryRun: boolean): Promise<Response> {
  const { batchId, sourceRelease, checksum, items } = payload;
  if (items.length > MAX_CONCEPTS) {
    return apiError(400, "too_many_rows", `At most ${MAX_CONCEPTS} concepts per batch; got ${items.length}.`);
  }

  const { prepared, errors, warnings } = validateConcepts(items);
  const knownSourceKeys = await knownSourceKeySet(env, prepared);

  // Resolve every evidence source before writing anything. In dry-run a
  // missing source is expected before the sources phase ran, so it is
  // reported as a warning and the preview still returns. A real import
  // with an unknown source rejects the whole batch.
  for (const concept of prepared) {
    const seenUnknown = new Set<string>();
    for (const stmt of concept.statements) {
      for (const ev of stmt.evidence) {
        if (!knownSourceKeys.has(ev.sourceExternalKey)) {
          if (seenUnknown.has(ev.sourceExternalKey)) continue;
          seenUnknown.add(ev.sourceExternalKey);
          const entry = {
            row: concept.row,
            code: "unknown_source_key",
            message: `evidence source ${ev.sourceExternalKey} is not imported yet. Import sources first.`,
            external_key: concept.externalKey
          };
          if (dryRun) warnings.push(entry);
          else errors.push(entry);
        }
      }
    }
  }

  // Preferred-label collisions against already-imported concepts: warn only.
  // One query for the whole batch instead of 3×N round trips (the per-row
  // version exceeded the Worker subrequest limit on the live DB).
  const existingConceptKeys = await knownConceptKeySet(env, prepared.map((c) => c.externalKey));
  const labelCollisions = await preferredLabelCollisions(env, prepared, existingConceptKeys);
  warnings.push(...labelCollisions);

  const counters = {
    total: items.length,
    valid: prepared.length,
    concepts: prepared.length,
    preferred_labels: prepared.reduce((n, c) => n + c.preferredByLang.size, 0),
    labels: prepared.reduce((n, c) => n + c.labels.length, 0),
    statements: prepared.reduce((n, c) => n + c.statements.length, 0),
    definitions: prepared.reduce(
      (n, c) => n + c.statements.filter((s) => s.statementType === "definition").length, 0
    ),
    evidence: prepared.reduce(
      (n, c) => n + c.statements.reduce((m, s) => m + s.evidence.length, 0), 0
    )
  };

  if (errors.length) {
    if (!dryRun) {
      const actorId = await ensureImportAgent(env);
      await writeLedger(env, {
        batchId, phase: "concepts", checksum, sourceRelease,
        status: "rejected", counters, errors, actorAgentId: actorId
      });
    }
    if (dryRun) return json({ dryRun: true, phase: "concepts", batch_id: batchId, checksum, total: items.length, valid: prepared.length, invalid: errors.length, errors, warnings, counters });
    return apiError(400, "batch_rejected", "Batch rejected. Nothing was written.", { batch_id: batchId, errors, warnings, counters });
  }

  if (dryRun) {
    return json({
      dryRun: true, phase: "concepts", batch_id: batchId, checksum,
      total: items.length, valid: prepared.length, invalid: 0,
      errors: [], warnings, counters,
      preview: prepared.map((c) => ({
        row: c.row,
        external_key: c.externalKey,
        page_title: c.pageTitle,
        preferred_labels: c.labels.filter((l) => l.labelType === "preferred").length,
        labels: c.labels.length,
        statements: c.statements.length,
        definitions: c.statements.filter((s) => s.statementType === "definition").length
      }))
    });
  }

  const ledger = await readLedger(env, batchId, "concepts", checksum);
  if (ledger.checksumMismatch) {
    return apiError(409, "batch_checksum_mismatch", `batch_id ${batchId} was already used with a different checksum.`, { batch_id: batchId });
  }

  const agentId = await ensureImportAgent(env);
  const statements: D1PreparedStatement[] = [];
  const itemsOut: Array<Record<string, unknown>> = [];
  let inserted = 0;
  let skipped = 0;

  const maxRow = await env.DB.prepare(
    "SELECT COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) AS n FROM concepts"
  ).first<{ n: number }>();
  let nextNumber = Number(maxRow?.n ?? 0);

  for (const concept of prepared) {
    if (await conceptKnown(env, concept.externalKey)) {
      skipped += 1;
      itemsOut.push({
        row: concept.row,
        external_key: concept.externalKey,
        public_id: await conceptPublicId(env, concept.externalKey),
        status: "skipped_existing"
      });
      continue;
    }
    nextNumber += 1;
    const publicId = `SAL-CON-${String(nextNumber).padStart(6, "0")}`;
    const slug = `v2-${concept.scheme}-${concept.identifier}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || `v2-${nextNumber}`;

    statements.push(
      env.DB.prepare(
        `INSERT INTO concepts (public_id, canonical_slug, canonical_url, page_title,
                               scope, concept_class, lifecycle_state)
         VALUES (?, ?, ?, ?, ?, ?, 'draft')`
      ).bind(publicId, slug, `/c/${publicId}`, concept.pageTitle, concept.scope, concept.conceptClass)
    );
    statements.push(
      env.DB.prepare(
        `INSERT INTO concept_identifiers (concept_id, scheme, identifier, external_key)
         VALUES ((SELECT id FROM concepts WHERE public_id = ?), ?, ?, ?)`
      ).bind(publicId, concept.scheme, concept.identifier, concept.externalKey)
    );
    statements.push(
      env.DB.prepare(
        `INSERT INTO concept_editorial_metadata
           (concept_id, terminological_status, translation_review_status,
            classification_review_status, editorial_source_status,
            source_translation_status, concept_class_status, source_release,
            source_dictionary_version, source_review_note)
         VALUES ((SELECT id FROM concepts WHERE public_id = ?), ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        publicId,
        concept.terminologicalStatus,
        concept.translationReviewStatus,
        concept.classificationReviewStatus,
        concept.editorialSourceStatus,
        concept.sourceTranslationStatus,
        concept.conceptClassStatus,
        concept.sourceRelease,
        concept.sourceDictionaryVersion,
        concept.sourceReviewNote
      )
    );

    for (const label of concept.labels) {
      statements.push(
        env.DB.prepare(
          `INSERT OR IGNORE INTO labels (concept_id, lang, label_type, text, text_normalized, status)
           VALUES ((SELECT id FROM concepts WHERE public_id = ?), ?, ?, ?, ?, 'pending')`
        ).bind(publicId, label.lang, label.labelType, label.text, normalizeArabic(label.text))
      );
    }

    for (const stmt of concept.statements) {
      // Evidence roles are forced to context for v2 package anchors. A more
      // specific role needs an editor-verified locator, which the package
      // does not supply.
      const role = stmt.statementType === "definition" ? "context" : "context";
      void role;
      statements.push(
        env.DB.prepare(
          `INSERT OR IGNORE INTO statements
             (concept_id, lang, source_lang, statement_type, authorship_type,
              text, text_normalized, responsible_agent_id, status)
           VALUES ((SELECT id FROM concepts WHERE public_id = ?), ?, ?, ?, ?,
                   ?, ?, ?, 'draft')`
        ).bind(
          publicId, stmt.lang, stmt.sourceLang, stmt.statementType,
          stmt.authorshipType, stmt.text, normalizeArabic(stmt.text), agentId
        )
      );
      for (const ev of stmt.evidence) {
        const parts = splitKey(ev.sourceExternalKey)!;
        statements.push(
          env.DB.prepare(
            `INSERT OR IGNORE INTO statement_evidence
               (statement_id, source_id, evidence_type, evidence_role, locator, note)
             VALUES (
               (SELECT id FROM statements
                WHERE concept_id = (SELECT id FROM concepts WHERE public_id = ?)
                  AND lang = ? AND statement_type = ? AND text_normalized = ?
                ORDER BY id LIMIT 1),
               (SELECT source_id FROM source_identifiers WHERE scheme = ? AND identifier = ?),
               ?, 'context', ?, ?)`
          ).bind(
            publicId, stmt.lang, stmt.statementType, normalizeArabic(stmt.text),
            parts.scheme, parts.identifier,
            ev.evidenceType, ev.locator, ev.note
          )
        );
      }
    }

    statements.push(
      env.DB.prepare(
        `INSERT INTO revisions (entity_type, entity_id, revision_no, actor_agent_id, summary, after_json)
         VALUES ('concept', (SELECT id FROM concepts WHERE public_id = ?), 1, ?, 'concept imported (v2)', ?)`
      ).bind(
        publicId, agentId,
        JSON.stringify({
          public_id: publicId,
          external_key: concept.externalKey,
          lifecycle_state: "draft",
          terminological_status: concept.terminologicalStatus
        })
      )
    );
    inserted += 1;
    itemsOut.push({
      row: concept.row,
      external_key: concept.externalKey,
      public_id: publicId,
      canonical_url: `/c/${publicId}`,
      status: "inserted"
    });
  }

  if (statements.length) await env.DB.batch(statements);

  const finalCounters = {
    total: items.length,
    concepts: inserted,
    inserted,
    skipped_existing: skipped,
    preferred_labels: prepared.reduce((n, c) => n + c.preferredByLang.size, 0),
    labels: prepared.reduce((n, c) => n + c.labels.length, 0),
    statements: prepared.reduce((n, c) => n + c.statements.length, 0),
    definitions: counters.definitions,
    evidence: counters.evidence,
    identifiers: inserted
  };

  await writeLedger(env, {
    batchId, phase: "concepts", checksum, sourceRelease,
    status: "completed", counters: finalCounters, errors: null, actorAgentId: agentId
  });

  return json(
    {
      dryRun: false, phase: "concepts", batch_id: batchId, checksum,
      total: items.length, imported: inserted, skipped_existing: skipped,
      errors: [], warnings, counters: finalCounters, items: itemsOut
    },
    201
  );
}

// ---------------------------------------------------------------------------
// Relations
// ---------------------------------------------------------------------------

function validateRelations(items: Record<string, unknown>[]): { prepared: PreparedRelation[]; errors: RowError[] } {
  const prepared: PreparedRelation[] = [];
  const errors: RowError[] = [];
  items.forEach((item, index) => {
    const row = index + 1;
    const problems: string[] = [];
    const fromKey = text(item.from_external_key);
    const toKey = text(item.to_external_key);
    const relationType = text(item.relation_type);
    if (!fromKey || !splitKey(fromKey)) problems.push("from_external_key must look like scheme:identifier.");
    if (!toKey || !splitKey(toKey)) problems.push("to_external_key must look like scheme:identifier.");
    if (!RELATION_TYPES_V2.has(relationType)) {
      problems.push("relation_type must be broader, related, use or used_for.");
    }
    if (fromKey && toKey && fromKey === toKey) problems.push("a concept cannot relate to itself.");
    if (problems.length) {
      errors.push({ row, code: "invalid_relation", message: problems.join(" ") });
      return;
    }
    prepared.push({ row, fromExternalKey: fromKey, toExternalKey: toKey, relationType });
  });
  return { prepared, errors };
}

async function conceptIdByKey(env: Env, externalKey: string): Promise<number | null> {
  const parts = splitKey(externalKey);
  if (!parts) return null;
  const row = await env.DB.prepare(
    "SELECT concept_id FROM concept_identifiers WHERE scheme = ? AND identifier = ?"
  )
    .bind(parts.scheme, parts.identifier)
    .first<{ concept_id: number }>();
  return row ? row.concept_id : null;
}

async function resolveConceptKeys(env: Env, prepared: PreparedRelation[]): Promise<Map<string, number>> {
  const keys = new Set<string>();
  for (const rel of prepared) {
    keys.add(rel.fromExternalKey);
    keys.add(rel.toExternalKey);
  }
  const map = new Map<string, number>();
  const list = [...keys];
  for (let i = 0; i < list.length; i += LOOKUP_CHUNK) {
    const chunk = list.slice(i, i + LOOKUP_CHUNK);
    const rows = await env.DB.prepare(
      `SELECT scheme, identifier, concept_id FROM concept_identifiers WHERE (scheme, identifier) IN (VALUES ${chunk.map(() => "(?,?)").join(",")})`
    )
      .bind(...chunk.flatMap((key) => {
        const parts = splitKey(key)!;
        return [parts.scheme, parts.identifier];
      }))
      .all<{ scheme: string; identifier: string; concept_id: number }>();
    for (const row of rows.results ?? []) map.set(`${row.scheme}:${row.identifier}`, Number(row.concept_id));
  }
  for (const rel of prepared) {
    for (const key of [rel.fromExternalKey, rel.toExternalKey]) {
      if (!map.has(key)) {
        // Recorded by the caller through the returned error list below.
        void key;
      }
    }
  }
  return map;
}

async function importRelationsPhase(env: Env, payload: { batchId: string; sourceRelease: string | null; checksum: string; items: Record<string, unknown>[] }, dryRun: boolean): Promise<Response> {
  const { batchId, sourceRelease, checksum, items } = payload;
  if (items.length > MAX_RELATIONS) {
    return apiError(400, "too_many_rows", `At most ${MAX_RELATIONS} relations per batch; got ${items.length}.`);
  }

  const { prepared, errors } = validateRelations(items);

  // Resolve every key before writing anything. Unknown keys reject the batch.
  // Keys are resolved in chunked (scheme, identifier) lookups (40 pairs =
  // 80 params, under D1's 100-param cap) instead of one query per key:
  // a 500-row file has up to ~850 distinct keys, and the per-key version
  // exceeded the Worker subrequest limit on the live DB.
  const keyToId = await resolveConceptKeys(env, prepared);
  {
    const seenUnknown = new Set<string>();
    for (const rel of prepared) {
      for (const key of [rel.fromExternalKey, rel.toExternalKey]) {
        if (!keyToId.has(key) && !seenUnknown.has(key)) {
          seenUnknown.add(key);
          errors.push({
            row: rel.row,
            code: "unknown_concept_key",
            message: `concept key ${key} is not imported. Import concepts first.`,
            external_key: key
          });
        }
      }
    }
  }

  const counters = {
    total: items.length,
    valid: prepared.length,
    relations: prepared.length,
    broader: prepared.filter((r) => r.relationType === "broader").length,
    related: prepared.filter((r) => r.relationType === "related").length,
    use: prepared.filter((r) => r.relationType === "use").length,
    used_for: prepared.filter((r) => r.relationType === "used_for").length
  };

  if (errors.length) {
    if (!dryRun) {
      const actorId = await ensureImportAgent(env);
      await writeLedger(env, {
        batchId, phase: "relations", checksum, sourceRelease,
        status: "rejected", counters, errors, actorAgentId: actorId
      });
    }
    if (dryRun) return json({ dryRun: true, phase: "relations", batch_id: batchId, checksum, total: items.length, valid: prepared.length, invalid: errors.length, errors, warnings: [], counters });
    return apiError(400, "batch_rejected", "Batch rejected. Nothing was written.", { batch_id: batchId, errors, warnings: [], counters });
  }

  if (dryRun) {
    return json({
      dryRun: true, phase: "relations", batch_id: batchId, checksum,
      total: items.length, valid: prepared.length, invalid: 0,
      errors: [], warnings: [], counters
    });
  }

  const ledger = await readLedger(env, batchId, "relations", checksum);
  if (ledger.checksumMismatch) {
    return apiError(409, "batch_checksum_mismatch", `batch_id ${batchId} was already used with a different checksum.`, { batch_id: batchId });
  }

  const agentId = await ensureImportAgent(env);
  const statements: D1PreparedStatement[] = [];
  // broader direction is SKOS already: from = narrower child, to = broader
  // parent. related is stored once; both pages read incoming and outgoing.
  // use / used_for are distinct custom types and are never folded to related.
  for (const rel of prepared) {
    statements.push(
      env.DB.prepare(
        `INSERT OR IGNORE INTO relations (from_concept_id, to_concept_id, relation_type, status)
         VALUES (?, ?, ?, 'draft')`
      ).bind(keyToId.get(rel.fromExternalKey), keyToId.get(rel.toExternalKey), rel.relationType)
    );
  }
  if (statements.length) await env.DB.batch(statements);

  const finalCounters = { ...counters, inserted_or_existing: prepared.length };
  await writeLedger(env, {
    batchId, phase: "relations", checksum, sourceRelease,
    status: "completed", counters: finalCounters, errors: null, actorAgentId: agentId
  });

  return json(
    {
      dryRun: false, phase: "relations", batch_id: batchId, checksum,
      total: items.length, imported: prepared.length,
      errors: [], warnings: [], counters: finalCounters,
      items: prepared.map((r) => ({
        row: r.row,
        from_external_key: r.fromExternalKey,
        to_external_key: r.toExternalKey,
        relation_type: r.relationType,
        status: "draft"
      }))
    },
    201
  );
}

// ---------------------------------------------------------------------------
// Status / resume
// ---------------------------------------------------------------------------

export async function importBatchStatus(env: Env, url: URL): Promise<Response> {
  const batchId = (url.searchParams.get("batch_id") ?? "").trim();
  if (!batchId) {
    return apiError(400, "invalid_batch", "batch_id query parameter is required.");
  }
  const rows = await env.DB.prepare(
    "SELECT batch_id, phase, checksum, source_release, status, counters_json, errors_json, created_at, updated_at FROM import_batches WHERE batch_id = ? ORDER BY phase"
  )
    .bind(batchId)
    .first<{ batch_id: string }>();
  void rows;
  const all = await env.DB.prepare(
    "SELECT batch_id, phase, checksum, source_release, status, counters_json, errors_json, created_at, updated_at FROM import_batches WHERE batch_id = ? ORDER BY phase"
  )
    .bind(batchId)
    .all<Record<string, unknown>>();
  if (!all.results.length) {
    return json({ batch_id: batchId, found: false, phases: [] });
  }
  return json({
    batch_id: batchId,
    found: true,
    phases: all.results.map((row) => ({
      phase: row.phase,
      status: row.status,
      checksum: row.checksum,
      source_release: row.source_release,
      counters: safeJson(row.counters_json),
      errors: safeJson(row.errors_json),
      created_at: row.created_at,
      updated_at: row.updated_at
    }))
  });
}

function safeJson(value: unknown): unknown {
  if (typeof value !== "string") return value ?? null;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

// ---------------------------------------------------------------------------
// Entry point (owner check happens in index.ts)
// ---------------------------------------------------------------------------

export async function handleImportV2(request: Request, env: Env, url: URL): Promise<Response> {
  const parts = url.pathname.split("/").filter(Boolean);
  // parts: api admin import v2 <phase>
  const phase = parts[4];

  if (phase === "status") {
    if (request.method !== "GET") return apiError(405, "method_not_allowed", "Use GET.");
    return importBatchStatus(env, url);
  }
  if (phase !== "sources" && phase !== "concepts" && phase !== "relations") {
    return apiError(404, "not_found", "Unknown v2 import phase.");
  }
  if (request.method !== "POST") return apiError(405, "method_not_allowed", "Use POST.");

  const payload = await readBatchPayload(request, phase);
  if ("response" in payload) return payload.response;

  const dryRun = url.searchParams.get("dryRun") === "true";
  if (phase === "sources") return importSourcesPhase(env, payload, dryRun);
  if (phase === "concepts") return importConceptsPhase(env, payload, dryRun);
  return importRelationsPhase(env, payload, dryRun);
}
