import { recordRevision, recordReviewEvent, type EntityType } from "../lib/audit";
import {
  archiveRelation,
  createLicense,
  createRelation,
  createSource,
  linkEvidence,
  listAdminConcepts,
  listAdminLicenses,
  listAdminSources,
  listRelationTypes,
  listRelations,
  updateRelation,
  updateRelationType,
  upsertRights
} from "./content-admin";
import { exportData, importConcepts } from "./import-export";
import {
  adminCreateNode,
  adminCreateScheme,
  adminDeleteNode,
  adminListSchemes,
  adminPlaceConcept,
  adminUpdateNode
} from "./schemes";
import { normalizeArabic } from "../lib/arabic";
import { rebuildAndStoreSnapshot } from "../lib/snapshot-build";
import { apiError, json, readJson } from "../lib/responses";
import type { Env } from "../types";

const LANGS = new Set(["ar", "en", "fr"]);
const CLASSES = new Set(["field", "process", "tool", "data", "principle"]);
const AGREEMENT_TYPES = new Set(["person", "organization"]);
const AUTHORSHIP_TYPES = new Set([
  "original",
  "quoted",
  "adapted",
  "synthesized",
  "translation",
  "ai_draft"
]);
const STATEMENT_TYPES = new Set([
  "definition",
  "scope_note",
  "usage_note",
  "editorial_note",
  "example"
]);
const LABEL_TYPES = new Set([
  "preferred",
  "alternative",
  "abbreviation",
  "variant",
  "deprecated",
  "hidden"
]);

const MAX_PAGE_TITLE = 300;
const MAX_TEXT = 5000;
const MAX_TAG = 80;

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

async function agentExists(env: Env, agentId: number): Promise<boolean> {
  const row = await env.DB.prepare("SELECT id FROM agents WHERE id = ?")
    .bind(agentId)
    .first<{ id: number }>();
  return Boolean(row);
}

async function conceptExists(env: Env, conceptId: number): Promise<boolean> {
  const row = await env.DB.prepare("SELECT id FROM concepts WHERE id = ?")
    .bind(conceptId)
    .first<{ id: number }>();
  return Boolean(row);
}

async function createAgent(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  if (!body.ok) return body.response;

  const displayName = textField(body.value, "display_name");
  const agentType = textField(body.value, "agent_type");

  if (!displayName || displayName.length > 200) {
    return invalid("display_name", "display_name is required and must be at most 200 characters.");
  }
  if (!agentType || !AGREEMENT_TYPES.has(agentType)) {
    return invalid("agent_type", "agent_type must be person or organization.");
  }

  // Compute the next id inside the INSERT so two requests cannot take the same one.
  const result = await env.DB.prepare(
    `INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
     SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
            ?, ?, ?
     FROM agents`
  )
    .bind(agentType, displayName, normalizeArabic(displayName))
    .run();

  const id = Number(result.meta.last_row_id);
  const inserted = await env.DB.prepare("SELECT public_id FROM agents WHERE id = ?")
    .bind(id)
    .first<{ public_id: string }>();
  const publicId = inserted?.public_id ?? "";
  await recordRevision(env, {
    entityType: "agent",
    entityId: id,
    summary: "agent created",
    after: { public_id: publicId, display_name: displayName, agent_type: agentType }
  });

  return json(
    { id, public_id: publicId, agent_type: agentType, display_name: displayName },
    201
  );
}

