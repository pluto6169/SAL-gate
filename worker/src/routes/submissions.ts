// Beneficiary term suggestions, change requests, reviewer dashboard and
// owner-appointed reviewers. Additive to the existing owner admin.
//
// Policy: every suggestion and change request starts `pending` and never
// publishes automatically. Only a human reviewer (owner or appointed reviewer
// with a linked person agent) can accept/merge/reject; accepted items create
// draft/approved-unpublished rows and real review_events on the concept,
// labels and statements. A separate explicit publish step is still required.

import { currentUser, requireUser, verifyCsrf } from "../lib/accounts";
import { requireOwner } from "../lib/auth";
import { normalizeArabic } from "../lib/arabic";
import { apiError, json, readJson } from "../lib/responses";
import { loadEligibleChunks } from "../lib/rag";
import { snap, labelIn } from "../lib/snapshot-read";
import { siteLanguage, siteTheme, type Language } from "../lib/i18n";
import { shell } from "./preview";
import type { Env } from "../types";

const MODE = "prod" as const;
const LANGS = ["ar", "en", "fr"] as const;
const MAX_LABEL = 200;
const MAX_DEF = 3000;
const MAX_NOTE = 500;
const MAX_DETAILS = 2000;
const MAX_SOURCE_TITLE = 300;
const MAX_URL = 500;

interface DbUser { id: number; email: string; display_name: string; role: string; status: string; email_verified_at: string | null }

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/[<>]/g, "").trim();
  if (!cleaned || [...cleaned].length > max) return null;
  return cleaned;
}

function optionalText(value: unknown, max: number): string | null {
  if (value === undefined || value === null || value === "") return null;
  return cleanText(value, max);
}

function parseYear(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1400 || n > 2200) return null;
  return n;
}

function validUrl(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.length > MAX_URL) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch { return null; }
}

function parseIds(value: unknown): string[] | null {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) return null;
  if (value.length > 5) return null;
  const out: string[] = [];
  for (const raw of value) {
    const id = String(raw ?? "").trim().toUpperCase();
    if (!/^SAL-CON-[0-9]{6}$/.test(id)) return null;
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

async function verifiedAccount(env: Env, userId: number): Promise<DbUser | null> {
  const row = await env.DB.prepare(
    "SELECT id, email, display_name, role, status, email_verified_at FROM users WHERE id = ?"
  ).bind(userId).first<DbUser>();
  if (!row || row.status !== "active" || !row.email_verified_at) return null;
  return row;
}

async function requireVerified(request: Request, env: Env): Promise<{ user: { id: number; display_name: string; csrf_token?: string }; account: DbUser } | Response> {
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  const account = await verifiedAccount(env, found.user.id);
  if (!account) {
    return apiError(403, "email_not_verified", "أكّد بريدك الإلكتروني أولًا ثم أعد المحاولة. / Verify your email first.");
  }
  return { user: found.user, account };
}

async function checkCsrf(request: Request, env: Env): Promise<Response | null> {
  if (await verifyCsrf(request, env)) return null;
  return apiError(403, "csrf_failed", "انتهت صلاحية الجلسة. أعد تحميل الصفحة وحاول مرة أخرى.");
}

async function ensureOwnerAgent(env: Env): Promise<number> {
  const person = await env.DB.prepare(
    "SELECT id FROM agents WHERE agent_type = 'person' ORDER BY id LIMIT 1"
  ).first<{ id: number }>();
  if (person) return Number(person.id);
  const res = await env.DB.prepare(
    `INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
     SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
            'person', 'مالك المنصة', ? FROM agents`
  ).bind(normalizeArabic("مالك المنصة")).run();
  return Number(res.meta.last_row_id);
}

async function ensureUserAgent(env: Env, user: DbUser): Promise<number> {
  const existing = await env.DB.prepare(
    "SELECT id FROM agents WHERE agent_type = 'person' AND display_name = ? ORDER BY id LIMIT 1"
  ).bind(user.display_name).first<{ id: number }>();
  if (existing) return Number(existing.id);
  const res = await env.DB.prepare(
    `INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
     SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
            'person', ?, ? FROM agents`
  ).bind(user.display_name, normalizeArabic(user.display_name)).run();
  return Number(res.meta.last_row_id);
}

interface ReviewerAuth { actorUserId: number | null; agentId: number; isOwner: boolean }

async function authorizeReviewer(request: Request, env: Env): Promise<ReviewerAuth | Response> {
  const ownerDenied = requireOwner(request, env);
  if (ownerDenied === null) {
    return { actorUserId: null, agentId: await ensureOwnerAgent(env), isOwner: true };
  }
  const found = await currentUser(request, env);
  if (!found) return ownerDenied;
  const account = await verifiedAccount(env, found.user.id);
  if (!account) return apiError(403, "email_not_verified", "أكّد بريدك الإلكتروني أولًا.");
  const appt = await env.DB.prepare(
    `SELECT ra.agent_id FROM reviewer_appointments ra
     JOIN users u ON u.id = ra.user_id AND u.status = 'active'
     WHERE ra.user_id = ? AND ra.revoked_at IS NULL`
  ).bind(found.user.id).first<{ agent_id: number }>();
  if (!appt) return apiError(403, "forbidden_reviewer", "هذه اللوحة للمراجعين المعيّنين فقط.");
  if (request.method !== "GET" && request.method !== "HEAD") {
    const csrf = await checkCsrf(request, env);
    if (csrf) return csrf;
  }
  return { actorUserId: found.user.id, agentId: Number(appt.agent_id), isOwner: false };
}

async function logSubmissionEvent(env: Env, input: { submissionId?: number; changeId?: number; actorUserId?: number | null; action: string; note?: string | null }): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO submission_events (submission_id, change_request_id, actor_user_id, action, note)
     VALUES (?, ?, ?, ?, ?)`
  ).bind(input.submissionId ?? null, input.changeId ?? null, input.actorUserId ?? null, input.action, input.note ?? null).run();
}

async function reviewEvent(env: Env, entityType: "concept" | "label" | "statement", entityId: number, agentId: number, note?: string | null): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO review_events (entity_type, entity_id, reviewer_agent_id, event_type, note)
     VALUES (?, ?, ?, 'approved', ?)`
  ).bind(entityType, entityId, agentId, note ?? null).run();
}

