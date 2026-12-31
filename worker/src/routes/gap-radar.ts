// Gap Radar for the knowledge base (admin-only, D1 + sitemap snapshot).
// Every number below is read from D1 or from the live sitemap snapshot.
// No AI, no model, no invented topics, no external API.

import { currentUser } from "../lib/accounts";
import { apiError } from "../lib/responses";
import { snap } from "../lib/snapshot-read";
import {
  compareSitemapSets,
  computeLanguageGaps,
  computeRelationGaps,
  csvEscape,
  nearestConcept,
  type GapConceptRow,
  type GapTextRow,
  type NearestConceptLabelRow,
  type RelationEdgeRow
} from "../lib/gap-rules";
import type { Env } from "../types";

function safeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

function ownerHeaderOk(request: Request, env: Env): boolean {
  if (!env.OWNER_TOKEN) return false;
  const header = request.headers.get("authorization") ?? "";
  const [scheme, token] = header.split(" ");
  if (!scheme || scheme.toLowerCase() !== "bearer" || !token) return false;
  return safeEqual(token, env.OWNER_TOKEN);
}

export async function gapAdminAllowed(request: Request, env: Env): Promise<boolean> {
  if (ownerHeaderOk(request, env)) return true;
  try {
    const found = await currentUser(request, env);
    if (!found) return false;
    return found.user.role === "owner" || found.user.role === "editor";
  } catch {
    return false;
  }
}

function deniedResponse(): Response {
  return new Response(
    `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>رادار الفجوات</title></head><body><h1>رادار الفجوات</h1><p>هذه الصفحة للمشرفين والمالك فقط.</p></body></html>`,
    {
      status: 403,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "x-robots-tag": "noindex, nofollow",
        "cache-control": "no-store"
      }
    }
  );
}

export async function handleGapRadarPage(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return apiError(405, "method_not_allowed", "Use GET.");
  }
  if (!(await gapAdminAllowed(request, env))) return deniedResponse();
  if (!env.ASSETS) return apiError(404, "not_found", "Admin assets are not available.");
  const assetUrl = new URL("/admin/gap-radar.html", url.origin);
  const response = await env.ASSETS.fetch(new Request(assetUrl.toString(), { method: "GET", headers: request.headers }));
  const headers = new Headers(response.headers);
  headers.set("x-robots-tag", "noindex, nofollow");
  headers.set("cache-control", "no-store");
  return new Response(request.method === "HEAD" ? null : response.body, { status: response.status, headers });
}

interface Row {
  [key: string]: unknown;
}
const n = (value: unknown): number => Number(value ?? 0) || 0;
const s = (value: unknown): string => (typeof value === "string" ? value : value == null ? "" : String(value));

async function allRows<T extends Row = Row>(env: Env, sql: string): Promise<T[]> {
  return (await env.DB.prepare(sql).all<T>()).results ?? [];
}

export interface GapItem {
  id: string;
  type: string;
  subtype: string;
  lang: string | null;
  languages: string[];
  title: string;
  public_id: string;
  url: string;
  impact: number;
  numbers: Record<string, number | string | null>;
  detail: Record<string, unknown>;
}

export const GAP_TYPES = [
  "language",
  "relation_orphan",
  "relation_isolated",
  "relation_component",
  "trust_ai_draft_no_source",
  "trust_source_missing_metadata",
  "trust_rights_pending",
  "zero_query",
  "sitemap_missing",
  "sitemap_stale"
] as const;

function emptyCounts(): Record<string, number> {
  return Object.fromEntries(GAP_TYPES.map((type) => [type, 0]));
}