async function createConcept(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  if (!body.ok) return body.response;

  const slug = textField(body.value, "canonical_slug");
  const pageTitle = textField(body.value, "page_title");
  const scope = textField(body.value, "scope") ?? "general";
  const conceptClass = textField(body.value, "concept_class");

  if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return invalid(
      "canonical_slug",
      "canonical_slug is required and must use lowercase letters, digits and single hyphens."
    );
  }
  if (!pageTitle || pageTitle.length > MAX_PAGE_TITLE) {
    return invalid("page_title", "page_title is required and must be at most 300 characters.");
  }
  if (scope.length > 100) {
    return invalid("scope", "scope must be at most 100 characters.");
  }
  if (!conceptClass || !CLASSES.has(conceptClass)) {
    return invalid(
      "concept_class",
      "concept_class must be field, process, tool, data or principle."
    );
  }

  const result = await env.DB.prepare(
    `INSERT INTO concepts (public_id, canonical_slug, canonical_url, page_title,
                           scope, concept_class, lifecycle_state)
     SELECT pid, ?, '/c/' || pid, ?, ?, ?, 'draft'
     FROM (SELECT 'SAL-CON-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1) AS pid
           FROM concepts)`
  )
    .bind(slug, pageTitle, scope, conceptClass)
    .run();

  const id = Number(result.meta.last_row_id);
  const inserted = await env.DB.prepare("SELECT public_id FROM concepts WHERE id = ?")
    .bind(id)
    .first<{ public_id: string }>();
  const publicId = inserted?.public_id ?? "";
  const canonicalUrl = `/c/${publicId}`;
  await recordRevision(env, {
    entityType: "concept",
    entityId: id,
    summary: "concept created",
    after: {
      public_id: publicId,
      canonical_slug: slug,
      canonical_url: canonicalUrl,
      page_title: pageTitle,
      scope,
      concept_class: conceptClass,
      lifecycle_state: "draft"
    }
  });

  return json(
    {
      id,
      public_id: publicId,
      canonical_slug: slug,
      canonical_url: canonicalUrl,
      page_title: pageTitle,
      scope,
      class: conceptClass,
      lifecycle_state: "draft"
    },
    201
  );
}

async function createLabel(
  request: Request,
  env: Env,
  conceptId: number
): Promise<Response> {
  if (!(await conceptExists(env, conceptId))) {
    return apiError(404, "concept_not_found", "No concept has this id.");
  }

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const lang = textField(body.value, "lang");
  const labelType = textField(body.value, "label_type");
  const labelText = textField(body.value, "text");

  if (!lang || !LANGS.has(lang)) return invalid("lang", "lang must be ar, en or fr.");
  if (!labelType || !LABEL_TYPES.has(labelType)) {
    return invalid(
      "label_type",
      "label_type must be preferred, alternative, abbreviation, variant, deprecated or hidden."
    );
  }
  if (!labelText || labelText.length > MAX_TEXT) {
    return invalid("text", "text is required and must be at most 5000 characters.");
  }

  const result = await env.DB.prepare(
    `INSERT INTO labels (concept_id, lang, label_type, text, text_normalized, status)
     VALUES (?, ?, ?, ?, ?, 'pending')`
  )
    .bind(conceptId, lang, labelType, labelText, normalizeArabic(labelText))
    .run();

  const id = Number(result.meta.last_row_id);
  await recordRevision(env, {
    entityType: "label",
    entityId: id,
    summary: "label created",
    after: { concept_id: conceptId, lang, label_type: labelType, text: labelText }
  });

  return json(
    { id, concept_id: conceptId, lang, label_type: labelType, text: labelText, status: "pending" },
    201
  );
}

