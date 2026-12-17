import { recordRevision } from "../lib/audit";
import { rebuildAndStoreSnapshot } from "../lib/snapshot-build";
import { renderNodePage, renderSchemeListPage, renderSchemePage } from "../lib/html";
import { apiError, json, readJson } from "../lib/responses";
import { currentUser } from "../lib/accounts";
import { isLanguage, languageCookieHeader, siteLanguage } from "../lib/i18n";
import type { Env } from "../types";
import { snap, conceptByPublicId } from "../lib/snapshot-read";

const LANGS = new Set(["ar", "en", "fr"]);
const SCHEME_TYPES = new Set(["taxonomy", "thesaurus", "classification", "ontology"]);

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

export interface SchemeRow {
  id: number;
  code: string;
  title: string;
  language: string | null;
  scope: string;
  scheme_type: string;
  description: string | null;
}

export interface NodeRow {
  id: number;
  scheme_id: number;
  parent_node_id: number | null;
  slug: string;
  node_label: string;
  notation: string | null;
  sort_order: number;
}

export interface TreeNode {
  id: number;
  slug: string;
  node_label: string;
  notation: string | null;
  sort_order: number;
  concept_count: number;
  children: TreeNode[];
}

export interface SchemeSummary extends SchemeRow {
  node_count: number;
  concept_count: number;
}

export interface PlacementSummary {
  is_primary: boolean;
  node_id: number;
  node_slug: string;
  node_label: string;
  scheme_id: number;
  scheme_code: string;
  scheme_title: string;
  path: Array<{ slug: string; node_label: string }>;
}

function buildTree(nodes: NodeRow[], counts: Map<number, number>): TreeNode[] {
  const byId = new Map<number, TreeNode>();
  for (const node of nodes) {
    byId.set(node.id, {
      id: node.id,
      slug: node.slug,
      node_label: node.node_label,
      notation: node.notation,
      sort_order: node.sort_order,
      concept_count: counts.get(node.id) ?? 0,
      children: []
    });
  }

  const roots: TreeNode[] = [];
  for (const node of nodes) {
    const treeNode = byId.get(node.id)!;
    const parent = node.parent_node_id ? byId.get(node.parent_node_id) : null;
    if (parent) parent.children.push(treeNode);
    else roots.push(treeNode);
  }

  const sortNodes = (list: TreeNode[]) => {
    list.sort((left, right) => left.sort_order - right.sort_order || left.id - right.id);
    list.forEach((node) => sortNodes(node.children));
  };
  sortNodes(roots);

  // Hide nodes that have no published concept and no visible descendant.
  const prune = (list: TreeNode[]): TreeNode[] =>
    list
      .map((node) => ({ ...node, children: prune(node.children) }))
      .filter((node) => node.concept_count > 0 || node.children.length > 0);

  return prune(roots);
}

function countTree(nodes: TreeNode[]): number {
  return nodes.reduce(
    (total, node) => total + node.concept_count + countTree(node.children),
    0
  );
}

function schemeFromSnapshotFull(full: NonNullable<import("../lib/snapshot").Snapshot["schemes_full"]>[number]): SchemeRow {
  return { id: full.id, code: full.code, title: full.title, language: full.language, scope: full.scope, scheme_type: full.scheme_type, description: full.description };
}

async function findScheme(env: Env, idOrCode: string): Promise<SchemeRow | null> {
  const snapshot = await snap(env);
  if (!snapshot?.schemes_full) return null;
  if (/^[0-9]+$/.test(idOrCode)) {
    const full = snapshot.schemes_full.find((s) => s.id === Number(idOrCode));
    return full ? schemeFromSnapshotFull(full) : null;
  }
  const full = snapshot.schemes_full.find((s) => s.code === idOrCode);
  return full ? schemeFromSnapshotFull(full) : null;
}

async function schemeNodes(env: Env, schemeId: number): Promise<NodeRow[]> {
  const snapshot = await snap(env);
  if (!snapshot) return [];
  return snapshot.scheme_nodes
    .filter((n) => n.scheme_id === schemeId)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.id - b.id)
    .map((n) => ({
      id: n.id,
      scheme_id: n.scheme_id,
      parent_node_id: n.parent_id,
      slug: n.slug ?? "",
      node_label: n.node_label ?? "",
      notation: n.notation ?? null,
      sort_order: n.sort_order ?? 0
    }));
}