async function revision(env: Env, entityType: string, entityId: number, agentId: number, summary: string, after: unknown): Promise<void> {
  const row = await env.DB.prepare(
    "SELECT COALESCE(MAX(revision_no), 0) AS n FROM revisions WHERE entity_type = ? AND entity_id = ?"
  ).bind(entityType, entityId).first<{ n: number }>();
  await env.DB.prepare(
    `INSERT INTO revisions (entity_type, entity_id, revision_no, actor_agent_id, summary, after_json)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).bind(entityType, entityId, Number(row?.n ?? 0) + 1, agentId, summary, JSON.stringify(after)).run();
}

async function conceptExistsPublished(env: Env, publicId: string): Promise<{ id: number; public_id: string } | null> {
  return env.DB.prepare(
    "SELECT id, public_id FROM concepts WHERE public_id = ? AND lifecycle_state = 'published'"
  ).bind(publicId).first<{ id: number; public_id: string }>();
}

// ------------------------------------------------------------ submissions ---

async function createSubmission(request: Request, env: Env): Promise<Response> {
  const auth = await requireVerified(request, env);
  if (auth instanceof Response) return auth;
  const csrf = await checkCsrf(request, env);
  if (csrf) return csrf;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const b = body.value;

  const arLabel = cleanText(b.ar_label, MAX_LABEL);
  const arDef = cleanText(b.ar_definition, MAX_DEF);
  if (!arLabel || [...arLabel].length < 2) return apiError(400, "invalid_field", "الاسم العربي مطلوب (حرفان على الأقل).", { field: "ar_label" });
  if (!arDef || [...arDef].length < 10) return apiError(400, "invalid_field", "التعريف العربي مطلوب (10 أحرف على الأقل).", { field: "ar_definition" });
  const enLabel = optionalText(b.en_label, MAX_LABEL);
  const frLabel = optionalText(b.fr_label, MAX_LABEL);
  const enDef = optionalText(b.en_definition, MAX_DEF);
  const frDef = optionalText(b.fr_definition, MAX_DEF);
  for (const [field, val] of [["en_label", enLabel], ["fr_label", frLabel]] as const) {
    if (val && [...val].length < 2) return apiError(400, "invalid_field", "الاسم القصير جدًا.", { field });
  }
  for (const [field, val] of [["en_definition", enDef], ["fr_definition", frDef]] as const) {
    if (val && [...val].length < 10) return apiError(400, "invalid_field", "التعريف قصير جدًا.", { field });
  }
  const broader = parseIds(b.broader_public_ids ?? b.broader);
  const narrower = parseIds(b.narrower_public_ids ?? b.narrower);
  if (!broader || !narrower) return apiError(400, "invalid_field", "المفاهيم الأعم/الأضيق يجب أن تكون رموز SAL-CON صحيحة (5 كحد أقصى).", { field: "relations" });
  if (broader.some((id) => narrower.includes(id))) return apiError(400, "invalid_field", "لا يمكن أن يكون المفهوم نفسه أعم وأضيق معًا.");
  for (const id of [...broader, ...narrower]) {
    if (!(await conceptExistsPublished(env, id))) return apiError(400, "invalid_field", `المفهوم ${id} غير منشور أو غير موجود.`, { field: "relations" });
  }
  const sourceTitle = optionalText(b.source_title, MAX_SOURCE_TITLE);
  const sourceAuthor = optionalText(b.source_author, MAX_LABEL);
  const sourceNote = optionalText(b.source_note, MAX_NOTE);
  const rawUrl = b.source_url;
  const sourceUrl = validUrl(rawUrl);
  if (rawUrl && !sourceUrl) return apiError(400, "invalid_field", "رابط المصدر غير صالح (http/https فقط).", { field: "source_url" });
  const sourceYear = parseYear(b.source_year);
  if (b.source_year !== undefined && b.source_year !== "" && sourceYear === null) return apiError(400, "invalid_field", "سنة المصدر غير صالحة.", { field: "source_year" });
  if (sourceUrl && !sourceTitle) return apiError(400, "invalid_field", "أضف عنوان المصدر مع الرابط.", { field: "source_title" });

  const norm = normalizeArabic(arLabel);
  const dupLabel = await env.DB.prepare(
    "SELECT 1 AS x FROM labels WHERE lang = 'ar' AND text_normalized = ? AND status IN ('approved', 'pending') LIMIT 1"
  ).bind(norm).first<{ x: number }>();
  if (dupLabel) return apiError(409, "duplicate_term", "هذا المصطلح موجود بالفعل في القاموس أو قيد المراجعة.");
  const dupSub = await env.DB.prepare(
    "SELECT 1 AS x FROM concept_submissions WHERE normalized_ar = ? AND status IN ('pending', 'accepted', 'merged') LIMIT 1"
  ).bind(norm).first<{ x: number }>();
  if (dupSub) return apiError(409, "duplicate_term", "يوجد اقتراح مطابق قيد المراجعة بالفعل.");

  const recent = await env.DB.prepare(
    `SELECT COUNT(*) AS n, MAX(created_at) AS last_at FROM concept_submissions
     WHERE submitter_user_id = ? AND created_at >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day')`
  ).bind(auth.account.id).first<{ n: number; last_at: string | null }>();
  if (Number(recent?.n ?? 0) >= 3) return apiError(429, "rate_limit", "الحد اليومي 3 اقتراحات. جرّب غدًا.");
  if (recent?.last_at && Date.now() - new Date(recent.last_at).getTime() < 60_000) {
    return apiError(429, "rate_limit", "انتظر دقيقة قبل إرسال اقتراح آخر.");
  }

  const now = new Date().toISOString();
  const res = await env.DB.prepare(
    `INSERT INTO concept_submissions
       (submitter_user_id, ar_label, en_label, fr_label, ar_definition, en_definition, fr_definition,
        normalized_ar, broader_json, narrower_json, source_title, source_url, source_author, source_year, source_note,
        status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
  ).bind(
    auth.account.id, arLabel, enLabel, frLabel, arDef, enDef, frDef, norm,
    JSON.stringify(broader), JSON.stringify(narrower),
    sourceTitle, sourceUrl, sourceAuthor, sourceYear, sourceNote, now, now
  ).run();
  const id = Number(res.meta.last_row_id);
  await logSubmissionEvent(env, { submissionId: id, actorUserId: auth.account.id, action: "submitted" });
  return json({ ok: true, id, status: "pending" }, 201);
}

async function mySubmissions(request: Request, env: Env): Promise<Response> {
  const auth = await requireVerified(request, env);
  if (auth instanceof Response) return auth;
  const rows = await env.DB.prepare(
    `SELECT id, status, ar_label, en_label, fr_label, ar_definition, created_at, decided_at, decision_note, result_concept_id, merged_concept_id
     FROM concept_submissions WHERE submitter_user_id = ? ORDER BY id DESC LIMIT 50`
  ).bind(auth.account.id).all();
  return json({ items: rows.results });
}

async function relationSearch(request: Request, env: Env): Promise<Response> {
  const found = await currentUser(request, env);
  if (!found) return apiError(401, "unauthorized", "سجّل الدخول أولًا.");
  const url = new URL(request.url);
  const q = normalizeArabic(url.searchParams.get("q") ?? "");
  const snapshot = await snap(env);
  if (!snapshot) return json({ items: [] });
  const items: Array<{ public_id: string; title: string; ar: string | null; en: string | null; fr: string | null }> = [];
  for (const c of snapshot.concepts) {
    const ar = labelIn(c, "ar") || c.page_title;
    const en = labelIn(c, "en") || null;
    const fr = labelIn(c, "fr") || null;
    const hay = normalizeArabic([ar, en ?? "", fr ?? "", c.public_id].join(" "));
    if (q && !hay.includes(q)) continue;
    items.push({ public_id: c.public_id, title: ar, ar, en, fr });
    if (items.length >= 20) break;
  }
  return json({ items });
}

async function createChangeRequest(request: Request, env: Env): Promise<Response> {
  const auth = await requireVerified(request, env);
  if (auth instanceof Response) return auth;
  const csrf = await checkCsrf(request, env);
  if (csrf) return csrf;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const b = body.value;
  const publicId = String(b.concept_public_id ?? "").trim().toUpperCase();
  const concept = await conceptExistsPublished(env, publicId);
  if (!concept) return apiError(404, "concept_not_found", "المفهوم غير موجود أو غير منشور.");
  const field = ["general", "labels", "definition", "relations", "source", "other"].includes(String(b.field)) ? String(b.field) : "general";
  const details = cleanText(b.details, MAX_DETAILS);
  if (!details || [...details].length < 10) return apiError(400, "invalid_field", "اكتب تفاصيل التغيير (10 أحرف على الأقل).", { field: "details" });
  const recent = await env.DB.prepare(
    `SELECT COUNT(*) AS n, MAX(created_at) AS last_at FROM content_change_requests
     WHERE submitter_user_id = ? AND created_at >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day')`
  ).bind(auth.account.id).first<{ n: number; last_at: string | null }>();
  if (Number(recent?.n ?? 0) >= 5) return apiError(429, "rate_limit", "الحد اليومي 5 طلبات تغيير.");
  if (recent?.last_at && Date.now() - new Date(recent.last_at).getTime() < 30_000) {
    return apiError(429, "rate_limit", "انتظر 30 ثانية قبل إرسال طلب آخر.");
  }
  const now = new Date().toISOString();
  const res = await env.DB.prepare(
    `INSERT INTO content_change_requests (concept_id, submitter_user_id, status, field, details, created_at, updated_at)
     VALUES (?, ?, 'pending', ?, ?, ?, ?)`
  ).bind(concept.id, auth.account.id, field, details, now, now).run();
  const id = Number(res.meta.last_row_id);
  await logSubmissionEvent(env, { changeId: id, actorUserId: auth.account.id, action: "submitted" });
  return json({ ok: true, id, status: "pending" }, 201);
}