async function createStatement(
  request: Request,
  env: Env,
  conceptId: number
): Promise<Response> {
  if (!(await conceptExists(env, conceptId))) {
    return apiError(404, "concept_not_found", "No concept has this id.");
  }

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const lang = textField(body.value, "lang");
  const statementType = textField(body.value, "statement_type");
  const authorshipType = textField(body.value, "authorship_type");
  const statementText = textField(body.value, "text");
  const sourceLang = textField(body.value, "source_lang");
  const responsibleAgentId = positiveInt(body.value, "responsible_agent_id");

  if (!lang || !LANGS.has(lang)) return invalid("lang", "lang must be ar, en or fr.");
  if (!statementType || !STATEMENT_TYPES.has(statementType)) {
    return invalid(
      "statement_type",
      "statement_type must be definition, scope_note, usage_note, editorial_note or example."
    );
  }
  if (!authorshipType || !AUTHORSHIP_TYPES.has(authorshipType)) {
    return invalid(
      "authorship_type",
      "authorship_type must be original, quoted, adapted, synthesized, translation or ai_draft."
    );
  }
  if (!statementText || statementText.length > MAX_TEXT) {
    return invalid("text", "text is required and must be at most 5000 characters.");
  }
  if (!responsibleAgentId || !(await agentExists(env, responsibleAgentId))) {
    return invalid("responsible_agent_id", "responsible_agent_id must be an existing agent.");
  }
  if (authorshipType === "translation" && (!sourceLang || !LANGS.has(sourceLang))) {
    return invalid("source_lang", "A translation needs source_lang ar, en or fr.");
  }

  const result = await env.DB.prepare(
    `INSERT INTO statements (concept_id, lang, source_lang, statement_type,
                             authorship_type, text, text_normalized,
                             responsible_agent_id, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft')`
  )
    .bind(
      conceptId,
      lang,
      sourceLang,
      statementType,
      authorshipType,
      statementText,
      normalizeArabic(statementText),
      responsibleAgentId
    )
    .run();

  const id = Number(result.meta.last_row_id);
  await recordRevision(env, {
    entityType: "statement",
    entityId: id,
    summary: "statement created",
    actorAgentId: responsibleAgentId,
    after: {
      concept_id: conceptId,
      lang,
      statement_type: statementType,
      authorship_type: authorshipType,
      text: statementText
    }
  });

  return json(
    {
      id,
      concept_id: conceptId,
      lang,
      statement_type: statementType,
      authorship_type: authorshipType,
      text: statementText,
      status: "draft"
    },
    201
  );
}

async function createTag(
  request: Request,
  env: Env,
  conceptId: number
): Promise<Response> {
  if (!(await conceptExists(env, conceptId))) {
    return apiError(404, "concept_not_found", "No concept has this id.");
  }

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const lang = textField(body.value, "lang");
  const tagText = textField(body.value, "text");
  if (!lang || !LANGS.has(lang)) return invalid("lang", "lang must be ar, en or fr.");
  if (!tagText || tagText.length > MAX_TAG) {
    return invalid("text", "text is required and must be at most 80 characters.");
  }

  const normalized = normalizeArabic(tagText);
  const existing = await env.DB.prepare(
    "SELECT id, status, reuse_count FROM tags WHERE lang = ? AND text_normalized = ?"
  )
    .bind(lang, normalized)
    .first<{ id: number; status: string; reuse_count: number }>();

  let tagId: number;
  let status: string;

  if (existing) {
    tagId = existing.id;
    status = existing.status;
    await env.DB.prepare(
      "UPDATE tags SET reuse_count = reuse_count + 1, updated_at = ? WHERE id = ?"
    )
      .bind(new Date().toISOString(), tagId)
      .run();
  } else {
    const result = await env.DB.prepare(
      `INSERT INTO tags (lang, text, text_normalized, status, reuse_count)
       VALUES (?, ?, ?, 'pending', 1)`
    )
      .bind(lang, tagText, normalized)
      .run();
    tagId = Number(result.meta.last_row_id);
    status = "pending";

    await recordRevision(env, {
      entityType: "tag",
      entityId: tagId,
      summary: "tag created",
      after: { lang, text: tagText, status: "pending" }
    });
  }

  await env.DB.prepare(
    "INSERT OR IGNORE INTO concept_tags (concept_id, tag_id) VALUES (?, ?)"
  )
    .bind(conceptId, tagId)
    .run();

  await recordRevision(env, {
    entityType: "concept",
    entityId: conceptId,
    summary: "tag linked to concept",
    after: { tag_id: tagId }
  });

  return json(
    { tag_id: tagId, concept_id: conceptId, lang, text: tagText, status },
    201
  );
}

type ReviewTable = "labels" | "statements";

