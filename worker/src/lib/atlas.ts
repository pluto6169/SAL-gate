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
const TYPE_ORDER = Object.keys(STYLES);

export function relationStyle(code: string): Style {
  return STYLES[code] ?? FALLBACK_STYLE;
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
      degree: node.degree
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

function renderGraph(data: AtlasData): string {
  const focus = data.focus;
  if (!focus) return `<p class="empty-box">لا يوجد مفهوم منشور لعرضه في الأطلس بعد.</p>`;

  const width = 980;
  const height = 660;
  const cx = width / 2;
  const cy = height / 2;
  const neighbors = data.nodes.filter((node) => !node.is_focus);
  const radius = neighbors.length > 8 ? 268 : 232;
  const minSide = Math.min(width, height);
  const focusRadius = Math.min(46, Math.max(30, minSide * 0.05));

  const positions = new Map<string, { x: number; y: number; r: number }>();
  positions.set(focus.public_id, { x: cx, y: cy, r: focusRadius });
  neighbors.forEach((node, index) => {
    const angle = (2 * Math.PI * index) / Math.max(neighbors.length, 1) - Math.PI / 2;
    const r = Math.min(28, 17 + node.degree * 2);
    positions.set(node.public_id, {
      x: cx + Math.cos(angle) * radius,
      y: cy + Math.sin(angle) * radius,
      r
    });
  });

  const titleById = new Map(data.nodes.map((node) => [node.public_id, node.title]));
  const typeLabels = new Map(data.types.map((type) => [type.code, type.label]));

  const edgeMarkup = data.edges
    .map((edge) => {
      const from = positions.get(edge.from);
      const to = positions.get(edge.to);
      if (!from || !to) return "";
      const style = relationStyle(edge.type);
      const line = trimLine(from.x, from.y, to.x, to.y, from.r, to.r);
      const mx = (line.x1 + line.x2) / 2;
      const my = (line.y1 + line.y2) / 2;
      const label = typeLabels.get(edge.type) ?? edge.type;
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
      const label = truncate(node.title, isFocus ? 24 : 18);
      const fill = isFocus ? "var(--brand)" : "var(--surface-2)";
      const textFill = isFocus ? "var(--black)" : "var(--text)";
      return `<a class="atlas-node${isFocus ? " atlas-node-focus" : ""}" href="${escapeHtml(
        node.canonical_url
      )}" data-node="${nodeData(node)}" aria-label="${escapeHtml(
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
        <button type="button" data-atlas-zoom="reset" aria-label="إعادة الضبط">إعادة الضبط</button>
        <span class="muted atlas-hint">اسحب للتحريك، عجلة الفأرة للتكبير. اضغط عقدة أو علاقة للتفاصيل.</span>
      </div>
      <div class="atlas-canvas">
        <svg class="atlas-svg" viewBox="0 0 ${width} ${height}" role="group" aria-labelledby="atlas-svg-title atlas-svg-desc" data-atlas-svg data-limit="${data.limit}" data-shown="${data.shown}" data-total="${data.total}">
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
            const style = relationStyle(type.code);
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

  const textNodes = data.nodes
    .map(
      (node) => `<li><a href="${escapeHtml(node.canonical_url)}">${escapeHtml(node.title)}</a>
        <span class="badge">${escapeHtml(node.public_id)}</span>
        <span class="muted">${node.is_focus ? "المفهوم المحور" : "جارٍ"} · ${node.degree} علاقة · ${escapeHtml(
          stateLabel(node.state)
        )}</span></li>`
    )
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

  const body = `      <nav class="crumbs"><a href="/">الرئيسية</a> / <span class="muted">الأطلس</span></nav>
      <h1>أطلس المفاهيم</h1>
      <p class="muted">رسم بياني للمفاهيم المنشورة والعلاقات المعتمدة بينها. يبدأ بمفهوم محور ويعرض جيرانه في جولة أولى فقط.</p>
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
        <button type="submit">تحديث الأطلس</button>
      </form>
      ${
        focus
          ? `<p class="atlas-meta" data-atlas-meta>عرض ${data.shown} من أصل ${data.total} جارًا (حد الجولة الأولى ${data.limit}).</p>`
          : ""
      }
      ${renderLegend(data)}
      <figure class="atlas-figure">
        ${focus ? renderGraph(data) : `<p class="empty-box">لا يوجد مفهوم منشور لعرضه في الأطلس بعد.</p>`}
        <figcaption class="muted">اللون والشكل معًا يميزان نوع العلاقة. كل عقدة رابط إلى صفحة المفهوم، والبديل النصي أسفل الرسم فيه كل العلاقات.</figcaption>
      </figure>
      <details class="atlas-alternative" data-atlas-text>
        <summary>البديل النصي الكامل للأطلس</summary>
        <p class="muted">يعمل هذا البديل بدون JavaScript، وفيه كل العقد والعلاقات المعروضة.</p>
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
            )}">${escapeHtml(focus.title)}</a></p>`
          : ""
      }`;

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

