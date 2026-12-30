// «محرّر البحث» / Research editor: citation report + Word (.docx) export.
// The .docx is built from raw Office Open XML with a small STORE-only ZIP
// writer. No Node library, no CDN, no AI and no invented metadata.

import { WRITE_IMAGE_ID_RE, WRITE_IMAGE_MAX_BYTES, WRITE_EXPORT_IMAGES_MAX, emptyAnalyses } from "./write.ts";
import type { WriteDraft, WriteLang, WriteSource } from "./write";

export interface DocxImage {
  id: string;
  mime: string;
  data: Uint8Array;
  width: number;
  height: number;
}

const IMAGE_MIME_EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

function decodeBase64(raw: string): Uint8Array | null {
  try {
    const clean = raw.replace(/\s+/g, "");
    if (!clean || clean.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(clean)) return null;
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

// Stateless export images: accept only image bytes sent with one export request.
// Nothing is stored, logged or reused; unknown or oversized images are skipped.
export function normalizeExportImages(raw: unknown): DocxImage[] {
  if (!Array.isArray(raw)) return [];
  const out: DocxImage[] = [];
  const seen = new Set<string>();
  let total = 0;
  for (const item of raw.slice(0, WRITE_EXPORT_IMAGES_MAX)) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const id = typeof r.id === "string" ? r.id : "";
    if (!WRITE_IMAGE_ID_RE.test(id) || seen.has(id)) continue;
    const mime = typeof r.mime === "string" ? r.mime.toLowerCase() : "";
    if (!IMAGE_MIME_EXT[mime]) continue;
    const data = typeof r.data === "string" ? decodeBase64(r.data) : null;
    if (!data || data.length === 0 || data.length > WRITE_IMAGE_MAX_BYTES) continue;
    if (total + data.length > 12 * 1024 * 1024) continue;
    total += data.length;
    seen.add(id);
    const width = Math.max(1, Math.min(8000, Math.round(Number(r.width) || 400)));
    const height = Math.max(1, Math.min(8000, Math.round(Number(r.height) || 300)));
    out.push({ id, mime, data, width, height });
  }
  return out;
}

export const QUOTE_PERCENT_THRESHOLD = 20;
export const QUOTE_WORDS_THRESHOLD = 100;

type HtmlEl = { type: "el"; tag: string; attrs: Record<string, string>; children: HtmlNode[] };
type HtmlNode = { type: "text"; text: string } | HtmlEl;

interface ParseRoot { type: "root"; children: HtmlNode[] }

export interface CitationSegment {
  quoteId: string;
  anchor: string;
  sourceId: string;
  sourceLabel: string;
  words: number;
  page: string;
  preview: string;
}

export interface CitationSourceRow {
  sourceId: string;
  label: string;
  quoteCount: number;
  words: number;
  percent: number;
  pages: string[];
}

export interface CitationWarning {
  code: "overall_ratio" | "long_quote";
  percent?: number;
  quoteId?: string;
  anchor?: string;
  sourceId?: string;
  words?: number;
}

export interface CitationReport {
  totalWords: number;
  quoteWords: number;
  quotePercent: number;
  longest: CitationSegment | null;
  segments: CitationSegment[];
  sources: CitationSourceRow[];
  warnings: CitationWarning[];
  thresholds: { percent: number; words: number };
}

const ARABIC_RE = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const WORD_RE = /[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu;
const PLACEHOLDERS = {
  ar: { noAuthor: "بلا مؤلف", noYear: "د.ت.", noTitle: "بلا عنوان", noPublisher: "بلا ناشر", p: "ص.", and: "و", etAl: "وآخرون", unknown: "مصدر غير معروف" },
  en: { noAuthor: "No author", noYear: "n.d.", noTitle: "No title", noPublisher: "No publisher", p: "p.", and: "&", etAl: "et al.", unknown: "Unknown source" },
  fr: { noAuthor: "Sans auteur", noYear: "s. d.", noTitle: "Sans titre", noPublisher: "Sans éditeur", p: "p.", and: "et", etAl: "et al.", unknown: "Source inconnue" }
} as const;

function normLang(lang: string): WriteLang {
  return lang === "en" || lang === "fr" ? lang : "ar";
}

function cleanText(value: unknown, max = 500): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

export function countWords(text: string): number {
  const matches = (text || "").match(WORD_RE);
  return matches ? matches.length : 0;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function formatPercent(value: number): string {
  return `${Number.isInteger(value) ? value : value.toFixed(1)}%`;
}

function authorsOf(source: Partial<WriteSource>): string[] {
  const raw = Array.isArray(source.authors) ? source.authors : [];
  const out: string[] = [];
  for (const item of raw) {
    const name = cleanText(item, 200);
    if (name && !out.includes(name)) out.push(name);
    if (out.length >= 12) break;
  }
  return out;
}

function normDoi(value: unknown): string {
  let raw = cleanText(value, 300);
  if (!raw) return "";
  raw = raw.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "").trim();
  return /^10\.\d{4,9}\/\S+$/.test(raw) ? raw : "";
}

function linkOf(source: Partial<WriteSource>): string {
  const doi = normDoi(source.doi);
  if (doi) return `https://doi.org/${doi}`;
  const raw = cleanText(source.url, 1000);
  if (!raw) return "";
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

function authorLine(source: Partial<WriteSource>, lang: string): string {
  const authors = authorsOf(source);
  return authors.length ? authors.join(", ") : PLACEHOLDERS[normLang(lang)].noAuthor;
}

function authorShort(source: Partial<WriteSource>, lang: string): string {
  const l = normLang(lang);
  const authors = authorsOf(source);
  if (!authors.length) return PLACEHOLDERS[l].noAuthor;
  if (authors.length === 1) return authors[0]!;
  if (authors.length === 2) return `${authors[0]} ${PLACEHOLDERS[l].and} ${authors[1]}`;
  return `${authors[0]} ${PLACEHOLDERS[l].etAl}`;
}

function yearLine(source: Partial<WriteSource>, lang: string): string {
  return cleanText(source.year, 20) || PLACEHOLDERS[normLang(lang)].noYear;
}

function titleLine(source: Partial<WriteSource>, lang: string): string {
  return cleanText(source.title, 500) || PLACEHOLDERS[normLang(lang)].noTitle;
}

function publisherLine(source: Partial<WriteSource>, lang: string): string {
  return cleanText(source.publisher, 300) || PLACEHOLDERS[normLang(lang)].noPublisher;
}

export function sourceLabel(source: Partial<WriteSource>, lang: string): string {
  const l = normLang(lang);
  const authors = authorsOf(source);
  if (authors.length) {
    const year = cleanText(source.year, 20);
    return authors.join(", ") + (year ? ` (${year})` : "");
  }
  return titleLine(source, l);
}

export function citationKey(source: Partial<WriteSource>): string {
  const authors = authorsOf(source);
  const seed = authors.length ? authors[0]! : (cleanText(source.title, 80) || cleanText(source.id, 40) || "source");
  let ascii = seed.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 16);
  if (!ascii) {
    const sid = cleanText(source.id, 40).replace(/[^A-Za-z0-9]+/g, "");
    ascii = "source" + (sid ? sid.replace(/^src/, "") : "");
  }
  const year = cleanText(source.year, 20).replace(/[^0-9A-Za-z]/g, "") || "nd";
  return `${ascii}_${year}`;
}

export function formatReference(source: Partial<WriteSource>, style: string, lang: string): string {
  const st = style === "mla" || style === "bibtex" || style === "arabic" ? style : "apa";
  const l: WriteLang = st === "arabic" ? "ar" : normLang(lang);
  const authors = authorLine(source, l);
  const year = yearLine(source, l);
  const title = titleLine(source, l);
  const publisher = publisherLine(source, l);
  const link = linkOf(source);
  const page = cleanText(source.page, 40);
  if (st === "mla") {
    const open = l === "en" ? '"' : "«";
    const close = l === "en" ? '"' : "»";
    return `${authors}. ${open}${title}.${close} ${publisher}, ${year}.${link ? ` ${link}.` : ""}`;
  }
  if (st === "bibtex") {
    const lines = [`@misc{${citationKey(source)},`];
    const realAuthors = authorsOf(source);
    if (realAuthors.length) lines.push(`  author = {${realAuthors.join(" and ")}},`);
    if (cleanText(source.title, 500)) lines.push(`  title = {${cleanText(source.title, 500)}},`);
    if (cleanText(source.year, 20)) lines.push(`  year = {${cleanText(source.year, 20)}},`);
    if (cleanText(source.publisher, 300)) lines.push(`  publisher = {${cleanText(source.publisher, 300)}},`);
    if (normDoi(source.doi)) lines.push(`  doi = {${normDoi(source.doi)}},`);
    if (source.url && linkOf(source)) lines.push(`  url = {${linkOf(source)}},`);
    lines.push("}");
    return lines.join("\n");
  }
  if (st === "arabic") {
    return `${authors} (${year}). «${title}». ${publisher}${page ? `، ص. ${page}` : ""}${link ? `، ${link}` : ""}.`;
  }
  return `${authors} (${year}). ${title}. ${publisher}.${link ? ` ${link}` : ""}`;
}

export function formatInText(source: Partial<WriteSource>, style: string, lang: string, page: string): string {
  const st = style === "mla" || style === "bibtex" || style === "arabic" ? style : "apa";
  const l: WriteLang = st === "arabic" ? "ar" : normLang(lang);
  const w = PLACEHOLDERS[l];
  const authors = authorShort(source, l);
  const year = yearLine(source, l);
  const pg = cleanText(page, 40);
  if (st === "bibtex") return `\\cite{${citationKey(source)}}`;
  if (st === "mla") {
    if (l === "ar") return `(${authors}${pg ? ` ص. ${pg}` : ""})`;
    return `(${authors}${pg ? ` ${pg}` : ""})`;
  }
  if (st === "arabic") return `(${authors}، ${year}${pg ? `، ص ${pg}` : ""})`;
  if (l === "ar") return `(${authors}، ${year}${pg ? `، ص. ${pg}` : ""})`;
  return `(${authors}, ${year}${pg ? `, ${w.p} ${pg}` : ""})`;
}

export function sortSources(sources: WriteSource[], lang: string): WriteSource[] {
  const l = normLang(lang);
  let collator: Intl.Collator | null = null;
  try {
    collator = new Intl.Collator(l, { numeric: true, sensitivity: "base" });
  } catch {
    collator = null;
  }
  const key = (source: WriteSource) =>
    `${authorLine(source, l)}\u0000${yearLine(source, l)}\u0000${titleLine(source, l)}\u0000${cleanText(source.id, 48)}`;
  return sources.slice().sort((a, b) => {
    const ak = key(a);
    const bk = key(b);
    return collator ? collator.compare(ak, bk) : ak < bk ? -1 : ak > bk ? 1 : 0;
  });
}

// ---------- tiny HTML parser for sanitized editor markup --------------------

function decodeEntities(raw: string): string {
  return raw
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function parseAttrs(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(raw))) {
    attrs[match[1]!.toLowerCase()] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? "");
  }
  return attrs;
}