async function publishedCounts(env: Env, schemeId: number): Promise<Map<number, number>> {
  const snapshot = await snap(env);
  const counts = new Map<number, number>();
  if (!snapshot) return counts;
  const nodeIds = new Set(snapshot.scheme_nodes.filter((n) => n.scheme_id === schemeId).map((n) => n.id));
  const perNode = new Map<number, Set<number>>();
  for (const p of snapshot.placements) {
    if (p.node_id === undefined || !nodeIds.has(p.node_id)) continue;
    const set = perNode.get(p.node_id) ?? new Set<number>();
    set.add(p.concept_id);
    perNode.set(p.node_id, set);
  }
  for (const [nodeId, set] of perNode) counts.set(nodeId, set.size);
  return counts;
}

export async function listSchemeSummaries(env: Env): Promise<SchemeSummary[]> {
  const snapshot = await snap(env);
  if (!snapshot?.schemes_full) return [];
  const nodeCounts = new Map<number, number>();
  const conceptSets = new Map<number, Set<number>>();
  for (const n of snapshot.scheme_nodes) nodeCounts.set(n.scheme_id, (nodeCounts.get(n.scheme_id) ?? 0) + 1);
  for (const p of snapshot.placements) {
    if (p.scheme_id === undefined) continue;
    const set = conceptSets.get(p.scheme_id) ?? new Set<number>();
    set.add(p.concept_id);
    conceptSets.set(p.scheme_id, set);
  }
  return snapshot.schemes_full
    .slice()
    .sort((a, b) => a.title.localeCompare(b.title))
    .map((full) => ({
      ...schemeFromSnapshotFull(full),
      node_count: nodeCounts.get(full.id) ?? 0,
      concept_count: conceptSets.get(full.id)?.size ?? 0
    }));
}

export async function loadSchemeTree(
  env: Env,
  idOrCode: string
): Promise<{ scheme: SchemeRow; tree: TreeNode[]; concept_count: number } | null> {
  const scheme = await findScheme(env, idOrCode);
  if (!scheme) return null;

  const nodes = await schemeNodes(env, scheme.id);
  const counts = await publishedCounts(env, scheme.id);
  const tree = buildTree(nodes, counts);
  return { scheme, tree, concept_count: countTree(tree) };
}

export async function conceptPlacements(
  env: Env,
  conceptId: number
): Promise<PlacementSummary[]> {
  const snapshot = await snap(env);
  if (!snapshot) return [];
  const out: PlacementSummary[] = [];
  const nodeById = new Map(snapshot.scheme_nodes.map((n) => [n.id, n] as const));
  for (const p of snapshot.placements) {
    if (p.concept_id !== conceptId) continue;
    const full = snapshot.schemes_full?.find((s) => s.id === p.scheme_id);
    const node = p.node_id !== undefined ? nodeById.get(p.node_id) : undefined;
    const path: Array<{ slug: string; node_label: string }> = [];
    let current = node;
    let guard = 0;
    while (current && guard < 100) {
      path.unshift({ slug: current.slug ?? "", node_label: current.node_label ?? "" });
      current = current.parent_id ? nodeById.get(current.parent_id) : undefined;
      guard += 1;
    }
    out.push({
      is_primary: Boolean(p.is_primary),
      node_id: p.node_id ?? 0,
      node_slug: node?.slug ?? "",
      node_label: node?.node_label ?? "",
      scheme_id: p.scheme_id,
      scheme_code: full?.code ?? "",
      scheme_title: full?.title ?? "",
      path
    });
  }
  out.sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.scheme_title.localeCompare(b.scheme_title));
  return out;
}

export async function listPublicSchemes(env: Env): Promise<Response> {
  const items = await listSchemeSummaries(env);
  return json({ items });
}

export async function publicSchemeTree(env: Env, idOrCode: string): Promise<Response> {
  const loaded = await loadSchemeTree(env, idOrCode);
  if (!loaded) {
    return apiError(404, "scheme_not_found", "No knowledge scheme matches this id.");
  }
  return json(loaded);
}

