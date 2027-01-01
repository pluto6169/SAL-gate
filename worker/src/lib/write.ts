// «محرّر البحث» / Research editor: shared validation, size limits and a small
// allowlist HTML sanitizer. No external library; the draft belongs to its
// signed-in owner and is never parsed by public pages or AI code.

export type WriteLang = "ar" | "en" | "fr";
export type WriteCitationStyle = "apa" | "mla" | "bibtex" | "arabic";

export const WRITE_LANGS: WriteLang[] = ["ar", "en", "fr"];
export const WRITE_STYLES: WriteCitationStyle[] = ["apa", "mla", "bibtex", "arabic"];
export const WRITE_MAX_BYTES = 256 * 1024;
export const WRITE_SNAPSHOTS_MAX = 20;
export const WRITE_SNAPSHOT_MAX_BYTES = 128 * 1024;
export const WRITE_SNAPSHOTS_TOTAL_MAX_BYTES = 1024 * 1024;
export const WRITE_REQUEST_MAX_BYTES = WRITE_MAX_BYTES + WRITE_SNAPSHOTS_TOTAL_MAX_BYTES + 128 * 1024;
export const WRITE_SNAPSHOT_ID_RE = /^snap-[A-Za-z0-9_-]{4,40}$/;
export const WRITE_TITLE_MAX = 200;
export const WRITE_SOURCES_MAX = 100;
export const WRITE_SOURCE_FIELDS_MAX = {
  author: 200,
  authors: 12,
  year: 20,
  title: 500,
  publisher: 300,
  page: 40,
  url: 1000,
  doi: 300,
  pdfName: 200
} as const;

export const WRITE_PDF_ID_RE = /^pdf-[A-Za-z0-9_-]{4,40}$/;

export type WriteSourceKind = "manual" | "link" | "pdf";

export interface WriteSource {
  id: string;
  authors: string[];
  year: string;
  title: string;
  publisher: string;
  page: string;
  url: string;
  doi: string;
  kind: WriteSourceKind;
  read: boolean;
  pdfId: string;
  pdfName: string;
}

export interface WriteSwotAnalysis {
  strengths: string[];
  weaknesses: string[];
  opportunities: string[];
  threats: string[];
}

export interface WriteFishboneBranch {
  id: string;
  title: string;
  items: string[];
}

export interface WriteFishboneAnalysis {
  problem: string;
  branches: WriteFishboneBranch[];
}

export interface WriteScamperAnalysis {
  substitute: string[];
  combine: string[];
  adapt: string[];
  modify: string[];
  otherUse: string[];
  eliminate: string[];
  reverse: string[];
}

export interface WriteAnalyses {
  swot: WriteSwotAnalysis;
  fishbone: WriteFishboneAnalysis;
  scamper: WriteScamperAnalysis;
}

export const WRITE_ANALYSIS_KINDS = ["swot", "fishbone", "scamper"] as const;
export const WRITE_ANALYSIS_MAX_ITEMS = 40;
export const WRITE_ANALYSIS_MAX_BRANCHES = 6;
export const WRITE_ANALYSIS_ITEM_MAX = 500;
export const WRITE_ANALYSIS_BRANCH_TITLE_MAX = 80;
export const WRITE_ANALYSIS_KEYS = {
  swot: ["strengths", "weaknesses", "opportunities", "threats"],
  scamper: ["substitute", "combine", "adapt", "modify", "otherUse", "eliminate", "reverse"]
} as const;

export interface WriteSnapshotContent {
  title: string;
  docLang: WriteLang;
  citationStyle: WriteCitationStyle;
  html: string;
  sources: WriteSource[];
  analyses: WriteAnalyses;
}

export interface WriteSnapshot {
  id: string;
  createdAt: string;
  name: string;
  auto: boolean;
  seq: number;
  words: number;
  images: string[];
  content: WriteSnapshotContent;
}

export interface WriteDraft {
  title: string;
  docLang: WriteLang;
  citationStyle: WriteCitationStyle;
  html: string;
  sources: WriteSource[];
  analyses: WriteAnalyses;
  snapshots: WriteSnapshot[];
}

export interface WriteUpload {
  title: string;
  docLang: WriteLang;
  citationStyle: WriteCitationStyle;
  html: string;
  sources: WriteSource[];
  analyses?: WriteAnalyses;
  snapshots?: WriteSnapshot[];
  csrf_token?: string;
}

