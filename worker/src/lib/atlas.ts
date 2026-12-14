import { document, escapeHtml } from "./html";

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
  depth: number;
  parent: string | null;
  expanded: boolean;
  expand_url: string | null;
}

export interface AtlasEdge {
  id: number;
  type: string;
  from: string;
  to: string;
  from_title: string;
  to_title: string;
}

export interface AtlasType {
  code: string;
  label: string;
  count: number;
  color: string;
  dash: string;
  glyph: string;
  fixed: boolean;
}

export interface AtlasData {
  focus: AtlasNode | null;
  nodes: AtlasNode[];
  edges: AtlasEdge[];
  types: AtlasType[];
  schemes: Array<{ code: string; title: string }>;
  relation: string;
  branch: string;
  lang: string;
  shown: number;
  total: number;
  limit: number;
  maxNodes: number;
  perExpand: number;
  expanded: string[];
  expandTruncated: boolean;
  limitReached: boolean;
  expandedUrl: string;
  resetUrl: string;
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
  translation_of: { color: "var(--rel-translation-of)", dash: "1 4", glyph: "diamond" }
};

const FALLBACK_STYLE: Style = { color: "var(--rel-default)", dash: "3 3", glyph: "circle" };

const PALETTE: Array<{ name: string; hex: string }> = [
  { name: "purple", hex: "#b79cff" },
  { name: "yellow", hex: "#f5e6a8" },
  { name: "cyan", hex: "#6fe3ee" },
  { name: "burgundy", hex: "#d76a8c" },
  { name: "pink", hex: "#ff9ab8" }
];

const STATE_AR: Record<string, string> = {
  draft: "مسودة",
  in_review: "قيد المراجعة",
  approved: "معتمد",
  published: "منشور",
  rejected: "مرفوض",
  archived: "مؤرشف"
};

export function stateLabel(state: string): string {
  return STATE_AR[state] ?? state;
}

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