async function submitEntity(env: Env, table: ReviewTable, id: number): Promise<Response> {
  const entityType: EntityType = table === "labels" ? "label" : "statement";
  const row = await env.DB.prepare(`SELECT id, status FROM ${table} WHERE id = ?`)
    .bind(id)
    .first<{ id: number; status: string }>();

  if (!row) return apiError(404, "entity_not_found", "No record has this id.");
  if (!["pending", "draft", "rejected"].includes(row.status)) {
    return apiError(409, "invalid_transition", `Cannot submit a record with status ${row.status}.`);
  }

  const now = new Date().toISOString();
  await env.DB.prepare(
    `UPDATE ${table} SET status = 'in_review', submitted_at = ?, updated_at = ? WHERE id = ?`
  )
    .bind(now, now, id)
    .run();

  await recordRevision(env, {
    entityType,
    entityId: id,
    summary: "submitted for review",
    before: { status: row.status },
    after: { status: "in_review", submitted_at: now }
  });

  return json({ id, status: "in_review", submitted_at: now });
}

async function approveEntity(
  request: Request,
  env: Env,
  table: ReviewTable,
  id: number
): Promise<Response> {
  const entityType: EntityType = table === "labels" ? "label" : "statement";
  const body = await readJson(request);
  if (!body.ok) return body.response;

  const reviewerAgentId = positiveInt(body.value, "reviewer_agent_id");
  if (!reviewerAgentId || !(await agentExists(env, reviewerAgentId))) {
    return invalid("reviewer_agent_id", "reviewer_agent_id must be an existing agent.");
  }

  const row = await env.DB.prepare(`SELECT id, status FROM ${table} WHERE id = ?`)
    .bind(id)
    .first<{ id: number; status: string }>();

  if (!row) return apiError(404, "entity_not_found", "No record has this id.");
  if (row.status !== "in_review") {
    return apiError(409, "invalid_transition", `Cannot approve a record with status ${row.status}.`);
  }

  const now = new Date().toISOString();
  await env.DB.prepare(
    `UPDATE ${table}
     SET status = 'approved', reviewed_by_agent_id = ?, reviewed_at = ?, updated_at = ?
     WHERE id = ?`
  )
    .bind(reviewerAgentId, now, now, id)
    .run();

  await recordReviewEvent(env, {
    entityType,
    entityId: id,
    reviewerAgentId,
    eventType: "approved"
  });

  await recordRevision(env, {
    entityType,
    entityId: id,
    actorAgentId: reviewerAgentId,
    summary: "approved for publication",
    before: { status: row.status },
    after: { status: "approved", reviewed_by_agent_id: reviewerAgentId, reviewed_at: now }
  });

  return json({ id, status: "approved", reviewed_by_agent_id: reviewerAgentId, reviewed_at: now });
}

async function publishEntity(
  env: Env,
  table: ReviewTable,
  id: number
): Promise<Response> {
  const entityType: EntityType = table === "labels" ? "label" : "statement";
  const row = await env.DB.prepare(
    `SELECT id, status, published_at${table === "statements" ? ", authorship_type" : ""}
     FROM ${table} WHERE id = ?`
  )
    .bind(id)
    .first<{ id: number; status: string; published_at: string | null; authorship_type?: string }>();

  if (!row) return apiError(404, "entity_not_found", "No record has this id.");
  if (row.status !== "approved") {
    return apiError(409, "not_approved", "Only an approved record can be published.");
  }
  if (table === "statements" && row.authorship_type === "ai_draft") {
    const reviewer = await env.DB.prepare(
      "SELECT reviewed_by_agent_id, reviewed_at FROM statements WHERE id = ?"
    ).bind(id).first<{ reviewed_by_agent_id: number | null; reviewed_at: string | null }>();
    if (!reviewer?.reviewed_by_agent_id || !reviewer.reviewed_at) {
      return apiError(
        409,
        "ai_draft_not_publishable",
        "An ai_draft statement publishes only with a recorded reviewer (migration 0010)."
      );
    }
  }
  if (row.published_at) {
    return apiError(409, "already_published", "This record is already published.");
  }

  const now = new Date().toISOString();
  await env.DB.prepare(`UPDATE ${table} SET published_at = ?, updated_at = ? WHERE id = ?`)
    .bind(now, now, id)
    .run();

  await recordRevision(env, {
    entityType,
    entityId: id,
    summary: "published",
    before: { published_at: null },
    after: { published_at: now }
  });

  // Publishing a label/statement changes catalogue copy: keep the public
  // KV snapshot in step so reads via /api/concepts don't stay stale until
  // the concept itself is (re)published (same reason as publishConcept).
  await rebuildAndStoreSnapshot(env);

  return json({ id, status: "approved", published_at: now });
}

