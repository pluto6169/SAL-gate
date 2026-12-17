// Simplified atlas data loader: one focus concept, its published neighbours
// grouped by relation type, a single search query and capped groups with a
// "show more" path. Reads the KV snapshot only (no D1 writes, no D1 reads).
import { renderAtlasPage, type AtlasData, type AtlasEdge, type AtlasGroup, type AtlasNode, type AtlasType } from "../lib/atlas";
import { snap, conceptByPublicId, labelIn, definitionIn, anyDefinition } from "../lib/snapshot-read";
import type { Snapshot, SnapshotConcept } from "../lib/snapshot";
import { busyPage } from "./preview";
import { isLanguage, languageCookieHeader, siteLanguage, siteTheme } from "../lib/i18n";
import type { Env } from "../types";
import { currentUser } from "../lib/accounts";
import type { Language } from "../lib/i18n";
import {
  ATLAS_GROUP_VIEW_MAX,
  ATLAS_MAX_NEIGHBOURS,
  ATLAS_MAX_NEIGHBOURS_MORE,
  ATLAS_PER_GROUP,
  ATLAS_PER_GROUP_MORE,
  atlasGroupLabel,
  atlasMatches,
  atlasTypeRank,
  atlasUrl,
  normalizeAtlasText,
} from "../lib/atlas-model";
import { typeStyle } from "../lib/atlas";

const LANGS = new Set(["ar", "en", "fr"]);

function emptyData(lang: Language): AtlasData {
  return {
    focus: null,
    nodes: [],
    edges: [],
    groups: [],
    types: [],
    lang,
    q: "",
    group: "",
    group_label: "",
    shown: 0,
    total: 0,
    matched: 0,
    more: false,
    more_url: null,
    back_url: atlasUrl({ lang }),
    back_key: "atlasBack",
    clear_url: atlasUrl({ lang }),
    open_url: "/atlas",
    group_capped: false,
  };
}

function conceptsInBranch(snapshot: Snapshot, conceptPublicId: string, branch: string): boolean {
  if (!branch) return true;
  const scheme = snapshot.schemes_full?.find((item) => item.code === branch) ?? snapshot.schemes.find((item) => item.code === branch);
  if (!scheme) return false;
  const schemeId = "id" in scheme && typeof scheme.id === "number" ? scheme.id : snapshot.schemes.findIndex((item) => item.code === branch) + 1;
  const concept = conceptByPublicId(snapshot, conceptPublicId);
  if (!concept) return false;
  return snapshot.placements.some((placement) => placement.concept_id === concept.id && placement.scheme_id === schemeId);
}

function titleFor(concept: SnapshotConcept, lang: Language): string {
  return labelIn(concept, lang) || labelIn(concept, "ar") || labelIn(concept, "en") || concept.page_title || concept.public_id;
}

function searchTextFor(concept: SnapshotConcept): string {
  const labels = concept.labels.map((label) => label.text).filter(Boolean);
  return normalizeAtlasText([concept.page_title, ...labels, concept.public_id].join(" "));
}

function findConceptByText(snapshot: Snapshot, value: string, lang: Language): SnapshotConcept | null {
  const needle = normalizeAtlasText(value);
  if (!needle) return null;
  const langOrder = lang === "ar" ? 0 : lang === "en" ? 1 : 2;
  let best: { concept: SnapshotConcept; score: number } | null = null;
  for (const concept of snapshot.concepts) {
    const code = normalizeAtlasText(concept.public_id);
    let score = -1;
    if (code === needle) score = 0;
    else if (code.includes(needle)) score = 1;
    else {
      for (const label of concept.labels) {
        if (label.type !== "preferred") continue;
        const text = normalizeAtlasText(label.text);
        const order = label.lang === lang ? langOrder : label.lang === "ar" ? 0 : label.lang === "en" ? 1 : 2;
        if (text === needle) score = Math.max(score, 2 + order * 0.1);
        else if (text.includes(needle)) score = Math.max(score, 3 + order * 0.1);
      }
    }
    if (score < 0) continue;
    if (!best || score < best.score || (score === best.score && concept.public_id < best.concept.public_id)) {
      best = { concept, score };
    }
  }
  return best?.concept ?? null;
}