function sortGaps(items: GapItem[]): GapItem[] {
  return items.sort((a, b) => b.impact - a.impact || a.type.localeCompare(b.type) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
}

function filterGaps(items: GapItem[], type: string, lang: string): GapItem[] {
  return items.filter((gap) => {
    if (type && type !== "all" && gap.type !== type) return false;
    if (lang && lang !== "all") {
      if (!(gap.lang === lang || gap.languages.includes(lang))) return false;
    }
    return true;
  });
}

async function buildReport(env: Env) {
  // Same counters as /api/stats (snapshot-build.ts) so the two never disagree.
  const statRows = await allRows(
    env,
    `SELECT
       (SELECT COUNT(*) FROM concepts WHERE lifecycle_state = 'published') AS concepts_published,
       (SELECT COUNT(*) FROM concepts WHERE lifecycle_state = 'draft') AS concepts_draft,
       (SELECT COUNT(*) FROM labels WHERE status = 'approved' AND published_at IS NOT NULL) AS labels_published,
       (SELECT COUNT(*) FROM statements WHERE status = 'approved' AND published_at IS NOT NULL) AS statements_published,
       (SELECT COUNT(*) FROM statements WHERE status = 'approved' AND published_at IS NOT NULL AND authorship_type = 'ai_draft') AS statements_ai_draft_published,
       (SELECT COUNT(*) FROM relations WHERE status = 'approved') AS relations_approved,
       (SELECT COUNT(*) FROM relations WHERE status = 'draft') AS relations_draft,
       (SELECT COUNT(*) FROM sources WHERE merged_into_source_id IS NULL) AS sources`
  );
  const sr = statRows[0] ?? {};
  const stats = {
    concepts_published: n(sr.concepts_published),
    concepts_draft: n(sr.concepts_draft),
    labels_published: n(sr.labels_published),
    statements_published: n(sr.statements_published),
    statements_ai_draft_published: n(sr.statements_ai_draft_published),
    relations_approved: n(sr.relations_approved),
    relations_draft: n(sr.relations_draft),
    sources_published: n(sr.sources)
  };

  const conceptRows = await allRows(
    env,
    `SELECT id, public_id, canonical_url, page_title, updated_at
     FROM concepts WHERE lifecycle_state = 'published' ORDER BY public_id`
  );
  const concepts: GapConceptRow[] = conceptRows.map((row) => ({
    id: n(row.id),
    public_id: s(row.public_id),
    canonical_url: s(row.canonical_url) || `/c/${s(row.public_id)}`,
    page_title: s(row.page_title),
    updated_at: s(row.updated_at)
  }));
  const conceptById = new Map(concepts.map((c) => [c.id, c]));

  const labelRows = await allRows(
    env,
    `SELECT l.concept_id, l.lang, l.text, l.label_type
     FROM labels l JOIN concepts c ON c.id = l.concept_id
     WHERE c.lifecycle_state = 'published'
       AND l.label_type IN ('preferred', 'alternative')
       AND l.status = 'approved' AND l.published_at IS NOT NULL
     ORDER BY l.concept_id, l.lang, l.label_type, l.id`
  );
  const preferredLabels: GapTextRow[] = labelRows
    .filter((row) => s(row.label_type) === "preferred")
    .map((row) => ({ concept_id: n(row.concept_id), lang: s(row.lang), text: s(row.text) }));
  const nearestRows: NearestConceptLabelRow[] = labelRows
    .map((row) => {
      const concept = conceptById.get(n(row.concept_id));
      if (!concept) return null;
      return {
        concept_id: concept.id,
        public_id: concept.public_id,
        canonical_url: concept.canonical_url,
        title: concept.page_title,
        lang: s(row.lang),
        text: s(row.text)
      };
    })
    .filter((row): row is NearestConceptLabelRow => Boolean(row));

  const defRows = await allRows(
    env,
    `SELECT st.concept_id, st.lang, st.text
     FROM statements st JOIN concepts c ON c.id = st.concept_id
     WHERE c.lifecycle_state = 'published'
       AND st.statement_type = 'definition'
       AND st.status = 'approved' AND st.published_at IS NOT NULL
     ORDER BY st.concept_id, st.lang, st.id`
  );
  const definitions: GapTextRow[] = defRows.map((row) => ({
    concept_id: n(row.concept_id),
    lang: s(row.lang),
    text: s(row.text)
  }));

  const languageItems = computeLanguageGaps(concepts, preferredLabels, definitions);

  const relationRows = await allRows(
    env,
    `SELECT r.from_concept_id, r.to_concept_id, r.relation_type
     FROM relations r
     JOIN concepts a ON a.id = r.from_concept_id AND a.lifecycle_state = 'published'
     JOIN concepts b ON b.id = r.to_concept_id AND b.lifecycle_state = 'published'
     WHERE r.status = 'approved'
     ORDER BY r.from_concept_id, r.to_concept_id, r.relation_type`
  );
  const edges: RelationEdgeRow[] = relationRows.map((row) => ({
    from_concept_id: n(row.from_concept_id),
    to_concept_id: n(row.to_concept_id),
    relation_type: s(row.relation_type)
  }));
  const relationGaps = computeRelationGaps(concepts, edges);

  const aiRows = await allRows(
    env,
    `SELECT st.id AS statement_id, st.lang, st.status, st.concept_id,
            c.public_id, c.canonical_url, c.page_title, c.lifecycle_state
     FROM statements st JOIN concepts c ON c.id = st.concept_id
     WHERE st.authorship_type = 'ai_draft'
       AND NOT EXISTS (SELECT 1 FROM statement_evidence ev WHERE ev.statement_id = st.id)
     ORDER BY c.public_id, st.id`
  );

  const sourceRows = await allRows(
    env,
    `SELECT so.id, so.public_id, so.title, so.year, so.identifier, so.author_agent_id, so.url,
            au.display_name AS author_name
     FROM sources so LEFT JOIN agents au ON au.id = so.author_agent_id
     WHERE so.merged_into_source_id IS NULL
     ORDER BY so.public_id`
  );

  const rightsRows = await allRows(
    env,
    `SELECT ra.id, ra.source_id, ra.use_type, ra.decision,
            so.public_id AS source_public_id, so.title AS source_title
     FROM rights_assessments ra JOIN sources so ON so.id = ra.source_id
     WHERE ra.decision = 'pending' AND so.merged_into_source_id IS NULL
     ORDER BY so.public_id, ra.use_type, ra.id`
  );

  let zeroRows: Row[] = [];
  try {
    zeroRows = await allRows(
      env,
      `SELECT id, query_normalized, query_display, lang, zero_count, first_seen, last_seen
       FROM search_zero_logs ORDER BY zero_count DESC, last_seen DESC, query_normalized ASC`
    );
  } catch {
    zeroRows = [];
  }

  const snapshot = await snap(env);
  const sitemapIds = snapshot ? snapshot.concepts.map((c) => c.public_id) : [];
  const sitemapComparison = compareSitemapSets(concepts.map((c) => c.public_id), sitemapIds);
  const snapshotConcepts = new Map((snapshot?.concepts ?? []).map((c) => [c.public_id, c]));

  const gaps: GapItem[] = [];
  for (const item of languageItems) {
    const missingLangs = item.missing.map((m) => m.lang);
    gaps.push({
      id: `language:${item.public_id}`,
      type: "language",
      subtype: item.missing_count === 1 ? `missing_${item.missing[0]!.lang}` : "missing_multiple",
      lang: missingLangs.length === 1 ? missingLangs[0]! : null,
      languages: missingLangs,
      title: item.title,
      public_id: item.public_id,
      url: item.canonical_url,
      impact: item.impact,
      numbers: {
        impact: item.impact,
        missing_count: item.missing_count,
        missing_labels: item.missing_label_count,
        missing_definitions: item.missing_definition_count
      },
      detail: { missing: item.missing }
    });
  }
  for (const item of relationGaps.orphans) {
    gaps.push({
      id: `relation_orphan:${item.public_id}`,
      type: "relation_orphan",
      subtype: "zero_relations",
      lang: null,
      languages: [],
      title: item.title,
      public_id: item.public_id,
      url: item.canonical_url,
      impact: 1,
      numbers: { degree: 0 },
      detail: { degree: 0 }
    });
  }
  for (const item of relationGaps.isolated) {
    gaps.push({
      id: `relation_isolated:${item.public_id}`,
      type: "relation_isolated",
      subtype: "one_relation",
      lang: null,
      languages: [],
      title: item.title,
      public_id: item.public_id,
      url: item.canonical_url,
      impact: 1,
      numbers: { degree: item.degree },
      detail: { degree: item.degree }
    });
  }
  for (const item of relationGaps.components) {
    gaps.push({
      id: `relation_component:${item.id}`,
      type: "relation_component",
      subtype: "disconnected_group",
      lang: null,
      languages: [],
      title: item.members.map((m) => m.title).slice(0, 3).join(" · "),
      public_id: item.members[0]?.public_id ?? "",
      url: item.members[0]?.canonical_url ?? "",
      impact: item.impact,
      numbers: { size: item.size, edges: item.edges },
      detail: { members: item.members }
    });
  }
  for (const row of aiRows) {
    const publicId = s(row.public_id);
    gaps.push({
      id: `trust_ai_draft_no_source:${n(row.statement_id)}`,
      type: "trust_ai_draft_no_source",
      subtype: "ai_draft_without_evidence",
      lang: s(row.lang) || null,
      languages: s(row.lang) ? [s(row.lang)] : [],
      title: s(row.page_title) || publicId,
      public_id: publicId,
      url: s(row.canonical_url) || `/c/${publicId}`,
      impact: 1,
      numbers: { statement_id: n(row.statement_id), statement_status: s(row.status) },
      detail: { statement_id: n(row.statement_id), statement_status: s(row.status), concept_state: s(row.lifecycle_state) }
    });
  }
  let missingAuthor = 0;
  let missingYear = 0;
  let missingIdentifier = 0;
  for (const row of sourceRows) {
    const missing: string[] = [];
    if (!s(row.author_agent_id) || !s(row.author_name).trim()) missing.push("author");
    if (row.year === null || row.year === undefined || s(row.year) === "") missing.push("year");
    if (!s(row.identifier).trim()) missing.push("identifier");
    if (!missing.length) continue;
    if (missing.includes("author")) missingAuthor += 1;
    if (missing.includes("year")) missingYear += 1;
    if (missing.includes("identifier")) missingIdentifier += 1;
    const publicId = s(row.public_id);
    gaps.push({
      id: `trust_source_missing_metadata:${publicId}`,
      type: "trust_source_missing_metadata",
      subtype: missing.length === 1 ? `missing_${missing[0]}` : "missing_multiple",
      lang: null,
      languages: [],
      title: s(row.title) || publicId,
      public_id: publicId,
      url: `/sources/${publicId}`,
      impact: missing.length,
      numbers: { missing_fields: missing.length },
      detail: { missing }
    });
  }
  for (const row of rightsRows) {
    const sourcePublicId = s(row.source_public_id);
    gaps.push({
      id: `trust_rights_pending:${n(row.id)}`,
      type: "trust_rights_pending",
      subtype: "pending_rights",
      lang: null,
      languages: [],
      title: s(row.source_title) || sourcePublicId || `source:${n(row.source_id)}`,
      public_id: sourcePublicId,
      url: sourcePublicId ? `/sources/${sourcePublicId}` : "",
      impact: 1,
      numbers: { rights_id: n(row.id), decision: "pending" },
      detail: { rights_id: n(row.id), source_id: n(row.source_id), use_type: s(row.use_type) }
    });
  }
  for (const row of zeroRows) {
    const queryDisplay = s(row.query_display);
    const queryNormalized = s(row.query_normalized);
    const nearest = nearestConcept(queryNormalized, nearestRows);
    const langVal = s(row.lang);
    gaps.push({
      id: `zero_query:${queryNormalized}:${langVal}`,
      type: "zero_query",
      subtype: nearest ? "nearest_concept_found" : "nearest_concept_none",
      lang: langVal === "und" ? null : langVal,
      languages: langVal === "und" ? [] : [langVal],
      title: queryDisplay,
      public_id: nearest?.public_id ?? "",
      url: nearest?.canonical_url ?? "",
      impact: n(row.zero_count),
      numbers: { zero_count: n(row.zero_count) },
      detail: {
        query_normalized: queryNormalized,
        lang: langVal,
        first_seen: s(row.first_seen),
        last_seen: s(row.last_seen),
        nearest_concept: nearest
      }
    });
  }
  for (const publicId of sitemapComparison.missing) {
    const concept = concepts.find((c) => c.public_id === publicId);
    gaps.push({
      id: `sitemap_missing:${publicId}`,
      type: "sitemap_missing",
      subtype: "published_not_in_sitemap",
      lang: null,
      languages: [],
      title: concept?.page_title || publicId,
      public_id: publicId,
      url: concept?.canonical_url || `/c/${publicId}`,
      impact: 1,
      numbers: { in_sitemap: 0 },
      detail: { in_sitemap: false }
    });
  }
  for (const publicId of sitemapComparison.stale) {
    const snapConcept = snapshotConcepts.get(publicId);
    gaps.push({
      id: `sitemap_stale:${publicId}`,
      type: "sitemap_stale",
      subtype: "in_sitemap_not_published",
      lang: null,
      languages: [],
      title: snapConcept?.page_title || publicId,
      public_id: publicId,
      url: `/c/${publicId}`,
      impact: 1,
      numbers: { published: 0 },
      detail: { published: false }
    });
  }
  sortGaps(gaps);

  const countsByType = emptyCounts();
  for (const gap of gaps) countsByType[gap.type] = (countsByType[gap.type] ?? 0) + 1;

  const summary = {
    total_gaps: gaps.length,
    total_impact: gaps.reduce((sum, gap) => sum + gap.impact, 0),
    counts_by_type: countsByType,
    language_concepts: countsByType.language ?? 0,
    language_missing_slots: languageItems.reduce((sum, item) => sum + item.impact, 0),
    language_missing_labels: languageItems.reduce((sum, item) => sum + item.missing_label_count, 0),
    language_missing_definitions: languageItems.reduce((sum, item) => sum + item.missing_definition_count, 0),
    relation_orphans: relationGaps.orphans.length,
    relation_isolated: relationGaps.isolated.length,
    relation_components: relationGaps.components.length,
    relation_edges_published: edges.length,
    trust_ai_draft_no_source: aiRows.length,
    trust_sources_missing_metadata: countsByType.trust_source_missing_metadata ?? 0,
    trust_source_missing_author: missingAuthor,
    trust_source_missing_year: missingYear,
    trust_source_missing_identifier: missingIdentifier,
    trust_rights_pending: rightsRows.length,
    zero_queries: zeroRows.length,
    zero_query_hits: zeroRows.reduce((sum, row) => sum + n(row.zero_count), 0),
    sitemap_published_missing: sitemapComparison.missing.length,
    sitemap_stale: sitemapComparison.stale.length
  };

  return {
    generated_at: new Date().toISOString(),
    stats,
    summary,
    gaps,
    sources: {
      database: "D1",
      sitemap_snapshot_built_at: snapshot?.built_at ?? null,
      zero_log_table: "search_zero_logs"
    }
  };
}

function csvFor(items: GapItem[]): string {
  const header = ["type", "subtype", "lang", "title", "public_id", "url", "impact", "numbers_json", "detail_json"];
  const lines = [header.join(",")];
  for (const gap of items) {
    lines.push([
      csvEscape(gap.type),
      csvEscape(gap.subtype),
      csvEscape(gap.lang ?? ""),
      csvEscape(gap.title),
      csvEscape(gap.public_id),
      csvEscape(gap.url),
      csvEscape(gap.impact),
      csvEscape(JSON.stringify(gap.numbers)),
      csvEscape(JSON.stringify(gap.detail))
    ].join(","));
  }
  return lines.join("\r\n") + "\r\n";
}

export async function handleGapRadarApi(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return apiError(405, "method_not_allowed", "Use GET.");
  }
  if (!(await gapAdminAllowed(request, env))) {
    const response = apiError(403, "forbidden", "Gap Radar is for the owner and editors only.");
    const headers = new Headers(response.headers);
    headers.set("x-robots-tag", "noindex, nofollow");
    headers.set("cache-control", "no-store");
    return new Response(request.method === "HEAD" ? null : response.body, { status: 403, headers });
  }
  const type = (url.searchParams.get("type") ?? "all").trim();
  const lang = (url.searchParams.get("lang") ?? "all").trim();
  const wantsCsv = url.searchParams.get("format") === "csv" || url.pathname.endsWith(".csv");
  let report: Awaited<ReturnType<typeof buildReport>>;
  try {
    report = await buildReport(env);
  } catch (error) {
    return apiError(500, "gap_radar_failed", "Gap Radar could not read its data.", {
      reason: error instanceof Error ? error.message : "unknown"
    });
  }
  const filtered = filterGaps(report.gaps, type, lang);
  if (wantsCsv) {
    const day = new Date().toISOString().slice(0, 10);
    const body = request.method === "HEAD" ? null : csvFor(filtered);
    return new Response(body, {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="gap-radar-${day}.csv"`,
        "cache-control": "no-store",
        "x-robots-tag": "noindex, nofollow"
      }
    });
  }
  const payload = JSON.stringify({
    generated_at: report.generated_at,
    stats: report.stats,
    summary: report.summary,
    filters: { type, lang },
    filtered_count: filtered.length,
    filtered_impact: filtered.reduce((sum, gap) => sum + gap.impact, 0),
    gaps: filtered,
    counts_by_type: report.summary.counts_by_type,
    sources: report.sources
  });
  return new Response(request.method === "HEAD" ? null : payload, {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow"
    }
  });
}
