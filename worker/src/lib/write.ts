// «محرّر البحث» / Research editor: shared validation, size limits and a small
// allowlist HTML sanitizer. No external library; the draft belongs to its
// signed-in owner and is never parsed by public pages or AI code.

export type WriteLang = "ar" | "en" | "fr";
export type WriteCitationStyle = "apa" | "mla" | "bibtex" | "arabic";

export const WRITE_LANGS: WriteLang[] = ["ar", "en", "fr"];
export const WRITE_STYLES: WriteCitationStyle[] = ["apa", "mla", "bibtex", "arabic"];
export const WRITE_MAX_BYTES = 256 * 1024;
export const WRITE_REQUEST_MAX_BYTES = WRITE_MAX_BYTES + 16 * 1024;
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
  doi: 300
} as const;

export interface WriteSource {
  id: string;
  authors: string[];
  year: string;
  title: string;
  publisher: string;
  page: string;
  url: string;
  doi: string;
}

export interface WriteDraft {
  title: string;
  docLang: WriteLang;
  citationStyle: WriteCitationStyle;
  html: string;
  sources: WriteSource[];
}

export interface WriteUpload {
  title: string;
  docLang: WriteLang;
  citationStyle: WriteCitationStyle;
  html: string;
  sources: WriteSource[];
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

export function emptyDraft(lang: WriteLang = "ar"): WriteDraft {
  return { title: "", docLang: lang, citationStyle: "apa", html: "", sources: [] };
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
  return {
    id,
    authors,
    year: cleanText(r.year, WRITE_SOURCE_FIELDS_MAX.year),
    title: cleanText(r.title, WRITE_SOURCE_FIELDS_MAX.title),
    publisher: cleanText(r.publisher, WRITE_SOURCE_FIELDS_MAX.publisher),
    page: cleanText(r.page, WRITE_SOURCE_FIELDS_MAX.page),
    url: safeHttpUrl(r.url),
    doi: normDoi(r.doi)
  };
}

export function sanitizeDraftHtml(input: unknown): string {
  let html = typeof input === "string" ? input : "";
  if (!html) return "";
  // Drop dangerous raw blocks and comments before tokenizing.
  html = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<\s*(script|style|iframe|object|embed|template|noscript|svg|math)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|style|iframe|object|embed|template|noscript|svg|math)\b[^>]*\/?>/gi, "");

  const allowed = new Map<string, string>([
    ["h1", "h1"], ["h2", "h2"], ["h3", "h3"], ["p", "p"], ["br", "br"],
    ["ul", "ul"], ["ol", "ol"], ["li", "li"], ["blockquote", "blockquote"],
    ["strong", "strong"], ["em", "em"], ["b", "b"], ["i", "i"],
    ["mark", "mark"], ["sup", "sup"], ["a", "a"], ["span", "span"], ["section", "section"]
  ]);

  const escText = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const escAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const decodeAttr = (s: string) => s
    .replace(/&quot;/g, '"').replace(/&#0*39;|&#x0*27;|&#39;/gi, "'")
    .replace(/&#0*60;|&#x0*3c;/gi, "<").replace(/&#0*62;|&#x0*3e;/gi, ">")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const safeHref = (raw: string): string => {
    const href = decodeAttr(raw).trim();
    if (!href || href.length > 1200) return "";
    if (/^#(?:w-fn-\d{1,3}|w-fnref-\d{1,3})$/.test(href)) return href;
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
      if (tag !== "br") out += `</${tag}>`;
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
      attrs.set(name, am[2] ?? am[3] ?? am[4] ?? "");
    }
    const pieces: string[] = [];
    if (tag === "a") {
      const href = safeHref(attrs.get("href") ?? "");
      if (href) {
        pieces.push(`href="${escAttr(href)}"`);
        if (/^https?:\/\//i.test(href)) pieces.push('target="_blank"', 'rel="noopener noreferrer"');
      }
      const id = cleanText(attrs.get("id"), 16);
      if (FN_REF_ID_RE.test(id)) pieces.push(`id="${escAttr(id)}"`);
      const title = cleanText(decodeAttr(attrs.get("title") ?? ""), 200);
      if (title) pieces.push(`title="${escAttr(title)}"`);
    } else if (tag === "span") {
      const cls = (attrs.get("class") ?? "").split(/\s+/).filter(Boolean);
      if (cls.includes("w-cite")) {
        pieces.push('class="w-cite"');
        const sid = cleanText(attrs.get("data-source-id"), 48);
        if (SOURCE_ID_RE.test(sid)) pieces.push(`data-source-id="${escAttr(sid)}"`);
        const style = cleanText(attrs.get("data-style"), 12);
        if (STYLE_SET.has(style)) pieces.push(`data-style="${escAttr(style)}"`);
        const page = cleanText(attrs.get("data-page"), 40);
        if (page) pieces.push(`data-page="${escAttr(page)}"`);
      } else if (cls.includes("w-quote")) {
        pieces.push('class="w-quote"');
        const sid = cleanText(attrs.get("data-source-id"), 48);
        if (SOURCE_ID_RE.test(sid)) pieces.push(`data-source-id="${escAttr(sid)}"`);
        const quoteId = cleanText(attrs.get("data-quote-id"), 40);
        if (/^[A-Za-z0-9_-]{2,40}$/.test(quoteId)) pieces.push(`data-quote-id="${escAttr(quoteId)}"`);
        const domId = cleanText(attrs.get("id"), 48);
        if (/^wq-[A-Za-z0-9_-]{2,40}$/.test(domId)) pieces.push(`id="${escAttr(domId)}"`);
        const page = cleanText(attrs.get("data-page"), 40);
        if (page) pieces.push(`data-page="${escAttr(page)}"`);
      } else if (cls.includes("w-fn-ref")) {
        pieces.push('class="w-fn-ref"');
      }
    } else if (tag === "sup") {
      const cls = (attrs.get("class") ?? "").split(/\s+/).filter(Boolean);
      if (cls.includes("w-fn-ref")) pieces.push('class="w-fn-ref"');
      const fn = cleanText(attrs.get("data-fn"), 4);
      if (/^\d{1,3}$/.test(fn)) pieces.push(`data-fn="${fn}"`);
    } else if (tag === "section") {
      const cls = (attrs.get("class") ?? "").split(/\s+/).filter(Boolean);
      if (cls.includes("w-footnotes")) pieces.push('class="w-footnotes"', 'data-w-footnotes=""');
    } else if (tag === "ol") {
      if (attrs.has("data-w-fn-list")) pieces.push('data-w-fn-list=""');
    } else if (tag === "li") {
      const id = cleanText(attrs.get("id"), 12);
      if (FN_ID_RE.test(id)) pieces.push(`id="${id}"`);
    }
    out += `<${tag}${pieces.length ? " " + pieces.join(" ") : ""}${selfClose ? " /" : ""}>`;
  }
  return out.slice(0, WRITE_MAX_BYTES);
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
    sources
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
