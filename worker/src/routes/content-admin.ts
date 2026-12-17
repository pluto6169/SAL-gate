import { rebuildAndStoreSnapshot } from "../lib/snapshot-build";
import { recordRevision } from "../lib/audit";
import { apiError, json, readJson } from "../lib/responses";
import type { Env } from "../types";

const RELATION_STATUSES = new Set([
  "draft",
  "in_review",
  "approved",
  "rejected",
  "archived"
]);
const SOURCE_TYPES = new Set([
  "book",
  "journal_article",
  "report",
  "standard",
  "thesis",
  "website",
  "dataset",
  "other"
]);
const EVIDENCE_TYPES = new Set(["direct_quote", "paraphrase", "data", "figure"]);
const EVIDENCE_ROLES = new Set(["wording_source", "supporting_evidence", "context"]);
const USE_TYPES = new Set([
  "preservation_copy",
  "ocr_text_extraction",
  "display_full_text",
  "display_excerpt",
  "quotation",
  "translation_or_adaptation",
  "indexing_and_search",
  "embeddings",
  "rag_use",
  "redistribution_or_export"
]);
const DECISIONS = new Set(["pending", "allowed", "restricted", "prohibited"]);

function textField(body: Record<string, unknown>, key: string): string | null {
  const value = body[key];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : null;
}

function positiveInt(body: Record<string, unknown>, key: string): number | null {
  const value = body[key];
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) return null;
  return value;
}

function invalid(field: string, message: string): Response {
  return apiError(400, "invalid_field", message, { field });
}

async function agentExists(env: Env, id: number): Promise<boolean> {
  const row = await env.DB.prepare("SELECT id FROM agents WHERE id = ?")
    .bind(id)
    .first<{ id: number }>();
  return Boolean(row);
}

async function conceptByPublicId(env: Env, publicId: string) {
  return env.DB.prepare("SELECT id, public_id FROM concepts WHERE public_id = ?")
    .bind(publicId)
    .first<{ id: number; public_id: string }>();
}

export async function listAdminConcepts(
  env: Env,
  url?: URL
): Promise<Response> {
  // Optional exact lookup (?public_id=SAL-CON-…) so imported drafts stay
  // reachable in the panel after the newest 100 rows (test data included).
  const publicId = (url?.searchParams.get("public_id") ?? "").trim();
  const concepts = await env.DB.prepare(
    `SELECT c.id, c.public_id, c.page_title, c.scope, c.concept_class, c.lifecycle_state,
            c.publication_date, c.version_identifier, c.updated_at,
            m.terminological_status, m.translation_review_status,
            m.classification_review_status, m.source_release,
            m.source_dictionary_version
     FROM concepts c
     LEFT JOIN concept_editorial_metadata m ON m.concept_id = c.id
     WHERE (? = '' OR c.public_id = ?)
     ORDER BY c.id DESC
     LIMIT 100`
  )
    .bind(publicId, publicId)
    .all<{
    id: number;
    public_id: string;
    page_title: string;
    scope: string;
    concept_class: string;
    lifecycle_state: string;
    publication_date: string | null;
    version_identifier: string | null;
    updated_at: string;
    terminological_status: string | null;
    translation_review_status: string | null;
    classification_review_status: string | null;
    source_release: string | null;
    source_dictionary_version: string | null;
  }>();

  const items = [];
  for (const concept of concepts.results) {
    const labels = await env.DB.prepare(
      `SELECT id, lang, label_type, text, status, published_at
       FROM labels WHERE concept_id = ? ORDER BY id`
    )
      .bind(concept.id)
      .all();

    const statements = await env.DB.prepare(
      `SELECT id, lang, statement_type, authorship_type, status, published_at
       FROM statements WHERE concept_id = ? ORDER BY id`
    )
      .bind(concept.id)
      .all();

    const identifiers = await env.DB.prepare(
      `SELECT scheme, identifier, external_key FROM concept_identifiers
       WHERE concept_id = ? ORDER BY id`
    )
      .bind(concept.id)
      .all();

    const statementRows = statements.results as Array<Record<string, unknown>>;
    if (statementRows.length) {
      const evidence = await env.DB.prepare(
        `SELECT ev.statement_id, ev.evidence_type, ev.evidence_role, ev.locator,
                s.public_id AS source_public_id
         FROM statement_evidence ev
         JOIN statements st ON st.id = ev.statement_id
         JOIN sources s ON s.id = ev.source_id
         WHERE st.concept_id = ? ORDER BY ev.id`
      )
        .bind(concept.id)
        .all<{ statement_id: number } & Record<string, unknown>>();
      const byStatement = new Map<number, Array<Record<string, unknown>>>();
      for (const row of evidence.results) {
        const list = byStatement.get(row.statement_id) ?? [];
        list.push(row);
        byStatement.set(row.statement_id, list);
      }
      for (const stmt of statementRows) {
        stmt.evidence = byStatement.get(Number(stmt.id)) ?? [];
      }
    }

    items.push({
      id: concept.id,
      public_id: concept.public_id,
      page_title: concept.page_title,
      scope: concept.scope,
      class: concept.concept_class,
      lifecycle_state: concept.lifecycle_state,
      publication_date: concept.publication_date,
      version_identifier: concept.version_identifier,
      updated_at: concept.updated_at,
      identifiers: identifiers.results,
      editorial: concept.terminological_status
        ? {
            terminological_status: concept.terminological_status,
            translation_review_status: concept.translation_review_status,
            classification_review_status: concept.classification_review_status,
            source_release: concept.source_release,
            source_dictionary_version: concept.source_dictionary_version
          }
        : null,
      labels: labels.results,
      statements: statementRows
    });
  }

  return json({ items });
}