const SOURCE_ID_RE = /^src-[A-Za-z0-9_-]{2,40}$/;
const DOI_RE = /^10\.\d{4,9}\/\S+$/;
const FN_ID_RE = /^w-fn-\d{1,3}$/;
const FN_REF_ID_RE = /^w-fnref-\d{1,3}$/;
const STYLE_SET = new Set<string>(WRITE_STYLES);

export function isWriteLang(value: unknown): value is WriteLang {
  return value === "ar" || value === "en" || value === "fr";
}

export function isCitationStyle(value: unknown): value is WriteCitationStyle {
  return typeof value === "string" && STYLE_SET.has(value);
}

export function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export function normDoi(value: unknown): string {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) return "";
  const cleaned = raw
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "")
    .replace(/^doi:\s*/i, "")
    .trim();
  return DOI_RE.test(cleaned) && cleaned.length <= WRITE_SOURCE_FIELDS_MAX.doi ? cleaned : "";
}

export function safeHttpUrl(value: unknown): string {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw || raw.length > WRITE_SOURCE_FIELDS_MAX.url) return "";
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    return parsed.href;
  } catch {
    return "";
  }
}

export function emptyAnalyses(): WriteAnalyses {
  return {
    swot: { strengths: [], weaknesses: [], opportunities: [], threats: [] },
    fishbone: { problem: "", branches: [] },
    scamper: { substitute: [], combine: [], adapt: [], modify: [], otherUse: [], eliminate: [], reverse: [] }
  };
}

function normalizeAnalysisItems(raw: unknown): string[] {
  const out: string[] = [];
  if (!Array.isArray(raw)) return out;
  for (const item of raw) {
    const text = cleanText(item, WRITE_ANALYSIS_ITEM_MAX);
    if (text && !out.includes(text)) out.push(text);
    if (out.length >= WRITE_ANALYSIS_MAX_ITEMS) break;
  }
  return out;
}