// --------------------------------------------------------------- reviewers ---

async function dashboard(request: Request, env: Env): Promise<Response> {
  const auth = await authorizeReviewer(request, env);
  if (auth instanceof Response) return auth;
  const [users, concepts, pendingSubs, pendingChanges, excluded, chunks, sources] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN email_verified_at IS NOT NULL THEN 1 ELSE 0 END) AS verified, SUM(CASE WHEN role = 'visitor' THEN 1 ELSE 0 END) AS students FROM users WHERE status = 'active'").first<Record<string, unknown>>(),
    env.DB.prepare("SELECT COUNT(*) AS total FROM concepts WHERE lifecycle_state = 'published'").first<{ total: number }>(),
    env.DB.prepare("SELECT COUNT(*) AS total FROM concept_submissions WHERE status = 'pending'").first<{ total: number }>(),
    env.DB.prepare("SELECT COUNT(*) AS total FROM content_change_requests WHERE status = 'pending'").first<{ total: number }>(),
    env.DB.prepare("SELECT COUNT(*) AS total FROM statements s JOIN concepts c ON c.id = s.concept_id WHERE c.lifecycle_state <> 'published'").first<{ total: number }>(),
    loadEligibleChunks(env),
    env.DB.prepare("SELECT COUNT(*) AS total FROM sources").first<{ total: number }>()
  ]);
  const statements = chunks.filter((c) => c.chunk_kind === "definition");
  const verified = statements.filter((c) => c.trust_state === "verified").length;
  const needs = statements.filter((c) => c.trust_state === "needs_evidence").length;
  const unverified = statements.filter((c) => c.trust_state === "unverified").length;
  const totalStatements = statements.length + Number(excluded?.total ?? 0);
  const num = (v: unknown) => Number(v ?? 0);
  return json({
    dashboard: {
      users: { total: num(users?.total), verified: num(users?.verified), students: num(users?.students) },
      concepts_published: num(concepts?.total),
      sources: num(sources?.total),
      pending_submissions: num(pendingSubs?.total),
      pending_change_requests: num(pendingChanges?.total),
      trust: { verified, needs_evidence: needs, unverified, excluded: num(excluded?.total), total: totalStatements },
      audit_progress_percent: totalStatements ? Math.round((verified / totalStatements) * 1000) / 10 : 0,
      transitional_exception: true
    },
    viewer: { is_owner: auth.isOwner, agent_id: auth.agentId }
  });
}

async function queue(request: Request, env: Env): Promise<Response> {
  const auth = await authorizeReviewer(request, env);
  if (auth instanceof Response) return auth;
  const url = new URL(request.url);
  const type = url.searchParams.get("type") === "changes" ? "changes" : "submissions";
  const status = url.searchParams.get("status") ?? "pending";
  const allowed = ["pending", "accepted", "merged", "rejected", "withdrawn"];
  const st = allowed.includes(status) ? status : "pending";
  if (type === "changes") {
    const rows = await env.DB.prepare(
      `SELECT r.id, r.status, r.field, r.details, r.created_at, r.decided_at, r.decision_note,
              c.public_id AS concept_public_id, c.page_title AS concept_title,
              u.display_name AS submitter_name, u.email AS submitter_email
       FROM content_change_requests r JOIN concepts c ON c.id = r.concept_id JOIN users u ON u.id = r.submitter_user_id
       WHERE r.status = ? ORDER BY r.id DESC LIMIT 100`
    ).bind(st).all();
    return json({ type, items: rows.results });
  }
  const rows = await env.DB.prepare(
    `SELECT s.id, s.status, s.ar_label, s.en_label, s.fr_label, s.ar_definition, s.en_definition, s.fr_definition,
            s.broader_json, s.narrower_json, s.source_title, s.source_url, s.source_author, s.source_year, s.source_note,
            s.created_at, s.decided_at, s.decision_note, s.result_concept_id, s.merged_concept_id,
            u.display_name AS submitter_name, u.email AS submitter_email,
            c.public_id AS result_public_id, m.public_id AS merged_public_id
     FROM concept_submissions s JOIN users u ON u.id = s.submitter_user_id
     LEFT JOIN concepts c ON c.id = s.result_concept_id
     LEFT JOIN concepts m ON m.id = s.merged_concept_id
     WHERE s.status = ? ORDER BY s.id DESC LIMIT 100`
  ).bind(st).all();
  return json({ type, items: rows.results });
}

async function partyByPublicIds(env: Env, ids: string[]): Promise<Array<{ id: number; public_id: string }>> {
  const out: Array<{ id: number; public_id: string }> = [];
  for (const id of ids) {
    const row = await env.DB.prepare("SELECT id, public_id FROM concepts WHERE public_id = ? AND lifecycle_state IN ('published', 'draft', 'in_review')").bind(id).first<{ id: number; public_id: string }>();
    if (row) out.push(row);
  }
  return out;
}

