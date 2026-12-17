// Simplified atlas rendering: one readable static SVG map (focus + relation
// groups), a grouped text list (first on mobile, works without JS), and one
// search form. No pan/zoom, no graph library, no CDN.
import { document, escapeHtml } from "./html";
import { isLanguage, t, type Language, type Theme } from "./i18n";
import { atlasMatches, atlasUrl, wrapAtlasLabel } from "./atlas-model";

export interface AtlasNode {
  public_id: string;
  canonical_url: string;
  title: string;
  title_lang: string;
  definition: string | null;
  definition_lang: string;
  state: string;
  degree: number;
  is_focus: boolean;
  group: string;
  search_text: string;
}

export interface AtlasEdge {
  id: number;
  type: string;
  from: string;
  to: string;
}

export interface AtlasType {
  code: string;
  label: string;
  count: number;
  color: string;
  dash: string;
  glyph: string;
}

export interface AtlasGroup {
  code: string;
  label: string;
  count: number;
  nodes: AtlasNode[];
  hidden: number;
  view_url: string;
}

export interface AtlasData {
  focus: AtlasNode | null;
  nodes: AtlasNode[];
  edges: AtlasEdge[];
  groups: AtlasGroup[];
  types: AtlasType[];
  lang: string;
  q: string;
  group: string;
  group_label: string;
  shown: number;
  total: number;
  matched: number;
  more: boolean;
  more_url: string | null;
  back_url: string;
  back_key: "atlasBack" | "atlasBackToConcept";
  clear_url: string;
  open_url: string;
  group_capped: boolean;
}

interface Style {
  color: string;
  dash: string;
  glyph: "circle" | "ring" | "square" | "diamond" | "triangle";
}

const STYLES: Record<string, Style> = {
  broader: { color: "var(--rel-broader)", dash: "", glyph: "triangle" },
  narrower: { color: "var(--rel-narrower)", dash: "7 4", glyph: "triangle" },
  related: { color: "var(--rel-related)", dash: "2 6", glyph: "circle" },
  exact_match: { color: "var(--rel-exact-match)", dash: "", glyph: "ring" },
  close_match: { color: "var(--rel-close-match)", dash: "8 4", glyph: "ring" },
  part_of: { color: "var(--rel-part-of)", dash: "", glyph: "square" },
  used_in: { color: "var(--rel-used-in)", dash: "10 4 2 4", glyph: "square" },
  supports: { color: "var(--rel-supports)", dash: "1 5", glyph: "diamond" },
  precedes: { color: "var(--rel-precedes)", dash: "4 3", glyph: "triangle" },
  translation_of: { color: "var(--rel-translation-of)", dash: "1 4", glyph: "diamond" },
};

const FALLBACK_STYLE: Style = { color: "var(--rel-default)", dash: "3 3", glyph: "circle" };