function parseHtml(html: string): HtmlNode[] {
  const root: ParseRoot = { type: "root", children: [] };
  const stack: ParseRoot[] = [root];
  const tokenRe = /<[^>]*>|[^<]+/g;
  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(html))) {
    const token = match[0];
    if (!token.startsWith("<")) {
      stack[stack.length - 1]!.children.push({ type: "text", text: decodeEntities(token) });
      continue;
    }
    if (token.startsWith("<!")) continue;
    const tagMatch = /^<\s*(\/?)\s*([A-Za-z0-9]+)([\s\S]*?)\s*(\/?)>$/.exec(token);
    if (!tagMatch) continue;
    const closing = tagMatch[1] === "/";
    const tag = tagMatch[2]!.toLowerCase();
    const attrRaw = tagMatch[3] ?? "";
    const selfClose = tagMatch[4] === "/";
    if (closing) {
      let idx = -1;
      for (let i = stack.length - 1; i >= 1; i -= 1) {
        if ((stack[i] as unknown as HtmlEl).tag === tag) {
          idx = i;
          break;
        }
      }
      if (idx > 0) stack.length = idx;
      continue;
    }
    const el: HtmlEl = { type: "el", tag, attrs: parseAttrs(attrRaw), children: [] };
    stack[stack.length - 1]!.children.push(el);
    if (!selfClose && tag !== "br" && tag !== "img" && tag !== "hr") stack.push(el as unknown as ParseRoot);
  }
  return root.children;
}

function className(node: HtmlEl): string[] {
  return (node.attrs.class ?? "").split(/\s+/).filter(Boolean);
}

function hasClass(node: HtmlEl, name: string): boolean {
  return className(node).includes(name);
}

function nodeText(node: HtmlNode, skip?: (el: HtmlEl) => boolean): string {
  if (node.type === "text") return node.text;
  if (skip && skip(node)) return "";
  let out = "";
  for (const child of node.children) out += nodeText(child, skip);
  return out;
}

function textOfNodes(nodes: HtmlNode[], skip?: (el: HtmlEl) => boolean): string {
  let out = "";
  for (const node of nodes) out += nodeText(node, skip);
  return out;
}

function isFootnoteSection(node: HtmlEl): boolean {
  return node.tag === "section" && hasClass(node, "w-footnotes");
}

function collectFootnotes(nodes: HtmlNode[], out: Map<number, HtmlNode[]>): void {
  for (const node of nodes) {
    if (node.type === "text") continue;
    if (node.tag === "li" && /^w-fn-\d{1,3}$/.test(node.attrs.id ?? "")) {
      const num = parseInt(node.attrs.id!.slice(5), 10);
      if (!out.has(num)) out.set(num, node.children);
    }
    collectFootnotes(node.children, out);
  }
}

function isBlockTag(tag: string): boolean {
  return ["h1", "h2", "h3", "p", "ul", "ol", "blockquote", "section"].includes(tag);
}

interface QuoteWalkResult {
  segments: Array<{
    quoteId: string;
    anchor: string;
    sourceId: string;
    source: WriteSource | null;
    page: string;
    text: string;
    words: number;
  }>;
  byNode: Map<HtmlEl, string>;
}

function sanitizeAnchor(quoteId: string, index: number, used: Set<string>): string {
  let raw = quoteId.replace(/[^A-Za-z0-9_]/g, "_").replace(/^_+/, "");
  if (!raw) raw = `q${index + 1}`;
  raw = `q_${raw}`.slice(0, 38);
  let anchor = raw;
  let n = 2;
  while (used.has(anchor)) {
    anchor = `${raw.slice(0, 35)}_${n}`;
    n += 1;
  }
  used.add(anchor);
  return anchor;
}

function walkQuotes(nodes: HtmlNode[], sourcesById: Map<string, WriteSource>): QuoteWalkResult {
  const segments: QuoteWalkResult["segments"] = [];
  const byNode = new Map<HtmlEl, string>();
  const usedAnchors = new Set<string>();

  function visit(list: HtmlNode[]): void {
    for (const node of list) {
      if (node.type === "text") continue;
      if (isFootnoteSection(node)) continue;
      if (node.tag === "span" && hasClass(node, "w-quote")) {
        const rawId = cleanText(node.attrs["data-quote-id"], 40).replace(/[^A-Za-z0-9_-]/g, "");
        const fromDomId = (node.attrs.id ?? "").startsWith("wq-") ? node.attrs.id!.slice(3) : "";
        const quoteId = (rawId || fromDomId.replace(/[^A-Za-z0-9_-]/g, "") || `q${segments.length + 1}`).slice(0, 40);
        const anchor = sanitizeAnchor(quoteId, segments.length, usedAnchors);
        const sourceId = cleanText(node.attrs["data-source-id"], 48);
        const source = sourcesById.get(sourceId) ?? null;
        const text = nodeText(node, (el) => el.tag === "span" && hasClass(el, "w-cite"));
        const words = countWords(text);
        segments.push({
          quoteId,
          anchor,
          sourceId,
          source,
          page: cleanText(node.attrs["data-page"], 40),
          text,
          words
        });
        byNode.set(node, anchor);
        // Nested marked quotes are rare; count only the outer marked passage.
        continue;
      }
      visit(node.children);
    }
  }
  visit(nodes);
  return { segments, byNode };
}

const RESEARCH_BLOCK_TAGS = new Set(["h1", "h2", "h3", "p", "ul", "ol", "li", "blockquote", "section"]);

function researchPlainText(nodes: HtmlNode[], skip: (el: HtmlEl) => boolean): string {
  let out = "";
  for (const node of nodes) {
    if (node.type === "text") {
      out += node.text;
    } else if (skip(node)) {
      out += " ";
    } else {
      const inner = researchPlainText(node.children, skip);
      out += node.tag === "br" ? " " : RESEARCH_BLOCK_TAGS.has(node.tag) ? ` ${inner} ` : inner;
    }
  }
  return out;
}

function totalResearchWords(nodes: HtmlNode[]): number {
  const text = researchPlainText(nodes, (el) => {
    if (isFootnoteSection(el)) return true;
    if (el.tag === "span" && hasClass(el, "w-cite")) return true;
    if (el.tag === "sup" && hasClass(el, "w-fn-ref")) return true;
    return false;
  });
  return countWords(text);
}

function citedSourceIds(nodes: HtmlNode[]): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  function visit(list: HtmlNode[]): void {
    for (const node of list) {
      if (node.type === "text") continue;
      if (isFootnoteSection(node)) continue;
      const isCite = node.tag === "span" && hasClass(node, "w-cite");
      const isQuote = node.tag === "span" && hasClass(node, "w-quote");
      if (isCite || isQuote) {
        const sid = cleanText(node.attrs["data-source-id"], 48);
        if (sid && !seen.has(sid)) {
          seen.add(sid);
          ids.push(sid);
        }
      }
      visit(node.children);
    }
  }
  visit(nodes);
  return ids;
}

