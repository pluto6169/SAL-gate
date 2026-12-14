import { renderAtlasPage, type AtlasData, type AtlasEdge, type AtlasNode } from "../lib/atlas";
import type { Env } from "../types";

const LANGS = new Set(["ar", "en", "fr"]);
export const MAX_NEIGHBORS = 24;
const DEFAULT_LIMIT = MAX_NEIGHBORS;

interface ConceptRow {
  id: number;
  public_id: string;
  canonical_url: string;
  page_title: string;
  concept_class: string;
  lifecycle_state: string;
}

interface EdgeRow {
  id: number;
  relation_type: string;
  from_concept_id: number;
  to_concept_id: number;
  from_public_id: string;
  from_url: string;
  to_public_id: string;
  to_url: string;
}

function emptyData(lang: string): AtlasData {
  return {
    focus: null,
    nodes: [],
    edges: [],
    types: [],
    schemes: [],
    relation: "",
    branch: "",
    lang,
    shown: 0,
    total: 0,
    limit: DEFAULT_LIMIT
  };
}

async function focusConcept(env: Env, value: string): Promise<ConceptRow | null> {
  if (/^SAL-CON-[0-9]{6}$/i.test(value)) {
    return env.DB.prepare(
      `SELECT id, public_id, canonical_url, page_title, concept_class, lifecycle_state
       FROM concepts WHERE public_id = ? AND lifecycle_state = 'published'`
    )
      .bind(value.toUpperCase())
      .first<ConceptRow>();
  }

  const byLabel = await env.DB.prepare(
    `SELECT c.id, c.public_id, c.canonical_url, c.page_title, c.concept_class, c.lifecycle_state
     FROM labels l
     JOIN concepts c ON c.id = l.concept_id
     WHERE l.status = 'approved' AND l.published_at IS NOT NULL
       AND c.lifecycle_state = 'published'
       AND (l.text = ? OR l.text LIKE ?)
     ORDER BY CASE WHEN l.text = ? THEN 0 ELSE 1 END,
              CASE l.lang WHEN 'ar' THEN 0 WHEN 'en' THEN 1 ELSE 2 END
     LIMIT 1`
  )
    .bind(value, `%${value}%`, value)
    .first<ConceptRow>();

  return byLabel ?? null;
}

async function busiestConcept(env: Env): Promise<ConceptRow | null> {
  return env.DB.prepare(
    `SELECT c.id, c.public_id, c.canonical_url, c.page_title, c.concept_class, c.lifecycle_state
     FROM concepts c
     LEFT JOIN relations r
       ON r.status = 'approved' AND (r.from_concept_id = c.id OR r.to_concept_id = c.id)
     WHERE c.lifecycle_state = 'published'
     GROUP BY c.id
     ORDER BY COUNT(r.id) DESC, c.public_id
     LIMIT 1`
  ).first<ConceptRow>();
}

async function loadNodeDetails(
  env: Env,
  ids: number[],
  lang: string
): Promise<Map<number, { titles: Array<{ lang: string; text: string }>; definitions: Array<{ lang: string; text: string }> }>> {
  const details = new Map<
    number,
    { titles: Array<{ lang: string; text: string }>; definitions: Array<{ lang: string; text: string }> }
  >();
  if (!ids.length) return details;
  const placeholders = ids.map(() => "?").join(", ");

  const labels = await env.DB.prepare(
    `SELECT concept_id, lang, text FROM labels
     WHERE concept_id IN (${placeholders})
       AND label_type = 'preferred'
       AND status = 'approved'
       AND published_at IS NOT NULL
     ORDER BY CASE lang WHEN ? THEN 0 WHEN 'ar' THEN 1 WHEN 'en' THEN 2 ELSE 3 END`
  )
    .bind(...ids, lang)
    .all<{ concept_id: number; lang: string; text: string }>();

  const statements = await env.DB.prepare(
    `SELECT concept_id, lang, text FROM statements
     WHERE concept_id IN (${placeholders})
       AND statement_type = 'definition'
       AND status = 'approved'
       AND published_at IS NOT NULL
       AND authorship_type <> 'ai_draft'
     ORDER BY CASE lang WHEN ? THEN 0 WHEN 'ar' THEN 1 WHEN 'en' THEN 2 ELSE 3 END`
  )
    .bind(...ids, lang)
    .all<{ concept_id: number; lang: string; text: string }>();

  for (const id of ids) details.set(id, { titles: [], definitions: [] });
  for (const row of labels.results) details.get(row.concept_id)?.titles.push({ lang: row.lang, text: row.text });
  for (const row of statements.results)
    details.get(row.concept_id)?.definitions.push({ lang: row.lang, text: row.text });

  return details;
}