// ---------------------------------------------------------------------------
// Public pages
// ---------------------------------------------------------------------------

async function pageUserFor(request: Request, env: Env): Promise<{ display_name: string } | null> {
  const found = await currentUser(request, env);
  return found ? found.user : null;
}

function langHeadersFor(request: Request, url: URL, lang: ReturnType<typeof siteLanguage>): Record<string, string> {
  return isLanguage(url.searchParams.get("lang")) ? { "set-cookie": languageCookieHeader(lang) } : {};
}

export async function schemeListPage(env: Env, url: URL, request: Request): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Use GET.", { status: 405 });
  }
  const lang = siteLanguage(request, url);
  const user = await pageUserFor(request, env);
  const items = await listSchemeSummaries(env);
  const response = new Response(renderSchemeListPage(items, url.origin, false, lang, user), {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60", vary: "Cookie", ...langHeadersFor(request, url, lang) }
  });
  return request.method === "HEAD" ? new Response(null, response) : response;
}

export async function schemePage(
  env: Env,
  url: URL,
  request: Request,
  code: string
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Use GET.", { status: 405 });
  }
  const lang = siteLanguage(request, url);
  const user = await pageUserFor(request, env);
  const loaded = await loadSchemeTree(env, code);
  if (!loaded) {
    return new Response(renderSchemeListPage(await listSchemeSummaries(env), url.origin, true, lang, user), {
      status: 404,
      headers: { "content-type": "text/html; charset=utf-8", vary: "Cookie", ...langHeadersFor(request, url, lang) }
    });
  }
  const response = new Response(renderSchemePage(loaded.scheme, loaded.tree, url.origin, false, lang, user), {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60", vary: "Cookie", ...langHeadersFor(request, url, lang) }
  });
  return request.method === "HEAD" ? new Response(null, response) : response;
}

export async function nodePage(
  env: Env,
  url: URL,
  request: Request,
  code: string,
  nodeSlug: string
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Use GET.", { status: 405 });
  }

  const lang = siteLanguage(request, url);
  const user = await pageUserFor(request, env);
  const scheme = await findScheme(env, code);
  if (!scheme) {
    return new Response(renderSchemeListPage(await listSchemeSummaries(env), url.origin, true, lang, user), {
      status: 404,
      headers: { "content-type": "text/html; charset=utf-8", vary: "Cookie", ...langHeadersFor(request, url, lang) }
    });
  }

  const nodes = await schemeNodes(env, scheme.id);
  const node = nodes.find((entry) => entry.slug === nodeSlug);
  if (!node) {
    return new Response(renderSchemePage(scheme, buildTree(nodes, await publishedCounts(env, scheme.id)), url.origin, true, lang, user), {
      status: 404,
      headers: { "content-type": "text/html; charset=utf-8", vary: "Cookie", ...langHeadersFor(request, url, lang) }
    });
  }

  const counts = await publishedCounts(env, scheme.id);
  const tree = buildTree(nodes, counts);
  const children = findChildren(tree, node.id, []);

  const snapshotForNode = await snap(env);
  const concepts = { results: snapshotForNode ? snapshotForNode.placements
    .filter((p) => p.node_id === node.id)
    .map((p) => conceptByPublicId(snapshotForNode, p.public_id))
    .filter(Boolean)
    .sort((a, b) => a!.public_id.localeCompare(b!.public_id))
    .map((c) => ({ public_id: c!.public_id, page_title: c!.page_title })) : [] };

  const path: Array<{ slug: string; node_label: string }> = [];
  const byId = new Map(nodes.map((entry) => [entry.id, entry]));
  let current = byId.get(node.id);
  let guard = 0;
  while (current && guard < 100) {
    path.unshift({ slug: current.slug, node_label: current.node_label });
    current = current.parent_node_id ? byId.get(current.parent_node_id) : undefined;
    guard += 1;
  }

  const response = new Response(
    renderNodePage(
      scheme,
      node,
      path,
      children,
      concepts.results,
      { node_count: nodes.length, concept_count: countTree(tree) },
      url.origin,
      lang,
      user
    ),
    {
      status: 200,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60", vary: "Cookie", ...langHeadersFor(request, url, lang) }
    }
  );
  return request.method === "HEAD" ? new Response(null, response) : response;
}

