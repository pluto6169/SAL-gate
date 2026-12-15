#!/usr/bin/env node
// SAL Gate — build the static read-only fallback site (GitHub Pages).
//
// Source: the SAME snapshot JSON that feeds KV (format
// "sal-catalogue-snapshot", version 1). It is read READ-ONLY:
//   * default: `wrangler kv key get SAL_SNAPSHOT catalogue` (+ parts)
//   * or:      --snapshot <file.json>  (a local snapshot file)
// This script never writes to D1 or KV and never deploys the Worker.
//
// Output (worker/dist-static/): index.html, glossary/, tree/, atlas/,
// lingua/, c/<public_id>/ for every published concept, plus local
// assets/ (CSS, fonts, brand images). Every page carries its content
// in the HTML itself: no JavaScript is needed to read it, no fetch
// goes to D1 or the Worker, and fonts/CSS are local files (no CDN).
// Live search, the assistant and the admin panel are NOT part of
// this copy; each page shows a small fallback banner linking to the
// live assistant on Cloudflare.
//
// Usage (from worker/):
//   npm run build:static
//   node scripts/build-static.mjs --snapshot path/to/snapshot.json
//   node scripts/build-static.mjs --out path/to/dir

import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));          // worker/scripts
const WORKER = join(HERE, "..");                               // worker/
const WEB = join(WORKER, "..", "web");                         // web/ (local CSS/fonts)
const LIVE = "https://sal-gate-api.mohammedtarek882.workers.dev";

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback;
}
const OUT = join(WORKER, arg("--out", "") || "dist-static");
const SNAPSHOT_FILE = arg("--snapshot", null);

// ---------------------------------------------------------------- helpers
function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function normalizeArabic(input) {
  let t = String(input ?? "");
  t = t.replace(/[\u064B-\u0652\u0640]/g, "");
  t = t.replace(/[إأآا]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");
  return t.replace(/\s+/g, " ").trim().toLowerCase();
}
const LANGS = ["ar", "en", "fr"];
const LANG_NAME = { ar: "العربية", en: "English", fr: "Français" };
const dirFor = (lang) => (lang === "ar" ? "rtl" : "ltr");

function prefLabel(c, lang) {
  const pick = (l) => c.labels.find((x) => x.type === "preferred" && x.lang === l)?.text ?? "";
  return (lang && pick(lang)) || pick("ar") || pick("en") || pick("fr") || c.page_title || c.public_id;
}
function defIn(c, lang) {
  return c.statements.find((s) => s.type === "definition" && s.lang === lang)?.text ?? "";
}

// ------------------------------------------------------------- snapshot IO
function runWrangler(args) {
  const wranglerJs = join(WORKER, "node_modules", "wrangler", "bin", "wrangler.js");
  if (!existsSync(wranglerJs)) throw new Error(`wrangler not found at ${wranglerJs} — run npm install in worker/ first`);
  const r = spawnSync(process.execPath, [wranglerJs, ...args], { encoding: "utf8", shell: false, maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`wrangler ${args.join(" ")} failed: ${String(r.stderr ?? r.stdout ?? "").slice(0, 1500)}`);
  return r.stdout;
}
function kvGetJoined(prefix) {
  const raw = runWrangler(["kv", "key", "get", "--binding", "SAL_SNAPSHOT", "--remote", prefix]).replace(/\n$/, "");
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.parts === "number" && parsed.parts > 0) {
      const chunks = [];
      for (let i = 0; i < parsed.parts; i++) {
        chunks.push(runWrangler(["kv", "key", "get", "--binding", "SAL_SNAPSHOT", "--remote", `${prefix}:${i}`]).replace(/\n$/, ""));
      }
      return chunks.join("");
    }
  } catch { /* single-part layout */ }
  return raw;
}
function loadSnapshot() {
  let body = null;
  if (SNAPSHOT_FILE) {
    body = readFileSync(SNAPSHOT_FILE, "utf8");
    console.log(`snapshot source: file ${SNAPSHOT_FILE}`);
  } else {
    body = kvGetJoined("catalogue") ?? kvGetJoined("catalogue_prev");
    console.log("snapshot source: KV SAL_SNAPSHOT catalogue (read-only)");
  }
  if (!body) throw new Error("no snapshot found in KV catalogue/catalogue_prev");
  const snap = JSON.parse(body);
  if (snap.format !== "sal-catalogue-snapshot" || snap.version !== 1) {
    throw new Error(`unexpected snapshot format: ${snap.format} v${snap.version}`);
  }
  return snap;
}