// A custom colour must stay readable on the dark surface (#131018) and on the
// light surface (#ffffff). If it fails either test, use the closest project
// palette colour instead. Palette colours are CSS variables, so they follow
// the active theme.
export function safeRelationColor(raw: string | null): string | null {
  if (!raw || !/^#[0-9a-fA-F]{6}$/.test(raw)) return null;
  const hex = raw.toLowerCase();
  if (contrast(hex, "#131018") >= 3 && contrast(hex, "#ffffff") >= 3) return hex;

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

export function typeStyle(type: {
  code: string;
  color?: string | null;
}): Style {
  const base = STYLES[type.code];
  if (base) return base;
  const color = safeRelationColor(type.color ?? null);
  return { ...FALLBACK_STYLE, color: color ?? FALLBACK_STYLE.color };
}

function glyphSvg(style: Style, x: number, y: number, size = 4): string {
  const color = escapeHtml(style.color);
  switch (style.glyph) {
    case "ring":
      return `<circle cx="${x}" cy="${y}" r="${size + 1}" fill="var(--surface)" stroke="${color}" stroke-width="2"></circle>`;
    case "square":
      return `<rect x="${x - size}" y="${y - size}" width="${size * 2}" height="${size * 2}" fill="${color}"></rect>`;
    case "diamond":
      return `<polygon points="${x},${y - size - 2} ${x + size + 2},${y} ${x},${y + size + 2} ${x - size - 2},${y}" fill="${color}"></polygon>`;
    case "triangle":
      return `<polygon points="${x},${y - size - 2} ${x + size + 2},${y + size} ${x - size - 2},${y + size}" fill="${color}"></polygon>`;
    default:
      return `<circle cx="${x}" cy="${y}" r="${size}" fill="${color}"></circle>`;
  }
}

function truncate(text: string, max: number): string {
  const chars = [...text];
  return chars.length > max ? `${chars.slice(0, max - 1).join("")}…` : text;
}

function lineSample(style: Style): string {
  return `<svg class="legend-swatch" width="54" height="18" viewBox="0 0 54 18" aria-hidden="true" focusable="false"><line x1="3" y1="9" x2="51" y2="9" stroke="${escapeHtml(
    style.color
  )}" stroke-width="3"${style.dash ? ` stroke-dasharray="${style.dash}"` : ""} stroke-linecap="round"></line>${glyphSvg(
    style,
    27,
    9,
    3
  )}</svg>`;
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
    y2: y2 - uy * r2
  };
}

function nodeData(node: AtlasNode): string {
  return escapeHtml(
    JSON.stringify({
      public_id: node.public_id,
      title: node.title,
      title_lang: node.title_lang,
      definition: node.definition,
      definition_lang: node.definition_lang,
      state: node.state,
      url: node.canonical_url,
      degree: node.degree,
      expand_url: node.expand_url,
      depth: node.depth
    })
  );
}

function edgeData(edge: AtlasEdge, typeLabel: string): string {
  return escapeHtml(
    JSON.stringify({
      type: edge.type,
      label: typeLabel,
      from: edge.from,
      to: edge.to,
      from_title: edge.from_title,
      to_title: edge.to_title
    })
  );
}

interface Position {
  x: number;
  y: number;
  r: number;
}

interface Geometry {
  positions: Map<string, Position>;
  width: number;
  height: number;
  x: number;
  y: number;
}

function layout(data: AtlasData): Geometry {
  const focus = data.focus!;
  const nodes = data.nodes;
  const baseWidth = 980;
  const baseHeight = 660;
  const cx = baseWidth / 2;
  const cy = baseHeight / 2;
  const positions = new Map<string, Position>();

  const firstRing = nodes.filter((node) => node.depth === 1);
  const ringRadius = firstRing.length > 8 ? 268 : 232;
  positions.set(focus.public_id, { x: cx, y: cy, r: 42 });
  firstRing.forEach((node, index) => {
    const angle = (2 * Math.PI * index) / Math.max(firstRing.length, 1) - Math.PI / 2;
    positions.set(node.public_id, {
      x: cx + Math.cos(angle) * ringRadius,
      y: cy + Math.sin(angle) * ringRadius,
      r: 18
    });
  });

  const childrenByParent = new Map<string, AtlasNode[]>();
  for (const node of nodes) {
    if (node.depth < 2 || !node.parent) continue;
    const list = childrenByParent.get(node.parent) ?? [];
    list.push(node);
    childrenByParent.set(node.parent, list);
  }

  const placeChildren = (parentId: string, depth: number) => {
    const parent = positions.get(parentId);
    const children = childrenByParent.get(parentId) ?? [];
    if (!parent || !children.length) return;

    const dx = parent.x - cx;
    const dy = parent.y - cy;
    const baseAngle = Math.atan2(dy, dx);
    const spread = children.length > 1 ? Math.min(1.25, children.length * 0.22) : 0;
    const distance = 116 + (children.length > 6 ? 34 : 0);
    const radius = depth >= 3 ? 12 : 15;

    children.forEach((child, index) => {
      const offset =
        children.length === 1 ? 0 : -spread / 2 + (spread * index) / (children.length - 1);
      const angle = baseAngle + offset;
      positions.set(child.public_id, {
        x: parent.x + Math.cos(angle) * distance,
        y: parent.y + Math.sin(angle) * distance,
        r: radius
      });
    });
    for (const child of children) placeChildren(child.public_id, depth + 1);
  };

  for (const node of nodes) {
    if (node.depth === 1) placeChildren(node.public_id, 2);
  }

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const position of positions.values()) {
    minX = Math.min(minX, position.x - position.r);
    minY = Math.min(minY, position.y - position.r);
    maxX = Math.max(maxX, position.x + position.r);
    maxY = Math.max(maxY, position.y + position.r + 22);
  }
  if (!Number.isFinite(minX)) {
    minX = 0;
    minY = 0;
    maxX = baseWidth;
    maxY = baseHeight;
  }

  const margin = 74;
  const x = minX - margin;
  const y = minY - margin;
  const width = Math.max(baseWidth, maxX - minX + margin * 2);
  const height = Math.max(baseHeight, maxY - minY + margin * 2);
  return { positions, width: Math.round(width), height: Math.round(height), x, y };
}