export function normalizeAnalyses(raw: unknown): WriteAnalyses {
  const out = emptyAnalyses();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  const r = raw as Record<string, unknown>;
  const swot = r.swot && typeof r.swot === "object" && !Array.isArray(r.swot) ? (r.swot as Record<string, unknown>) : {};
  for (const key of WRITE_ANALYSIS_KEYS.swot) out.swot[key] = normalizeAnalysisItems(swot[key]);
  const scamper = r.scamper && typeof r.scamper === "object" && !Array.isArray(r.scamper) ? (r.scamper as Record<string, unknown>) : {};
  for (const key of WRITE_ANALYSIS_KEYS.scamper) out.scamper[key] = normalizeAnalysisItems(scamper[key]);
  const fishbone = r.fishbone && typeof r.fishbone === "object" && !Array.isArray(r.fishbone) ? (r.fishbone as Record<string, unknown>) : {};
  out.fishbone.problem = cleanText(fishbone.problem, WRITE_ANALYSIS_ITEM_MAX);
  if (Array.isArray(fishbone.branches)) {
    const seen = new Set<string>();
    for (const rawBranch of fishbone.branches) {
      if (out.fishbone.branches.length >= WRITE_ANALYSIS_MAX_BRANCHES) break;
      if (!rawBranch || typeof rawBranch !== "object" || Array.isArray(rawBranch)) continue;
      const b = rawBranch as Record<string, unknown>;
      let id = cleanText(b.id, 20).replace(/[^A-Za-z0-9_-]/g, "");
      if (!id || seen.has(id)) id = `b${out.fishbone.branches.length + 1}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.fishbone.branches.push({
        id,
        title: cleanText(b.title, WRITE_ANALYSIS_BRANCH_TITLE_MAX),
        items: normalizeAnalysisItems(b.items)
      });
    }
  }
  return out;
}

export function emptyDraft(lang: WriteLang = "ar"): WriteDraft {
  return { title: "", docLang: lang, citationStyle: "apa", html: "", sources: [], analyses: emptyAnalyses(), snapshots: [] };
}

export function normalizeSource(raw: unknown, index = 0): WriteSource | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === "string" && SOURCE_ID_RE.test(r.id) ? r.id : `src-${index + 1}`;
  const authorsRaw = Array.isArray(r.authors)
    ? r.authors
    : typeof r.authors === "string"
      ? r.authors.split(/[;؛\n]/)
      : [];
  const authors: string[] = [];
  for (const item of authorsRaw) {
    const name = cleanText(item, WRITE_SOURCE_FIELDS_MAX.author);
    if (name && !authors.includes(name)) authors.push(name);
    if (authors.length >= WRITE_SOURCE_FIELDS_MAX.authors) break;
  }
  const pdfIdRaw = typeof r.pdfId === "string" && WRITE_PDF_ID_RE.test(r.pdfId) ? r.pdfId : "";
  const isPdf = r.kind === "pdf" && pdfIdRaw !== "";
  const kind: WriteSourceKind = isPdf ? "pdf" : r.kind === "link" ? "link" : "manual";
  return {
    id,
    authors,
    year: cleanText(r.year, WRITE_SOURCE_FIELDS_MAX.year),
    title: cleanText(r.title, WRITE_SOURCE_FIELDS_MAX.title),
    publisher: cleanText(r.publisher, WRITE_SOURCE_FIELDS_MAX.publisher),
    page: cleanText(r.page, WRITE_SOURCE_FIELDS_MAX.page),
    url: safeHttpUrl(r.url),
    doi: normDoi(r.doi),
    kind,
    read: r.read === true,
    pdfId: isPdf ? pdfIdRaw : "",
    pdfName: isPdf ? cleanText(r.pdfName, WRITE_SOURCE_FIELDS_MAX.pdfName) : ""
  };
}

export const WRITE_EXPORT_MAX_BYTES = 14 * 1024 * 1024;
export const WRITE_IMAGE_MAX_BYTES = 3 * 1024 * 1024;
export const WRITE_EXPORT_IMAGES_MAX = 20;
export const WRITE_FONTS = ["Arial", "Simplified Arabic", "Calibri", "Times New Roman"] as const;
export const WRITE_IMAGE_ID_RE = /^img-[A-Za-z0-9_-]{4,40}$/;

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const ALIGN_SET = new Set(["left", "center", "right", "justify"]);
const DIR_SET = new Set(["rtl", "ltr"]);
const LINE_SET = new Set(["1", "1.5", "2"]);
const FONT_SET = new Set<string>(WRITE_FONTS);

function safeColor(value: unknown): string {
  const raw = cleanText(value, 8);
  return HEX_COLOR_RE.test(raw) ? raw.toLowerCase() : "";
}

function safeNumberText(value: unknown, min: number, max: number, integer = true): string {
  const raw = cleanText(value, 8);
  if (!raw || !/^-?\d+(?:\.\d+)?$/.test(raw)) return "";
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min || n > max) return "";
  return integer ? String(Math.round(n)) : String(n);
}

export function sanitizeDraftHtml(input: unknown): string {
  let html = typeof input === "string" ? input : "";
  if (!html) return "";
  // Drop dangerous raw blocks and comments before tokenizing.
  html = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<\s*(script|style|iframe|object|embed|template|noscript|svg|math)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|style|iframe|object|embed|template|noscript|svg|math)\b[^>]*\/?>/gi, "");

  const allowed = new Set([
    "h1", "h2", "h3", "p", "br", "ul", "ol", "li", "blockquote", "div", "hr",
    "strong", "em", "b", "i", "u", "s", "strike", "sub", "mark", "sup", "a", "span", "section",
    "figure", "figcaption", "img", "table", "thead", "tbody", "tfoot", "tr", "th", "td"
  ]);
  const voidTags = new Set(["br", "hr", "img"]);
  const blockTags = new Set(["p", "h1", "h2", "h3", "li", "blockquote", "div", "figcaption"]);

  const escText = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const escAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const decodeAttr = (s: string) => s
    .replace(/&quot;/g, '"').replace(/&#0*39;|&#x0*27;|&#39;/gi, "'")
    .replace(/&#0*60;|&#x0*3c;/gi, "<").replace(/&#0*62;|&#x0*3e;/gi, ">")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const safeHref = (raw: string): string => {
    const href = decodeAttr(raw).trim();
    if (!href || href.length > 1200) return "";
    if (/^#(?:[A-Za-z][A-Za-z0-9_-]{0,60})?$/.test(href)) return href;
    if (/^\/(?!\/)[^\s"'<>]{0,300}$/.test(href)) return href;
    if (/^(?:https?:\/\/|mailto:)/i.test(href)) {
      try {
        const u = new URL(href);
        if (u.protocol === "http:" || u.protocol === "https:" || u.protocol === "mailto:") return href;
      } catch {
        return "";
      }
    }
    return "";
  };

  let out = "";
  const tokenRe = /<[^>]*>|[^<]+/g;
  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(html))) {
    const token = match[0];
    if (!token.startsWith("<")) {
      out += escText(token);
      continue;
    }
    if (token.startsWith("<!")) continue;
    const tagMatch = /^<\s*(\/?)\s*([A-Za-z0-9]+)([\s\S]*?)\s*(\/?)>$/.exec(token);
    if (!tagMatch) {
      out += escText(token);
      continue;
    }
    const closing = tagMatch[1] === "/";
    const tag = tagMatch[2]!.toLowerCase();
    const attrRaw = tagMatch[3] ?? "";
    const selfClose = tagMatch[4] === "/";
    if (!allowed.has(tag)) continue;
    if (closing) {
      if (!voidTags.has(tag)) out += `</${tag}>`;
      continue;
    }
    if (tag === "br") {
      out += "<br>";
      continue;
    }
    const attrs = new Map<string, string>();
    const attrRe = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
    let am: RegExpExecArray | null;
    while ((am = attrRe.exec(attrRaw))) {
      const name = am[1]!.toLowerCase();
      attrs.set(name, decodeAttr(am[2] ?? am[3] ?? am[4] ?? ""));
    }
    const pieces: string[] = [];
    const add = (name: string, value: string) => {
      if (value !== "") pieces.push(`${name}="${escAttr(value)}"`);
    };
    const addBlockAttrs = () => {
      const align = cleanText(attrs.get("data-align"), 10);
      if (ALIGN_SET.has(align)) add("data-align", align);
      const dir = cleanText(attrs.get("data-dir"), 4);
      if (DIR_SET.has(dir)) add("data-dir", dir);
      const line = cleanText(attrs.get("data-line"), 4);
      if (LINE_SET.has(line)) add("data-line", line);
      const before = safeNumberText(attrs.get("data-before"), 0, 144);
      if (before !== "" && Number(before) > 0) add("data-before", before);
      const after = safeNumberText(attrs.get("data-after"), 0, 144);
      if (after !== "" && Number(after) > 0) add("data-after", after);
    };
    if (tag === "a") {
      const href = safeHref(attrs.get("href") ?? "");
      if (href) {
        add("href", href);
        if (/^https?:\/\//i.test(href)) { add("target", "_blank"); add("rel", "noopener noreferrer"); }
      }
      const id = cleanText(attrs.get("id"), 16);
      if (FN_REF_ID_RE.test(id)) add("id", id);
      const title = cleanText(attrs.get("title"), 200);
      if (title) add("title", title);
    } else if (tag === "span") {
      const cls = (attrs.get("class") ?? "").split(/\s+/).filter(Boolean);
      if (cls.includes("w-cite")) {
        add("class", "w-cite");
        const sid = cleanText(attrs.get("data-source-id"), 48);
        if (SOURCE_ID_RE.test(sid)) add("data-source-id", sid);
        const style = cleanText(attrs.get("data-style"), 12);
        if (STYLE_SET.has(style)) add("data-style", style);
        const page = cleanText(attrs.get("data-page"), 40);
        if (page) add("data-page", page);
      } else if (cls.includes("w-quote")) {
        add("class", "w-quote");
        const sid = cleanText(attrs.get("data-source-id"), 48);
        if (SOURCE_ID_RE.test(sid)) add("data-source-id", sid);
        const quoteId = cleanText(attrs.get("data-quote-id"), 40);
        if (/^[A-Za-z0-9_-]{2,40}$/.test(quoteId)) add("data-quote-id", quoteId);
        const domId = cleanText(attrs.get("id"), 48);
        if (/^wq-[A-Za-z0-9_-]{2,40}$/.test(domId)) add("id", domId);
        const page = cleanText(attrs.get("data-page"), 40);
        if (page) add("data-page", page);
      } else if (cls.includes("w-fn-ref")) {
        add("class", "w-fn-ref");
      } else {
        const fmt: string[] = [];
        const font = cleanText(attrs.get("data-font"), 30);
        if (FONT_SET.has(font)) fmt.push(`data-font="${escAttr(font)}"`);
        const size = safeNumberText(attrs.get("data-size"), 10, 24);
        if (size !== "") fmt.push(`data-size="${size}"`);
        const color = safeColor(attrs.get("data-color"));
        if (color) fmt.push(`data-color="${color}"`);
        const bg = safeColor(attrs.get("data-bg"));
        if (bg) fmt.push(`data-bg="${bg}"`);
        if (attrs.get("data-underline") === "1") fmt.push('data-underline="1"');
        if (attrs.get("data-strike") === "1") fmt.push('data-strike="1"');
        const valign = cleanText(attrs.get("data-valign"), 6);
        if (valign === "sup" || valign === "sub") fmt.push(`data-valign="${valign}"`);
        if (fmt.length) {
          pieces.push('class="w-fmt"');
          for (const f of fmt) pieces.push(f);
        }
      }
    } else if (tag === "sup" || tag === "sub") {
      if (tag === "sup") {
        const cls = (attrs.get("class") ?? "").split(/\s+/).filter(Boolean);
        if (cls.includes("w-fn-ref")) add("class", "w-fn-ref");
        const fn = cleanText(attrs.get("data-fn"), 4);
        if (/^\d{1,3}$/.test(fn)) add("data-fn", fn);
      }
    } else if (tag === "section") {
      const cls = (attrs.get("class") ?? "").split(/\s+/).filter(Boolean);
      if (cls.includes("w-footnotes")) { add("class", "w-footnotes"); pieces.push('data-w-footnotes=""'); }
    } else if (tag === "ol") {
      if (attrs.has("data-w-fn-list")) pieces.push('data-w-fn-list=""');
      const start = safeNumberText(attrs.get("start"), 1, 1000);
      if (start !== "" && Number(start) > 1) add("start", start);
    } else if (tag === "li") {
      const id = cleanText(attrs.get("id"), 12);
      if (FN_ID_RE.test(id)) add("id", id);
      addBlockAttrs();
    } else if (tag === "div") {
      const cls = (attrs.get("class") ?? "").split(/\s+/).filter(Boolean);
      if (cls.includes("write-page-break") || attrs.get("data-page-break") === "1") {
        add("class", "write-page-break");
        add("data-page-break", "1");
      } else {
        addBlockAttrs();
      }
    } else if (blockTags.has(tag)) {
      addBlockAttrs();
    } else if (tag === "hr") {
      // void rule
    } else if (tag === "figure") {
      const id = cleanText(attrs.get("data-image-id"), 48);
      if (!WRITE_IMAGE_ID_RE.test(id)) continue;
      add("class", "write-figure");
      add("data-image-id", id);
      const align = cleanText(attrs.get("data-align"), 10);
      if (align === "left" || align === "center" || align === "right") add("data-align", align);
      const unit = cleanText(attrs.get("data-width-unit"), 4) === "px" ? "px" : "pct";
      add("data-width-unit", unit);
      const width = safeNumberText(attrs.get("data-width"), unit === "px" ? 40 : 10, unit === "px" ? 1400 : 100);
      add("data-width", width || (unit === "px" ? "400" : "100"));
    } else if (tag === "img") {
      const id = cleanText(attrs.get("data-image-id"), 48);
      if (!WRITE_IMAGE_ID_RE.test(id)) continue;
      add("data-image-id", id);
      const alt = cleanText(attrs.get("alt"), 500);
      add("alt", alt);
    } else if (tag === "figcaption") {
      addBlockAttrs();
    } else if (tag === "table") {
      add("class", "write-table");
      add("data-border", attrs.get("data-border") === "0" ? "0" : "1");
      const bg = safeColor(attrs.get("data-header-bg"));
      if (bg) add("data-header-bg", bg);
      const dir = cleanText(attrs.get("data-dir"), 4);
      if (DIR_SET.has(dir)) add("data-dir", dir);
      const analysis = cleanText(attrs.get("data-analysis"), 12);
      if ((WRITE_ANALYSIS_KINDS as readonly string[]).includes(analysis)) add("data-analysis", analysis);
    } else if (tag === "td" || tag === "th") {
      const colspan = safeNumberText(attrs.get("colspan"), 1, 12);
      if (colspan !== "" && Number(colspan) > 1) add("colspan", colspan);
      const align = cleanText(attrs.get("data-align"), 10);
      if (ALIGN_SET.has(align)) add("data-align", align);
      const dir = cleanText(attrs.get("data-dir"), 4);
      if (DIR_SET.has(dir)) add("data-dir", dir);
      const bg = safeColor(attrs.get("data-bg"));
      if (bg) add("data-bg", bg);
    }
    const trailing = voidTags.has(tag) ? "" : selfClose ? " /" : "";
    out += `<${tag}${pieces.length ? " " + pieces.join(" ") : ""}${trailing}>`;
  }
  return out.slice(0, WRITE_MAX_BYTES);
}

function normalizeSnapshotDate(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) return "";
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return "";
  return new Date(ms).toISOString();
}

function normalizeSnapshotContent(raw: unknown, fallbackLang: WriteLang): WriteSnapshotContent {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const docLang = isWriteLang(r.docLang) ? r.docLang : fallbackLang;
  const citationStyle = isCitationStyle(r.citationStyle) ? r.citationStyle : "apa";
  const sourcesRaw = Array.isArray(r.sources) ? r.sources : [];
  const seen = new Set<string>();
  const sources: WriteSource[] = [];
  for (let i = 0; i < sourcesRaw.length && sources.length < WRITE_SOURCES_MAX; i += 1) {
    const source = normalizeSource(sourcesRaw[i], i);
    if (!source || seen.has(source.id)) continue;
    seen.add(source.id);
    sources.push(source);
  }
  return {
    title: cleanText(r.title, WRITE_TITLE_MAX),
    docLang,
    citationStyle,
    html: sanitizeDraftHtml(r.html),
    sources,
    analyses: normalizeAnalyses(r.analyses)
  };
}

function normalizeSnapshot(raw: unknown, index: number, fallbackLang: WriteLang): WriteSnapshot | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === "string" && WRITE_SNAPSHOT_ID_RE.test(r.id) ? r.id : "";
  const createdAt = normalizeSnapshotDate(r.createdAt);
  if (!id || !createdAt) return null;
  const images: string[] = [];
  if (Array.isArray(r.images)) {
    for (const rawImg of r.images) {
      if (images.length >= 60) break;
      if (typeof rawImg === "string" && WRITE_IMAGE_ID_RE.test(rawImg) && !images.includes(rawImg)) images.push(rawImg);
    }
  }
  const seqRaw = Math.round(Number(r.seq));
  const seq = Number.isFinite(seqRaw) && seqRaw >= 1 ? Math.min(100000, seqRaw) : index + 1;
  const wordsRaw = Math.round(Number(r.words));
  const words = Number.isFinite(wordsRaw) && wordsRaw >= 0 ? Math.min(1000000, wordsRaw) : 0;
  return {
    id,
    createdAt,
    name: cleanText(r.name, 80),
    auto: r.auto === true,
    seq,
    words,
    images,
    content: normalizeSnapshotContent(r.content, fallbackLang)
  };
}

export function normalizeSnapshots(raw: unknown, fallbackLang: WriteLang = "ar"): WriteSnapshot[] {
  if (!Array.isArray(raw)) return [];
  const out: WriteSnapshot[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < raw.length; i += 1) {
    const snap = normalizeSnapshot(raw[i], i, fallbackLang);
    if (!snap || seen.has(snap.id)) continue;
    seen.add(snap.id);
    out.push(snap);
  }
  return out.sort((a, b) => {
    const ta = Date.parse(a.createdAt);
    const tb = Date.parse(b.createdAt);
    if (tb !== ta) return tb - ta;
    return b.seq - a.seq;
  });
}

export type SnapshotCheck =
  | { ok: true; snapshots: WriteSnapshot[] }
  | { ok: false; code: "snapshot_too_large" | "snapshot_limit_named" | "snapshot_total_limit" };

function byteSize(value: string): number {
  return new TextEncoder().encode(value).length;
}

// Keeps at most 20 snapshots and 1 MiB of snapshot data. The oldest unnamed
// snapshots are removed first; user-named snapshots are never removed. If the
// named snapshots alone exceed a limit, the request is refused with a code.
export function enforceSnapshots(snapshots: WriteSnapshot[]): SnapshotCheck {
  const sorted = snapshots.slice().sort((a, b) => {
    const ta = Date.parse(a.createdAt);
    const tb = Date.parse(b.createdAt);
    if (tb !== ta) return tb - ta;
    return b.seq - a.seq;
  });
  for (const snap of sorted) {
    if (byteSize(JSON.stringify(snap)) > WRITE_SNAPSHOT_MAX_BYTES) return { ok: false, code: "snapshot_too_large" };
  }
  const list = sorted.slice();
  const removeOldestUnnamed = (fromIndex = 0): boolean => {
    for (let i = list.length - 1; i >= fromIndex; i -= 1) {
      const candidate = list[i];
      if (candidate && !candidate.name) {
        list.splice(i, 1);
        return true;
      }
    }
    return false;
  };
  while (list.length > WRITE_SNAPSHOTS_MAX) {
    if (!removeOldestUnnamed()) return { ok: false, code: "snapshot_limit_named" };
  }
  const totalBytes = (): number => list.reduce((sum, snap) => sum + byteSize(JSON.stringify(snap)), 0);
  while (totalBytes() > WRITE_SNAPSHOTS_TOTAL_MAX_BYTES) {
    if (!removeOldestUnnamed()) return { ok: false, code: "snapshot_total_limit" };
  }
  return { ok: true, snapshots: list };
}

export function normalizeDraft(
  input: unknown,
  fallbackLang: WriteLang = "ar"
): { draft: WriteDraft; csrf?: string } | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  const docLang = isWriteLang(raw.docLang) ? raw.docLang : fallbackLang;
  const citationStyle = isCitationStyle(raw.citationStyle) ? raw.citationStyle : "apa";
  const sourcesRaw = Array.isArray(raw.sources) ? raw.sources : [];
  const seen = new Set<string>();
  const sources: WriteSource[] = [];
  for (let i = 0; i < sourcesRaw.length && sources.length < WRITE_SOURCES_MAX; i += 1) {
    const source = normalizeSource(sourcesRaw[i], i);
    if (!source || seen.has(source.id)) continue;
    seen.add(source.id);
    sources.push(source);
  }
  const draft: WriteDraft = {
    title: cleanText(raw.title, WRITE_TITLE_MAX),
    docLang,
    citationStyle,
    html: sanitizeDraftHtml(raw.html),
    sources,
    analyses: normalizeAnalyses(raw.analyses),
    snapshots: normalizeSnapshots(raw.snapshots, docLang)
  };
  return { draft, csrf: typeof raw.csrf_token === "string" ? raw.csrf_token : undefined };
}

export interface CrossrefFields {
  title: string;
  authors: string[];
  year: string;
  publisher: string;
  page: string;
  url: string;
  doi: string;
}

function firstString(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item === "string" && item.trim()) return item.trim();
    }
  }
  return "";
}

function crossrefYear(message: Record<string, unknown>): string {
  for (const key of ["issued", "published-print", "published-online", "published"]) {
    const part = message[key] as { "date-parts"?: unknown[] } | undefined;
    const first = Array.isArray(part?.["date-parts"]) ? (part!["date-parts"] as unknown[])[0] : null;
    const year = Array.isArray(first) ? first[0] : null;
    if (year !== null && year !== undefined && /^\d{4}$/.test(String(year))) return String(year);
  }
  return "";
}

/** Extract only confirmed Crossref metadata; absent fields stay empty. */
export function extractCrossrefWork(json: unknown, doi: string): CrossrefFields {
  const root = json && typeof json === "object" && !Array.isArray(json) ? (json as Record<string, unknown>) : {};
  const message = root.message && typeof root.message === "object" && !Array.isArray(root.message)
    ? (root.message as Record<string, unknown>)
    : {};
  const authors: string[] = [];
  if (Array.isArray(message.author)) {
    for (const raw of message.author) {
      if (!raw || typeof raw !== "object") continue;
      const a = raw as Record<string, unknown>;
      const given = typeof a.given === "string" ? a.given.trim() : "";
      const family = typeof a.family === "string" ? a.family.trim() : "";
      const literal = typeof a.name === "string" ? a.name.trim() : "";
      const name = cleanText([given, family].filter(Boolean).join(" ") || literal, WRITE_SOURCE_FIELDS_MAX.author);
      if (name && !authors.includes(name)) authors.push(name);
      if (authors.length >= WRITE_SOURCE_FIELDS_MAX.authors) break;
    }
  }
  const title = cleanText(firstString(message.title), WRITE_SOURCE_FIELDS_MAX.title);
  const publisher = cleanText(
    firstString(message.publisher) || firstString(message["container-title"]),
    WRITE_SOURCE_FIELDS_MAX.publisher
  );
  const page = cleanText(firstString(message.page), WRITE_SOURCE_FIELDS_MAX.page);
  const url = safeHttpUrl(firstString(message.URL)) || `https://doi.org/${doi}`;
  const returnedDoi = normDoi(firstString(message.DOI)) || doi;
  return {
    title,
    authors,
    year: crossrefYear(message),
    publisher,
    page,
    url,
    doi: returnedDoi
  };
}