const PALETTE: Array<{ name: string; hex: string }> = [
  { name: "purple", hex: "#b79cff" },
  { name: "yellow", hex: "#f5e6a8" },
  { name: "cyan", hex: "#6fe3ee" },
  { name: "burgundy", hex: "#d76a8c" },
  { name: "pink", hex: "#ff9ab8" },
];

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const value = hex.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(first: string, second: string): number {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function hueOf(hex: string): number {
  const value = hex.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16) / 255;
  const g = parseInt(value.slice(2, 4), 16) / 255;
  const b = parseInt(value.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return -1;
  const delta = max - min;
  let hue: number;
  if (max === r) hue = ((g - b) / delta) % 6;
  else if (max === g) hue = (b - r) / delta + 2;
  else hue = (r - g) / delta + 4;
  return (hue * 60 + 360) % 360;
}

function saturationOf(hex: string): number {
  const value = hex.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16) / 255;
  const g = parseInt(value.slice(2, 4), 16) / 255;
  const b = parseInt(value.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

// Custom colours must stay readable on both the dark and the light surface;
// otherwise use the closest project palette colour (a CSS variable token).
export function safeRelationColor(raw: string | null): string | null {
  if (!raw || !/^#[0-9a-fA-F]{6}$/.test(raw)) return null;
  const hex = raw.toLowerCase();
  if (contrast(hex, "#151310") >= 3 && contrast(hex, "#ffffff") >= 3) return hex;
  if (saturationOf(hex) < 0.15) return "var(--text-muted)";
  const hue = hueOf(hex);
  let best = PALETTE[0]!;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const entry of PALETTE) {
    const paletteHue = hueOf(entry.hex);
    const distance = Math.min(Math.abs(hue - paletteHue), 360 - Math.abs(hue - paletteHue));
    if (distance < bestDistance) {
      best = entry;
      bestDistance = distance;
    }
  }
  return `var(--${best.name})`;
}

export function typeStyle(type: { code: string; color?: string | null }): Style {
  const base = STYLES[type.code];
  if (base) return base;
  const color = safeRelationColor(type.color ?? null);
  return { ...FALLBACK_STYLE, color: color ?? FALLBACK_STYLE.color };
}

function swatchSvg(style: Style): string {
  return `<svg class="legend-swatch" width="42" height="14" viewBox="0 0 42 14" aria-hidden="true" focusable="false"><line x1="2" y1="7" x2="40" y2="7" stroke="${escapeHtml(
    style.color
  )}" stroke-width="3"${style.dash ? ` stroke-dasharray="${style.dash}"` : ""} stroke-linecap="round"></line></svg>`;
}

function trimLine(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  r1: number,
  r2: number
): { x1: number; y1: number; x2: number; y2: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const distance = Math.hypot(dx, dy) || 1;
  const ux = dx / distance;
  const uy = dy / distance;
  return {
    x1: x1 + ux * r1,
    y1: y1 + uy * r1,
    x2: x2 - ux * r2,
    y2: y2 - uy * r2,
  };
}

interface Position {
  x: number;
  y: number;
  r: number;
  lines: string[];
  node: AtlasNode;
}

function layoutMap(data: AtlasData): { positions: Map<string, Position>; viewBox: string } {
  const focus = data.nodes[0]!;
  const cx = 520;
  const cy = 300;
  const radius = 250;
  const positions = new Map<string, Position>();
  positions.set(focus.public_id, {
    x: cx,
    y: cy,
    r: 34,
    lines: wrapAtlasLabel(focus.title, 16),
    node: focus,
  });

  const visibleGroups = data.groups.filter((group) => group.nodes.length > 0);
  visibleGroups.forEach((group, groupIndex) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * groupIndex) / Math.max(visibleGroups.length, 1);
    const anchorX = cx + Math.cos(angle) * radius;
    const anchorY = cy + Math.sin(angle) * radius;
    const tangentX = -Math.sin(angle);
    const tangentY = Math.cos(angle);
    const count = group.nodes.length;
    const spacing = count > 3 ? 100 : 135;
    group.nodes.forEach((node, nodeIndex) => {
      const offset = (nodeIndex - (count - 1) / 2) * spacing;
      positions.set(node.public_id, {
        x: anchorX + tangentX * offset,
        y: anchorY + tangentY * offset,
        r: 15,
        lines: wrapAtlasLabel(node.title, 18),
        node,
      });
    });
  });

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const position of positions.values()) {
    const maxChars = Math.max(...position.lines.map((line) => [...line].length), 1);
    const halfWidth = Math.max(position.r, (maxChars * 7.4) / 2);
    const top = position.y - position.r;
    const bottom = position.y + position.r + 18 + (position.lines.length - 1) * 15;
    minX = Math.min(minX, position.x - halfWidth);
    maxX = Math.max(maxX, position.x + halfWidth);
    minY = Math.min(minY, top);
    maxY = Math.max(maxY, bottom);
  }
  if (!Number.isFinite(minX)) {
    minX = 0;
    minY = 0;
    maxX = 1040;
    maxY = 600;
  }
  const margin = 40;
  const x = Math.round(minX - margin);
  const y = Math.round(minY - margin);
  const width = Math.round(Math.max(1040, maxX - minX + margin * 2));
  const height = Math.round(maxY - minY + margin * 2);
  return { positions, viewBox: `${x} ${y} ${width} ${height}` };
}

function nodeHref(node: AtlasNode, lang: Language): string {
  const base = node.canonical_url || `/c/${node.public_id}`;
  if (lang === "ar") return base;
  return `${base}${base.includes("?") ? "&" : "?"}lang=${lang}`;
}