export async function listAdminLicenses(env: Env, url: URL): Promise<Response> {
  const q = (url.searchParams.get("q") ?? "").trim();
  const rows = await env.DB.prepare(
    `SELECT id, code, name, uri, conditions,
            allows_redistribution, allows_commercial_use, allows_derivatives,
            requires_attribution, requires_share_alike
     FROM licenses
     WHERE (? = '' OR code LIKE ? OR name LIKE ?)
     ORDER BY code
     LIMIT 50`
  )
    .bind(q, `%${q}%`, `%${q}%`)
    .all();

  return json({ items: rows.results });
}

export async function createLicense(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  if (!body.ok) return body.response;

  const code = textField(body.value, "code");
  const name = textField(body.value, "name");
  const uri = textField(body.value, "uri");
  const conditions = textField(body.value, "conditions");

  if (!code || !/^[A-Za-z0-9][A-Za-z0-9.\- ]*$/.test(code) || code.length > 60) {
    return invalid("code", "code is required and must use letters, digits, dot or hyphen.");
  }
  if (!name || name.length > 200) {
    return invalid("name", "name is required and must be at most 200 characters.");
  }

  const flag = (key: string, fallback: number) => {
    const value = body.value[key];
    return value === undefined ? fallback : value === true || value === 1 ? 1 : 0;
  };

  const result = await env.DB.prepare(
    `INSERT INTO licenses (code, name, uri, conditions, allows_redistribution,
                           allows_commercial_use, allows_derivatives,
                           requires_attribution, requires_share_alike)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      code,
      name,
      uri,
      conditions,
      flag("allows_redistribution", 0),
      flag("allows_commercial_use", 0),
      flag("allows_derivatives", 0),
      flag("requires_attribution", 1),
      flag("requires_share_alike", 0)
    )
    .run();

  const id = Number(result.meta.last_row_id);
  await recordRevision(env, {
    entityType: "license",
    entityId: id,
    summary: "license created",
    after: { code, name }
  });

  return json({ id, code, name }, 201);
}

export async function listAdminSources(env: Env): Promise<Response> {
  const rows = await env.DB.prepare(
    `SELECT s.id, s.public_id, s.title, s.year, s.source_type,
            l.code AS license, a.display_name AS author
     FROM sources s
     LEFT JOIN licenses l ON l.id = s.license_id
     LEFT JOIN agents a ON a.id = s.author_agent_id
     ORDER BY s.id DESC
     LIMIT 50`
  ).all();

  return json({ items: rows.results });
}

export async function createSource(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  if (!body.ok) return body.response;

  const title = textField(body.value, "title");
  const sourceType = textField(body.value, "source_type") ?? "book";
  const year = positiveInt(body.value, "year");
  const identifier = textField(body.value, "identifier");
  const url = textField(body.value, "url");
  const accessNote = textField(body.value, "access_note");
  const authorId = positiveInt(body.value, "author_agent_id");
  const publisherId = positiveInt(body.value, "publisher_agent_id");
  const licenseId = positiveInt(body.value, "license_id");

  if (!title || title.length > 400) {
    return invalid("title", "title is required and must be at most 400 characters.");
  }
  if (!SOURCE_TYPES.has(sourceType)) {
    return invalid(
      "source_type",
      "source_type must be book, journal_article, report, standard, thesis, website, dataset or other."
    );
  }
  if (year !== null && (year < 1400 || year > 2200)) {
    return invalid("year", "year must be between 1400 and 2200.");
  }
  if (authorId !== null && !(await agentExists(env, authorId))) {
    return invalid("author_agent_id", "author_agent_id must be an existing agent.");
  }
  if (publisherId !== null && !(await agentExists(env, publisherId))) {
    return invalid("publisher_agent_id", "publisher_agent_id must be an existing agent.");
  }

  const last = await env.DB.prepare(
    "SELECT COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) AS n FROM sources"
  ).first<{ n: number }>();
  const next = Number(last?.n ?? 0) + 1;
  if (next > 999999) return apiError(409, "id_space_exhausted", "Source id space is full.");
  const publicId = `SAL-SRC-${String(next).padStart(6, "0")}`;

  const result = await env.DB.prepare(
    `INSERT INTO sources (public_id, title, author_agent_id, publisher_agent_id,
                          year, source_type, license_id, identifier, url, access_note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      publicId,
      title,
      authorId,
      publisherId,
      year,
      sourceType,
      licenseId,
      identifier,
      url,
      accessNote
    )
    .run();

  const id = Number(result.meta.last_row_id);
  await recordRevision(env, {
    entityType: "source",
    entityId: id,
    summary: "source created",
    after: { public_id: publicId, title, source_type: sourceType, year }
  });

  await rebuildAndStoreSnapshot(env); // keep the public KV snapshot in step with D1

  return json(
    {
      id,
      public_id: publicId,
      title,
      year,
      source_type: sourceType,
      author_agent_id: authorId,
      license_id: licenseId
    },
    201
  );
}

export async function linkEvidence(
  request: Request,
  env: Env,
  statementId: number
): Promise<Response> {
  const statement = await env.DB.prepare(
    "SELECT id, concept_id FROM statements WHERE id = ?"
  )
    .bind(statementId)
    .first<{ id: number; concept_id: number }>();
  if (!statement) return apiError(404, "statement_not_found", "No statement has this id.");

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const sourceId = positiveInt(body.value, "source_id");
  const evidenceType = textField(body.value, "evidence_type") ?? "paraphrase";
  const evidenceRole = textField(body.value, "evidence_role") ?? "supporting_evidence";
  const locator = textField(body.value, "locator") ?? "";
  const quotedText = textField(body.value, "quoted_text");
  const note = textField(body.value, "note");

  if (!sourceId) return invalid("source_id", "source_id is required.");
  const source = await env.DB.prepare("SELECT id FROM sources WHERE id = ?")
    .bind(sourceId)
    .first<{ id: number }>();
  if (!source) return invalid("source_id", "source_id must be an existing source.");

  if (!EVIDENCE_TYPES.has(evidenceType)) {
    return invalid(
      "evidence_type",
      "evidence_type must be direct_quote, paraphrase, data or figure."
    );
  }
  if (!EVIDENCE_ROLES.has(evidenceRole)) {
    return invalid(
      "evidence_role",
      "evidence_role must be wording_source, supporting_evidence or context."
    );
  }
  if (locator.length > 200) {
    return invalid("locator", "locator must be at most 200 characters.");
  }

  const result = await env.DB.prepare(
    `INSERT INTO statement_evidence (statement_id, source_id, evidence_type,
                                     evidence_role, locator, quoted_text, note)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(statementId, sourceId, evidenceType, evidenceRole, locator, quotedText, note)
    .run();

  const id = Number(result.meta.last_row_id);
  await recordRevision(env, {
    entityType: "statement",
    entityId: statementId,
    summary: "source linked as evidence",
    after: { evidence_id: id, source_id: sourceId, locator }
  });

  await rebuildAndStoreSnapshot(env); // keep the public KV snapshot in step with D1

  return json(
    { id, statement_id: statementId, source_id: sourceId, evidence_type: evidenceType, evidence_role: evidenceRole, locator },
    201
  );
}

export async function upsertRights(
  request: Request,
  env: Env,
  sourceId: number
): Promise<Response> {
  const source = await env.DB.prepare("SELECT id FROM sources WHERE id = ?")
    .bind(sourceId)
    .first<{ id: number }>();
  if (!source) return apiError(404, "source_not_found", "No source has this id.");

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const useType = textField(body.value, "use_type");
  const decision = textField(body.value, "decision") ?? "pending";
  const rationale = textField(body.value, "rationale");
  const reviewerAgentId = positiveInt(body.value, "reviewer_agent_id");

  if (!useType || !USE_TYPES.has(useType)) {
    return invalid("use_type", "use_type is not an approved use type.");
  }
  if (!DECISIONS.has(decision)) {
    return invalid("decision", "decision must be pending, allowed, restricted or prohibited.");
  }
  if (reviewerAgentId !== null && !(await agentExists(env, reviewerAgentId))) {
    return invalid("reviewer_agent_id", "reviewer_agent_id must be an existing agent.");
  }

  const now = new Date().toISOString();
  const reviewedAt = decision === "pending" ? null : now;

  const existing = await env.DB.prepare(
    "SELECT id, decision FROM rights_assessments WHERE source_id = ? AND use_type = ?"
  )
    .bind(sourceId, useType)
    .first<{ id: number; decision: string }>();

  let id: number;
  if (existing) {
    id = existing.id;
    await env.DB.prepare(
      `UPDATE rights_assessments
       SET decision = ?, rationale = ?, reviewer_agent_id = ?, reviewed_at = ?
       WHERE id = ?`
    )
      .bind(decision, rationale, reviewerAgentId, reviewedAt, id)
      .run();
  } else {
    const result = await env.DB.prepare(
      `INSERT INTO rights_assessments (source_id, use_type, decision, rationale,
                                       reviewer_agent_id, reviewed_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
      .bind(sourceId, useType, decision, rationale, reviewerAgentId, reviewedAt)
      .run();
    id = Number(result.meta.last_row_id);
  }

  await recordRevision(env, {
    entityType: "source",
    entityId: sourceId,
    actorAgentId: reviewerAgentId,
    summary: "rights assessment recorded",
    before: existing ? { decision: existing.decision } : undefined,
    after: { use_type: useType, decision }
  });

  return json({ id, source_id: sourceId, use_type: useType, decision }, existing ? 200 : 201);
}

export async function listRelations(env: Env): Promise<Response> {
  const rows = await env.DB.prepare(
    `SELECT r.id, r.relation_type, r.status,
            source.public_id AS from_public_id, source.page_title AS from_title,
            target.public_id AS to_public_id, target.page_title AS to_title
     FROM relations r
     JOIN concepts source ON source.id = r.from_concept_id
     JOIN concepts target ON target.id = r.to_concept_id
     ORDER BY r.id DESC
     LIMIT 1000`
  ).all();

  return json({ items: rows.results });
}

export async function listRelationTypes(env: Env): Promise<Response> {
  const rows = await env.DB.prepare(
    "SELECT code, label, vocabulary, color FROM relation_types WHERE is_active = 1 ORDER BY vocabulary, label"
  ).all();
  return json({ items: rows.results });
}

const BASE_RELATION_TYPES = new Set([
  "broader",
  "narrower",
  "related",
  "exact_match",
  "close_match",
  "part_of",
  "used_in",
  "supports",
  "precedes",
  "translation_of"
]);

export async function updateRelationType(
  request: Request,
  env: Env,
  code: string
): Promise<Response> {
  const type = await env.DB.prepare(
    "SELECT code, label, vocabulary, color FROM relation_types WHERE code = ? AND is_active = 1"
  )
    .bind(code)
    .first<{ code: string; label: string; vocabulary: string; color: string | null }>();

  if (!type) return apiError(404, "relation_type_not_found", "لا يوجد نوع علاقة بهذا الكود.");
  if (BASE_RELATION_TYPES.has(type.code)) {
    return apiError(
      400,
      "base_type_color_fixed",
      "الأنواع الأساسية ألوانها ثابتة في tokens.css ولا تُعدّل من اللوحة."
    );
  }

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const raw = body.value.color;
  if (raw !== null && typeof raw !== "string") {
    return invalid("color", "يجب أن تكون قيمة color بصيغة hex مثل #5b8def أو null.");
  }
  const color = typeof raw === "string" && raw.trim() ? raw.trim() : null;
  if (color && !/^#[0-9a-fA-F]{6}$/.test(color)) {
    return invalid("color", "يجب أن تكون قيمة color بصيغة hex من ست خانات مثل #5b8def.");
  }

  await env.DB.prepare("UPDATE relation_types SET color = ? WHERE code = ?")
    .bind(color, type.code)
    .run();

  await recordRevision(env, {
    entityType: "relation_type",
    entityId: 0,
    summary: "relation type colour updated",
    before: { code: type.code, color: type.color },
    after: { code: type.code, color }
  });

  await rebuildAndStoreSnapshot(env); // keep the public KV snapshot in step with D1

  return json({ code: type.code, label: type.label, color });
}

export async function createRelation(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  if (!body.ok) return body.response;

  const fromPublicId = textField(body.value, "from_public_id");
  const toPublicId = textField(body.value, "to_public_id");
  const relationType = textField(body.value, "relation_type");
  const customLabel = textField(body.value, "relation_label");
  const status = textField(body.value, "status") ?? "draft";

  if (!fromPublicId || !toPublicId) {
    return invalid("from_public_id", "from_public_id and to_public_id are required.");
  }
  if (fromPublicId === toPublicId) {
    return invalid("to_public_id", "A concept cannot relate to itself.");
  }
  if (!relationType || !/^[a-z][a-z0-9_]{1,40}$/.test(relationType)) {
    return invalid(
      "relation_type",
      "relation_type must use lowercase letters, digits and underscores."
    );
  }
  if (!RELATION_STATUSES.has(status)) {
    return invalid("status", "status is not a valid relation status.");
  }

  const from = await conceptByPublicId(env, fromPublicId);
  const to = await conceptByPublicId(env, toPublicId);
  if (!from) return apiError(404, "concept_not_found", "No concept has the from public id.");
  if (!to) return apiError(404, "concept_not_found", "No concept has the to public id.");

  const type = await env.DB.prepare(
    "SELECT code, label FROM relation_types WHERE code = ?"
  )
    .bind(relationType)
    .first<{ code: string; label: string }>();

  if (!type) {
    if (!customLabel) {
      return invalid(
        "relation_label",
        "A new relation type needs relation_label, for example: يعتمد على."
      );
    }
    const rawColor = textField(body.value, "relation_color");
    if (rawColor && !/^#[0-9a-fA-F]{6}$/.test(rawColor)) {
      return invalid("relation_color", "يجب أن تكون قيمة relation_color بصيغة hex من ست خانات.");
    }
    await env.DB.prepare(
      "INSERT INTO relation_types (code, label, vocabulary, color) VALUES (?, ?, 'custom', ?)"
    )
      .bind(relationType, customLabel, rawColor)
      .run();
  }

  const result = await env.DB.prepare(
    `INSERT INTO relations (from_concept_id, to_concept_id, relation_type, status)
     VALUES (?, ?, ?, ?)`
  )
    .bind(from.id, to.id, relationType, status)
    .run();

  const id = Number(result.meta.last_row_id);
  await recordRevision(env, {
    entityType: "relation",
    entityId: id,
    summary: "relation created",
    after: { from: fromPublicId, to: toPublicId, relation_type: relationType, status }
  });

  await rebuildAndStoreSnapshot(env); // keep the public KV snapshot in step with D1

  return json(
    { id, from_public_id: fromPublicId, to_public_id: toPublicId, relation_type: relationType, status },
    201
  );
}

export async function updateRelation(
  request: Request,
  env: Env,
  id: number
): Promise<Response> {
  const relation = await env.DB.prepare(
    "SELECT id, relation_type, status FROM relations WHERE id = ?"
  )
    .bind(id)
    .first<{ id: number; relation_type: string; status: string }>();
  if (!relation) return apiError(404, "relation_not_found", "No relation has this id.");

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const relationType = textField(body.value, "relation_type") ?? relation.relation_type;
  const status = textField(body.value, "status") ?? relation.status;
  const customLabel = textField(body.value, "relation_label");

  if (!RELATION_STATUSES.has(status)) {
    return invalid("status", "status is not a valid relation status.");
  }

  const type = await env.DB.prepare(
    "SELECT code FROM relation_types WHERE code = ?"
  )
    .bind(relationType)
    .first<{ code: string }>();

  if (!type) {
    if (!customLabel) {
      return invalid("relation_label", "A new relation type needs relation_label.");
    }
    const rawColor = textField(body.value, "relation_color");
    if (rawColor && !/^#[0-9a-fA-F]{6}$/.test(rawColor)) {
      return invalid("relation_color", "يجب أن تكون قيمة relation_color بصيغة hex من ست خانات.");
    }
    await env.DB.prepare(
      "INSERT INTO relation_types (code, label, vocabulary, color) VALUES (?, ?, 'custom', ?)"
    )
      .bind(relationType, customLabel, rawColor)
      .run();
  }

  await env.DB.prepare(
    "UPDATE relations SET relation_type = ?, status = ?, updated_at = ? WHERE id = ?"
  )
    .bind(relationType, status, new Date().toISOString(), id)
    .run();

  await recordRevision(env, {
    entityType: "relation",
    entityId: id,
    summary: "relation updated",
    before: { relation_type: relation.relation_type, status: relation.status },
    after: { relation_type: relationType, status }
  });

  await rebuildAndStoreSnapshot(env); // keep the public KV snapshot in step with D1

  return json({ id, relation_type: relationType, status });
}

export async function archiveRelation(env: Env, id: number): Promise<Response> {
  const relation = await env.DB.prepare(
    "SELECT id, status FROM relations WHERE id = ?"
  )
    .bind(id)
    .first<{ id: number; status: string }>();
  if (!relation) return apiError(404, "relation_not_found", "No relation has this id.");
  if (relation.status === "archived") {
    return json({ id, status: "archived" });
  }

  await env.DB.prepare(
    "UPDATE relations SET status = 'archived', updated_at = ? WHERE id = ?"
  )
    .bind(new Date().toISOString(), id)
    .run();

  await recordRevision(env, {
    entityType: "relation",
    entityId: id,
    summary: "relation archived (soft delete)",
    before: { status: relation.status },
    after: { status: "archived" }
  });

  await rebuildAndStoreSnapshot(env); // keep the public KV snapshot in step with D1

  return json({ id, status: "archived" });
}