async function publishConcept(env: Env, conceptId: number): Promise<Response> {
  const concept = await env.DB.prepare(
    "SELECT id, public_id, lifecycle_state, publication_date FROM concepts WHERE id = ?"
  )
    .bind(conceptId)
    .first<{ id: number; public_id: string; lifecycle_state: string; publication_date: string | null }>();

  if (!concept) return apiError(404, "concept_not_found", "No concept has this id.");
  if (concept.lifecycle_state === "published") {
    return apiError(409, "already_published", "This concept is already published.");
  }

  const count = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM labels
     WHERE concept_id = ? AND status = 'approved' AND published_at IS NOT NULL`
  )
    .bind(conceptId)
    .first<{ n: number }>();

  if (!count || Number(count.n) === 0) {
    return apiError(
      409,
      "no_published_labels",
      "A concept needs at least one approved, published label before publication."
    );
  }

  const now = new Date().toISOString();
  await env.DB.prepare(
    `UPDATE concepts
     SET lifecycle_state = 'published',
         publication_date = COALESCE(publication_date, ?),
         version_identifier = COALESCE(version_identifier, '1'),
         updated_at = ?
     WHERE id = ?`
  )
    .bind(now, now, conceptId)
    .run();

  await recordRevision(env, {
    entityType: "concept",
    entityId: conceptId,
    summary: "concept published",
    before: { lifecycle_state: concept.lifecycle_state },
    after: { lifecycle_state: "published", publication_date: now, version_identifier: "1" }
  });

  await rebuildAndStoreSnapshot(env); // keep the public KV snapshot in step with D1

  return json({
    id: conceptId,
    public_id: concept.public_id,
    lifecycle_state: "published",
    publication_date: now,
    version_identifier: "1"
  });
}

interface PendingTagRow {
  id: number;
  lang: string;
  text: string;
  text_normalized: string;
  status: string;
  reuse_count: number;
  concept_public_id: string | null;
  concept_title: string | null;
}

async function listPendingTags(env: Env): Promise<Response> {
  const rows = await env.DB.prepare(
    `SELECT t.id, t.lang, t.text, t.text_normalized, t.status, t.reuse_count,
            c.public_id AS concept_public_id, c.page_title AS concept_title
     FROM tags t
     LEFT JOIN concept_tags ct ON ct.tag_id = t.id
     LEFT JOIN concepts c ON c.id = ct.concept_id
     WHERE t.status = 'pending'
     ORDER BY t.id`
  ).all<PendingTagRow>();
  const byId = new Map<number, PendingTagRow & { concepts: Array<{ public_id: string; page_title: string }> }>();
  for (const row of rows.results) {
    let entry = byId.get(row.id);
    if (!entry) {
      entry = { ...row, concepts: [] };
      byId.set(row.id, entry);
    }
    if (row.concept_public_id) {
      entry.concepts.push({ public_id: row.concept_public_id, page_title: row.concept_title ?? row.concept_public_id });
    }
  }
  const items = [...byId.values()].map(({ concept_public_id, concept_title, ...rest }) => rest);
  return json({ items });
}

async function rejectTag(request: Request, env: Env, tagId: number): Promise<Response> {
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const reviewerAgentId = positiveInt(body.value, "reviewer_agent_id");
  if (!reviewerAgentId || !(await agentExists(env, reviewerAgentId))) {
    return invalid("reviewer_agent_id", "reviewer_agent_id must be an existing agent.");
  }
  const tag = await env.DB.prepare("SELECT id, status FROM tags WHERE id = ?")
    .bind(tagId)
    .first<{ id: number; status: string }>();
  if (!tag) return apiError(404, "tag_not_found", "No tag has this id.");
  if (tag.status === "rejected") {
    return json({ id: tagId, status: "rejected", reviewer_agent_id: reviewerAgentId });
  }
  if (tag.status !== "pending") {
    return apiError(409, "invalid_transition", `Cannot reject a tag with status ${tag.status}.`);
  }
  const now = new Date().toISOString();
  await env.DB.prepare(
    `UPDATE tags SET status = 'rejected', reviewed_by_agent_id = ?, reviewed_at = ?, updated_at = ? WHERE id = ?`
  ).bind(reviewerAgentId, now, now, tagId).run();
  await recordReviewEvent(env, {
    entityType: "tag",
    entityId: tagId,
    reviewerAgentId,
    eventType: "rejected"
  });
  await recordRevision(env, {
    entityType: "tag",
    entityId: tagId,
    actorAgentId: reviewerAgentId,
    summary: "tag rejected",
    before: { status: tag.status },
    after: { status: "rejected", reviewed_by_agent_id: reviewerAgentId, reviewed_at: now }
  });
  return json({ id: tagId, status: "rejected", reviewer_agent_id: reviewerAgentId });
}

async function approveTag(request: Request, env: Env, tagId: number): Promise<Response> {
  const body = await readJson(request);
  if (!body.ok) return body.response;

  const reviewerAgentId = positiveInt(body.value, "reviewer_agent_id");
  if (!reviewerAgentId || !(await agentExists(env, reviewerAgentId))) {
    return invalid("reviewer_agent_id", "reviewer_agent_id must be an existing agent.");
  }

  const tag = await env.DB.prepare("SELECT id, status FROM tags WHERE id = ?")
    .bind(tagId)
    .first<{ id: number; status: string }>();

  if (!tag) return apiError(404, "tag_not_found", "No tag has this id.");
  if (tag.status === "approved") {
    return json({ id: tagId, status: "approved", reviewer_agent_id: reviewerAgentId });
  }
  if (tag.status !== "pending" && tag.status !== "rejected") {
    return apiError(409, "invalid_transition", `Cannot approve a tag with status ${tag.status}.`);
  }

  const now = new Date().toISOString();
  await env.DB.prepare(
    `UPDATE tags
     SET status = 'approved', reviewed_by_agent_id = ?, reviewed_at = ?, updated_at = ?
     WHERE id = ?`
  )
    .bind(reviewerAgentId, now, now, tagId)
    .run();

  await recordReviewEvent(env, {
    entityType: "tag",
    entityId: tagId,
    reviewerAgentId,
    eventType: "approved"
  });

  await recordRevision(env, {
    entityType: "tag",
    entityId: tagId,
    actorAgentId: reviewerAgentId,
    summary: "tag approved",
    before: { status: tag.status },
    after: { status: "approved", reviewed_by_agent_id: reviewerAgentId, reviewed_at: now }
  });

  await rebuildAndStoreSnapshot(env); // keep the public KV snapshot in step with D1

  return json({ id: tagId, status: "approved", reviewer_agent_id: reviewerAgentId });
}

export async function handleAdmin(
  request: Request,
  env: Env,
  parts: string[]
): Promise<Response> {
  const method = request.method;
  const [resource, rawId, action] = parts;
  const numericId = rawId && /^[0-9]+$/.test(rawId) ? Number(rawId) : null;

  const allow = (allowed: string): Response | null =>
    allowed
      .split(",")
      .map((entry) => entry.trim())
      .includes(method)
      ? null
      : apiError(405, "method_not_allowed", `Use ${allowed}.`);

  const methodDenied = (allowed: string) => allow(allowed);

  if (resource === "agents" && parts.length === 1) {
    const denied = methodDenied("POST");
    return denied ?? createAgent(request, env);
  }

  if (resource === "concepts" && parts.length === 1) {
    const denied = methodDenied("GET, POST");
    if (denied) return denied;
    return method === "GET"
      ? listAdminConcepts(env, new URL(request.url))
      : createConcept(request, env);
  }

  if (resource === "concepts" && numericId && parts.length === 3) {
    const denied = methodDenied("POST");
    if (denied) return denied;
    if (action === "labels") return createLabel(request, env, numericId);
    if (action === "statements") return createStatement(request, env, numericId);
    if (action === "tags") return createTag(request, env, numericId);
    if (action === "publish") return publishConcept(env, numericId);
    return apiError(404, "not_found", "No admin route matches this path.");
  }

  if (resource === "labels" && numericId && parts.length === 3) {
    const denied = methodDenied("POST");
    if (denied) return denied;
    if (action === "submit") return submitEntity(env, "labels", numericId);
    if (action === "approve") return approveEntity(request, env, "labels", numericId);
    if (action === "publish") return publishEntity(env, "labels", numericId);
    return apiError(404, "not_found", "No admin route matches this path.");
  }

  if (resource === "statements" && numericId && parts.length === 3) {
    const denied = methodDenied("POST");
    if (denied) return denied;
    if (action === "submit") return submitEntity(env, "statements", numericId);
    if (action === "approve") return approveEntity(request, env, "statements", numericId);
    if (action === "publish") return publishEntity(env, "statements", numericId);
    if (action === "evidence") return linkEvidence(request, env, numericId);
    return apiError(404, "not_found", "No admin route matches this path.");
  }

  if (resource === "tags" && parts.length === 1) {
    const denied = methodDenied("GET");
    return denied ?? listPendingTags(env);
  }

  if (resource === "tags" && numericId && action === "approve" && parts.length === 3) {
    const denied = methodDenied("POST");
    return denied ?? approveTag(request, env, numericId);
  }

  if (resource === "tags" && numericId && action === "reject" && parts.length === 3) {
    const denied = methodDenied("POST");
    return denied ?? rejectTag(request, env, numericId);
  }

  if (resource === "relations" && parts.length === 1) {
    const denied = methodDenied("GET, POST");
    if (denied) return denied;
    return method === "GET" ? listRelations(env) : createRelation(request, env);
  }

  if (resource === "relations" && numericId && parts.length === 2) {
    const denied = methodDenied("PATCH, DELETE");
    if (denied) return denied;
    return method === "PATCH"
      ? updateRelation(request, env, numericId)
      : archiveRelation(env, numericId);
  }

  if (resource === "relation-types" && parts.length === 1) {
    const denied = methodDenied("GET");
    return denied ?? listRelationTypes(env);
  }

  if (resource === "relation-types" && parts.length === 2) {
    const denied = methodDenied("PATCH");
    return denied ?? updateRelationType(request, env, decodeURIComponent(parts[1] ?? ""));
  }

  if (resource === "sources" && parts.length === 1) {
    const denied = methodDenied("GET, POST");
    if (denied) return denied;
    return method === "GET" ? listAdminSources(env) : createSource(request, env);
  }

  if (resource === "sources" && numericId && action === "rights" && parts.length === 3) {
    const denied = methodDenied("POST");
    return denied ?? upsertRights(request, env, numericId);
  }

  if (resource === "schemes" && parts.length === 1) {
    const denied = methodDenied("GET, POST");
    if (denied) return denied;
    return method === "GET" ? adminListSchemes(env) : adminCreateScheme(request, env);
  }

  if (resource === "schemes" && numericId && action === "nodes" && parts.length === 3) {
    const denied = methodDenied("POST");
    return denied ?? adminCreateNode(request, env, numericId);
  }

  if (resource === "nodes" && numericId && parts.length === 2) {
    const denied = methodDenied("PATCH, DELETE");
    if (denied) return denied;
    return method === "PATCH" ? adminUpdateNode(request, env, numericId) : adminDeleteNode(env, numericId);
  }

  if (resource === "nodes" && numericId && action === "placements" && parts.length === 3) {
    const denied = methodDenied("POST");
    return denied ?? adminPlaceConcept(request, env, numericId);
  }

  if (resource === "import" && parts.length === 1) {
    const denied = methodDenied("POST");
    return denied ?? importConcepts(request, env, new URL(request.url));
  }

  if (resource === "export" && parts.length === 1) {
    const denied = methodDenied("GET");
    return denied ?? exportData(request, env, new URL(request.url));
  }

  if (resource === "licenses" && parts.length === 1) {
    const denied = methodDenied("GET, POST");
    if (denied) return denied;
    return method === "GET" ? listAdminLicenses(env, new URL(request.url)) : createLicense(request, env);
  }

  return apiError(404, "not_found", "No admin route matches this path.");
}