function renderMap(data: AtlasData, lang: Language): string {
  const focus = data.nodes[0];
  if (!focus) return "";
  const { positions, viewBox } = layoutMap(data);
  const typeByCode = new Map(data.types.map((type) => [type.code, type]));
  const focusPos = positions.get(focus.public_id)!;
  const q = data.q.trim();

  const edges = data.edges
    .map((edge) => {
      const from = positions.get(focus.public_id);
      const to = positions.get(edge.to);
      if (!from || !to) return "";
      const type = typeByCode.get(edge.type);
      const style = type ? typeStyle({ code: type.code, color: type.color.startsWith("#") ? type.color : null }) : FALLBACK_STYLE;
      const line = trimLine(from.x, from.y, to.x, to.y, from.r + 2, to.r + 2);
      return `<line class="atlas-edge-line" data-edge-type="${escapeHtml(edge.type)}" x1="${line.x1.toFixed(1)}" y1="${line.y1.toFixed(1)}" x2="${line.x2.toFixed(1)}" y2="${line.y2.toFixed(1)}" stroke="${escapeHtml(
        type?.color ?? style.color
      )}" stroke-width="2"${type?.dash ? ` stroke-dasharray="${type.dash}"` : style.dash ? ` stroke-dasharray="${style.dash}"` : ""} stroke-linecap="round" opacity=".85"></line>`;
    })
    .join("\n");

  const nodes = data.nodes
    .map((node) => {
      const position = positions.get(node.public_id);
      if (!position) return "";
      const isFocus = node.is_focus;
      const hit = q && atlasMatches(q, [node.search_text], node.public_id);
      const classes = [
        "atlas-node",
        isFocus ? "atlas-node-focus" : "",
        hit ? "is-hit" : "",
      ]
        .filter(Boolean)
        .join(" ");
      const groupType = typeByCode.get(node.group);
      const stroke = isFocus ? "var(--accent)" : groupType?.color ?? "var(--border)";
      const firstY = position.y + position.r + 17;
      const tspans = position.lines
        .map((line, idx) =>
          `<tspan x="${position.x.toFixed(1)}"${idx === 0 ? ` y="${firstY.toFixed(1)}"` : ` dy="15"`}>${escapeHtml(line)}</tspan>`
        )
        .join("");
      return `<a class="${classes}" href="${escapeHtml(nodeHref(node, lang))}" data-node-id="${escapeHtml(node.public_id)}" data-node-group="${escapeHtml(
        node.group
      )}" data-search="${escapeHtml(node.search_text)}"${isFocus ? ' data-node-focus="1"' : ""} aria-label="${escapeHtml(
        t(lang, "atlasNodeLabel", { title: node.title, degree: node.degree })
      )}">
        <circle cx="${position.x.toFixed(1)}" cy="${position.y.toFixed(1)}" r="${position.r}" fill="${isFocus ? "var(--brand)" : "var(--surface-2)"}" stroke="${escapeHtml(stroke)}" stroke-width="${isFocus ? 4 : 2}"></circle>
        <text class="atlas-node-label" text-anchor="middle">${tspans}</text>
      </a>`;
    })
    .join("\n");

  const desc = data.q.trim()
    ? t(lang, "atlasSearchCount", { n: data.matched })
    : t(lang, "atlasSummary", { shown: data.shown, total: data.total, groups: data.groups.length });

  return `<figure class="atlas-figure" data-atlas-map>
    <svg class="atlas-svg" viewBox="${viewBox}" role="group" aria-labelledby="atlas-svg-title atlas-svg-desc" data-atlas-svg data-shown="${data.shown}" data-total="${data.total}">
      <title id="atlas-svg-title">${escapeHtml(t(lang, "atlasTitleAround", { title: focus.title }))}</title>
      <desc id="atlas-svg-desc">${escapeHtml(desc)}</desc>
      <g class="atlas-edges" aria-hidden="true">${edges}</g>
      <g class="atlas-nodes">${nodes}</g>
    </svg>
    <figcaption class="muted atlas-caption">${escapeHtml(t(lang, "atlasMapCaption"))}</figcaption>
  </figure>`;
}

function renderLegend(data: AtlasData, lang: Language): string {
  if (!data.types.length) return "";
  return `<ul class="atlas-legend" data-atlas-legend aria-label="${escapeHtml(t(lang, "legendLabel"))}">
    ${data.types
      .map((type) => {
        const style = typeStyle({ code: type.code, color: type.color.startsWith("#") ? type.color : null });
        return `<li><span class="legend-sample">${swatchSvg({ ...style, dash: type.dash || style.dash })}</span><span class="legend-label">${escapeHtml(
          type.label
        )} <code>${escapeHtml(type.code)}</code></span> <span class="badge">${type.count}</span></li>`;
      })
      .join("\n    ")}
  </ul>`;
}