function findChildren(
  tree: TreeNode[],
  nodeId: number,
  children: TreeNode[]
): TreeNode[] {
  for (const node of tree) {
    if (node.id === nodeId) return node.children;
    const found = findChildren(node.children, nodeId, children);
    if (found.length) return found;
  }
  return children;
}

// ---------------------------------------------------------------------------
// Admin: schemes
// ---------------------------------------------------------------------------

export async function adminListSchemes(env: Env): Promise<Response> {
  const schemes = await env.DB.prepare(
    `SELECT id, code, title, language, scope, scheme_type, description, deleted_at
     FROM knowledge_schemes ORDER BY id DESC LIMIT 100`
  ).all();
  return json({ items: schemes.results });
}

export async function adminCreateScheme(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  if (!body.ok) return body.response;

  const code = textField(body.value, "code");
  const title = textField(body.value, "title");
  const language = textField(body.value, "language") ?? "ar";
  const scope = textField(body.value, "scope") ?? "general";
  const schemeType = textField(body.value, "scheme_type") ?? "taxonomy";
  const description = textField(body.value, "description");

  if (!code || !/^[a-z0-9][a-z0-9-]{1,60}$/.test(code)) {
    return invalid("code", "code مطلوب: حروف لاتينية صغيرة وأرقام وشرطة، حتى 60 حرفًا.");
  }
  if (!title || title.length > 300) {
    return invalid("title", "title مطلوب وحتى 300 حرف.");
  }
  if (!LANGS.has(language)) return invalid("language", "يجب أن تكون قيمة language هي ar أو en أو fr.");
  if (!SCHEME_TYPES.has(schemeType)) {
    return invalid(
      "scheme_type",
      "يجب أن تكون قيمة scheme_type هي taxonomy أو thesaurus أو classification أو ontology."
    );
  }
  if (scope.length > 100) return invalid("scope", "scope حتى 100 حرف.");

  const result = await env.DB.prepare(
    `INSERT INTO knowledge_schemes (code, title, language, scope, scheme_type, description)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(code, title, language, scope, schemeType, description)
    .run();

  const id = Number(result.meta.last_row_id);
  await recordRevision(env, {
    entityType: "knowledge_scheme",
    entityId: id,
    summary: "knowledge scheme created",
    after: { code, title, language, scope, scheme_type: schemeType }
  });

  await rebuildAndStoreSnapshot(env); // keep the public KV snapshot in step with D1

  return json({ id, code, title, language, scope, scheme_type: schemeType }, 201);
}

// ---------------------------------------------------------------------------
// Admin: nodes
// ---------------------------------------------------------------------------

async function nodesForScheme(env: Env, schemeId: number): Promise<NodeRow[]> {
  const rows = await env.DB.prepare(
    `SELECT id, scheme_id, parent_node_id, slug, node_label, notation, sort_order
     FROM knowledge_nodes WHERE scheme_id = ? AND deleted_at IS NULL`
  )
    .bind(schemeId)
    .all<NodeRow>();
  return rows.results;
}

function isDescendant(nodes: NodeRow[], candidateId: number, ancestorId: number): boolean {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  let current = byId.get(candidateId);
  let guard = 0;
  while (current && guard < 1000) {
    if (current.id === ancestorId) return true;
    current = current.parent_node_id ? byId.get(current.parent_node_id) : undefined;
    guard += 1;
  }
  return false;
}

export async function adminCreateNode(
  request: Request,
  env: Env,
  schemeId: number
): Promise<Response> {
  const scheme = await env.DB.prepare(
    "SELECT id FROM knowledge_schemes WHERE id = ? AND deleted_at IS NULL"
  )
    .bind(schemeId)
    .first<{ id: number }>();
  if (!scheme) return apiError(404, "scheme_not_found", "لا توجد خطة بهذا المعرّف.");

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const label = textField(body.value, "node_label");
  const parentId = positiveInt(body.value, "parent_node_id");
  const slugInput = textField(body.value, "slug");
  const notation = textField(body.value, "notation");
  const sortOrder = positiveInt(body.value, "sort_order") ?? 0;

  if (!label || label.length > 300) {
    return invalid("node_label", "node_label مطلوب وحتى 300 حرف.");
  }
  if (parentId) {
    const parent = await env.DB.prepare(
      `SELECT id FROM knowledge_nodes
       WHERE id = ? AND scheme_id = ? AND deleted_at IS NULL`
    )
      .bind(parentId, schemeId)
      .first<{ id: number }>();
    if (!parent) return invalid("parent_node_id", "العقدة الأب غير موجودة في هذه الخطة.");
  }
  if (notation && notation.length > 60) return invalid("notation", "notation حتى 60 حرفًا.");

  const last = await env.DB.prepare(
    "SELECT COALESCE(MAX(id), 0) AS n FROM knowledge_nodes"
  ).first<{ n: number }>();
  const slug = slugInput ?? `node-${Number(last?.n ?? 0) + 1}`;
  if (!/^[\p{L}\p{N}_-]{1,80}$/u.test(slug)) {
    return invalid("slug", "slug يقبل حروفًا وأرقامًا وشرطة فقط، حتى 80.");
  }

  const result = await env.DB.prepare(
    `INSERT INTO knowledge_nodes (scheme_id, parent_node_id, slug, node_label, notation, sort_order)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(schemeId, parentId, slug, label, notation, sortOrder)
    .run();

  const id = Number(result.meta.last_row_id);
  await recordRevision(env, {
    entityType: "knowledge_node",
    entityId: id,
    summary: "knowledge node created",
    after: { scheme_id: schemeId, parent_node_id: parentId, slug, node_label: label }
  });

  await rebuildAndStoreSnapshot(env); // keep the public KV snapshot in step with D1

  return json(
    { id, scheme_id: schemeId, parent_node_id: parentId, slug, node_label: label, sort_order: sortOrder },
    201
  );
}

export async function adminUpdateNode(
  request: Request,
  env: Env,
  nodeId: number
): Promise<Response> {
  const node = await env.DB.prepare(
    `SELECT id, scheme_id, parent_node_id, slug, node_label, notation, sort_order
     FROM knowledge_nodes WHERE id = ? AND deleted_at IS NULL`
  )
    .bind(nodeId)
    .first<NodeRow>();
  if (!node) return apiError(404, "node_not_found", "لا توجد عقدة بهذا المعرّف.");

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const label = textField(body.value, "node_label") ?? node.node_label;
  const notation = textField(body.value, "notation") ?? node.notation;
  const slug = textField(body.value, "slug") ?? node.slug;
  const sortOrder = positiveInt(body.value, "sort_order") ?? node.sort_order;
  const hasParent = Object.prototype.hasOwnProperty.call(body.value, "parent_node_id");
  const parentRaw = body.value.parent_node_id;
  const parentId =
    parentRaw === null ? null : positiveInt(body.value, "parent_node_id");

  if (label.length > 300) return invalid("node_label", "node_label حتى 300 حرف.");
  if (!/^[\p{L}\p{N}_-]{1,80}$/u.test(slug)) {
    return invalid("slug", "slug يقبل حروفًا وأرقامًا وشرطة فقط، حتى 80.");
  }
  if (hasParent && parentRaw !== null && !parentId) {
    return invalid("parent_node_id", "يجب أن تكون قيمة parent_node_id رقمًا أو null.");
  }

  if (parentId) {
    const nodes = await nodesForScheme(env, node.scheme_id);
    const parent = nodes.find((entry) => entry.id === parentId);
    if (!parent) return invalid("parent_node_id", "العقدة الأب غير موجودة في نفس الخطة.");
    if (parentId === nodeId) {
      return invalid("parent_node_id", "لا يمكن أن تكون العقدة أبًا لنفسها.");
    }
    if (isDescendant(nodes, parentId, nodeId)) {
      return json(
        {
          error: {
            code: "cycle_not_allowed",
            message: "لا يمكن نقل العقدة تحت إحدى عقدها الفرعية، فهذا ينشئ دورانًا في الشجرة."
          }
        },
        400
      );
    }
  }

  await env.DB.prepare(
    `UPDATE knowledge_nodes
     SET parent_node_id = ?, slug = ?, node_label = ?, notation = ?, sort_order = ?, updated_at = ?
     WHERE id = ?`
  )
    .bind(parentId, slug, label, notation, sortOrder, new Date().toISOString(), nodeId)
    .run();

  await recordRevision(env, {
    entityType: "knowledge_node",
    entityId: nodeId,
    summary: "knowledge node updated",
    before: {
      parent_node_id: node.parent_node_id,
      slug: node.slug,
      node_label: node.node_label,
      sort_order: node.sort_order
    },
    after: { parent_node_id: parentId, slug, node_label: label, sort_order: sortOrder }
  });

  await rebuildAndStoreSnapshot(env); // keep the public KV snapshot in step with D1

  return json({ id: nodeId, slug, node_label: label, parent_node_id: parentId, sort_order: sortOrder });
}

export async function adminDeleteNode(env: Env, nodeId: number): Promise<Response> {
  const node = await env.DB.prepare(
    `SELECT id, scheme_id FROM knowledge_nodes WHERE id = ? AND deleted_at IS NULL`
  )
    .bind(nodeId)
    .first<{ id: number; scheme_id: number }>();
  if (!node) return apiError(404, "node_not_found", "لا توجد عقدة بهذا المعرّف.");

  const now = new Date().toISOString();
  await env.DB.prepare(
    `WITH RECURSIVE subtree(id) AS (
       SELECT id FROM knowledge_nodes WHERE id = ?
       UNION ALL
       SELECT n.id FROM knowledge_nodes n JOIN subtree ON n.parent_node_id = subtree.id
     )
     UPDATE knowledge_nodes
     SET deleted_at = ?, updated_at = ?
     WHERE id IN (SELECT id FROM subtree)`
  )
    .bind(nodeId, now, now)
    .run();

  await recordRevision(env, {
    entityType: "knowledge_node",
    entityId: nodeId,
    summary: "knowledge node deleted (soft, with subtree)",
    after: { deleted_at: now }
  });

  await rebuildAndStoreSnapshot(env); // keep the public KV snapshot in step with D1

  return json({ id: nodeId, deleted: true });
}

// ---------------------------------------------------------------------------
// Admin: placements
// ---------------------------------------------------------------------------

export async function adminPlaceConcept(
  request: Request,
  env: Env,
  nodeId: number
): Promise<Response> {
  const node = await env.DB.prepare(
    `SELECT id, scheme_id FROM knowledge_nodes
     WHERE id = ? AND deleted_at IS NULL`
  )
    .bind(nodeId)
    .first<{ id: number; scheme_id: number }>();
  if (!node) return apiError(404, "node_not_found", "لا توجد عقدة بهذا المعرّف.");

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const conceptPublicId = textField(body.value, "concept_public_id");
  const conceptId = conceptPublicId
    ? (
        await env.DB.prepare("SELECT id FROM concepts WHERE public_id = ?")
          .bind(conceptPublicId)
          .first<{ id: number }>()
      )?.id ?? null
    : positiveInt(body.value, "concept_id");

  if (!conceptId) return invalid("concept_public_id", "المفهوم غير موجود.");
  const isPrimary = body.value.is_primary === true || body.value.is_primary === 1;
  const sortOrder = positiveInt(body.value, "sort_order") ?? 0;

  if (isPrimary) {
    await env.DB.prepare(
      `UPDATE concept_placements SET is_primary = 0
       WHERE concept_id = ? AND scheme_id = ? AND is_primary = 1`
    )
      .bind(conceptId, node.scheme_id)
      .run();
  }

  const result = await env.DB.prepare(
    `INSERT INTO concept_placements (concept_id, node_id, scheme_id, is_primary, sort_order)
     VALUES (?, ?, ?, ?, ?)`
  )
    .bind(conceptId, nodeId, node.scheme_id, isPrimary ? 1 : 0, sortOrder)
    .run();

  const id = Number(result.meta.last_row_id);
  await recordRevision(env, {
    entityType: "concept_placement",
    entityId: id,
    summary: "concept placed in scheme node",
    after: { concept_id: conceptId, node_id: nodeId, scheme_id: node.scheme_id, is_primary: isPrimary }
  });

  await rebuildAndStoreSnapshot(env); // keep the public KV snapshot in step with D1

  return json(
    { id, concept_id: conceptId, node_id: nodeId, scheme_id: node.scheme_id, is_primary: isPrimary },
    201
  );
}