async function addRelations(env: Env, conceptId: number, broader: string[], narrower: string[]): Promise<void> {
  for (const target of await partyByPublicIds(env, broader)) {
    await env.DB.prepare(
      `INSERT OR IGNORE INTO relations (from_concept_id, to_concept_id, relation_type, status) VALUES (?, ?, 'broader', 'draft')`
    ).bind(conceptId, target.id).run();
  }
  for (const target of await partyByPublicIds(env, narrower)) {
    await env.DB.prepare(
      `INSERT OR IGNORE INTO relations (from_concept_id, to_concept_id, relation_type, status) VALUES (?, ?, 'narrower', 'draft')`
    ).bind(conceptId, target.id).run();
  }
}

async function insertLabelsAndStatements(
  env: Env,
  conceptId: number,
  agentId: number,
  labels: Array<{ lang: string; text: string }>,
  statements: Array<{ lang: string; text: string }>,
  note: string | null,
  mergeMode: boolean
): Promise<{ labelIds: number[]; statementIds: number[] }> {
  const now = new Date().toISOString();
  const labelIds: number[] = [];
  const statementIds: number[] = [];
  for (const l of labels) {
    let labelType = "preferred";
    if (mergeMode) {
      const hasPref = await env.DB.prepare(
        "SELECT 1 AS x FROM labels WHERE concept_id = ? AND lang = ? AND label_type = 'preferred' LIMIT 1"
      ).bind(conceptId, l.lang).first<{ x: number }>();
      labelType = hasPref ? "alternative" : "preferred";
    }
    const dup = await env.DB.prepare(
      "SELECT id FROM labels WHERE concept_id = ? AND lang = ? AND text = ? LIMIT 1"
    ).bind(conceptId, l.lang, l.text).first<{ id: number }>();
    if (dup) continue;
    const res = await env.DB.prepare(
      `INSERT INTO labels (concept_id, lang, label_type, text, text_normalized, status, reviewed_by_agent_id, reviewed_at)
       VALUES (?, ?, ?, ?, ?, 'approved', ?, ?)`
    ).bind(conceptId, l.lang, labelType, l.text, normalizeArabic(l.text), agentId, now).run();
    const id = Number(res.meta.last_row_id);
    labelIds.push(id);
    await reviewEvent(env, "label", id, agentId, note);
  }
  for (const st of statements) {
    const dup = await env.DB.prepare(
      "SELECT id FROM statements WHERE concept_id = ? AND lang = ? AND statement_type = 'definition' AND text = ? LIMIT 1"
    ).bind(conceptId, st.lang, st.text).first<{ id: number }>();
    if (dup) continue;
    const res = await env.DB.prepare(
      `INSERT INTO statements (concept_id, lang, statement_type, authorship_type, text, text_normalized,
                               responsible_agent_id, status, reviewed_by_agent_id, reviewed_at)
       VALUES (?, ?, 'definition', 'original', ?, ?, ?, 'approved', ?, ?)`
    ).bind(conceptId, st.lang, st.text, normalizeArabic(st.text), agentId, agentId, now).run();
    const id = Number(res.meta.last_row_id);
    statementIds.push(id);
    await reviewEvent(env, "statement", id, agentId, note);
  }
  return { labelIds, statementIds };
}