export function renderAtlasPage(
  data: AtlasData,
  origin: string,
  siteLang?: Language,
  theme: Theme = "dark",
  user: { display_name: string; csrf_token?: string } | null = null
): string {
  const lang: Language = siteLang ?? (isLanguage(data.lang) ? data.lang : "ar");
  const focus = data.focus;
  const langSuffix = lang === "ar" ? "" : `?lang=${lang}`;
  const canonical = `${origin}/atlas${focus ? `?focus=${encodeURIComponent(focus.public_id)}` : ""}`;
  const homeHref = `/${langSuffix}`;
  const atlasHref = `/atlas${langSuffix}`;
  const q = data.q.trim();

  const head = `<nav class="crumbs"><a href="${escapeHtml(homeHref)}">${escapeHtml(t(lang, "home"))}</a> / <a href="${escapeHtml(
    atlasHref
  )}">${escapeHtml(t(lang, "atlasCrumb"))}</a>${
    focus && data.group ? ` / <a href="${escapeHtml(atlasUrl({ focus: focus.public_id, lang }))}">${escapeHtml(focus.title)}</a> / <span class="muted">${escapeHtml(data.group_label)}</span>` : focus ? ` / <span class="muted">${escapeHtml(focus.title)}</span>` : ""
  }</nav>
    <h1>${escapeHtml(t(lang, "atlasH1"))}</h1>`;

  if (!focus) {
    const emptyBody = `      ${head}
      <p class="muted">${escapeHtml(t(lang, "atlasDesc"))}</p>
      <p class="empty-box">${escapeHtml(t(lang, "atlasEmpty"))}</p>`;
    return document({
      title: `${t(lang, "atlasH1")} — SAL Gate`,
      description: t(lang, "atlasDescMeta"),
      canonical: `${origin}/atlas`,
      robots: "index, follow",
      ogType: "website",
      body: emptyBody,
      lang,
      user,
      currentPath: "/atlas",
      theme,
      extraHead: `    <script src="/atlas.js" defer></script>`,
    });
  }

  const summaryText = t(lang, "atlasSummary", { shown: data.shown, total: data.total, groups: data.groups.length });
  const countText = q ? t(lang, "atlasSearchCount", { n: data.matched }) : summaryText;
  const zeroText = t(lang, "atlasSearchZero");
  const groupEmptyText = data.group ? t(lang, "atlasGroupEmpty") : t(lang, "atlasNoGroups");

  const hiddenFields = [
    `<input type="hidden" name="focus" value="${escapeHtml(focus.public_id)}">`,
    data.group ? `<input type="hidden" name="group" value="${escapeHtml(data.group)}">` : "",
    data.more ? `<input type="hidden" name="more" value="1">` : "",
    lang !== "ar" ? `<input type="hidden" name="lang" value="${escapeHtml(lang)}">` : "",
  ]
    .filter(Boolean)
    .join("\n      ");

  const groupsHtml = data.groups.length
    ? data.groups
        .map((group) => {
          const style = typeStyle({
            code: group.code,
            color: data.types.find((type) => type.code === group.code)?.color.startsWith("#")
              ? data.types.find((type) => type.code === group.code)!.color
              : null,
          });
          const items = group.nodes
            .map(
              (node) =>
                `<li data-node-item data-node-id="${escapeHtml(node.public_id)}" data-search="${escapeHtml(node.search_text)}"><a class="atlas-item-title" href="${escapeHtml(
                  nodeHref(node, lang)
                )}">${escapeHtml(node.title)}</a> <code>${escapeHtml(node.public_id)}</code> <span class="muted">${node.degree} ${escapeHtml(
                  t(lang, "relationsWord")
                )}</span> <a class="atlas-focus-link" href="${escapeHtml(atlasUrl({ focus: node.public_id, lang }))}">${escapeHtml(
                  t(lang, "atlasFocusAction")
                )}</a></li>`
            )
            .join("\n          ");
          const more =
            group.hidden > 0 && group.code !== data.group
              ? `<p class="atlas-more"><a href="${escapeHtml(group.view_url)}">${escapeHtml(
                  t(lang, "atlasGroupMore", { n: group.hidden })
                )}</a></p>`
              : "";
          return `<section class="atlas-group" data-atlas-group="${escapeHtml(group.code)}">
        <h3 class="atlas-group-title"><span class="atlas-swatch">${swatchSvg({ ...style, dash: data.types.find((type) => type.code === group.code)?.dash || style.dash })}</span> ${escapeHtml(
            group.label
          )} <span class="badge">${group.count}</span></h3>
        ${items ? `<ul class="atlas-group-items">\n          ${items}\n        </ul>` : ""}
        ${more}
      </section>`;
        })
        .join("\n      ")
    : `<p class="empty-box">${escapeHtml(groupEmptyText)}</p>`;

  const cappedNote = data.group && data.group_capped
    ? `<p class="atlas-note muted">${escapeHtml(t(lang, "atlasGroupCapped", { max: data.groups[0]?.nodes.length ?? data.shown }))}</p>`
    : "";

  const moreAll = data.more_url
    ? `<p class="atlas-more-all"><a href="${escapeHtml(data.more_url)}">${escapeHtml(t(lang, "atlasMoreMap"))}</a></p>`
    : "";

  const body = `      <div class="atlas-app" data-atlas data-focus-id="${escapeHtml(focus.public_id)}" data-shown="${data.shown}" data-total="${data.total}" data-groups="${data.groups.length}" data-count-tpl="${escapeHtml(
    t(lang, "atlasSearchCount", { n: "{n}" })
  )}" data-summary-tpl="${escapeHtml(t(lang, "atlasSummary", { shown: "{shown}", total: "{total}", groups: "{groups}" }))}" data-zero-text="${escapeHtml(zeroText)}">
      ${head}
      <p class="muted atlas-lede">${escapeHtml(t(lang, "atlasTitleAround", { title: focus.title }))} <span class="badge">${escapeHtml(
        focus.public_id
      )}</span> · ${focus.degree} ${escapeHtml(t(lang, "relationsWord"))}</p>
      <p class="atlas-actions">
        <a class="button-quiet atlas-back" href="${escapeHtml(data.back_url)}">← ${escapeHtml(t(lang, data.back_key))}</a>
        <a class="button-primary atlas-open" href="${escapeHtml(data.open_url)}">${escapeHtml(t(lang, "atlasOpenConcept"))} →</a>
      </p>
      <form class="atlas-search" method="get" action="/atlas" role="search" data-atlas-search-form>
        <label for="atlas-q">${escapeHtml(t(lang, "atlasSearchLabel"))}</label>
        <div class="atlas-search-row">
          <input id="atlas-q" name="q" type="search" value="${escapeHtml(q)}" placeholder="${escapeHtml(
            t(lang, "atlasSearchPlaceholder")
          )}" autocomplete="off" spellcheck="false" data-atlas-search>
          <button type="submit" class="button-quiet">${escapeHtml(t(lang, "atlasSearchButton"))}</button>
          <a class="atlas-clear" href="${escapeHtml(data.clear_url)}" data-atlas-clear${q ? "" : " hidden"}>${escapeHtml(
            t(lang, "atlasSearchClear")
          )}</a>
        </div>
        ${hiddenFields}
      </form>
      <p class="atlas-count" data-atlas-count role="status" aria-live="polite">${escapeHtml(countText)}</p>
      <p class="atlas-zero muted" data-atlas-zero${q && data.matched === 0 ? "" : " hidden"}>${escapeHtml(zeroText)}</p>
      <div class="atlas-view-tabs" data-atlas-view-tabs role="group" aria-label="${escapeHtml(t(lang, "atlasViewsLabel"))}">
        <button type="button" class="atlas-view-tab" data-atlas-view="list" aria-pressed="false">${escapeHtml(t(lang, "atlasViewList"))}</button>
        <button type="button" class="atlas-view-tab" data-atlas-view="map" aria-pressed="true">${escapeHtml(t(lang, "atlasViewMap"))}</button>
      </div>
      <section class="atlas-list" data-atlas-view-panel="list" aria-labelledby="atlas-list-heading">
        <h2 id="atlas-list-heading">${escapeHtml(t(lang, "atlasGroupsHeading"))}</h2>
        ${groupsHtml}
        ${cappedNote}
        ${moreAll}
      </section>
      <section class="atlas-map" data-atlas-view-panel="map" aria-labelledby="atlas-map-heading">
        <h2 id="atlas-map-heading">${escapeHtml(t(lang, "atlasViewMap"))}</h2>
        ${data.nodes.length > 1 ? renderMap(data, lang) : `<p class="empty-box">${escapeHtml(groupEmptyText)}</p>`}
        ${moreAll}
        ${renderLegend(data, lang)}
      </section>
      </div>`;

  return document({
    title: `${t(lang, "atlasTitleAround", { title: focus.title })} — SAL Gate`,
    description: t(lang, "atlasDescMeta"),
    canonical,
    robots: "index, follow",
    ogType: "website",
    body,
    lang,
    user,
    currentPath: "/atlas",
    theme,
    extraHead: `    <script src="/atlas.js" defer></script>`,
  });
}