function renderGraph(data: AtlasData): string {
  const focus = data.focus;
  if (!focus) return `<p class="empty-box">لا يوجد مفهوم منشور لعرضه في الأطلس بعد.</p>`;

  const geometry = layout(data);
  const positions = geometry.positions;
  const typeByCode = new Map(data.types.map((type) => [type.code, type]));
  const titleById = new Map(data.nodes.map((node) => [node.public_id, node.title]));

  const edgeMarkup = data.edges
    .map((edge) => {
      const from = positions.get(edge.from);
      const to = positions.get(edge.to);
      if (!from || !to) return "";
      const type = typeByCode.get(edge.type);
      const style = type ? typeStyle(type) : FALLBACK_STYLE;
      const label = type?.label ?? edge.type;
      const line = trimLine(from.x, from.y, to.x, to.y, from.r, to.r);
      const mx = (line.x1 + line.x2) / 2;
      const my = (line.y1 + line.y2) / 2;
      return `<g class="atlas-edge" role="button" tabindex="0" data-edge-type="${escapeHtml(
        edge.type
      )}" aria-label="${escapeHtml(
        `علاقة ${label}: من ${edge.from_title} إلى ${edge.to_title}`
      )}" data-edge="${edgeData(edge, label)}">
        <line class="atlas-edge-hit" x1="${line.x1}" y1="${line.y1}" x2="${line.x2}" y2="${line.y2}" stroke="transparent" stroke-width="16"></line>
        <line x1="${line.x1}" y1="${line.y1}" x2="${line.x2}" y2="${line.y2}" stroke="${escapeHtml(
          style.color
        )}" stroke-width="2.5"${style.dash ? ` stroke-dasharray="${style.dash}"` : ""} stroke-linecap="round"></line>
        ${glyphSvg(style, mx, my, 4)}
      </g>`;
    })
    .join("\n");

  const nodeMarkup = data.nodes
    .map((node) => {
      const position = positions.get(node.public_id);
      if (!position) return "";
      const isFocus = node.is_focus;
      const label = truncate(node.title, isFocus ? 24 : node.depth > 1 ? 16 : 18);
      const fill = isFocus ? "var(--brand)" : node.depth > 1 ? "var(--surface)" : "var(--surface-2)";
      const textFill = isFocus ? "var(--black)" : "var(--text)";
      return `<a class="atlas-node${isFocus ? " atlas-node-focus" : ""}${
        node.expanded ? " atlas-node-expanded" : ""
      }" href="${escapeHtml(node.canonical_url)}" data-node="${nodeData(node)}" aria-label="${escapeHtml(
        `${node.title} — ${node.degree} علاقة`
      )}">
        <circle cx="${position.x}" cy="${position.y}" r="${position.r}" fill="${fill}" stroke="${
        isFocus ? "var(--accent)" : "var(--border)"
      }" stroke-width="${isFocus ? 4 : 2}"></circle>
        <text class="atlas-node-count" x="${position.x}" y="${
        position.y + 5
      }" text-anchor="middle" fill="${textFill}">${node.degree}</text>
        <text class="atlas-node-label" x="${position.x}" y="${position.y + position.r + 18}" text-anchor="middle">${escapeHtml(
          label
        )}</text>
      </a>`;
    })
    .join("\n");

  return `<div class="atlas-toolbar" role="group" aria-label="تكبير وتحريك الرسم">
        <button type="button" data-atlas-zoom="in" aria-label="تكبير">+</button>
        <button type="button" data-atlas-zoom="out" aria-label="تصغير">−</button>
        <button type="button" data-atlas-zoom="reset" aria-label="إعادة ضبط التكبير">إعادة الضبط</button>
        <a class="atlas-reset" href="${escapeHtml(data.resetUrl)}" data-atlas-reset>رجوع إلى الجولة الأولى</a>
        <span class="muted atlas-hint">اسحب للتحريك، عجلة الفأرة للتكبير. اضغط عقدة أو علاقة للتفاصيل.</span>
      </div>
      <div class="atlas-canvas">
        <svg class="atlas-svg" viewBox="${geometry.x} ${geometry.y} ${geometry.width} ${geometry.height}" role="group" aria-labelledby="atlas-svg-title atlas-svg-desc" data-atlas-svg data-limit="${data.limit}" data-shown="${data.shown}" data-total="${data.total}" data-nodes="${data.nodes.length}" data-expand-truncated="${
        data.expandTruncated ? 1 : 0
      }" data-limit-reached="${data.limitReached ? 1 : 0}">
          <title id="atlas-svg-title">أطلس المفاهيم حول ${escapeHtml(focus.title)}</title>
          <desc id="atlas-svg-desc">${escapeHtml(
            `${data.shown} جارًا ظاهرًا من أصل ${data.total}، و${data.edges.length} علاقة معروضة.`
          )}</desc>
          <g class="atlas-edges">${edgeMarkup}</g>
          <g class="atlas-nodes">${nodeMarkup}</g>
        </svg>
        <aside class="atlas-panel" id="atlas-panel" hidden aria-live="polite" aria-label="تفاصيل العنصر المحدد">
          <button class="atlas-panel-close" type="button" aria-label="إغلاق التفاصيل">×</button>
          <div class="atlas-panel-body"></div>
        </aside>
      </div>`;
}