function analyzeDraft(draft: WriteDraft): {
  nodes: HtmlNode[];
  quotes: QuoteWalkResult;
  report: CitationReport;
  footnotes: Map<number, HtmlNode[]>;
  cited: WriteSource[];
} {
  const nodes = parseHtml(draft.html);
  const sourcesById = new Map<string, WriteSource>();
  for (const source of draft.sources) sourcesById.set(source.id, source);
  const quotes = walkQuotes(nodes, sourcesById);
  const lang = draft.docLang;
  const totalWords = totalResearchWords(nodes);
  const segments: CitationSegment[] = quotes.segments.map((seg) => ({
    quoteId: seg.quoteId,
    anchor: seg.anchor,
    sourceId: seg.sourceId,
    sourceLabel: seg.source ? sourceLabel(seg.source, lang) : PLACEHOLDERS[normLang(lang)].unknown,
    words: seg.words,
    page: seg.page,
    preview: cleanText(seg.text, 80)
  }));
  const quoteWords = segments.reduce((sum, seg) => sum + seg.words, 0);
  const quotePercent = totalWords > 0 ? round1((quoteWords / totalWords) * 100) : 0;
  let longest: CitationSegment | null = null;
  for (const seg of segments) {
    if (!longest || seg.words > longest.words) longest = seg;
  }
  const rowMap = new Map<string, { sourceId: string; label: string; quoteCount: number; words: number; pages: Set<string> }>();
  for (const seg of segments) {
    let row = rowMap.get(seg.sourceId);
    if (!row) {
      row = { sourceId: seg.sourceId, label: seg.sourceLabel, quoteCount: 0, words: 0, pages: new Set<string>() };
      rowMap.set(seg.sourceId, row);
    }
    row.quoteCount += 1;
    row.words += seg.words;
    if (seg.page) row.pages.add(seg.page);
  }
  let collator: Intl.Collator | null = null;
  try {
    collator = new Intl.Collator(normLang(lang), { numeric: true, sensitivity: "base" });
  } catch {
    collator = null;
  }
  const sourceRows: CitationSourceRow[] = Array.from(rowMap.values())
    .map((row) => ({
      sourceId: row.sourceId,
      label: row.label,
      quoteCount: row.quoteCount,
      words: row.words,
      percent: totalWords > 0 ? round1((row.words / totalWords) * 100) : 0,
      pages: Array.from(row.pages).sort((a, b) =>
        collator ? collator.compare(a, b) : a < b ? -1 : a > b ? 1 : 0
      )
    }))
    .sort((a, b) => (collator ? collator.compare(a.label, b.label) : a.label < b.label ? -1 : a.label > b.label ? 1 : 0));

  const warnings: CitationWarning[] = [];
  if (quotePercent > QUOTE_PERCENT_THRESHOLD) {
    warnings.push({ code: "overall_ratio", percent: quotePercent });
  }
  for (const seg of segments) {
    if (seg.words > QUOTE_WORDS_THRESHOLD) {
      warnings.push({
        code: "long_quote",
        quoteId: seg.quoteId,
        anchor: seg.anchor,
        sourceId: seg.sourceId,
        words: seg.words
      });
    }
  }
  const citedIds = citedSourceIds(nodes);
  const cited = sortSources(
    citedIds.map((id) => sourcesById.get(id)).filter((s): s is WriteSource => Boolean(s)),
    lang
  );
  return {
    nodes,
    quotes,
    report: {
      totalWords,
      quoteWords,
      quotePercent,
      longest,
      segments,
      sources: sourceRows,
      warnings,
      thresholds: { percent: QUOTE_PERCENT_THRESHOLD, words: QUOTE_WORDS_THRESHOLD }
    },
    footnotes: (() => {
      const map = new Map<number, HtmlNode[]>();
      collectFootnotes(nodes, map);
      return map;
    })(),
    cited
  };
}

export function buildCitationReport(input: { html: string; sources: WriteSource[]; docLang: WriteLang }): CitationReport {
  const draft: WriteDraft = {
    title: "",
    docLang: input.docLang,
    citationStyle: "apa",
    html: input.html,
    sources: input.sources,
    analyses: emptyAnalyses(),
    snapshots: []
  };
  return analyzeDraft(draft).report;
}

// ---------- Word (.docx) XML ------------------------------------------------

const NS_W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const NS_R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const FONT = "Arial";

const DOCX_COPY = {
  ar: {
    toc: "جدول المحتويات",
    tocPlaceholder: "سيُحدَّث جدول المحتويات عند فتح الملف في Word.",
    refs: "قائمة المراجع",
    reportTitle: "تقرير الاقتباس",
    disclaimer: "النسب دي مبنية على المقاطع اللي المستخدم وسمها كمقتبسة، مش كشف سرقة آلي.",
    totalWords: "إجمالي كلمات البحث",
    quoteWords: "كلمات الاقتباس",
    quoteRatio: "نسبة الاقتباس من البحث كله",
    longest: "أطول مقطع مقتبس",
    wordsUnit: "كلمة",
    sourceCol: "المصدر",
    quotesCol: "عدد الاقتباسات",
    wordsCol: "عدد الكلمات",
    percentCol: "النسبة",
    pagesCol: "الصفحات المستخدمة",
    reportEmpty: "لا توجد مقاطع موسومة كمقتبسة.",
    warningWord: "تحذير",
    warningOverall: "نسبة الاقتباس {p} أعلى من الحد المعقول (20%).",
    warningLong: "مقطع مقتبس فيه {w} كلمة، أعلى من 100 كلمة.",
    jump: "الانتقال إلى المقطع",
    pageShort: "ص.",
    sep: "، ",
    imageMissing: "الصورة غير متاحة وقت التصدير",
    imageAlt: "صورة"
  },
  en: {
    toc: "Table of contents",
    tocPlaceholder: "The table of contents updates when this file opens in Word.",
    refs: "References",
    reportTitle: "Citation report",
    disclaimer: "These percentages are based on the passages the user marked as quoted, not on automatic plagiarism detection.",
    totalWords: "Total research words",
    quoteWords: "Quoted words",
    quoteRatio: "Quote ratio of the whole research",
    longest: "Longest quoted passage",
    wordsUnit: "words",
    sourceCol: "Source",
    quotesCol: "Quotes",
    wordsCol: "Words",
    percentCol: "Ratio",
    pagesCol: "Pages used",
    reportEmpty: "No passages are marked as quoted.",
    warningWord: "Warning",
    warningOverall: "The quote ratio is {p}, above the reasonable limit (20%).",
    warningLong: "A quoted passage has {w} words, above 100 words.",
    jump: "Go to passage",
    pageShort: "p.",
    sep: ", ",
    imageMissing: "Image not available at export",
    imageAlt: "Image"
  },
  fr: {
    toc: "Table des matières",
    tocPlaceholder: "La table des matières s’actualise à l’ouverture du fichier dans Word.",
    refs: "Références",
    reportTitle: "Rapport de citation",
    disclaimer: "Ces pourcentages reposent sur les passages que l’utilisateur a marqués comme cités ; ce n’est pas une détection automatique de plagiat.",
    totalWords: "Mots du texte de recherche",
    quoteWords: "Mots cités",
    quoteRatio: "Part citée dans toute la recherche",
    longest: "Plus long passage cité",
    wordsUnit: "mots",
    sourceCol: "Source",
    quotesCol: "Citations",
    wordsCol: "Mots",
    percentCol: "Part",
    pagesCol: "Pages utilisées",
    reportEmpty: "Aucun passage n’est marqué comme cité.",
    warningWord: "Avertissement",
    warningOverall: "La part citée est de {p}, au-dessus de la limite raisonnable (20 %).",
    warningLong: "Un passage cité compte {w} mots, au-delà de 100 mots.",
    jump: "Aller au passage",
    pageShort: "p.",
    sep: ", ",
    imageMissing: "Image indisponible lors de l’export",
    imageAlt: "Image"
  }
} as const;