// ------------------------------------------------------------------ pages
function banner(prefix) {
  return `<div class="static-banner" role="note">` +
    `<span>نسخة قراءة احتياطية ثابتة من كتالوج SAL Gate — المحتوى المنشور فقط، بلا بحث حي ولا مساعد.</span>` +
    `<a href="${LIVE}/assistant">المساعد الحي على Cloudflare</a>` +
    `<a href="${prefix}index.html">الرئيسية</a></div>`;
}
function head(title, desc, prefix, extra = "") {
  return `<!doctype html>\n<html lang="ar" dir="rtl" data-theme="dark">\n<head>\n` +
    `<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n` +
    `<title>${esc(title)}</title>\n<meta name="description" content="${esc(desc)}">\n` +
    `<link rel="icon" href="${prefix}assets/favicon.svg" type="image/svg+xml">\n` +
    `<link rel="stylesheet" href="${prefix}assets/tokens.css">\n` +
    `<link rel="stylesheet" href="${prefix}assets/fonts.css">\n` +
    `<link rel="stylesheet" href="${prefix}assets/styles.css">\n` +
    `<link rel="stylesheet" href="${prefix}assets/styles-b.css">\n` +
    `<link rel="stylesheet" href="${prefix}assets/preview.css">\n` +
    `<style>.static-banner{position:sticky;top:0;z-index:50;display:flex;gap:16px;flex-wrap:wrap;align-items:center;padding:8px 16px;background:#8a6d1d;color:#fff;font-size:14px}.static-banner a{color:#fff;text-decoration:underline}</style>\n` +
    extra + `</head>\n`;
}
function footer(prefix, snap) {
  const built = String(snap.built_at ?? "").slice(0, 19).replace("T", " ");
  return `<footer class="pv-footer"><p>محتوى منشور · مسودة آلية تحت المراجعة. نسخة ثابتة بُنيت في ${esc(built)} من نسخة الكتالوج.</p>` +
    `<p><a href="${prefix}glossary/">القاموس</a> · <a href="${prefix}tree/">الشجرة</a> · <a href="${prefix}atlas/">الأطلس</a> · <a href="${prefix}lingua/">Lingua</a></p></footer>`;
}
function page(title, desc, prefix, snap, body, extra = "") {
  return head(title, desc, prefix, extra) + `<body>\n${banner(prefix)}\n<main id="main" tabindex="-1">\n${body}\n</main>\n${footer(prefix, snap)}\n</body>\n</html>\n`;
}
const conceptHref = (prefix, id) => `${prefix}c/${encodeURIComponent(id)}/`;

// ------------------------------------------------------------------- main
const snap = loadSnapshot();
const concepts = [...snap.concepts].sort((a, b) => a.public_id.localeCompare(b.public_id));
const byId = new Map(concepts.map((c) => [c.public_id, c]));
const stats = snap.stats ?? {};
console.log(`snapshot: ${concepts.length} concepts, ${snap.relations?.length ?? 0} relations, built_at=${snap.built_at}`);
if (!concepts.length) throw new Error("snapshot has no concepts");

// tree graph (broader: from=child, to=parent; narrower is the inverse view)
const children = new Map(); // parent id -> Set(child id)
const parents = new Map();  // child id -> Set(parent id)
const addEdge = (parent, child) => {
  if (parent === child || !byId.has(parent) || !byId.has(child)) return;
  if (!children.has(parent)) children.set(parent, new Set());
  if (!parents.has(child)) parents.set(child, new Set());
  children.get(parent).add(child); parents.get(child).add(parent);
};
for (const e of snap.relations ?? []) {
  if (e.type === "broader") addEdge(e.to_id, e.from_id);
  else if (e.type === "narrower") addEdge(e.from_id, e.to_id);
}
function descendants(start) {
  const seen = new Set(); const stack = [...(children.get(start) ?? [])];
  while (stack.length) { const cur = stack.pop(); if (seen.has(cur)) continue; seen.add(cur); stack.push(...(children.get(cur) ?? [])); }
  return seen.size;
}
function breadcrumbTo(start) {
  const path = []; const seen = new Set(); let cur = start;
  while (cur && !seen.has(cur)) { seen.add(cur); path.unshift(cur); cur = [...(parents.get(cur) ?? [])][0]; }
  return path;
}