function renderLegend(data: AtlasData): string {
  return `<ul class="atlas-legend" data-atlas-legend aria-label="مفتاح ألوان العلاقات">
        ${data.types
          .map((type) => {
            const style = typeStyle(type);
            const active = data.relation === type.code;
            return `<li${active ? ' class="is-active"' : ""}><span class="legend-sample">${lineSample(
              style
            )}</span><span class="legend-label">${escapeHtml(type.label)} <code>${escapeHtml(
              type.code
            )}</code></span><span class="badge">${type.count}</span></li>`;
          })
          .join("\n        ")}
      </ul>`;
}

export function renderAtlasPage(data: AtlasData, origin: string): string {
  const focus = data.focus;
  const canonical = `${origin}/atlas${focus ? `?focus=${encodeURIComponent(focus.public_id)}` : ""}`;
  const expanded = new Set(data.expanded);

  const textNodes = data.nodes
    .map((node) => {
      const expand =
        node.expand_url === null
          ? ""
          : node.expanded
            ? ` <span class="badge">موسّع</span>`
            : ` <a class="expand-link" href="${escapeHtml(node.expand_url)}">توسيع</a>`;
      return `<li><a href="${escapeHtml(node.canonical_url)}">${escapeHtml(node.title)}</a>
        <span class="badge">${escapeHtml(node.public_id)}</span>
        <span class="muted">${node.is_focus ? "المفهوم المحور" : "جارٍ"} · ${node.degree} علاقة · ${escapeHtml(
          stateLabel(node.state)
        )}</span>${expand}</li>`;
    })
    .join("\n          ");

  const textEdges = data.edges
    .map((edge) => {
      const label = data.types.find((type) => type.code === edge.type)?.label ?? edge.type;
      return `<li><span class="badge">${escapeHtml(label)}</span> من <a href="/c/${encodeURIComponent(
        edge.from
      )}">${escapeHtml(edge.from_title)}</a> إلى <a href="/c/${encodeURIComponent(
        edge.to
      )}">${escapeHtml(edge.to_title)}</a></li>`;
    })
    .join("\n          ");

  const schemes = data.schemes
    .map(
      (scheme) =>
        `<option value="${escapeHtml(scheme.code)}"${data.branch === scheme.code ? " selected" : ""}>${escapeHtml(
          scheme.title
        )}</option>`
    )
    .join("");

  const relationOptions = data.types
    .map(
      (type) =>
        `<option value="${escapeHtml(type.code)}"${data.relation === type.code ? " selected" : ""}>${escapeHtml(
          type.label
        )} (${escapeHtml(type.code)})</option>`
    )
    .join("");

  const hiddenExpanded = data.expanded
    .map((id) => `<input type="hidden" name="expand" value="${escapeHtml(id)}">`)
    .join("");

  const notices: string[] = [];
  if (data.limitReached) {
    notices.push(
      `وصل الرسم إلى الحد الأقصى (${data.maxNodes} عقدة). أعد الضبط أو قلّل التوسيع لعرض عقد أخرى.`
    );
  } else if (data.expandTruncated) {
    notices.push(
      `أُضيف أول ${data.perExpand} جارًا فقط لهذه العقدة، وهو حد كل توسيع.`
    );
  }

  const body = `      <nav class="crumbs"><a href="/">الرئيسية</a> / <span class="muted">الأطلس</span></nav>
      <h1>أطلس المفاهيم</h1>
      <p class="muted">رسم بياني للمفاهيم المنشورة والعلاقات المعتمدة بينها. يبدأ بمفهوم محور ويعرض جيرانه في جولة أولى، ويمكن توسيع أي جار عند الطلب.</p>
      <form class="atlas-controls" method="get" action="/atlas" role="search">
        <label for="atlas-focus">المفهوم المحور</label>
        <input id="atlas-focus" name="focus" type="search" value="${escapeHtml(
          focus?.public_id ?? ""
        )}" placeholder="SAL-CON-000001 أو جزء من التسمية">
        <label for="atlas-relation">نوع العلاقة</label>
        <select id="atlas-relation" name="relation">
          <option value="">كل الأنواع</option>
          ${relationOptions}
        </select>
        <label for="atlas-branch">فرع الشجرة</label>
        <select id="atlas-branch" name="branch">
          <option value="">كل الفروع</option>
          ${schemes}
        </select>
        ${data.lang !== "ar" ? `<input type="hidden" name="lang" value="${escapeHtml(data.lang)}">` : ""}
        ${hiddenExpanded}
        <button type="submit">تحديث الأطلس</button>
      </form>
      ${
        notices.length
          ? `<div class="atlas-notice" role="status" data-atlas-notice>${notices
              .map((notice) => escapeHtml(notice))
              .join(" ")}</div>`
          : ""
      }
      ${
        focus
          ? `<p class="atlas-meta" data-atlas-meta>عرض ${data.shown} من أصل ${data.total} جارًا (حد الجولة الأولى ${data.limit}، وحد الرسم ${data.maxNodes} عقدة).</p>`
          : ""
      }
      ${renderLegend(data)}
      <figure class="atlas-figure">
        ${focus ? renderGraph(data) : `<p class="empty-box">لا يوجد مفهوم منشور لعرضه في الأطلس بعد.</p>`}
        <figcaption class="muted">اللون والشكل معًا يميزان نوع العلاقة. كل عقدة رابط إلى صفحة المفهوم، والبديل النصي أسفل الرسم فيه كل العلاقات.</figcaption>
      </figure>
      <details class="atlas-alternative" data-atlas-text>
        <summary>البديل النصي الكامل للأطلس</summary>
        <p class="muted">يعمل هذا البديل بدون JavaScript، وفيه كل العقد والعلاقات المعروضة، وروابط التوسيع.</p>
        <h2>العقد (${data.nodes.length})</h2>
        <ul class="atlas-text-nodes">
          ${textNodes || "<li>لا توجد عقد.</li>"}
        </ul>
        <h2>العلاقات (${data.edges.length})</h2>
        <ul class="atlas-text-edges">
          ${textEdges || "<li>لا توجد علاقات معروضة.</li>"}
        </ul>
      </details>
      ${
        focus
          ? `<p class="muted">المفهوم المحور: <a href="${escapeHtml(
              focus.canonical_url
            )}">${escapeHtml(focus.title)}</a>${expanded.size ? ` · الرسم موسّع من ${expanded.size} عقدة` : ""}</p>`
          : ""}`;

  return document({
    title: focus ? `أطلس المفاهيم حول ${focus.title} — SAL Gate` : "أطلس المفاهيم — SAL Gate",
    description: "رسم بياني تفاعلي للمفاهيم المنشورة والعلاقات المعتمدة بينها في SAL Gate.",
    canonical,
    robots: "index, follow",
    ogType: "website",
    body,
    extraHead: `    <script src="/atlas.js" defer></script>`
  });
}