function xmlText(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function xmlAttr(value: string): string {
  return xmlText(value).replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function isRtlText(text: string): boolean {
  return ARABIC_RE.test(text);
}

function rtlFor(text: string, fallback: WriteLang): boolean {
  const trimmed = text.trim();
  if (trimmed) return isRtlText(trimmed);
  return fallback === "ar";
}

type InlineStyle = {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  highlight?: boolean;
  hyperlink?: boolean;
  citation?: boolean;
  quoteChar?: boolean;
  vertAlign?: "superscript" | "subscript";
  font?: string;
  sizePt?: number;
  color?: string;
  bg?: string;
};

interface DocxContext {
  docLang: WriteLang;
  quoteByNode: Map<HtmlEl, string>;
  footnotes: Map<number, HtmlNode[]>;
  hyperlinks: Map<string, string>;
  images: Map<string, DocxImage>;
  imageRels: Map<string, string>;
  imageNames: Map<string, string>;
  imageFiles: Array<{ name: string; data: Uint8Array }>;
  nextRelId: number;
  nextFootnoteId: number;
  footnoteEntries: Array<{ id: number; nodes: HtmlNode[] }>;
  nextBookmarkId: number;
  nextDocPrId: number;
  orderedNumIds: number[];
  nextNumId: number;
  currentParaRtl: boolean;
  inFootnote: boolean;
}

function cleanHex(value: string | undefined): string {
  const raw = (value ?? "").trim().replace(/^#/, "");
  return /^[0-9a-fA-F]{6}$/.test(raw) ? raw.toUpperCase() : "";
}

function runProps(style: InlineStyle, rtl: boolean, sizeHalfPoints = 24): string {
  const parts: string[] = [];
  if (style.hyperlink) parts.push('<w:rStyle w:val="Hyperlink"/>');
  if (style.citation) parts.push('<w:rStyle w:val="Citation"/>');
  if (style.quoteChar) parts.push('<w:rStyle w:val="QuoteChar"/>');
  const font = style.font ? xmlAttr(style.font) : FONT;
  parts.push(`<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}" w:eastAsia="${font}"/>`);
  if (style.bold) parts.push("<w:b/>", "<w:bCs/>");
  if (style.italic) parts.push("<w:i/>", "<w:iCs/>");
  if (style.underline) parts.push('<w:u w:val="single"/>');
  if (style.strike) parts.push("<w:strike/>", "<w:strikeCs/>");
  const size = style.sizePt ? Math.round(style.sizePt * 2) : sizeHalfPoints;
  parts.push(`<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>`);
  const color = cleanHex(style.color);
  if (color) parts.push(`<w:color w:val="${color}"/>`);
  const bg = cleanHex(style.bg);
  if (bg) parts.push(`<w:shd w:val="clear" w:color="auto" w:fill="${bg}"/>`);
  if (style.highlight) parts.push('<w:highlight w:val="yellow"/>');
  if (style.vertAlign === "superscript") parts.push('<w:vertAlign w:val="superscript"/>');
  if (style.vertAlign === "subscript") parts.push('<w:vertAlign w:val="subscript"/>');
  if (rtl) parts.push("<w:rtl/>", "<w:cs/>");
  parts.push('<w:lang w:val="en-US" w:bidi="ar-SA"/>');
  return `<w:rPr>${parts.join("")}</w:rPr>`;
}

function textRun(text: string, style: InlineStyle, ctx: DocxContext): string {
  if (!text) return "";
  const clean = text.replace(/\r?\n/g, " ");
  if (!clean) return "";
  const rtl = ctx.currentParaRtl || isRtlText(clean);
  return `<w:r>${runProps(style, rtl, ctx.inFootnote ? 18 : 24)}<w:t xml:space="preserve">${xmlText(clean)}</w:t></w:r>`;
}

function hyperlinkRel(ctx: DocxContext, target: string): string {
  const existing = ctx.hyperlinks.get(target);
  if (existing) return existing;
  const id = `rId${ctx.nextRelId}`;
  ctx.nextRelId += 1;
  ctx.hyperlinks.set(target, id);
  return id;
}

function footnoteRefRun(id: number, ctx: DocxContext): string {
  return `<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/><w:rFonts w:ascii="${FONT}" w:hAnsi="${FONT}" w:cs="${FONT}"/></w:rPr><w:footnoteReference w:id="${id}"/></w:r>`;
}

function extractFootnoteNumber(node: HtmlEl): number | null {
  const direct = cleanText(node.attrs["data-fn"], 4);
  if (/^\d{1,3}$/.test(direct)) return parseInt(direct, 10);
  const inner = nodeText(node);
  if (/^\d{1,3}$/.test(inner.trim())) return parseInt(inner.trim(), 10);
  return null;
}

function serializeInline(nodes: HtmlNode[], style: InlineStyle, ctx: DocxContext): string {
  let out = "";
  for (const node of nodes) {
    if (node.type === "text") {
      out += textRun(node.text, style, ctx);
      continue;
    }
    const tag = node.tag;
    if (tag === "br") {
      out += `<w:r>${runProps(style, ctx.currentParaRtl, ctx.inFootnote ? 18 : 24)}<w:br/></w:r>`;
      continue;
    }
    if (tag === "strong" || tag === "b") {
      out += serializeInline(node.children, { ...style, bold: true }, ctx);
      continue;
    }
    if (tag === "em" || tag === "i") {
      out += serializeInline(node.children, { ...style, italic: true }, ctx);
      continue;
    }
    if (tag === "mark") {
      out += serializeInline(node.children, { ...style, highlight: true }, ctx);
      continue;
    }
    if (tag === "u") {
      out += serializeInline(node.children, { ...style, underline: true }, ctx);
      continue;
    }
    if (tag === "s" || tag === "strike") {
      out += serializeInline(node.children, { ...style, strike: true }, ctx);
      continue;
    }
    if (tag === "sub") {
      out += serializeInline(node.children, { ...style, vertAlign: "subscript" }, ctx);
      continue;
    }
    if (tag === "sup" && hasClass(node, "w-fn-ref")) {
      const num = extractFootnoteNumber(node);
      if (num !== null) {
        const id = ctx.nextFootnoteId;
        ctx.nextFootnoteId += 1;
        ctx.footnoteEntries.push({ id, nodes: ctx.footnotes.get(num) ?? [] });
        out += footnoteRefRun(id, ctx);
      }
      continue;
    }
    if (tag === "sup") {
      out += serializeInline(node.children, { ...style, vertAlign: "superscript" }, ctx);
      continue;
    }
    if (tag === "a") {
      const inner = serializeInline(node.children, { ...style, hyperlink: true }, ctx);
      const href = cleanText(node.attrs.href, 1200);
      if (!ctx.inFootnote && /^#(?:w-fn-\d{1,3}|w-fnref-\d{1,3})$/.test(href)) {
        out += inner;
      } else if (!ctx.inFootnote && /^(?:https?:\/\/|mailto:)/i.test(href)) {
        const rid = hyperlinkRel(ctx, href);
        out += `<w:hyperlink r:id="${rid}" w:history="1">${inner}</w:hyperlink>`;
      } else {
        out += inner;
      }
      continue;
    }
    if (tag === "span") {
      if (hasClass(node, "w-cite")) {
        out += serializeInline(node.children, { ...style, citation: true }, ctx);
        continue;
      }
      if (hasClass(node, "w-quote")) {
        const anchor = ctx.quoteByNode.get(node);
        const inner = serializeInline(node.children, { ...style, quoteChar: true }, ctx);
        if (anchor && !ctx.inFootnote) {
          const bmId = ctx.nextBookmarkId;
          ctx.nextBookmarkId += 1;
          out += `<w:bookmarkStart w:id="${bmId}" w:name="${xmlAttr(anchor)}"/>${inner}<w:bookmarkEnd w:id="${bmId}"/>`;
        } else {
          out += inner;
        }
        continue;
      }
      const nextStyle: InlineStyle = { ...style };
      const font = cleanText(node.attrs["data-font"], 30);
      if (font) nextStyle.font = font;
      const size = Number(node.attrs["data-size"]);
      if (Number.isFinite(size) && size >= 10 && size <= 24) nextStyle.sizePt = size;
      const color = cleanHex(node.attrs["data-color"]);
      if (color) nextStyle.color = color;
      const bg = cleanHex(node.attrs["data-bg"]);
      if (bg) nextStyle.bg = bg;
      if (node.attrs["data-underline"] === "1") nextStyle.underline = true;
      if (node.attrs["data-strike"] === "1") nextStyle.strike = true;
      if (node.attrs["data-valign"] === "sup") nextStyle.vertAlign = "superscript";
      if (node.attrs["data-valign"] === "sub") nextStyle.vertAlign = "subscript";
      out += serializeInline(node.children, nextStyle, ctx);
      continue;
    }
    if (tag === "figure" || tag === "table") continue;
    if (isFootnoteSection(node)) continue;
    out += serializeInline(node.children, style, ctx);
  }
  return out;
}

interface ParaOptions {
  style?: string;
  numbering?: { numId: number; ilvl: number };
  outlineLvl?: number;
  pageBreakBefore?: boolean;
  keepNext?: boolean;
  bold?: boolean;
  align?: string;
  dir?: "rtl" | "ltr";
  line?: number;
  before?: number;
  after?: number;
  borderBottom?: boolean;
  shading?: string;
}

function paraOptsFromNode(node: HtmlEl): ParaOptions {
  const opts: ParaOptions = {};
  const align = cleanText(node.attrs["data-align"], 10);
  if (["left", "center", "right", "justify"].includes(align)) opts.align = align;
  const dir = cleanText(node.attrs["data-dir"], 4);
  if (dir === "rtl" || dir === "ltr") opts.dir = dir;
  const line = Number(node.attrs["data-line"]);
  if (Number.isFinite(line) && line >= 1 && line <= 3) opts.line = line;
  const before = Number(node.attrs["data-before"]);
  if (Number.isFinite(before) && before > 0 && before <= 144) opts.before = before;
  const after = Number(node.attrs["data-after"]);
  if (Number.isFinite(after) && after > 0 && after <= 144) opts.after = after;
  return opts;
}

function paragraphProps(opts: ParaOptions, rtl: boolean): string {
  const parts: string[] = [];
  if (opts.style) parts.push(`<w:pStyle w:val="${xmlAttr(opts.style)}"/>`);
  if (opts.keepNext) parts.push("<w:keepNext/>");
  if (opts.pageBreakBefore) parts.push("<w:pageBreakBefore/>");
  if (opts.borderBottom) parts.push('<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="auto"/></w:pBdr>');
  if (opts.shading) parts.push(`<w:shd w:val="clear" w:color="auto" w:fill="${opts.shading}"/>`);
  if (opts.numbering) {
    parts.push(`<w:numPr><w:ilvl w:val="${opts.numbering.ilvl}"/><w:numId w:val="${opts.numbering.numId}"/></w:numPr>`);
  }
  parts.push(`<w:spacing${opts.before ? ` w:before="${Math.round(opts.before * 15)}"` : ""}${opts.after ? ` w:after="${Math.round(opts.after * 15)}"` : ""}${opts.line ? ` w:line="${Math.round(opts.line * 240)}" w:lineRule="auto"` : ""}/>`);
  if (rtl) parts.push("<w:bidi/>");
  const align = opts.align === "justify" ? "both" : opts.align || (rtl ? "right" : "left");
  parts.push(`<w:jc w:val="${align}"/>`);
  if (opts.outlineLvl !== undefined) parts.push(`<w:outlineLvl w:val="${opts.outlineLvl}"/>`);
  return `<w:pPr>${parts.join("")}</w:pPr>`;
}

function renderParagraph(nodes: HtmlNode[], opts: ParaOptions, ctx: DocxContext, sourceNode?: HtmlEl): string {
  const text = textOfNodes(nodes, (el) => el.tag === "span" && hasClass(el, "w-cite"));
  const fromNode = sourceNode ? paraOptsFromNode(sourceNode) : {};
  const merged: ParaOptions = { ...fromNode, ...opts };
  const rtl = merged.dir ? merged.dir === "rtl" : rtlFor(text, ctx.docLang);
  ctx.currentParaRtl = rtl;
  const runs = serializeInline(nodes, { bold: merged.bold }, ctx);
  return `<w:p>${paragraphProps(merged, rtl)}${runs}</w:p>`;
}

function renderTextParagraph(text: string, opts: ParaOptions, ctx: DocxContext, fallbackLang?: WriteLang): string {
  const rtl = opts.dir ? opts.dir === "rtl" : rtlFor(text, fallbackLang ?? ctx.docLang);
  ctx.currentParaRtl = rtl;
  const run = textRun(text, { bold: opts.bold }, ctx);
  return `<w:p>${paragraphProps(opts, rtl)}${run}</w:p>`;
}

function emptyParagraph(): string {
  return "<w:p/>";
}

function pageBreakParagraph(): string {
  return "<w:p><w:r><w:br w:type=\"page\"/></w:r></w:p>";
}

function isListTag(node: HtmlEl): boolean {
  return node.tag === "ul" || node.tag === "ol";
}

function splitListItem(children: HtmlNode[]): { inline: HtmlNode[]; nested: HtmlEl[] } {
  const inline: HtmlNode[] = [];
  const nested: HtmlEl[] = [];
  for (const child of children) {
    if (child.type === "el" && isListTag(child)) {
      nested.push(child);
    } else if (child.type === "el" && (child.tag === "p" || child.tag === "div")) {
      inline.push(...child.children);
    } else if (child.type === "el" && isFootnoteSection(child)) {
      // skip
    } else {
      inline.push(child);
    }
  }
  return { inline, nested };
}

function renderList(node: HtmlEl, level: number, ctx: DocxContext, parentNumId: number | null): string {
  const ordered = node.tag === "ol";
  let numId: number;
  if (ordered) {
    if (parentNumId !== null) {
      numId = parentNumId;
    } else {
      numId = ctx.nextNumId;
      ctx.nextNumId += 1;
      ctx.orderedNumIds.push(numId);
    }
  } else {
    numId = 1;
  }
  const ilvl = Math.min(level, 8);
  let out = "";
  for (const child of node.children) {
    if (child.type !== "el" || child.tag !== "li") continue;
    const { inline, nested } = splitListItem(child.children);
    const meaningful = textOfNodes(inline).trim().length > 0 || inline.some((n) => n.type === "el");
    if (meaningful) {
      out += renderParagraph(inline, { style: "ListParagraph", numbering: { numId, ilvl } }, ctx, child);
    } else {
      const rtl = ctx.docLang === "ar";
      ctx.currentParaRtl = rtl;
      out += `<w:p>${paragraphProps({ style: "ListParagraph", numbering: { numId, ilvl } }, rtl)}</w:p>`;
    }
    for (const sub of nested) {
      out += renderList(sub, level + 1, ctx, ordered && sub.tag === "ol" ? numId : null);
    }
  }
  return out;
}

function renderQuote(node: HtmlEl, ctx: DocxContext): string {
  const blockChildren = node.children.filter(
    (child): child is HtmlEl => child.type === "el" && ["p", "h1", "h2", "h3", "blockquote"].includes(child.tag)
  );
  if (blockChildren.length > 0) {
    let out = "";
    for (const child of node.children) {
      if (child.type === "el" && ["p", "h1", "h2", "h3", "blockquote"].includes(child.tag)) {
        out += renderParagraph(child.children, { style: "Quote" }, ctx, child);
      } else if (child.type === "el" && isListTag(child)) {
        out += renderList(child, 0, ctx, null);
      } else if (child.type === "text" && !child.text.trim()) {
        continue;
      } else {
        out += renderParagraph([child], { style: "Quote" }, ctx);
      }
    }
    return out;
  }
  return renderParagraph(node.children, { style: "Quote" }, ctx, node);
}

function imageRelId(img: DocxImage, ctx: DocxContext): string {
  const existing = ctx.imageRels.get(img.id);
  if (existing) return existing;
  const ext = IMAGE_MIME_EXT[img.mime] || "png";
  const index = ctx.imageFiles.length + 1;
  const name = `media/image${index}.${ext}`;
  ctx.imageFiles.push({ name: `word/${name}`, data: img.data });
  const id = `rId${ctx.nextRelId}`;
  ctx.nextRelId += 1;
  ctx.imageRels.set(img.id, id);
  ctx.imageNames.set(img.id, name);
  return id;
}

function imageDrawing(figure: HtmlEl, img: DocxImage, ctx: DocxContext): string {
  const rid = imageRelId(img, ctx);
  const name = ctx.imageNames.get(img.id) || "media/image.png";
  const unit = figure.attrs["data-width-unit"] === "px" ? "px" : "pct";
  const rawWidth = Number(figure.attrs["data-width"]) || (unit === "px" ? 400 : 100);
  const widthPx = unit === "px" ? Math.min(602, Math.max(20, rawWidth)) : Math.min(602, Math.max(24, (602 * Math.max(10, Math.min(100, rawWidth))) / 100));
  const cx = Math.round(widthPx * 9525);
  const cy = Math.round(widthPx * (img.height / img.width) * 9525);
  const imgNode = figure.children.find((c): c is HtmlEl => c.type === "el" && c.tag === "img");
  const alt = cleanText(imgNode?.attrs.alt, 500);
  ctx.nextDocPrId += 1;
  const id = ctx.nextDocPrId;
  const descr = alt ? ` descr="${xmlAttr(alt)}"` : "";
  return `<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">`
    + `<wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Picture ${id}"${descr}/>`
    + '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'
    + `<pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="image${id}.${IMAGE_MIME_EXT[img.mime] || "png"}"${descr}/><pic:cNvPicPr/></pic:nvPicPr>`
    + `<pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>`
    + `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>`
    + "</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>";
}

function renderFigure(node: HtmlEl, ctx: DocxContext): string {
  const id = cleanText(node.attrs["data-image-id"], 48);
  const img = ctx.images.get(id);
  const alignRaw = cleanText(node.attrs["data-align"], 10);
  const align = ["left", "center", "right"].includes(alignRaw) ? alignRaw : "center";
  const captionNode = node.children.find((c): c is HtmlEl => c.type === "el" && c.tag === "figcaption");
  const caption = captionNode ? cleanText(nodeText(captionNode), 500) : "";
  const imgNode = node.children.find((c): c is HtmlEl => c.type === "el" && c.tag === "img");
  const alt = cleanText(imgNode?.attrs.alt, 500);
  const rtl = align === "right" || (align === "left" ? false : ctx.docLang === "ar");
  let out = "";
  if (!img) {
    const copy = DOCX_COPY[normLang(ctx.docLang)];
    const text = `${copy.imageMissing}${alt ? `: ${alt}` : caption ? `: ${caption}` : ""}`;
    ctx.currentParaRtl = rtl;
    out += `<w:p>${paragraphProps({ align, dir: rtl ? "rtl" : "ltr" }, rtl)}${textRun(text, { italic: true, color: "808080" }, ctx)}</w:p>`;
  } else {
    const drawing = imageDrawing(node, img, ctx);
    out += `<w:p>${paragraphProps({ align, dir: rtl ? "rtl" : "ltr", keepNext: caption ? true : false }, rtl)}<w:r>${drawing}</w:r></w:p>`;
  }
  if (caption) {
    out += `<w:p>${paragraphProps({ style: "Caption", align, dir: rtl ? "rtl" : "ltr" }, rtl)}${textRun(caption, { italic: true }, ctx)}</w:p>`;
  }
  return out;
}

function renderTable(node: HtmlEl, ctx: DocxContext): string {
  const tableDir = cleanText(node.attrs["data-dir"], 4);
  const rtlTable = tableDir === "rtl" ? true : tableDir === "ltr" ? false : ctx.docLang === "ar";
  const bordered = node.attrs["data-border"] !== "0";
  const headerBg = cleanHex(node.attrs["data-header-bg"]) || "D9E2F3";
  const rows: HtmlEl[] = [];
  const collect = (list: HtmlNode[], inHead: boolean) => {
    for (const child of list) {
      if (child.type !== "el") continue;
      if (child.tag === "tr") rows.push(child);
      else if (child.tag === "thead" || child.tag === "tbody" || child.tag === "tfoot") collect(child.children, child.tag === "thead");
    }
  };
  collect(node.children, false);
  if (rows.length === 0) return "";
  let maxCols = 1;
  for (const row of rows) {
    let cols = 0;
    for (const cell of row.children) {
      if (cell.type === "el" && (cell.tag === "td" || cell.tag === "th")) cols += Math.max(1, Math.min(12, Number(cell.attrs.colspan) || 1));
    }
    if (cols > maxCols) maxCols = cols;
  }
  const gridCol = Math.floor(9026 / maxCols);
  const border = (side: string) => bordered
    ? `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="auto"/>`
    : `<w:${side} w:val="nil"/>`;
  let xml = `<w:tbl><w:tblPr>${rtlTable ? "<w:bidiVisual/>" : ""}<w:tblW w:w="0" w:type="auto"/><w:tblBorders>`
    + border("top") + border("left") + border("bottom") + border("right") + border("insideH") + border("insideV")
    + `</w:tblBorders><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid>`
    + `<w:gridCol w:w="${gridCol}"/>`.repeat(maxCols) + "</w:tblGrid>";
  let rowIndex = 0;
  for (const row of rows) {
    const isHeadRow = row.children.some((c) => c.type === "el" && c.tag === "th");
    xml += `<w:tr>${isHeadRow ? "<w:trPr><w:tblHeader/></w:trPr>" : ""}`;
    let colIndex = 0;
    for (const cell of row.children) {
      if (cell.type !== "el" || (cell.tag !== "td" && cell.tag !== "th")) continue;
      const colspan = Math.min(12, Math.max(1, Number(cell.attrs.colspan) || 1));
      const cellRtl = cell.attrs["data-dir"] === "rtl" ? true : cell.attrs["data-dir"] === "ltr" ? false : rtlTable;
      const alignRaw = cleanText(cell.attrs["data-align"], 10);
      const align = ["left", "center", "right", "justify"].includes(alignRaw) ? alignRaw : cellRtl ? "right" : "left";
      const bg = cleanHex(cell.attrs["data-bg"]) || (isHeadRow ? headerBg : "");
      const jc = align === "justify" ? "both" : align;
      xml += `<w:tc><w:tcPr><w:tcW w:w="${gridCol * colspan}" w:type="dxa"/>${colspan > 1 ? `<w:gridSpan w:val="${colspan}"/>` : ""}${bg ? `<w:shd w:val="clear" w:color="auto" w:fill="${bg}"/>` : ""}<w:vAlign w:val="top"/></w:tcPr>`;
      const blocks = cell.children.filter((c): c is HtmlEl => c.type === "el" && ["p", "div", "ul", "ol"].includes(c.tag));
      if (blocks.length > 0) {
        for (const block of blocks) {
          if (block.tag === "ul" || block.tag === "ol") {
            xml += renderList(block, 0, ctx, null);
          } else {
            const innerOpts: ParaOptions = { align, dir: cellRtl ? "rtl" : "ltr" };
            const innerRtl = cellRtl;
            ctx.currentParaRtl = innerRtl;
            xml += `<w:p>${paragraphProps(innerOpts, innerRtl)}${serializeInline(block.children, {}, ctx)}</w:p>`;
          }
        }
      } else {
        ctx.currentParaRtl = cellRtl;
        const innerOpts: ParaOptions = { align, dir: cellRtl ? "rtl" : "ltr" };
        const runs = serializeInline(cell.children, {}, ctx);
        xml += `<w:p>${paragraphProps(innerOpts, cellRtl)}${runs}</w:p>`;
      }
      xml += "</w:tc>";
      colIndex += colspan;
    }
    xml += "</w:tr>";
    rowIndex += 1;
  }
  xml += "</w:tbl>";
  return xml;
}

function renderBlockContainer(nodes: HtmlNode[], ctx: DocxContext): string {
  let out = "";
  let inline: HtmlNode[] = [];
  const flush = () => {
    if (!inline.length) return;
    const meaningful = textOfNodes(inline).trim().length > 0 || inline.some((n) => n.type === "el" && n.tag !== "br");
    if (meaningful) out += renderParagraph(inline, {}, ctx);
    inline = [];
  };
  for (const node of nodes) {
    if (node.type === "text") {
      inline.push(node);
      continue;
    }
    if (isFootnoteSection(node)) {
      flush();
      continue;
    }
    if (node.tag === "h1" || node.tag === "h2" || node.tag === "h3") {
      flush();
      const level = node.tag === "h1" ? 1 : node.tag === "h2" ? 2 : 3;
      out += renderParagraph(node.children, { style: `Heading${level}`, outlineLvl: level - 1, keepNext: true }, ctx, node);
    } else if (node.tag === "p") {
      flush();
      if (textOfNodes(node.children).trim().length > 0 || node.children.some((n) => n.type === "el")) {
        out += renderParagraph(node.children, {}, ctx, node);
      } else {
        out += emptyParagraph();
      }
    } else if (node.tag === "blockquote") {
      flush();
      out += renderQuote(node, ctx);
    } else if (node.tag === "ul" || node.tag === "ol") {
      flush();
      if (hasClass(node, "w-footnotes") || node.attrs["data-w-fn-list"] !== undefined) {
        // footnote list is rendered through footnotes.xml, not in the body
      } else {
        out += renderList(node, 0, ctx, null);
      }
    } else if (node.tag === "table") {
      flush();
      out += renderTable(node, ctx);
    } else if (node.tag === "figure") {
      flush();
      out += renderFigure(node, ctx);
    } else if (node.tag === "hr") {
      flush();
      ctx.currentParaRtl = ctx.docLang === "ar";
      out += `<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="auto"/></w:pBdr>${ctx.currentParaRtl ? "<w:bidi/>" : ""}<w:jc w:val="${ctx.currentParaRtl ? "right" : "left"}"/></w:pPr></w:p>`;
    } else if (node.tag === "div") {
      flush();
      if (hasClass(node, "write-page-break") || node.attrs["data-page-break"] === "1") {
        out += pageBreakParagraph();
      } else {
        const opts = paraOptsFromNode(node);
        if (Object.keys(opts).length > 0 && textOfNodes(node.children).trim().length > 0) {
          out += renderParagraph(node.children, {}, ctx, node);
        } else {
          out += renderBlockContainer(node.children, ctx);
        }
      }
    } else if (node.tag === "section") {
      flush();
      out += renderBlockContainer(node.children, ctx);
    } else if (isBlockTag(node.tag)) {
      flush();
      out += renderBlockContainer(node.children, ctx);
    } else {
      inline.push(node);
    }
  }
  flush();
  return out;
}

function reportTable(report: CitationReport, copy: (typeof DOCX_COPY)[WriteLang], lang: WriteLang, ctx: DocxContext): string {
  if (report.sources.length === 0) {
    return renderTextParagraph(copy.reportEmpty, {}, ctx, lang);
  }
  const widths = [2800, 1200, 1200, 1200, 2600];
  const header = [copy.sourceCol, copy.quotesCol, copy.wordsCol, copy.percentCol, copy.pagesCol];
  const rtlTable = lang === "ar";
  const cell = (text: string, width: number, bold: boolean): string => {
    const rtl = rtlFor(text, lang);
    ctx.currentParaRtl = rtl;
    const run = textRun(text, { bold }, ctx);
    return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:jc w:val="${rtl ? "right" : "left"}"/></w:pPr>${run}</w:p></w:tc>`;
  };
  let xml = `<w:tbl><w:tblPr>${rtlTable ? "<w:bidiVisual/>" : ""}<w:tblW w:w="0" w:type="auto"/><w:tblBorders>`
    + '<w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/>'
    + '<w:left w:val="single" w:sz="4" w:space="0" w:color="auto"/>'
    + '<w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/>'
    + '<w:right w:val="single" w:sz="4" w:space="0" w:color="auto"/>'
    + '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="auto"/>'
    + '<w:insideV w:val="single" w:sz="4" w:space="0" w:color="auto"/>'
    + "</w:tblBorders></w:tblPr><w:tblGrid>"
    + widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("")
    + "</w:tblGrid><w:tr>";
  for (let i = 0; i < header.length; i += 1) xml += cell(header[i]!, widths[i]!, true);
  xml += "</w:tr>";
  for (const row of report.sources) {
    const values = [
      row.label,
      String(row.quoteCount),
      String(row.words),
      formatPercent(row.percent),
      row.pages.length ? row.pages.join(copy.sep) : "—"
    ];
    xml += "<w:tr>";
    for (let i = 0; i < values.length; i += 1) xml += cell(values[i]!, widths[i]!, false);
    xml += "</w:tr>";
  }
  xml += "</w:tbl>";
  return xml;
}

function internalAnchorLink(anchor: string, text: string, lang: WriteLang, ctx: DocxContext): string {
  const rtl = lang === "ar";
  ctx.currentParaRtl = rtl;
  return `<w:hyperlink w:anchor="${xmlAttr(anchor)}" w:history="1">`
    + textRun(text, { hyperlink: true }, ctx)
    + "</w:hyperlink>";
}

function buildReportSection(report: CitationReport, lang: WriteLang, ctx: DocxContext): string {
  const copy = DOCX_COPY[normLang(lang)];
  let out = "";
  out += renderTextParagraph(copy.reportTitle, { style: "Heading1", outlineLvl: 0, keepNext: true, pageBreakBefore: true }, ctx, lang);
  out += renderTextParagraph(copy.disclaimer, {}, ctx, lang);
  out += renderTextParagraph(`${copy.totalWords}: ${report.totalWords}`, {}, ctx, lang);
  out += renderTextParagraph(`${copy.quoteWords}: ${report.quoteWords}`, {}, ctx, lang);
  out += renderTextParagraph(`${copy.quoteRatio}: ${formatPercent(report.quotePercent)}`, {}, ctx, lang);

  const longest = report.longest;
  if (longest) {
    const rtl = lang === "ar";
    ctx.currentParaRtl = rtl;
    let para = `<w:p>${paragraphProps({}, rtl)}`;
    para += textRun(`${copy.longest}: ${longest.words} ${copy.wordsUnit} — ${longest.preview} (${longest.sourceLabel}${longest.page ? `${copy.sep}${copy.pageShort} ${longest.page}` : ""}) `, {}, ctx);
    para += internalAnchorLink(longest.anchor, copy.jump, lang, ctx);
    para += "</w:p>";
    out += para;
  }

  for (const warning of report.warnings) {
    const rtl = lang === "ar";
    ctx.currentParaRtl = rtl;
    let text = "";
    if (warning.code === "overall_ratio") {
      text = copy.warningOverall.replace("{p}", formatPercent(warning.percent ?? report.quotePercent));
    } else {
      text = copy.warningLong.replace("{w}", String(warning.words ?? 0));
    }
    let para = `<w:p>${paragraphProps({}, rtl)}`;
    para += textRun(`${copy.warningWord}: ${text}`, { bold: true }, ctx);
    if (warning.code === "long_quote" && warning.anchor) {
      para += textRun(" ", {}, ctx);
      para += internalAnchorLink(warning.anchor, copy.jump, lang, ctx);
    }
    para += "</w:p>";
    out += para;
  }

  out += reportTable(report, copy, lang, ctx);
  return out;
}

interface BuiltDocumentParts {
  documentXml: string;
  footnotesXml: string;
  relsXml: string;
  numberingXml: string;
  footerXml: string;
  imageFiles: Array<{ name: string; data: Uint8Array }>;
}

function buildFooterXml(): string {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    + `<w:ftr xmlns:w="${NS_W}"><w:p><w:pPr><w:jc w:val="center"/></w:pPr>`
    + '<w:r><w:fldChar w:fldCharType="begin"/></w:r>'
    + '<w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>'
    + '<w:r><w:fldChar w:fldCharType="separate"/></w:r>'
    + '<w:r><w:t>1</w:t></w:r>'
    + '<w:r><w:fldChar w:fldCharType="end"/></w:r>'
    + "</w:p></w:ftr>";
}

function buildDocumentXml(draft: WriteDraft, analysis: ReturnType<typeof analyzeDraft>, includeReport: boolean, images: DocxImage[] = []): BuiltDocumentParts {
  const lang = normLang(draft.docLang);
  const copy = DOCX_COPY[lang];
  const imageMap = new Map<string, DocxImage>();
  for (const img of images) imageMap.set(img.id, img);
  const ctx: DocxContext = {
    docLang: lang,
    quoteByNode: analysis.quotes.byNode,
    footnotes: analysis.footnotes,
    hyperlinks: new Map(),
    images: imageMap,
    imageRels: new Map(),
    imageNames: new Map(),
    imageFiles: [],
    nextRelId: 5,
    nextFootnoteId: 1,
    footnoteEntries: [],
    nextBookmarkId: 1,
    nextDocPrId: 0,
    orderedNumIds: [],
    nextNumId: 2,
    currentParaRtl: false,
    inFootnote: false
  };

  let body = "";
  // Automatic TOC field at the very top of the file.
  body += renderTextParagraph(copy.toc, { style: "TOCHeading" }, ctx, lang);
  const tocRtl = lang === "ar";
  ctx.currentParaRtl = tocRtl;
  const tocField = `<w:p><w:pPr>${tocRtl ? "<w:bidi/>" : ""}<w:jc w:val="${tocRtl ? "right" : "left"}"/></w:pPr>`
    + `<w:r>${runProps({}, tocRtl)}<w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r>`
    + `<w:r>${runProps({}, tocRtl)}<w:instrText xml:space="preserve"> TOC \\o "1-3" \\h \\z \\u </w:instrText></w:r>`
    + `<w:r>${runProps({}, tocRtl)}<w:fldChar w:fldCharType="separate"/></w:r>`
    + `<w:r>${runProps({}, tocRtl)}<w:t xml:space="preserve">${xmlText(copy.tocPlaceholder)}</w:t></w:r>`
    + `<w:r>${runProps({}, tocRtl)}<w:fldChar w:fldCharType="end"/></w:r></w:p>`;
  body += tocField;
  body += pageBreakParagraph();
  if (draft.title.trim()) {
    body += renderTextParagraph(draft.title, { style: "Title" }, ctx, lang);
  }
  body += renderBlockContainer(analysis.nodes, ctx);

  if (analysis.cited.length > 0) {
    body += renderTextParagraph(copy.refs, { style: "Heading1", outlineLvl: 0, keepNext: true }, ctx, lang);
    for (const source of analysis.cited) {
      const formatted = formatReference(source, draft.citationStyle, lang);
      const lines = formatted.split("\n");
      const rtl = rtlFor(formatted, lang);
      ctx.currentParaRtl = rtl;
      const runs = lines
        .map((line, idx) =>
          `${idx > 0 ? `<w:r>${runProps({}, rtl)}<w:br/></w:r>` : ""}${textRun(line, {}, ctx)}`
        )
        .join("");
      body += `<w:p>${paragraphProps({ style: "Bibliography" }, rtl)}${runs}</w:p>`;
    }
  }

  if (includeReport) {
    body += buildReportSection(analysis.report, lang, ctx);
  }

  const sect = '<w:sectPr><w:footerReference w:type="default" r:id="rIdFooter"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/><w:cols w:space="708"/><w:docGrid w:linePitch="360"/></w:sectPr>';

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="${NS_W}" xmlns:r="${NS_R}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${body}${sect}</w:body></w:document>`;
  const footnotesXml = buildFootnotesXml(ctx);
  const relsXml = buildDocumentRels(ctx);
  const numberingXml = buildNumberingXml(ctx.orderedNumIds);
  const footerXml = buildFooterXml();
  return { documentXml, footnotesXml, relsXml, numberingXml, footerXml, imageFiles: ctx.imageFiles };
}

function buildFootnotesXml(ctx: DocxContext): string {
  const footnoteParagraph = (id: number, nodes: HtmlNode[]): string => {
    const text = textOfNodes(nodes);
    const rtl = rtlFor(text, ctx.docLang);
    ctx.currentParaRtl = rtl;
    ctx.inFootnote = true;
    const inline = serializeInline(nodes, {}, ctx);
    ctx.inFootnote = false;
    return `<w:footnote w:id="${id}"><w:p><w:pPr><w:pStyle w:val="FootnoteText"/>${rtl ? "<w:bidi/>" : ""}<w:jc w:val="${rtl ? "right" : "left"}"/></w:pPr>`
      + `<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteRef/></w:r>`
      + `<w:r><w:t xml:space="preserve"> </w:t></w:r>${inline}</w:p></w:footnote>`;
  };
  let xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    + `<w:footnotes xmlns:w="${NS_W}" xmlns:r="${NS_R}">`
    + '<w:footnote w:type="separator" w:id="-1"><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:separator/></w:r></w:p></w:footnote>'
    + '<w:footnote w:type="continuationSeparator" w:id="0"><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:continuationSeparator/></w:r></w:p></w:footnote>';
  for (const entry of ctx.footnoteEntries) {
    xml += footnoteParagraph(entry.id, entry.nodes);
  }
  xml += "</w:footnotes>";
  return xml;
}

function buildDocumentRels(ctx: DocxContext): string {
  let xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
    + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>'
    + '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>'
    + '<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footnotes" Target="footnotes.xml"/>'
    + '<Relationship Id="rIdFooter" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>';
  for (const [target, id] of ctx.hyperlinks) {
    xml += `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${xmlAttr(target)}" TargetMode="External"/>`;
  }
  for (const [imgId, id] of ctx.imageRels) {
    const target = ctx.imageNames.get(imgId) || "media/image.png";
    xml += `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${xmlAttr(target)}"/>`;
  }
  xml += "</Relationships>";
  return xml;
}

function buildNumberingXml(orderedNumIds: number[]): string {
  const bulletChars = ["•", "◦", "▪"];
  let bulletLevels = "";
  let decimalLevels = "";
  for (let level = 0; level < 9; level += 1) {
    const left = 720 * (level + 1);
    bulletLevels += `<w:lvl w:ilvl="${level}"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="${bulletChars[level % bulletChars.length]!}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${left}" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="${FONT}" w:hAnsi="${FONT}" w:cs="${FONT}"/></w:rPr></w:lvl>`;
    decimalLevels += `<w:lvl w:ilvl="${level}"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%${level + 1}."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${left}" w:hanging="360"/></w:pPr></w:lvl>`;
  }
  let xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    + `<w:numbering xmlns:w="${NS_W}">`
    + `<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${bulletLevels}</w:abstractNum>`
    + `<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="multilevel"/>${decimalLevels}</w:abstractNum>`
    + '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>';
  for (const numId of orderedNumIds) {
    xml += `<w:num w:numId="${numId}"><w:abstractNumId w:val="1"/></w:num>`;
  }
  xml += "</w:numbering>";
  return xml;
}

function buildStylesXml(): string {
  const fonts = `<w:rFonts w:ascii="${FONT}" w:hAnsi="${FONT}" w:cs="${FONT}"/>`;
  const lang = '<w:lang w:val="en-US" w:bidi="ar-SA"/>';
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    + `<w:styles xmlns:w="${NS_W}">`
    + `<w:docDefaults><w:rPrDefault><w:rPr>${fonts}<w:sz w:val="24"/><w:szCs w:val="24"/>${lang}</w:rPr></w:rPrDefault>`
    + '<w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="360" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>'
    + `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="160" w:line="360" w:lineRule="auto"/></w:pPr><w:rPr>${fonts}<w:sz w:val="24"/><w:szCs w:val="24"/>${lang}</w:rPr></w:style>`
    + `<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="360" w:after="160" w:line="300" w:lineRule="auto"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr>${fonts}<w:b/><w:bCs/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr></w:style>`
    + `<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="280" w:after="140" w:line="300" w:lineRule="auto"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr>${fonts}<w:b/><w:bCs/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>`
    + `<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="240" w:after="120" w:line="300" w:lineRule="auto"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr>${fonts}<w:b/><w:bCs/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:style>`
    + `<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="0" w:after="280" w:line="300" w:lineRule="auto"/></w:pPr><w:rPr>${fonts}<w:b/><w:bCs/><w:color w:val="1F3864"/><w:sz w:val="40"/><w:szCs w:val="40"/></w:rPr></w:style>`
    + `<w:style w:type="paragraph" w:styleId="TOCHeading"><w:name w:val="TOC Heading"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="0" w:after="200"/></w:pPr><w:rPr>${fonts}<w:b/><w:bCs/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>`
    + `<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:pBdr><w:left w:val="single" w:sz="18" w:space="10" w:color="C9A84C"/></w:pBdr><w:spacing w:before="80" w:after="200" w:line="320" w:lineRule="auto"/><w:ind w:left="720" w:right="360"/></w:pPr><w:rPr>${fonts}<w:color w:val="404040"/></w:rPr></w:style>`
    + `<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="120" w:line="320" w:lineRule="auto"/></w:pPr><w:rPr>${fonts}<w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:style>`
    + `<w:style w:type="paragraph" w:styleId="Bibliography"><w:name w:val="Bibliography"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="140" w:line="300" w:lineRule="auto"/><w:ind w:left="720" w:hanging="720"/></w:pPr><w:rPr>${fonts}<w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:style>`
    + `<w:style w:type="paragraph" w:styleId="FootnoteText"><w:name w:val="footnote text"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr>${fonts}<w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr></w:style>`
    + `<w:style w:type="character" w:styleId="FootnoteReference"><w:name w:val="footnote reference"/><w:rPr><w:vertAlign w:val="superscript"/></w:rPr></w:style>`
    + `<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr></w:style>`
    + `<w:style w:type="character" w:styleId="Citation"><w:name w:val="Citation"/><w:rPr><w:color w:val="6B5B2E"/></w:rPr></w:style>`
    + `<w:style w:type="character" w:styleId="QuoteChar"><w:name w:val="Quoted Passage"/><w:rPr><w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/></w:rPr></w:style>`
    + "</w:styles>";
}

function buildSettingsXml(): string {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    + `<w:settings xmlns:w="${NS_W}">`
    + '<w:zoom w:percent="100"/>'
    + '<w:defaultTabStop w:val="720"/>'
    + '<w:updateFields w:val="true"/>'
    + '<w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat>'
    + "</w:settings>";
}

function buildContentTypesXml(): string {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + '<Default Extension="png" ContentType="image/png"/>'
    + '<Default Extension="jpg" ContentType="image/jpeg"/>'
    + '<Default Extension="jpeg" ContentType="image/jpeg"/>'
    + '<Default Extension="webp" ContentType="image/webp"/>'
    + '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
    + '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
    + '<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>'
    + '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>'
    + '<Override PartName="/word/footnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml"/>'
    + '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>'
    + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'
    + '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>'
    + "</Types>";
}

function buildRootRelsXml(): string {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
    + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>'
    + '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>'
    + "</Relationships>";
}

function buildCoreXml(title: string, now: Date): string {
  const stamp = now.toISOString().replace(/\.\d{3}Z$/, "Z");
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
    + `<dc:title>${xmlText(title)}</dc:title>`
    + "<dc:creator>SAL Gate</dc:creator>"
    + "<cp:lastModifiedBy>SAL Gate</cp:lastModifiedBy>"
    + `<dcterms:created xsi:type="dcterms:W3CDTF">${stamp}</dcterms:created>`
    + `<dcterms:modified xsi:type="dcterms:W3CDTF">${stamp}</dcterms:modified>`
    + "</cp:coreProperties>";
}

function buildAppXml(): string {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">'
    + "<Application>SAL Gate</Application>"
    + "</Properties>";
}

// ---------- STORE-only ZIP writer -------------------------------------------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]!) & 0xFF]! ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function dosDateTime(now: Date): { time: number; date: number } {
  const year = Math.max(1980, now.getUTCFullYear());
  const date = ((year - 1980) << 9) | ((now.getUTCMonth() + 1) << 5) | now.getUTCDate();
  const time = (now.getUTCHours() << 11) | (now.getUTCMinutes() << 5) | Math.floor(now.getUTCSeconds() / 2);
  return { time: time & 0xFFFF, date: date & 0xFFFF };
}

function zipStore(files: Array<{ name: string; content: string | Uint8Array }>, now: Date): Uint8Array {
  const encoder = new TextEncoder();
  const { time, date } = dosDateTime(now);
  const entries = files.map((file) => {
    const name = encoder.encode(file.name);
    const data = typeof file.content === "string" ? encoder.encode(file.content) : file.content;
    return { name, data, crc: crc32(data), offset: 0 };
  });
  let localSize = 0;
  for (const entry of entries) {
    entry.offset = localSize;
    localSize += 30 + entry.name.length + entry.data.length;
  }
  let centralSize = 0;
  for (const entry of entries) centralSize += 46 + entry.name.length;
  const total = localSize + centralSize + 22;
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  let pos = 0;
  const writeU16 = (value: number) => { view.setUint16(pos, value, true); pos += 2; };
  const writeU32 = (value: number) => { view.setUint32(pos, value >>> 0, true); pos += 4; };
  for (const entry of entries) {
    writeU32(0x04034b50);
    writeU16(20);
    writeU16(0x0800);
    writeU16(0);
    writeU16(time);
    writeU16(date);
    writeU32(entry.crc);
    writeU32(entry.data.length);
    writeU32(entry.data.length);
    writeU16(entry.name.length);
    writeU16(0);
    out.set(entry.name, pos);
    pos += entry.name.length;
    out.set(entry.data, pos);
    pos += entry.data.length;
  }
  const centralOffset = pos;
  for (const entry of entries) {
    writeU32(0x02014b50);
    writeU16(20);
    writeU16(20);
    writeU16(0x0800);
    writeU16(0);
    writeU16(time);
    writeU16(date);
    writeU32(entry.crc);
    writeU32(entry.data.length);
    writeU32(entry.data.length);
    writeU16(entry.name.length);
    writeU16(0);
    writeU16(0);
    writeU16(0);
    writeU16(0);
    writeU32(0);
    writeU32(entry.offset);
    out.set(entry.name, pos);
    pos += entry.name.length;
  }
  const centralEnd = pos;
  writeU32(0x06054b50);
  writeU16(0);
  writeU16(0);
  writeU16(entries.length);
  writeU16(entries.length);
  writeU32(centralEnd - centralOffset);
  writeU32(centralOffset);
  writeU16(0);
  return out;
}

// ---------- public docx API ------------------------------------------------

export function docxFileName(title: string): string {
  let base = (typeof title === "string" ? title : "")
    .normalize("NFC")
    .replace(/[\u0000-\u001F\u007F\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/g, "")
    .slice(0, 80)
    .trim();
  if (!base) base = "SAL-Gate-research-draft";
  return `${base}.docx`;
}

export function contentDispositionFor(title: string): string {
  const filename = docxFileName(title);
  const encoded = encodeURIComponent(filename).replace(/['()*]/g, (c) =>
    `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `attachment; filename="SAL-Gate-research-draft.docx"; filename*=UTF-8''${encoded}`;
}

export interface BuiltDocx {
  bytes: Uint8Array;
  filename: string;
  report: CitationReport;
}

export function buildDocx(draft: WriteDraft, includeReport: boolean, now = new Date(), images: DocxImage[] = []): BuiltDocx {
  const analysis = analyzeDraft(draft);
  const built = buildDocumentXml(draft, analysis, includeReport, images);
  const files: Array<{ name: string; content: string | Uint8Array }> = [
    { name: "[Content_Types].xml", content: buildContentTypesXml() },
    { name: "_rels/.rels", content: buildRootRelsXml() },
    { name: "docProps/core.xml", content: buildCoreXml(draft.title, now) },
    { name: "docProps/app.xml", content: buildAppXml() },
    { name: "word/document.xml", content: built.documentXml },
    { name: "word/styles.xml", content: buildStylesXml() },
    { name: "word/settings.xml", content: buildSettingsXml() },
    { name: "word/numbering.xml", content: built.numberingXml },
    { name: "word/footnotes.xml", content: built.footnotesXml },
    { name: "word/footer1.xml", content: built.footerXml },
    { name: "word/_rels/document.xml.rels", content: built.relsXml },
    ...built.imageFiles.map((f) => ({ name: f.name, content: f.data }))
  ];
  return { bytes: zipStore(files, now), filename: docxFileName(draft.title), report: analysis.report };
}