// clean output dir
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
let pageCount = 0;
function writePage(relPath, html) {
  const full = join(OUT, relPath);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, html, "utf8");
  pageCount += 1;
}

// ---- assets: CSS (font urls made relative to the CSS file), fonts, brand
const assetsDir = join(OUT, "assets");
mkdirSync(join(assetsDir, "fonts"), { recursive: true });
mkdirSync(join(assetsDir, "brand"), { recursive: true });
for (const css of ["tokens.css", "styles.css", "styles-b.css", "preview.css"]) {
  const src = join(WEB, css);
  if (existsSync(src)) copyFileSync(src, join(assetsDir, css));
}
{
  const fontsCss = join(WEB, "fonts.css");
  if (existsSync(fontsCss)) {
    const css = readFileSync(fontsCss, "utf8").replace(/url\("\/fonts\//g, 'url("fonts/').replace(/url\('\/fonts\//g, "url('fonts/");
    writeFileSync(join(assetsDir, "fonts.css"), css, "utf8");
  }
}
for (const f of readdirSync(join(WEB, "fonts"))) copyFileSync(join(WEB, "fonts", f), join(assetsDir, "fonts", f));
for (const f of readdirSync(join(WEB, "brand"))) copyFileSync(join(WEB, "brand", f), join(assetsDir, "brand", f));
if (existsSync(join(WEB, "favicon.svg"))) copyFileSync(join(WEB, "favicon.svg"), join(assetsDir, "favicon.svg"));

// ---- home
{
  const prefix = "./";
  const featured = snap.featured_id ? byId.get(snap.featured_id) : concepts[0];
  const latest = (snap.latest_ids?.length ? snap.latest_ids : concepts.slice(0, 6).map((c) => c.public_id))
    .map((id) => byId.get(id)).filter(Boolean);
  const gates = (snap.gates ?? []).map((g) => byId.get(g.public_id)).filter(Boolean);
  const gateLinks = gates.map((c) => `<li><a href="${conceptHref(prefix, c.public_id)}">${esc(prefLabel(c, "ar"))}</a> <span class="pv-meta">${esc(c.public_id)}</span></li>`).join("");
  const latestLinks = latest.map((c) =>
    `<li><a href="${conceptHref(prefix, c.public_id)}">${esc(prefLabel(c, "ar"))}</a> <span class="pv-meta" lang="en" dir="ltr">${esc(prefLabel(c, "en"))}</span> <span class="pv-meta">${esc(c.public_id)}</span></li>`).join("");
  const featHtml = featured ? `<section class="pv-featured"><p class="pv-sec-label">مفهوم مميز</p>` +
    `<h2>${esc(prefLabel(featured, "ar"))}</h2>` +
    `<p class="pv-trilingual" lang="en" dir="ltr">${esc(prefLabel(featured, "en"))} · <span lang="fr">${esc(prefLabel(featured, "fr"))}</span></p>` +
    (defIn(featured, "ar") ? `<p class="pv-cat-lede">${esc(defIn(featured, "ar"))}</p>` : "") +
    `<p><a class="pv-btn" href="${conceptHref(prefix, featured.public_id)}">افتح المفهوم · ${esc(featured.public_id)}</a></p></section>` : "";
  const sourcesHtml = (snap.home_sources ?? []).length
    ? `<section><h2>مصادر مختارة</h2><ul class="pv-source-list">${snap.home_sources.map((s) =>
      `<li class="pv-source-card"><strong>${esc(s.title)}</strong> <span class="pv-meta">${s.year ? esc(s.year) + " · " : ""}${esc(s.source_type ?? "")}</span></li>`).join("")}</ul></section>` : "";
  const body = `<div class="pv-wrap pv-home">` +
    `<section class="pv-hero"><h1>SAL Gate — مكتبة المعرفة الحية</h1>` +
    `<p class="pv-dek">قاموس ثلاثي اللغة في علوم المكتبات والمعلومات. هذه نسخة قراءة ثابتة احتياطية: كل المحتوى المنشور هنا، في ملفات HTML مستقلة تعمل بلا خادم. البحث الحي والمساعد يقيمان على الموقع الحي.</p>` +
    `<dl class="pv-band"><div><dd>${esc(stats.concepts_published ?? concepts.length)}</dd><dt>مفهوم منشور</dt></div>` +
    `<div><dd>${esc(stats.relations_approved ?? (snap.relations?.length ?? 0))}</dd><dt>علاقة معتمدة</dt></div>` +
    `<div><dd>${esc(stats.statements_published ?? "")}</dd><dt>عبارة منشورة</dt></div>` +
    `<div><dd>${esc(stats.sources ?? snap.sources?.length ?? 0)}</dd><dt>مصدر</dt></div></dl></section>` +
    featHtml +
    (gateLinks ? `<section><h2>بوابات</h2><ul class="pv-hairlist">${gateLinks}</ul></section>` : "") +
    `<section><h2>أقسام المتحف</h2><nav class="pv-index">` +
    `<a class="pv-index-row" href="${prefix}glossary/"><span class="pv-index-name">القاموس</span><span class="pv-index-desc">فهرس أبجدي لكل المفاهيم المنشورة</span></a>` +
    `<a class="pv-index-row" href="${prefix}tree/"><span class="pv-index-name">الشجرة</span><span class="pv-index-desc">مسارات أعم وأخص من الجذر</span></a>` +
    `<a class="pv-index-row" href="${prefix}atlas/"><span class="pv-index-name">الأطلس</span><span class="pv-index-desc">شبكة العلاقات بين المفاهيم</span></a>` +
    `<a class="pv-index-row" href="${prefix}lingua/"><span class="pv-index-name">Lingua</span><span class="pv-index-desc">التسميات عبر اللغات الثلاث</span></a>` +
    `</nav></section>` +
    (latestLinks ? `<section><h2>أحدث المفاهيم</h2><ul class="pv-hairlist">${latestLinks}</ul></section>` : "") +
    sourcesHtml + `</div>`;
  writePage("index.html", page("SAL Gate — مكتبة المعرفة الحية", "قاموس ثلاثي اللغة في علوم المكتبات والمعلومات (نسخة ثابتة احتياطية).", prefix, snap, body));
}

// ---- glossary (all concepts, alphabetical by preferred Arabic label)
{
  const prefix = "../";
  const entries = concepts.map((c) => ({
    c, label: prefLabel(c, "ar"), en: prefLabel(c, "en"), fr: prefLabel(c, "fr"),
    letter: normalizeArabic(prefLabel(c, "ar")).charAt(0) || "?",
  })).sort((a, b) => normalizeArabic(a.label).localeCompare(normalizeArabic(b.label), "ar") || a.c.public_id.localeCompare(b.c.public_id));
  const letters = [...new Set(entries.map((e) => e.letter))];
  const letterNav = letters.map((l) => `<a href="#letter-${encodeURIComponent(l)}">${esc(l)}</a>`).join(" ");
  let items = ""; let lastLetter = null;
  for (const e of entries) {
    if (e.letter !== lastLetter) { if (lastLetter !== null) items += `</ul></section>`; items += `<section><h2 id="letter-${encodeURIComponent(e.letter)}">${esc(e.letter)}</h2><ul class="pv-hairlist">`; lastLetter = e.letter; }
    items += `<li><a href="${conceptHref(prefix, e.c.public_id)}">${esc(e.label)}</a> <span class="pv-meta" lang="en" dir="ltr">${esc(e.en)}</span> <span class="pv-meta">${esc(e.c.public_id)}</span></li>`;
  }
  if (lastLetter !== null) items += `</ul></section>`;
  const body = `<div class="pv-wrap"><p class="pv-back"><a href="${prefix}index.html">← الرئيسية</a></p>` +
    `<h1>القاموس</h1><p class="pv-dek">فهرس أبجدي لكل المفاهيم المنشورة — ${entries.length} مفهوم.</p>` +
    `<p class="pv-meta">${letterNav}</p>${items}</div>`;
  writePage(join("glossary", "index.html"), page("القاموس — SAL Gate", "فهرس أبجدي لكل المفاهيم المنشورة في SAL Gate.", prefix, snap, body));
}

// ---- tree (roots + direct children)
{
  const prefix = "../";
  const roots = concepts.filter((c) => !(parents.get(c.public_id)?.size))
    .sort((a, b) => normalizeArabic(prefLabel(a, "ar")).localeCompare(normalizeArabic(prefLabel(b, "ar")), "ar"));
  const rootItems = roots.map((c) => {
    const kids = [...(children.get(c.public_id) ?? [])].sort((x, y) => x.localeCompare(y));
    const kidHtml = kids.length ? `<ul>${kids.map((k) => { const kc = byId.get(k); return kc ? `<li><a href="${conceptHref(prefix, k)}">${esc(prefLabel(kc, "ar"))}</a></li>` : ""; }).join("")}</ul>` : "";
    return `<li><a href="${conceptHref(prefix, c.public_id)}">${esc(prefLabel(c, "ar"))}</a> <span class="pv-meta">${esc(c.public_id)}</span> <span class="pv-meta">${kids.length} فرع مباشر · ${descendants(c.public_id)} تحته</span>${kidHtml}</li>`;
  }).join("");
  const body = `<div class="pv-wrap"><p class="pv-back"><a href="${prefix}index.html">← الرئيسية</a></p>` +
    `<h1>شجرة المعرفة</h1><p class="pv-dek">جذور الشجرة من علاقات «أعم/أخص» المعتمدة — ${roots.length} جذرًا من ${concepts.length} مفهوم.</p>` +
    `<ul class="pv-hairlist">${rootItems}</ul></div>`;
  writePage(join("tree", "index.html"), page("شجرة المعرفة — SAL Gate", "جذور شجرة مفاهيم SAL Gate ومساراتها.", prefix, snap, body));
}

// ---- atlas (static relation list, grouped by type)
{
  const prefix = "../";
  const byType = new Map();
  for (const e of snap.relations ?? []) {
    if (!byType.has(e.type)) byType.set(e.type, []);
    byType.get(e.type).push(e);
  }
  const typeLabel = new Map((snap.relation_types ?? []).map((t) => [t.code, t.label]));
  const sections = [...byType.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([type, edges]) => {
    const rows = edges.map((e) => {
      const from = byId.get(e.from_id); const to = byId.get(e.to_id);
      const fromText = from ? esc(prefLabel(from, "ar")) : esc(e.from_id);
      const toText = to ? esc(prefLabel(to, "ar")) : esc(e.to_id);
      const fromHref = from ? conceptHref(prefix, e.from_id) : "#";
      const toHref = to ? conceptHref(prefix, e.to_id) : "#";
      return `<li><a href="${fromHref}">${fromText}</a> <span class="pv-rel-type">${esc(type)}</span> <a href="${toHref}">${toText}</a> <span class="pv-meta">${esc(e.from_id)} ← ${esc(e.to_id)}</span></li>`;
    }).join("");
    return `<section><h2>${esc(typeLabel.get(type) ?? type)} <span class="pv-meta">(${edges.length})</span></h2><ul class="pv-hairlist">${rows}</ul></section>`;
  }).join("");
  const body = `<div class="pv-wrap"><p class="pv-back"><a href="${prefix}index.html">← الرئيسية</a></p>` +
    `<h1>أطلس العلاقات</h1><p class="pv-dek">كل العلاقات المعتمدة بين المفاهيم المنشورة — ${snap.relations?.length ?? 0} علاقة. هذه نسخة نصية ثابتة من الأطلس.</p>${sections}</div>`;
  writePage(join("atlas", "index.html"), page("أطلس العلاقات — SAL Gate", "شبكة العلاقات بين مفاهيم SAL Gate (نسخة ثابتة).", prefix, snap, body));
}

// ---- lingua (preferred labels side by side)
{
  const prefix = "../";
  const rows = concepts.map((c) => `<tr><td><a href="${conceptHref(prefix, c.public_id)}">${esc(c.public_id)}</a></td>` +
    LANGS.map((l) => `<td lang="${l}" dir="${dirFor(l)}">${esc(prefLabel(c, l))}</td>`).join("") + `</tr>`).join("");
  const body = `<div class="pv-wrap"><p class="pv-back"><a href="${prefix}index.html">← الرئيسية</a></p>` +
    `<h1>Lingua</h1><p class="pv-dek">التسميات المفضلة عبر اللغات الثلاث — ${concepts.length} مفهوم.</p>` +
    `<table class="pv-table"><thead><tr><th>الرمز</th><th>العربية</th><th>English</th><th>Français</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  writePage(join("lingua", "index.html"), page("Lingua — SAL Gate", "التسميات المفضلة عبر العربية والإنجليزية والفرنسية.", prefix, snap, body));
}

// ---- tags (index + one page per tag, from the same snapshot)
{
  const prefix = "../";
  const tagList = [...(snap.tags ?? [])].sort((a, b) => (b.concept_count ?? 0) - (a.concept_count ?? 0) || String(a.text_normalized ?? "").localeCompare(String(b.text_normalized ?? "")));
  const kindAr = { free: "وسم حر", scope: "النطاق", class: "التصنيف" };
  const items = tagList.map((tg) => {
    const slug = encodeURIComponent(tg.text_normalized ?? "");
    return `<li><a href="${prefix}tags/${slug}/" lang="${esc(tg.lang ?? "ar")}">${esc(tg.text ?? tg.label ?? "")}</a> <span class="pv-meta">(${tg.concept_count ?? 0})</span> <span class="pv-meta">${esc(kindAr[tg.kind ?? "free"] ?? tg.kind ?? "free")}</span></li>`;
  }).join("");
  const body = `<div class="pv-wrap"><p class="pv-back"><a href="${prefix}index.html">← الرئيسية</a></p>` +
    `<h1>الوسوم</h1><p class="pv-dek">${tagList.length} وسمًا مشتقًا من بيانات المفاهيم المنشورة نفسها.</p><ul class="pv-hairlist">${items}</ul></div>`;
  writePage(join("tags", "index.html"), page("الوسوم — SAL Gate", "كل وسوم المفاهيم المنشورة في SAL Gate.", prefix, snap, body));
  const byNorm = new Map(tagList.map((tg) => [tg.text_normalized ?? "", tg]));
  for (const tg of tagList) {
    const norm = tg.text_normalized ?? "";
    const memberIds = (snap.tag_concepts ?? []).filter((tc) => tc.tag_id === tg.id).map((tc) => tc.public_id);
    const members = [...new Set(memberIds)].map((id) => byId.get(id)).filter(Boolean)
      .sort((a, b) => normalizeArabic(prefLabel(a, "ar")).localeCompare(normalizeArabic(prefLabel(b, "ar")), "ar"));
    const rowsStatic = members.map((c) => `<li><a href="${conceptHref(prefix, c.public_id)}">${esc(prefLabel(c, "ar"))}</a> <span class="pv-meta" lang="en" dir="ltr">${esc(prefLabel(c, "en"))}</span> <span class="pv-meta">${esc(c.public_id)}</span></li>`).join("");
    const detail = `<div class="pv-wrap"><p class="pv-back"><a href="${prefix}index.html">← الرئيسية</a> · <a href="${prefix}tags/">الوسوم</a></p>` +
      `<h1 lang="${esc(tg.lang ?? "ar")}">${esc(tg.text ?? tg.label ?? "")}</h1><p class="pv-dek">${members.length} مفهوم · ${esc(kindAr[tg.kind ?? "free"] ?? tg.kind ?? "free")}</p><ul class="pv-hairlist">${rowsStatic}</ul></div>`;
    void byNorm;
    writePage(join("tags", encodeURIComponent(norm), "index.html"), page(`${tg.text ?? tg.label ?? ""} — SAL Gate`, `مفاهيم الوسم ${tg.text ?? tg.label ?? ""}.`, prefix, snap, detail));
  }
  // static sitemap.xml (concept pages + tag pages, built_at lastmod)
  const lastmod = String(snap.built_at ?? "").slice(0, 10);
  const urls = [
    ...concepts.map((c) => `<url><loc>${LIVE}/c/${encodeURIComponent(c.public_id)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`),
    ...tagList.map((tg) => `<url><loc>${LIVE}/tags/${encodeURIComponent(tg.text_normalized ?? "")}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`),
  ].join("\n");
  writePage("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
}

// ---- concept pages
function conceptPage(c) {
  const prefix = "../../";
  const title = prefLabel(c, "ar");
  const crumb = breadcrumbTo(c.public_id).map((id) => {
    const x = byId.get(id);
    return x ? (id === c.public_id ? `<span aria-current="page">${esc(prefLabel(x, "ar"))}</span>` : `<a href="${conceptHref(prefix, id)}">${esc(prefLabel(x, "ar"))}</a>`) : esc(id);
  }).join(" ← ");
  const labelsByLang = LANGS.map((l) => {
    const rows = c.labels.filter((x) => x.lang === l);
    if (!rows.length) return "";
    return `<section class="pv-lang-block" lang="${l}" dir="${dirFor(l)}"><h3>${l.toUpperCase()} — ${esc(LANG_NAME[l])}</h3><ul>` +
      rows.map((r) => `<li><span class="pv-label-type">${r.type === "preferred" ? "تسمية مفضلة" : "تسمية بديلة"}</span> ${esc(r.text)}</li>`).join("") + `</ul></section>`;
  }).join("");
  const stmtTypes = [...new Set(c.statements.map((s) => s.type))];
  const stmtsHtml = LANGS.map((l) => {
    const rows = c.statements.filter((s) => s.lang === l);
    if (!rows.length) return "";
    return `<section class="pv-lang-block" lang="${l}" dir="${dirFor(l)}"><h3>${l.toUpperCase()} — ${esc(LANG_NAME[l])}</h3>` +
      rows.map((s) => `<p class="pv-statement pv-quote">${esc(s.text)} <span class="pv-meta">${esc(s.type)} · ${esc(s.authorship ?? "")}</span></p>`).join("") + `</section>`;
  }).join("");
  const relList = (rows) => (!rows.length ? "" : `<ul class="pv-relations">${rows.map((r) => {
    const other = byId.get(r.other_id);
    const label = other ? prefLabel(other, "ar") : r.other_id;
    const en = other ? prefLabel(other, "en") : "";
    return `<li><span class="pv-rel-type pv-rel-${esc(r.type)}">${esc(r.type)}</span> <a href="${conceptHref(prefix, r.other_id)}">${esc(label)}</a> <span class="pv-meta" lang="en" dir="ltr">${esc(en)}</span> <span class="pv-meta">${esc(r.other_id)} · ${esc(r.direction === "outgoing" ? "صادرة" : "واردة")}</span></li>`;
  }).join("")}</ul>`);
  const relHtml = relList(c.relations ?? []);
  const parentIds = [...(parents.get(c.public_id) ?? [])];
  const childIds = [...(children.get(c.public_id) ?? [])];
  const treeHtml = (parentIds.length || childIds.length)
    ? `<div class="pv-cat-row"><span class="pv-cat-key">الشجرة</span><div class="pv-cat-val">` +
      (parentIds.length ? `<p>الأب: ${parentIds.map((id) => { const x = byId.get(id); return x ? `<a href="${conceptHref(prefix, id)}">${esc(prefLabel(x, "ar"))}</a>` : esc(id); }).join(" · ")}</p>` : "") +
      (childIds.length ? `<p>الأبناء: ${childIds.map((id) => { const x = byId.get(id); return x ? `<a href="${conceptHref(prefix, id)}">${esc(prefLabel(x, "ar"))}</a>` : esc(id); }).join(" · ")}</p>` : "") +
      `</div></div>` : "";
  const evHtml = (c.evidence ?? []).length ? `<div class="pv-cat-row"><span class="pv-cat-key">المصادر</span><div class="pv-cat-val"><ul class="pv-footnotes">` +
    c.evidence.flatMap((ev) => ev.sources.map((s) =>
      `<li><strong>${esc(s.title ?? s.source_id)}</strong>${s.year ? ` (${esc(s.year)})` : ""}${s.author ? ` — ${esc(s.author)}` : ""}` +
      `${ev.locator || s.locator ? ` <span class="pv-meta">${esc(ev.locator ?? s.locator)}</span>` : ""}` +
      `${s.url ? ` <a href="${esc(s.url)}" rel="noopener">${esc(String(s.url).replace(/^https?:\/\//, "").slice(0, 60))}</a>` : ""}</li>`)).join("") +
    `</ul></div></div>` : "";
  const idHtml = (c.identifiers ?? []).length ? `<div class="pv-cat-row"><span class="pv-cat-key">المعرفات</span><div class="pv-cat-val"><ul>` +
    c.identifiers.map((i) => `<li><span class="pv-meta">${esc(i.scheme)}</span> <span dir="ltr">${esc(i.identifier)}</span>${i.external_key ? ` <span class="pv-meta">${esc(i.external_key)}</span>` : ""}</li>`).join("") + `</ul></div></div>` : "";
  const tagHtml = (c.tags ?? []).length ? `<div class="pv-cat-row"><span class="pv-cat-key">الوسوم</span><div class="pv-cat-val">${c.tags.map((t) => `<span class="pv-meta">${esc(t.text ?? t.label ?? "")}</span>`).join(" · ")}</div></div>` : "";
  const trilingual = `<p class="pv-trilingual" lang="ar" dir="rtl">${esc(prefLabel(c, "ar"))} · <span lang="en" dir="ltr">${esc(prefLabel(c, "en"))}</span> · <span lang="fr">${esc(prefLabel(c, "fr"))}</span></p>`;
  const body = `<div class="pv-wrap pv-page-in">` +
    `<p class="pv-back"><a href="${prefix}index.html">← الرئيسية</a> · <span class="pv-meta">${crumb}</span> · <a href="${prefix}tree/">الشجرة</a> · <a href="${prefix}atlas/">الأطلس</a></p>` +
    `<h1 id="pv-concept-title">${esc(title)}</h1>${trilingual}` +
    `<p class="pv-meta">${esc(c.public_id)}${c.concept_class ? ` · ${esc(c.concept_class)}` : ""}${c.scope ? ` · ${esc(c.scope)}` : ""} · منشور</p>` +
    (labelsByLang ? `<div class="pv-cat-row"><span class="pv-cat-key">التسميات</span><div class="pv-cat-val">${labelsByLang}</div></div>` : "") +
    (stmtsHtml ? `<div class="pv-cat-row"><span class="pv-cat-key">التعريفات والعبارات</span><div class="pv-cat-val pv-cat-lede-wrap">${stmtsHtml}</div></div>` : "") +
    (relHtml ? `<div class="pv-cat-row"><span class="pv-cat-key">العلاقات (${(c.relations ?? []).length})</span><div class="pv-cat-val">${relHtml}</div></div>` : "") +
    treeHtml + evHtml + idHtml + tagHtml +
    (c.scope ? `<div class="pv-cat-row"><span class="pv-cat-key">النطاق</span><div class="pv-cat-val"><p class="pv-cat-scope">${esc(c.scope)}</p></div></div>` : "") +
    `<p><a href="${prefix}glossary/">القاموس</a> · <a href="${prefix}lingua/">Lingua</a> · <a href="${LIVE}/c/${encodeURIComponent(c.public_id)}">هذه الصفحة على الموقع الحي</a></p>` +
    `</div>`;
  const jsonLd = JSON.stringify({ "@context": "https://schema.org", "@type": "DefinedTerm", name: title, identifier: c.public_id, inLanguage: "ar", description: defIn(c, "ar") || defIn(c, "en") });
  const extra = `<script type="application/ld+json">${jsonLd.replace(/</g, "\\u003c")}</script>\n`;
  return page(`${title} — SAL Gate`, defIn(c, "ar") || `${title} (${c.public_id})`, prefix, snap, body, extra);
}
for (const c of concepts) {
  writePage(join("c", c.public_id, "index.html"), conceptPage(c));
}

// ---- 404 + build report
writePage("404.html", page("غير موجود — SAL Gate", "الصفحة غير موجودة في النسخة الثابتة.", "./", snap,
  `<div class="pv-wrap"><h1>غير موجود</h1><p>هذه الصفحة ليست في النسخة الثابتة. <a href="./index.html">ارجع للرئيسية</a> أو <a href="${LIVE}/">زر الموقع الحي</a>.</p></div>`));

function dirSize(dir) {
  let total = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) total += dirSize(p);
    else total += statSync(p).size;
  }
  return total;
}
const bytes = dirSize(OUT);
console.log(`static site written to ${OUT}`);
console.log(`pages=${pageCount} concepts=${concepts.length} size_bytes=${bytes} size_mb=${(bytes / 1048576).toFixed(2)}`);
console.log("done");