function busiestConcept(snapshot: Snapshot): SnapshotConcept | null {
  let best: SnapshotConcept | null = null;
  for (const concept of snapshot.concepts) {
    const degree = concept.relations.length;
    const bestDegree = best?.relations.length ?? -1;
    if (!best || degree > bestDegree || (degree === bestDegree && concept.public_id < best.public_id)) {
      best = concept;
    }
  }
  return best;
}

export async function loadAtlas(env: Env, url: URL, pageLang?: Language): Promise<AtlasData> {
  const langParam = url.searchParams.get("lang");
  const lang: Language = pageLang ?? (langParam && LANGS.has(langParam) && isLanguage(langParam) ? langParam : "ar");
  const data = emptyData(lang);

  const qParam = (url.searchParams.get("q") ?? "").trim();
  const groupFilter = (url.searchParams.get("group") ?? "").trim();
  const more = url.searchParams.get("more") === "1";
  const focusValue = (url.searchParams.get("focus") ?? "").trim();
  data.q = qParam;
  data.group = groupFilter;
  data.more = more;

  const snapshot = await snap(env);
  if (!snapshot) return data;

  let focusConcept: SnapshotConcept | null = null;
  if (focusValue) {
    if (/^SAL-CON-[0-9]{6}$/i.test(focusValue)) focusConcept = conceptByPublicId(snapshot, focusValue.toUpperCase());
    else focusConcept = findConceptByText(snapshot, focusValue, lang);
  } else if (qParam) {
    // From the bare /atlas page the search picks the focus concept itself.
    const match = findConceptByText(snapshot, qParam, lang);
    if (match) {
      focusConcept = match;
      data.q = "";
    }
  }
  if (!focusConcept) focusConcept = busiestConcept(snapshot);
  if (!focusConcept) return data;

  const focus = focusConcept;
  const focusDegrees = new Map<string, number>();
  for (const concept of snapshot.concepts) focusDegrees.set(concept.public_id, concept.relations.length);

  const buildNode = (concept: SnapshotConcept, isFocus: boolean, group: string): AtlasNode => {
    const title = titleFor(concept, lang);
    const titleLang = labelIn(concept, lang) ? lang : labelIn(concept, "ar") ? "ar" : "en";
    const defText = definitionIn(concept, lang) || definitionIn(concept, "ar") || anyDefinition(concept) || null;
    const defLang = definitionIn(concept, lang) ? lang : "ar";
    return {
      public_id: concept.public_id,
      canonical_url: concept.canonical_url || `/c/${concept.public_id}`,
      title,
      title_lang: titleLang,
      definition: defText,
      definition_lang: defLang,
      state: "published",
      degree: focusDegrees.get(concept.public_id) ?? concept.relations.length,
      is_focus: isFocus,
      group,
      search_text: searchTextFor(concept),
    };
  };

  const focusNode = buildNode(focus, true, "focus");
  data.focus = focusNode;
  data.open_url = `${focus.canonical_url || `/c/${focus.public_id}`}${lang === "ar" ? "" : `?lang=${lang}`}`;
  data.back_url = groupFilter ? atlasUrl({ focus: focus.public_id, lang }) : atlasUrl({ lang });
  data.back_key = groupFilter ? "atlasBackToConcept" : "atlasBack";
  data.clear_url = atlasUrl({ focus: focus.public_id, group: groupFilter || undefined, more: more || undefined, lang });

  const typeRows = snapshot.relation_types ?? [];
  const typeRow = (code: string) => typeRows.find((row) => row.code === code);

  const groupInfo = (code: string) => {
    const row = typeRow(code);
    const style = typeStyle({ code, color: row?.color ?? null });
    return {
      label: atlasGroupLabel(code, lang, row?.label ?? ""),
      color: style.color,
      dash: style.dash,
      glyph: style.glyph,
    };
  };

  const branch = (url.searchParams.get("branch") ?? "").trim();

  // One entry per neighbour concept; the best-ranked relation type names its group.
  const neighbours = new Map<string, { concept: SnapshotConcept; type: string }>();
  for (const relation of snapshot.relations) {
    if (relation.from_id !== focus.public_id && relation.to_id !== focus.public_id) continue;
    const otherId = relation.from_id === focus.public_id ? relation.to_id : relation.from_id;
    if (!otherId || otherId === focus.public_id) continue;
    if (!conceptsInBranch(snapshot, otherId, branch)) continue;
    const other = conceptByPublicId(snapshot, otherId);
    if (!other) continue;
    const existing = neighbours.get(otherId);
    if (existing) {
      if (atlasTypeRank(relation.type) < atlasTypeRank(existing.type)) existing.type = relation.type;
    } else {
      neighbours.set(otherId, { concept: other, type: relation.type });
    }
  }
  data.total = neighbours.size;

  const filtered = [...neighbours.values()].filter((entry) => {
    if (groupFilter && entry.type !== groupFilter) return false;
    if (data.q) return atlasMatches(data.q, [searchTextFor(entry.concept)], entry.concept.public_id);
    return true;
  });
  data.matched = filtered.length;
  data.group_label = groupFilter ? groupInfo(groupFilter).label : "";

  const byGroup = new Map<string, Array<{ concept: SnapshotConcept; type: string }>>();
  for (const entry of filtered) {
    const list = byGroup.get(entry.type) ?? [];
    list.push(entry);
    byGroup.set(entry.type, list);
  }
  const groupCodes = [...byGroup.keys()].sort(
    (left, right) => atlasTypeRank(left) - atlasTypeRank(right) || left.localeCompare(right)
  );

  const perGroupCap = groupFilter ? ATLAS_GROUP_VIEW_MAX : more ? ATLAS_PER_GROUP_MORE : ATLAS_PER_GROUP;
  const maxTotal = groupFilter ? ATLAS_GROUP_VIEW_MAX : more ? ATLAS_MAX_NEIGHBOURS_MORE : ATLAS_MAX_NEIGHBOURS;
  let remaining = maxTotal;
  let shown = 0;
  let groupCapped = false;

  const groups: AtlasGroup[] = [];
  for (const code of groupCodes) {
    const info = groupInfo(code);
    const list = (byGroup.get(code) ?? []).sort(
      (left, right) =>
        right.concept.relations.length - left.concept.relations.length ||
        left.concept.public_id.localeCompare(right.concept.public_id)
    );
    const take = Math.min(list.length, perGroupCap, Math.max(remaining, 0));
    const nodes = list.slice(0, take).map((entry) => buildNode(entry.concept, false, code));
    remaining -= take;
    shown += take;
    const hidden = list.length - take;
    if (groupFilter && hidden > 0) groupCapped = true;
    groups.push({
      code,
      label: info.label,
      count: list.length,
      nodes,
      hidden,
      view_url: atlasUrl({ focus: focus.public_id, group: code, q: data.q || undefined, lang }),
    });
  }

  data.groups = groups;
  data.shown = shown;
  data.group_capped = groupCapped;

  const shownNodes: AtlasNode[] = [];
  const edges: AtlasEdge[] = [];
  let edgeId = 1;
  for (const group of groups) {
    for (const node of group.nodes) {
      shownNodes.push(node);
      edges.push({ id: edgeId, type: group.code, from: focus.public_id, to: node.public_id });
      edgeId += 1;
    }
  }
  data.nodes = [focusNode, ...shownNodes];
  data.edges = edges;

  data.types = groups.map<AtlasType>((group) => {
    const info = groupInfo(group.code);
    return {
      code: group.code,
      label: info.label,
      count: group.count,
      color: info.color,
      dash: info.dash,
      glyph: info.glyph,
    };
  });

  if (!groupFilter && !more && data.matched > shown) {
    data.more_url = atlasUrl({ focus: focus.public_id, more: true, q: data.q || undefined, lang });
  }
  return data;
}

export async function atlasPage(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Use GET.", { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const lang = siteLanguage(request, url);
  const theme = siteTheme(request);
  const hasSnapshot = (await snap(env)) !== null;
  if (!hasSnapshot) {
    const busy = busyPage(lang, theme);
    return request.method === "HEAD" ? new Response(null, busy) : busy;
  }
  const data = await loadAtlas(env, url, lang);
  const headers: Record<string, string> = {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "public, max-age=60",
    vary: "Cookie",
  };
  if (isLanguage(url.searchParams.get("lang"))) headers["set-cookie"] = languageCookieHeader(lang);
  const found = await currentUser(request, env);
  const response = new Response(renderAtlasPage(data, url.origin, lang, theme, found ? found.user : null), {
    status: 200,
    headers,
  });
  return request.method === "HEAD" ? new Response(null, response) : response;
}