export async function loadAtlas(env: Env, url: URL): Promise<AtlasData> {
  const langParam = url.searchParams.get("lang");
  const lang = langParam && LANGS.has(langParam) ? langParam : "ar";
  const data = emptyData(lang);

  const relationFilter = url.searchParams.get("relation")?.trim() ?? "";
  const branchFilter = url.searchParams.get("branch")?.trim() ?? "";
  data.relation = relationFilter;
  data.branch = branchFilter;

  const limitParam = Number(url.searchParams.get("limit") ?? DEFAULT_LIMIT);
  data.limit =
    Number.isFinite(limitParam) && limitParam > 0
      ? Math.min(Math.floor(limitParam), MAX_NEIGHBORS)
      : DEFAULT_LIMIT;

  const typeRows = await env.DB.prepare(
    `SELECT code, label FROM relation_types WHERE is_active = 1`
  ).all<{ code: string; label: string }>();
  const typeOrder = [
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
  ];
  const allTypes = typeRows.results
    .slice()
    .sort((left, right) => {
      const a = typeOrder.indexOf(left.code);
      const b = typeOrder.indexOf(right.code);
      return (a === -1 ? 99 : a) - (b === -1 ? 99 : b) || left.code.localeCompare(right.code);
    });
  // The legend lists the fixed catalog types plus any custom type used in the graph.
  const knownTypes = allTypes.filter((type) => typeOrder.includes(type.code));

  const schemes = await env.DB.prepare(
    `SELECT code, title FROM knowledge_schemes WHERE deleted_at IS NULL ORDER BY title`
  ).all<{ code: string; title: string }>();
  data.schemes = schemes.results;

  let schemeId: number | null = null;
  if (branchFilter) {
    const scheme = await env.DB.prepare(
      `SELECT id FROM knowledge_schemes WHERE code = ? AND deleted_at IS NULL`
    )
      .bind(branchFilter)
      .first<{ id: number }>();
    if (!scheme) {
      data.branch = "";
    } else {
      schemeId = scheme.id;
    }
  }

  const focusValue = url.searchParams.get("focus")?.trim() ?? "";
  const focusRow = focusValue ? await focusConcept(env, focusValue) : await busiestConcept(env);
  if (!focusRow) return data;

  const branchClause = `AND (? IS NULL OR EXISTS (
      SELECT 1 FROM concept_placements p
      JOIN knowledge_nodes n ON n.id = p.node_id AND n.deleted_at IS NULL
      WHERE p.concept_id = CASE WHEN r.from_concept_id = ? THEN r.to_concept_id ELSE r.from_concept_id END
        AND n.scheme_id = ?
    ))`;

  const countRow = await env.DB.prepare(
    `SELECT COUNT(DISTINCT CASE WHEN r.from_concept_id = ? THEN r.to_concept_id ELSE r.from_concept_id END) AS total
     FROM relations r
     JOIN concepts f ON f.id = r.from_concept_id AND f.lifecycle_state = 'published'
     JOIN concepts t ON t.id = r.to_concept_id AND t.lifecycle_state = 'published'
     WHERE r.status = 'approved'
       AND (r.from_concept_id = ? OR r.to_concept_id = ?)
       AND (? IS NULL OR r.relation_type = ?)
       ${branchClause}`
  )
    .bind(
      focusRow.id,
      focusRow.id,
      focusRow.id,
      relationFilter || null,
      relationFilter || null,
      schemeId,
      focusRow.id,
      schemeId
    )
    .first<{ total: number }>();

  const total = Number(countRow?.total ?? 0);

  const edges = await env.DB.prepare(
    `SELECT r.id, r.relation_type, r.from_concept_id, r.to_concept_id,
            f.public_id AS from_public_id, f.canonical_url AS from_url,
            t.public_id AS to_public_id, t.canonical_url AS to_url
     FROM relations r
     JOIN concepts f ON f.id = r.from_concept_id AND f.lifecycle_state = 'published'
     JOIN concepts t ON t.id = r.to_concept_id AND t.lifecycle_state = 'published'
     WHERE r.status = 'approved'
       AND (r.from_concept_id = ? OR r.to_concept_id = ?)
       AND (? IS NULL OR r.relation_type = ?)
       ${branchClause}
     ORDER BY r.relation_type, r.id
     LIMIT 200`
  )
    .bind(
      focusRow.id,
      focusRow.id,
      relationFilter || null,
      relationFilter || null,
      schemeId,
      focusRow.id,
      schemeId
    )
    .all<EdgeRow>();

  const neighborIds: number[] = [];
  const neighborSet = new Set<number>();
  for (const edge of edges.results) {
    const other = edge.from_concept_id === focusRow.id ? edge.to_concept_id : edge.from_concept_id;
    if (other === focusRow.id || neighborSet.has(other)) continue;
    if (neighborIds.length >= data.limit) continue;
    neighborSet.add(other);
    neighborIds.push(other);
  }

  const typeByCode = new Map(allTypes.map((type) => [type.code, type.label]));
  const relevantEdges: EdgeRow[] = edges.results.filter((edge) => {
    const other = edge.from_concept_id === focusRow.id ? edge.to_concept_id : edge.from_concept_id;
    return neighborSet.has(other);
  });

  const ids = [focusRow.id, ...neighborIds];
  const details = await loadNodeDetails(env, ids, lang);
  const placeholders = ids.map(() => "?").join(", ");
  const degreeRows = await env.DB.prepare(
    `SELECT concept_id, COUNT(*) AS n FROM (
       SELECT from_concept_id AS concept_id FROM relations
       WHERE status = 'approved' AND from_concept_id IN (${placeholders})
       UNION ALL
       SELECT to_concept_id AS concept_id FROM relations
       WHERE status = 'approved' AND to_concept_id IN (${placeholders})
     ) GROUP BY concept_id`
  )
    .bind(...ids, ...ids)
    .all<{ concept_id: number; n: number }>();
  const degrees = new Map(degreeRows.results.map((row) => [row.concept_id, Number(row.n)]));

  const buildNode = (row: { id: number; public_id: string; canonical_url: string; page_title: string; lifecycle_state: string }, isFocus: boolean): AtlasNode => {
    const detail = details.get(row.id);
    const title = detail?.titles[0];
    const definition = detail?.definitions[0];
    return {
      public_id: row.public_id,
      canonical_url: row.canonical_url,
      title: title?.text ?? row.page_title,
      title_lang: title?.lang ?? "ar",
      definition: definition?.text ?? null,
      definition_lang: definition?.lang ?? "ar",
      state: row.lifecycle_state,
      degree: degrees.get(row.id) ?? 0,
      is_focus: isFocus
    };
  };

  data.focus = buildNode(focusRow, true);

  const neighborRows = await env.DB.prepare(
    `SELECT id, public_id, canonical_url, page_title, lifecycle_state FROM concepts
     WHERE id IN (${neighborIds.map(() => "?").join(", ")})`
  )
    .bind(...neighborIds)
    .all<ConceptRow>();
  const byId = new Map(neighborRows.results.map((row) => [row.id, row]));

  data.nodes = [data.focus];
  for (const id of neighborIds) {
    const row = byId.get(id);
    if (row) data.nodes.push(buildNode(row, false));
  }

  const titleById = new Map(data.nodes.map((node) => [node.public_id, node.title]));
  data.edges = relevantEdges.map<AtlasEdge>((edge) => ({
    id: edge.id,
    type: edge.relation_type,
    from: edge.from_public_id,
    to: edge.to_public_id,
    from_title: titleById.get(edge.from_public_id) ?? edge.from_public_id,
    to_title: titleById.get(edge.to_public_id) ?? edge.to_public_id
  }));

  const usedCodes = [...new Set(data.edges.map((edge) => edge.type))];
  const legendTypes = knownTypes.slice();
  for (const code of usedCodes) {
    if (!legendTypes.some((type) => type.code === code)) {
      legendTypes.push({ code, label: typeByCode.get(code) ?? code });
    }
  }
  data.types = legendTypes.map((type) => ({
    code: type.code,
    label: type.label,
    count: data.edges.filter((edge) => edge.type === type.code).length
  }));

  data.shown = data.nodes.length - 1;
  data.total = Math.max(total, data.shown);
  return data;
}

export async function atlasPage(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Use GET.", { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const data = await loadAtlas(env, url);
  const response = new Response(renderAtlasPage(data, url.origin), {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=60",
      vary: "Cookie"
    }
  });
  return request.method === "HEAD" ? new Response(null, response) : response;
}