async function decideSubmission(request: Request, env: Env, id: number): Promise<Response> {
  const auth = await authorizeReviewer(request, env);
  if (auth instanceof Response) return auth;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const b = body.value;
  const action = String(b.action ?? "");
  if (!["accept_edit", "reject", "merge"].includes(action)) return apiError(400, "invalid_field", "action must be accept_edit, reject or merge.", { field: "action" });
  const row = await env.DB.prepare("SELECT * FROM concept_submissions WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!row) return apiError(404, "not_found", "No submission has this id.");
  if (row.status !== "pending") return apiError(409, "not_pending", "This submission is already decided.");
  const note = optionalText(b.note, MAX_NOTE);
  if (action !== "accept_edit" && !note) return apiError(400, "invalid_field", "الملاحظة مطلوبة للرفض أو الدمج.", { field: "note" });

  const edits = (b.edits && typeof b.edits === "object" ? b.edits : {}) as Record<string, unknown>;
  const pick = (key: string, fallback: unknown, max: number) => (edits[key] !== undefined ? optionalText(edits[key], max) : (typeof fallback === "string" ? fallback : null));
  const labels: Array<{ lang: string; text: string }> = [];
  const arLabel = pick("ar_label", row.ar_label, MAX_LABEL);
  if (!arLabel) return apiError(400, "invalid_field", "الاسم العربي مطلوب.", { field: "ar_label" });
  labels.push({ lang: "ar", text: arLabel });
  for (const lang of ["en", "fr"] as const) {
    const label = pick(`${lang}_label`, row[`${lang}_label`], MAX_LABEL);
    if (label) labels.push({ lang, text: label });
  }
  const statements: Array<{ lang: string; text: string }> = [];
  const arDef = pick("ar_definition", row.ar_definition, MAX_DEF);
  if (!arDef) return apiError(400, "invalid_field", "التعريف العربي مطلوب.", { field: "ar_definition" });
  statements.push({ lang: "ar", text: arDef });
  for (const lang of ["en", "fr"] as const) {
    const def = pick(`${lang}_definition`, row[`${lang}_definition`], MAX_DEF);
    if (def) statements.push({ lang, text: def });
  }
  const broader = parseIds(row.broader_json ? JSON.parse(String(row.broader_json)) : []) ?? [];
  const narrower = parseIds(row.narrower_json ? JSON.parse(String(row.narrower_json)) : []) ?? [];
  const now = new Date().toISOString();

  if (action === "reject") {
    await env.DB.prepare(
      `UPDATE concept_submissions SET status = 'rejected', decided_at = ?, decided_by_user_id = ?, decision_note = ?, updated_at = ? WHERE id = ?`
    ).bind(now, auth.actorUserId, note, now, id).run();
    await logSubmissionEvent(env, { submissionId: id, actorUserId: auth.actorUserId, action: "rejected", note });
    return json({ ok: true, id, status: "rejected", review_events: 0 });
  }

  if (action === "merge") {
    const mergedPublic = String(b.merged_concept_public_id ?? "").trim().toUpperCase();
    const target = await conceptExistsPublished(env, mergedPublic);
    if (!target) return apiError(400, "invalid_field", "اختر مفهومًا موجودًا ومنشورًا للدمج.", { field: "merged_concept_public_id" });
    const created = await insertLabelsAndStatements(env, target.id, auth.agentId, labels, statements, note, true);
    await addRelations(env, target.id, broader, narrower);
    await reviewEvent(env, "concept", target.id, auth.agentId, note ?? "merged beneficiary suggestion");
    await revision(env, "concept", target.id, auth.agentId, "beneficiary suggestion merged", { submission_id: id, labels: created.labelIds, statements: created.statementIds });
    await env.DB.prepare(
      `UPDATE concept_submissions SET status = 'merged', decided_at = ?, decided_by_user_id = ?, decision_note = ?, merged_concept_id = ?, updated_at = ? WHERE id = ?`
    ).bind(now, auth.actorUserId, note, target.id, now, id).run();
    await logSubmissionEvent(env, { submissionId: id, actorUserId: auth.actorUserId, action: "merged", note });
    return json({ ok: true, id, status: "merged", merged_concept_public_id: target.public_id, review_events: 1 + created.labelIds.length + created.statementIds.length });
  }

  // accept_edit: create a draft concept with approved-unpublished rows.
  const pidRes = await env.DB.prepare(
    `SELECT 'SAL-CON-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1) AS pid FROM concepts`
  ).first<{ pid: string }>();
  const publicId = pidRes?.pid ?? "";
  const slug = `submission-${id}`;
  const cRes = await env.DB.prepare(
    `INSERT INTO concepts (public_id, canonical_slug, canonical_url, page_title, scope, concept_class, lifecycle_state)
     VALUES (?, ?, ?, ?, 'general', 'field', 'draft')`
  ).bind(publicId, slug, `/c/${publicId}`, arLabel).run();
  const conceptId = Number(cRes.meta.last_row_id);
  const created = await insertLabelsAndStatements(env, conceptId, auth.agentId, labels, statements, note, false);
  await addRelations(env, conceptId, broader, narrower);
  // Optional source is stored as context only; it does not make the statement verified.
  const sourceTitle = pick("source_title", row.source_title, MAX_SOURCE_TITLE);
  const sourceUrlRaw = edits.source_url !== undefined ? edits.source_url : row.source_url;
  const sourceUrl = validUrl(sourceUrlRaw);
  const sourceAuthor = pick("source_author", row.source_author, MAX_LABEL);
  const sourceYear = parseYear(edits.source_year !== undefined ? edits.source_year : row.source_year);
  if (sourceTitle && created.statementIds.length) {
    const sPid = await env.DB.prepare(
      `SELECT 'SAL-SRC-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1) AS pid FROM sources`
    ).first<{ pid: string }>();
    const src = await env.DB.prepare(
      `INSERT INTO sources (public_id, title, year, source_type, url, access_note)
       VALUES (?, ?, ?, 'website', ?, ?)`
    ).bind(sPid?.pid ?? "", sourceTitle, sourceYear, sourceUrl, sourceAuthor ? `اقتراح مستفيد — المؤلف: ${sourceAuthor}` : "اقتراح مستفيد — بانتظار التحقق").run();
    const sourceId = Number(src.meta.last_row_id);
    for (const stId of created.statementIds) {
      await env.DB.prepare(
        `INSERT OR IGNORE INTO statement_evidence (statement_id, source_id, evidence_type, evidence_role, locator, note)
         VALUES (?, ?, 'paraphrase', 'context', '', ?)`
      ).bind(stId, sourceId, "مصدر مقترح من المستفيد؛ لم يُتحقق من الموضع بعد.").run();
    }
  }
  await reviewEvent(env, "concept", conceptId, auth.agentId, note ?? "accepted beneficiary suggestion");
  await revision(env, "concept", conceptId, auth.agentId, "concept created from beneficiary suggestion", { submission_id: id, public_id: publicId, labels: created.labelIds, statements: created.statementIds });
  await env.DB.prepare(
    `UPDATE concept_submissions SET status = 'accepted', decided_at = ?, decided_by_user_id = ?, decision_note = ?, result_concept_id = ?, updated_at = ? WHERE id = ?`
  ).bind(now, auth.actorUserId, note, conceptId, now, id).run();
  await logSubmissionEvent(env, { submissionId: id, actorUserId: auth.actorUserId, action: "accepted", note });
  return json({ ok: true, id, status: "accepted", result_concept_public_id: publicId, status_published: false, review_events: 1 + created.labelIds.length + created.statementIds.length });
}

async function decideChange(request: Request, env: Env, id: number): Promise<Response> {
  const auth = await authorizeReviewer(request, env);
  if (auth instanceof Response) return auth;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const action = String(body.value.action ?? "");
  if (action !== "accept" && action !== "reject") return apiError(400, "invalid_field", "action must be accept or reject.", { field: "action" });
  const note = optionalText(body.value.note, MAX_NOTE);
  if (action === "reject" && !note) return apiError(400, "invalid_field", "الملاحظة مطلوبة للرفض.", { field: "note" });
  const row = await env.DB.prepare("SELECT id, status, concept_id FROM content_change_requests WHERE id = ?").bind(id).first<{ id: number; status: string; concept_id: number }>();
  if (!row) return apiError(404, "not_found", "No change request has this id.");
  if (row.status !== "pending") return apiError(409, "not_pending", "This change request is already decided.");
  const now = new Date().toISOString();
  await env.DB.prepare(
    `UPDATE content_change_requests SET status = ?, decided_at = ?, decided_by_user_id = ?, decision_note = ?, updated_at = ? WHERE id = ?`
  ).bind(action === "accept" ? "accepted" : "rejected", now, auth.actorUserId, note, now, id).run();
  await logSubmissionEvent(env, { changeId: id, actorUserId: auth.actorUserId, action: action === "accept" ? "accepted" : "rejected", note });
  return json({ ok: true, id, status: action === "accept" ? "accepted" : "rejected" });
}

// ------------------------------------------------------------- owner: roles ---

export async function handleReviewers(request: Request, env: Env, parts: string[]): Promise<Response> {
  if (request.method === "GET" && parts.length === 0) {
    const rows = await env.DB.prepare(
      `SELECT ra.user_id, u.email, u.display_name, ra.agent_id, a.public_id AS agent_public_id,
              ra.granted_at, ra.revoked_at
       FROM reviewer_appointments ra JOIN users u ON u.id = ra.user_id JOIN agents a ON a.id = ra.agent_id
       ORDER BY ra.revoked_at IS NOT NULL, ra.granted_at DESC`
    ).all();
    return json({ items: rows.results });
  }
  if (request.method === "POST" && parts.length === 0) {
    const body = await readJson(request);
    if (!body.ok) return body.response;
    const email = String(body.value.email ?? "").trim().toLowerCase();
    if (!email) return apiError(400, "invalid_field", "email is required.", { field: "email" });
    const user = await env.DB.prepare(
      "SELECT id, email, display_name, role, status, email_verified_at FROM users WHERE email = ?"
    ).bind(email).first<DbUser>();
    if (!user || user.status !== "active") return apiError(404, "user_not_found", "لا يوجد حساب نشط بهذا البريد.");
    if (!user.email_verified_at) return apiError(409, "email_not_verified", "الحساب لم يؤكد بريده بعد.");
    const agentId = await ensureUserAgent(env, user);
    const actor = await env.DB.prepare("SELECT id FROM users WHERE role = 'owner' ORDER BY id LIMIT 1").first<{ id: number }>();
    await env.DB.prepare(
      `INSERT INTO reviewer_appointments (user_id, agent_id, granted_by_user_id, granted_at, revoked_at)
       VALUES (?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'), NULL)
       ON CONFLICT(user_id) DO UPDATE SET agent_id = excluded.agent_id, granted_at = excluded.granted_at,
         granted_by_user_id = excluded.granted_by_user_id, revoked_at = NULL`
    ).bind(user.id, agentId, actor?.id ?? null).run();
    return json({ ok: true, user_id: user.id, email: user.email, agent_id: agentId, role: "reviewer" }, 201);
  }
  if (request.method === "DELETE" && parts.length === 1) {
    const userId = Number(parts[0]);
    if (!Number.isInteger(userId) || userId <= 0) return apiError(400, "invalid_field", "invalid user id.");
    const res = await env.DB.prepare(
      "UPDATE reviewer_appointments SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE user_id = ? AND revoked_at IS NULL"
    ).bind(userId).run();
    return json({ ok: true, user_id: userId, revoked: Number(res.meta.changes ?? 0) });
  }
  return apiError(405, "method_not_allowed", "Use GET, POST or DELETE.");
}

// ------------------------------------------------------------------- router ---

export async function handleSubmissions(request: Request, env: Env, parts: string[]): Promise<Response> {
  const [resource, sub, idRaw] = parts;
  const id = idRaw && /^[0-9]+$/.test(idRaw) ? Number(idRaw) : null;
  if (resource === "submissions" && parts.length === 1) {
    if (request.method === "POST") return createSubmission(request, env);
    return apiError(405, "method_not_allowed", "Use POST.");
  }
  if (resource === "submissions" && sub === "mine" && parts.length === 2) {
    if (request.method !== "GET") return apiError(405, "method_not_allowed", "Use GET.");
    return mySubmissions(request, env);
  }
  if (resource === "submissions" && sub === "relations" && parts.length === 2) {
    if (request.method !== "GET") return apiError(405, "method_not_allowed", "Use GET.");
    return relationSearch(request, env);
  }
  if (resource === "change-requests" && parts.length === 1) {
    if (request.method === "POST") return createChangeRequest(request, env);
    return apiError(405, "method_not_allowed", "Use POST.");
  }
  if (resource === "review") {
    if (sub === "dashboard" && parts.length === 2) {
      if (request.method !== "GET") return apiError(405, "method_not_allowed", "Use GET.");
      return dashboard(request, env);
    }
    if (sub === "queue" && parts.length === 2) {
      if (request.method !== "GET") return apiError(405, "method_not_allowed", "Use GET.");
      return queue(request, env);
    }
    if (sub === "submissions" && id && parts.length === 3) {
      if (request.method === "GET") {
        const auth = await authorizeReviewer(request, env);
        if (auth instanceof Response) return auth;
        const row = await env.DB.prepare("SELECT * FROM concept_submissions WHERE id = ?").bind(id).first();
        if (!row) return apiError(404, "not_found", "No submission has this id.");
        const events = await env.DB.prepare("SELECT * FROM submission_events WHERE submission_id = ? ORDER BY id").bind(id).all();
        return json({ item: row, events: events.results });
      }
      if (request.method === "POST") return decideSubmission(request, env, id);
      return apiError(405, "method_not_allowed", "Use GET or POST.");
    }
    if (sub === "changes" && id && parts.length === 3) {
      if (request.method === "POST") return decideChange(request, env, id);
      return apiError(405, "method_not_allowed", "Use POST.");
    }
  }
  return apiError(404, "not_found", "No route matches this path.");
}

// -------------------------------------------------------------------- pages ---

function esc(v: unknown): string {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

export async function suggestPage(request: Request, env: Env, url: URL): Promise<Response> {
  const lang: Language = siteLanguage(request, url);
  const theme = siteTheme(request);
  const found = await currentUser(request, env);
  const user = found ? found.user : null;
  const tr = (ar: string, en: string, fr: string) => (lang === "en" ? en : lang === "fr" ? fr : ar);
  let formHtml = "";
  if (!user) {
    formHtml = `<p>${esc(tr("تحتاج حسابًا مسجّلًا ومؤكد البريد لإضافة مصطلح.", "You need a registered account with a confirmed email to add a term.", "Vous avez besoin d’un compte inscrit avec e-mail confirmé."))}</p><p><a class="pv-btn" href="/login?next=%2Fsuggest">${esc(tr("تسجيل الدخول", "Sign in", "Se connecter"))}</a></p>`;
  } else {
    const account = await verifiedAccount(env, user.id);
    if (!account) {
      formHtml = `<p>${esc(tr("أكّد بريدك الإلكتروني من صفحة حسابك أولًا.", "Confirm your email on your account page first.", "Confirmez d’abord votre e-mail dans votre compte."))}</p><p><a class="pv-btn" href="/account">${esc(tr("حسابي", "My account", "Mon compte"))}</a></p>`;
    } else {
      formHtml = `
<form id="suggest-form" class="pv-card" style="display:grid;gap:.75rem;max-width:760px">
  <label>${esc(tr("الاسم بالعربية (مطلوب)", "Arabic name (required)", "Nom arabe (requis)"))}<input name="ar_label" required maxlength="200"></label>
  <label>English name<input name="en_label" maxlength="200" dir="ltr"></label>
  <label>Nom français<input name="fr_label" maxlength="200" dir="ltr"></label>
  <label>${esc(tr("التعريف بالعربية (مطلوب)", "Arabic definition (required)", "Définition arabe (requise)"))}<textarea name="ar_definition" required rows="4" maxlength="3000"></textarea></label>
  <label>English definition<textarea name="en_definition" rows="3" maxlength="3000" dir="ltr"></textarea></label>
  <label>Définition française<textarea name="fr_definition" rows="3" maxlength="3000" dir="ltr"></textarea></label>
  <label>${esc(tr("أعم (ابحث واختر حتى 5)", "Broader (search up to 5)", "Terme générique (jusqu’à 5)"))}<input name="broader_search" type="search" placeholder="${esc(tr("ابحث في المفاهيم…", "Search concepts…", "Chercher un concept…"))}"></label>
  <select name="broader_select" multiple size="4" aria-label="broader"></select>
  <label>${esc(tr("أضيق (ابحث واختر حتى 5)", "Narrower (search up to 5)", "Terme spécifique (jusqu’à 5)"))}<input name="narrower_search" type="search"></label>
  <select name="narrower_select" multiple size="4" aria-label="narrower"></select>
  <details><summary>${esc(tr("مصدر (اختياري)", "Source (optional)", "Source (facultatif)"))}</summary>
    <label>${esc(tr("عنوان المصدر", "Source title", "Titre"))}<input name="source_title" maxlength="300"></label>
    <label>URL<input name="source_url" type="url" maxlength="500" dir="ltr"></label>
    <label>${esc(tr("المؤلف", "Author", "Auteur"))}<input name="source_author" maxlength="200"></label>
    <label>${esc(tr("السنة", "Year", "Année"))}<input name="source_year" type="number" min="1400" max="2200"></label>
    <label>${esc(tr("ملاحظة", "Note", "Note"))}<input name="source_note" maxlength="500"></label>
  </details>
  <p>${esc(tr("يُرسل الاقتراح لقائمة المراجعة فقط، ولا يُنشر تلقائيًا أبدًا.", "The suggestion goes to the review queue only and is never published automatically.", "La suggestion va uniquement à la file de révision et n’est jamais publiée automatiquement."))}</p>
  <button class="pv-btn" type="submit">${esc(tr("إرسال للمراجعة", "Send for review", "Envoyer pour révision"))}</button>
  <div id="suggest-msg" role="status"></div>
</form>
<script>
(function(){
  var csrfMeta = document.querySelector('meta[name="sal-csrf"]');
  var csrf = csrfMeta ? csrfMeta.content : '';
  function post(path, body){ return fetch(path,{method:'POST',headers:{'content-type':'application/json','x-csrf-token':csrf},body:JSON.stringify(body)}).then(function(r){return r.json().then(function(d){return {ok:r.ok,status:r.status,data:d};});}); }
  function search(input, select){
    input.addEventListener('input', function(){
      var q = input.value.trim(); if(q.length < 2) return;
      fetch('/api/submissions/relations?q=' + encodeURIComponent(q)).then(function(r){return r.json();}).then(function(d){
        select.innerHTML = '';
        (d.items || []).forEach(function(it){ var o=document.createElement('option'); o.value=it.public_id; o.textContent=(it.title||it.public_id)+' — '+it.public_id; select.appendChild(o); });
      });
    });
  }
  var f=document.getElementById('suggest-form');
  if(!f) return;
  search(f.broader_search, f.broader_select);
  search(f.narrower_search, f.narrower_select);
  f.addEventListener('submit', function(e){
    e.preventDefault();
    function picked(sel){ return Array.prototype.slice.call(sel.selectedOptions).map(function(o){return o.value;}).slice(0,5); }
    var body = { ar_label:f.ar_label.value, en_label:f.en_label.value, fr_label:f.fr_label.value,
      ar_definition:f.ar_definition.value, en_definition:f.en_definition.value, fr_definition:f.fr_definition.value,
      broader_public_ids:picked(f.broader_select), narrower_public_ids:picked(f.narrower_select),
      source_title:f.source_title.value, source_url:f.source_url.value, source_author:f.source_author.value,
      source_year:f.source_year.value, source_note:f.source_note.value };
    var msg=document.getElementById('suggest-msg'); msg.textContent='…';
    post('/api/submissions', body).then(function(r){
      if(r.ok){ msg.textContent='أُرسل الاقتراح #'+r.data.id+' بحالة pending لقائمة المراجعة، ولم يُنشر.'; f.reset(); }
      else { msg.textContent=(r.data && r.data.error && r.data.error.message) || 'تعذّر الإرسال.'; }
    }).catch(function(){ msg.textContent='تعذّر الإرسال.'; });
  });
})();
</script>`;
    }
  }
  const body = `<div class="pv-wrap"><p class="pv-back-line"><a class="pv-back" href="/">← ${esc(tr("الرئيسية", "Home", "Accueil"))}</a></p>
  <h1>${esc(tr("أضف مصطلحًا", "Suggest a term", "Proposer un terme"))}</h1>
  <p class="pv-dek">${esc(tr("إذا لم تجد مصطلحًا في البحث، أضفه هنا. الاسم بالعربية والتعريف مطلوبان، وبقية اللغات اختيارية. يمر الطلب على مراجعة بشرية قبل أي نشر.", "If search does not have a term, add it here. Arabic name and definition are required; other languages are optional. A human reviews it before any publication.", "Si la recherche ne trouve pas un terme, ajoutez-le ici. Le nom arabe et la définition sont requis. Une révision humaine précède toute publication."))}</p>${formHtml}</div>`;
  const html = shell(lang, theme, tr("أضف مصطلحًا", "Suggest a term", "Proposer un terme"), body, "", MODE, "", "/suggest", user);
  return new Response(request.method === "HEAD" ? null : html, { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" } });
}

export async function reviewPage(request: Request, env: Env, url: URL): Promise<Response> {
  const lang: Language = siteLanguage(request, url);
  const theme = siteTheme(request);
  let allowed = false;
  let user = null as Awaited<ReturnType<typeof currentUser>> extends infer T ? (T extends { user: infer U } ? U | null : null) : null;
  if (requireOwner(request, env) === null) allowed = true;
  else {
    const found = await currentUser(request, env);
    user = found ? found.user : null;
    if (found) {
      const appt = await env.DB.prepare(
        "SELECT 1 AS x FROM reviewer_appointments WHERE user_id = ? AND revoked_at IS NULL"
      ).bind(found.user.id).first<{ x: number }>();
      allowed = Boolean(appt);
    }
  }
  if (!allowed) {
    const body = `<div class="pv-wrap"><h1>لوحة المراجعين</h1><p>هذه اللوحة للمالك والمراجعين المعيّنين فقط.</p><p><a class="pv-btn" href="/login?next=%2Freview">تسجيل الدخول</a></p></div>`;
    const page = shell(lang, theme, "لوحة المراجعين", body, "", MODE, "", "/review", user);
    return new Response(page, { status: 403, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
  }
  const body = `<div class="pv-wrap">
  <p class="pv-back-line"><a class="pv-back" href="/">← الرئيسية</a></p>
  <h1>لوحة المراجعين</h1>
  <p class="pv-dek">مراجعة اقتراحات المصطلحات وطلبات التغيير. كل قرار يُسجَّل باسم مراجع بشري، والقبول ينشئ مسودة غير منشورة فقط.</p>
  <section id="review-stats" class="pv-card" aria-live="polite"></section>
  <nav role="tablist" style="display:flex;gap:.5rem;flex-wrap:wrap;margin:1rem 0">
    <button type="button" class="pv-btn" data-review-tab="submissions">اقتراحات المصطلحات</button>
    <button type="button" class="pv-btn-ghost" data-review-tab="changes">طلبات التغيير</button>
  </nav>
  <div id="review-list"></div>
  <div id="review-detail"></div>
  <div id="review-msg" role="status"></div>
</div>
<script>
(function(){
  var csrfMeta=document.querySelector('meta[name="sal-csrf"]'); var csrf=csrfMeta?csrfMeta.content:'';
  var tab='submissions'; var items=[];
  function api(path, opts){ opts=opts||{}; opts.headers=Object.assign({'accept':'application/json','x-csrf-token':csrf},opts.headers||{}); if(opts.body && typeof opts.body!=='string'){opts.headers['content-type']='application/json'; opts.body=JSON.stringify(opts.body);} return fetch(path,opts).then(function(r){return r.json().then(function(d){return {ok:r.ok,status:r.status,data:d};});}); }
  function esc(v){ return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
  function loadStats(){ api('/api/review/dashboard').then(function(r){ if(!r.ok){document.getElementById('review-stats').textContent=(r.data&&r.data.error&&r.data.error.message)||'تعذّر التحميل';return;} var d=r.data.dashboard; document.getElementById('review-stats').innerHTML='<dl style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.75rem">'+
    '<div><dt>المستخدمون</dt><dd>'+d.users.total+' (مؤكدون: '+d.users.verified+')</dd></div><div><dt>المفاهيم المنشورة</dt><dd>'+d.concepts_published+'</dd></div><div><dt>اقتراحات قيد المراجعة</dt><dd>'+d.pending_submissions+'</dd></div><div><dt>طلبات تغيير</dt><dd>'+d.pending_change_requests+'</dd></div><div><dt>موثّق</dt><dd>'+d.trust.verified+'</dd></div><div><dt>يحتاج دليلًا</dt><dd>'+d.trust.needs_evidence+'</dd></div><div><dt>غير مؤكد</dt><dd>'+d.trust.unverified+'</dd></div><div><dt>مستبعد</dt><dd>'+d.trust.excluded+'</dd></div><div><dt>تقدم التدقيق</dt><dd>'+d.audit_progress_percent+'%</dd></div></dl>'; }); }
  function loadList(){ api('/api/review/queue?type='+tab+'&status=pending').then(function(r){ var box=document.getElementById('review-list'); if(!r.ok){box.textContent=(r.data&&r.data.error&&r.data.error.message)||'تعذّر التحميل';return;} items=r.data.items||[]; if(!items.length){box.innerHTML='<p class="muted">لا توجد طلبات معلّقة.</p>';return;} box.innerHTML=items.map(function(it){ if(tab==='changes') return '<article class="pv-card" style="margin:.6rem 0"><strong>طلب تغيير #'+it.id+'</strong> — '+esc(it.concept_title)+' ('+esc(it.concept_public_id)+')<div class="muted">'+esc(it.submitter_name)+' · '+esc(it.submitter_email)+' · '+esc(it.created_at)+'</div><p>'+esc(it.details)+'</p><div><label>ملاحظة <input data-note="'+it.id+'" maxlength="500"></label> <button type="button" data-change-accept="'+it.id+'">قبول</button> <button type="button" data-change-reject="'+it.id+'">رفض</button></div></article>'; return '<article class="pv-card" style="margin:.6rem 0"><strong>اقتراح #'+it.id+'</strong> — '+esc(it.ar_label)+(it.en_label?' / '+esc(it.en_label):'')+(it.fr_label?' / '+esc(it.fr_label):'')+'<div class="muted">'+esc(it.submitter_name)+' · '+esc(it.submitter_email)+' · '+esc(it.created_at)+'</div><p>'+esc(it.ar_definition)+'</p><div><button type="button" data-sub-open="'+it.id+'">فتح للمراجعة</button></div></article>'; }).join(''); }); }
  document.addEventListener('click', function(e){
    var tb=e.target.closest && e.target.closest('[data-review-tab]'); if(tb){ tab=tb.getAttribute('data-review-tab'); document.querySelectorAll('[data-review-tab]').forEach(function(b){b.className=b===tb?'pv-btn':'pv-btn-ghost';}); document.getElementById('review-detail').innerHTML=''; loadList(); return; }
    var open=e.target.closest && e.target.closest('[data-sub-open]'); if(open){ var it=items.filter(function(x){return String(x.id)===open.getAttribute('data-sub-open');})[0]; showDetail(it); return; }
    var ca=e.target.closest && e.target.closest('[data-change-accept]'); if(ca){ decideChange(ca.getAttribute('data-change-accept'),'accept'); return; }
    var cr=e.target.closest && e.target.closest('[data-change-reject]'); if(cr){ decideChange(cr.getAttribute('data-change-reject'),'reject'); return; }
    var btn=e.target.closest && e.target.closest('[data-sub-decide]'); if(btn){ decideSubmission(btn.getAttribute('data-sub-id'), btn.getAttribute('data-sub-decide')); return; }
  });
  function showDetail(it){ if(!it) return; var d=document.getElementById('review-detail'); d.innerHTML='<section class="pv-card" style="margin-top:1rem"><h2>اقتراح #'+it.id+'</h2>'+
    '<p><strong>عربي:</strong> '+esc(it.ar_label)+' — '+esc(it.ar_definition)+'</p><p><strong>English:</strong> '+esc(it.en_label||'—')+' — '+esc(it.en_definition||'—')+'</p><p><strong>Français:</strong> '+esc(it.fr_label||'—')+' — '+esc(it.fr_definition||'—')+'</p>'+
    '<p><strong>أعم/أضيق:</strong> '+esc(it.broader_json||'[]')+' / '+esc(it.narrower_json||'[]')+'</p><p><strong>المصدر:</strong> '+esc(it.source_title||'—')+' '+esc(it.source_url||'')+'</p>'+
    '<label>ملاحظة المراجعة <input id="decision-note" maxlength="500"></label>'+
    '<div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.5rem"><button type="button" class="pv-btn" data-sub-decide="accept_edit" data-sub-id="'+it.id+'">قبول مع تعديل</button>'+
    '<button type="button" class="pv-btn-ghost" data-sub-decide="merge" data-sub-id="'+it.id+'">دمج مع مفهوم موجود</button>'+
    '<button type="button" class="pv-btn-ghost" data-sub-decide="reject" data-sub-id="'+it.id+'">رفض</button></div>'+
    '<p class="muted">للدمج اكتب رمز المفهوم (SAL-CON-…) في حقل ملاحظة الدمج أدناه.</p><label>رمز مفهوم الدمج <input id="merge-public-id" placeholder="SAL-CON-000001" dir="ltr"></label></section>'; d.scrollIntoView({behavior:'smooth'}); }
  function decideSubmission(id, action){ var note=(document.getElementById('decision-note')||{}).value||''; var body={action:action,note:note}; if(action==='merge'){ body.merged_concept_public_id=(document.getElementById('merge-public-id')||{}).value||''; } var msg=document.getElementById('review-msg'); api('/api/review/submissions/'+id,{method:'POST',body:body}).then(function(r){ msg.textContent=r.ok?('تم تسجيل القرار: '+r.data.status+' (أحداث مراجعة: '+r.data.review_events+')'):((r.data&&r.data.error&&r.data.error.message)||'فشل'); document.getElementById('review-detail').innerHTML=''; loadStats(); loadList(); }); }
  function decideChange(id, action){ var input=document.querySelector('[data-note="'+id+'"]'); var note=input?input.value:''; api('/api/review/changes/'+id+'/decide',{method:'POST',body:{action:action,note:note}}).then(function(r){ document.getElementById('review-msg').textContent=r.ok?'تم تسجيل القرار.':((r.data&&r.data.error&&r.data.error.message)||'فشل'); loadStats(); loadList(); }); }
  loadStats(); loadList();
})();
</script>`;
  const page = shell(lang, theme, "لوحة المراجعين", body, "", MODE, "", "/review", user);
  return new Response(request.method === "HEAD" ? null : page, { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" } });
}
