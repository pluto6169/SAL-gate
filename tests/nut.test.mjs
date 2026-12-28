import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";
import { buildResourceCitations } from "../worker/src/lib/citation.ts";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const skip = process.env.SKIP_API_TESTS === "1";
const webDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "web");
const LANGS = ["ar", "en", "fr"];
const B64 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
const CON_ID = /^SAL-CON-[0-9]{6}$/;

function loadWindowScript(file) {
  const sandbox = { window: {} };
  vm.runInNewContext(readFileSync(path.join(webDir, file), "utf8"), sandbox, { filename: file });
  return sandbox.window;
}

function dec(s) {
  let v = 0;
  for (const ch of s) v = v * 64 + B64.indexOf(ch);
  return v;
}

function decodeSkyStars(sky) {
  const out = [];
  const chunk = 13;
  for (let i = 0; i + chunk <= sky.stars.length; i += chunk) {
    const c = sky.stars.slice(i, i + chunk);
    out.push({
      ordinal: i / chunk,
      ra: dec(c.slice(0, 3)) / 100,
      dec: dec(c.slice(3, 6)) / 100 - 90,
      mag: dec(c.slice(6, 8)) / 10 - 2,
      ci: dec(c.slice(8, 9)),
      ni: dec(c.slice(9, 11)),
      con: dec(c.slice(11, 13))
    });
  }
  return out;
}

const sky = loadWindowScript("sky-data.js").SAL_SKY;
const nut = loadWindowScript("nut-data.js").SAL_NUT;
const skyStars = decodeSkyStars(sky);
const skyConIndex = new Map(sky.cons.map((c, i) => [c[0], i]));
const skyStarsByCon = new Map();
for (const s of skyStars) {
  if (!skyStarsByCon.has(s.con)) skyStarsByCon.set(s.con, []);
  skyStarsByCon.get(s.con).push(s);
}

async function fetchPage(pathname, cookie) {
  const headers = { accept: "text/html" };
  if (cookie) headers.cookie = cookie;
  const res = await fetch(`${baseUrl}${pathname}`, { headers });
  return { status: res.status, html: await res.text(), headers: res.headers };
}

test("nut: real sky dataset carries a constellation index per star", () => {
  assert.equal(sky.starCount, 4500);
  assert.equal(sky.cons.length, 88);
  assert.equal(skyStars.length, sky.starCount);
  assert.ok(skyStars.every((s) => s.con >= 0 && s.con < sky.cons.length && s.ra >= 0 && s.ra <= 360 && s.dec >= -90 && s.dec <= 90));
  assert.equal(skyStarsByCon.size, 88, "every real constellation has stars");
});

test("nut: mapping distribution matches published snapshot counts", () => {
  const m = nut.meta;
  assert.equal(m.constellations, nut.cons.length);
  const starCount = nut.cons.reduce((n, c) => n + c.stars.length, 0);
  assert.equal(m.stars, starCount);
  assert.equal(m.mapped, m.constellations + starCount, "mapped = constellations + stars");
  assert.equal(m.mapped + m.unmapped, m.published, "mapped + unmapped = published");
  assert.equal(m.unmapped, nut.unmapped.length);
  assert.ok(m.published >= 800, "published concepts from live snapshot");
  assert.ok(m.constellations >= 10 && m.constellations <= m.real_constellations_total);
  assert.ok(m.stars > m.constellations, "more stars than constellations");
  assert.ok(m.mapped / m.published >= 0.95, "at least 95% of published concepts are on the map");
  assert.equal(m.real_constellations_total, 88);
  assert.equal(m.real_stars_total, 4500);
  assert.equal(m.real_constellations_used, new Set(nut.cons.map((c) => c.abbr)).size, "each real constellation used once");
});

test("nut: every constellation and star is a real SAL-CON concept, mapped once, with 3 languages", () => {
  const seen = new Set();
  const relTypes = new Set(["broader", "narrower", "related", "use", "used_for", "used_in", "part_of", "supports", "precedes", "exact_match", "close_match", "translation_of"]);
  for (const c of nut.cons) {
    assert.match(c.id, CON_ID, `constellation id ${c.id}`);
    assert.ok(!seen.has(c.id), `duplicate concept id ${c.id}`);
    seen.add(c.id);
    assert.equal(c.n.length, 3);
    for (const [i, label] of c.n.entries()) assert.ok(typeof label === "string" && label.trim().length > 0, `${c.id} label ${i}`);
    assert.ok(skyConIndex.has(c.abbr), `real constellation ${c.abbr}`);
    const real = sky.cons[skyConIndex.get(c.abbr)];
    assert.deepEqual([...c.cn], [real[1], real[2], real[3]], `${c.id} real constellation names ar/en/fr must equal IAU layer`);
    assert.equal(c.ra, real[4]);
    assert.equal(c.dec, real[5]);
    const capacity = (skyStarsByCon.get(skyConIndex.get(c.abbr)) || []).length;
    // Big concepts whose branches are themselves constellations can have no direct stars.
    assert.ok(c.stars.length <= capacity, `${c.id} fits the real constellation capacity`);
    const abbreviated = new Set();
    let prevImp = Infinity;
    let prevMag = -Infinity;
    for (const st of c.stars) {
      assert.match(st.id, CON_ID, `star id ${st.id}`);
      assert.ok(!seen.has(st.id), `duplicate concept id ${st.id}`);
      seen.add(st.id);
      assert.equal(st.n.length, 3);
      for (const [i, label] of st.n.entries()) assert.ok(typeof label === "string" && label.trim().length > 0, `${st.id} label ${i}`);
      const rs = skyStars[st.sky];
      assert.ok(rs, `star ${st.id} points to a real sky star (${st.sky})`);
      assert.equal(rs.con, skyConIndex.get(c.abbr), `${st.id} star belongs to the real constellation ${c.abbr}`);
      assert.equal(st.mag, Math.round(rs.mag * 10) / 10, `${st.id} real magnitude`);
      assert.ok(!abbreviated.has(st.sky), `${st.id} unique real star in ${c.abbr}`);
      abbreviated.add(st.sky);
      assert.ok(st.imp <= prevImp, `${c.id} stars ordered by importance`);
      assert.ok(st.mag >= prevMag, `${c.abbr} brighter real stars go to more important concepts`);
      prevImp = st.imp;
      prevMag = st.mag;
    }
    for (const e of c.edges) {
      assert.ok(e[0] === -1 || (e[0] >= 0 && e[0] < c.stars.length), `${c.id} edge start`);
      assert.ok(e[1] === -1 || (e[1] >= 0 && e[1] < c.stars.length), `${c.id} edge end`);
      assert.notEqual(e[0], e[1]);
      assert.ok(relTypes.has(e[2]), `${c.id} relation type ${e[2]}`);
      assert.ok(e[0] !== -1 || e[1] !== -1, "no self loop on the constellation");
    }
    if (c.stars.length > 0) assert.ok(c.edges.length > 0, `${c.id} draws real approved relations`);
    else assert.equal(c.edges.length, 0, `${c.id} empty constellation draws no lines`);
  }
  for (const u of nut.unmapped) {
    assert.match(u.id, CON_ID);
    assert.ok(!seen.has(u.id), `unmapped ${u.id} is not also mapped`);
  }
  assert.ok(nut.unmapped.some((u) => u.reason === "root"), "the broader root is the whole sky, outside the map");
  assert.ok(nut.cons.some((c) => c.stars.length > 0), "at least one constellation carries stars");
  assert.equal(seen.size, nut.meta.mapped);
});

test("nut: page renders as a full sky stage in ar/en/fr with only the map and first-visit hint", { skip }, async () => {
  const m = nut.meta;
  const expected = {
    ar: { dir: "rtl", hint: /اسحب للتحرك، انقر على نجم/, close: "إغلاق", add: "إضافة عنصر", workspace: "مساحة العمل" },
    en: { dir: "ltr", hint: /Drag to move, tap a star/, close: "Close", add: "Add item", workspace: "Workspace" },
    fr: { dir: "ltr", hint: /Glissez pour déplacer, touchez une étoile/, close: "Fermer", add: "Ajouter un élément", workspace: "Espace de travail" }
  };
  for (const lang of LANGS) {
    const { status, html } = await fetchPage(`/nut?lang=${lang}`);
    assert.equal(status, 200, `nut ${lang} status`);
    assert.match(html, new RegExp(`<html[^>]*lang="${lang}"[^>]*dir="${expected[lang].dir}"`));
    assert.match(html, /<div class="nut-stage" id="nut-stage">/, `${lang} full-viewport stage`);
    assert.match(html, /<canvas id="nut-map" class="nut-map"/, `${lang} sky canvas`);
    assert.match(html, /<p class="nut-hint-toast" id="nut-hint-toast" data-nut-hint hidden>/, `${lang} first-visit hint`);
    assert.match(html, expected[lang].hint, `${lang} localized hint text`);
    assert.match(html, /<aside class="nut-panel" id="nut-panel" hidden/, `${lang} floating panel starts hidden`);
    assert.match(html, new RegExp(`id="nut-panel-close" aria-label="${expected[lang].close}"`), `${lang} panel close button`);
    // The map is the whole page: no heading, intro, legend, search or note.
    assert.doesNotMatch(html, /<h1[\s>]/, `${lang} no visible heading`);
    for (const banned of ["nut-hero", "nut-subtitle", "nut-lead", "nut-note", "nut-legend", "nut-search-card", "nut-progress"]) {
      assert.ok(!html.includes(banned), `${lang} must not render ${banned}`);
    }
    assert.match(html, new RegExp(`<script src="/nut-workspace-model.js" defer><\\/script><script src="/nut.js" defer><\\/script>`), `${lang} Nut scripts (user workspace model first)`);
    assert.match(html, new RegExp(`id="nut-add-item" aria-label="${expected[lang].add}"`), `${lang} small add-item button`);
    assert.match(html, new RegExp(`id="nut-workspace-btn" aria-label="${expected[lang].workspace}"`), `${lang} workspace button`);
    assert.doesNotMatch(html, /<script[^>]+src="\/nut-data\.js"/, `${lang} mapping data is lazy-loaded, not in the page`);
    assert.match(html, /<link rel="stylesheet" href="\/nut\.css">/, `${lang} nut styles`);
    assert.match(html, /href="\/nut"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/nut"/, `${lang} active nav link`);
    // every constellation keeps a real concept link (screen-reader / no-JS list).
    const suffix = lang === "ar" ? "" : `\\?lang=${lang}`;
    const links = [...html.matchAll(/class="nut-con-name" href="([^"]+)"/g)].map((x) => x[1]);
    assert.equal(links.length, m.constellations, `${lang} one link per constellation`);
    for (const href of links) {
      assert.match(href, new RegExp(`^/c/SAL-CON-[0-9]{6}${suffix}$`), `${lang} concept link ${href}`);
    }
    const ids = new Set(links.map((h) => /SAL-CON-[0-9]{6}/.exec(h)[0]));
    assert.equal(ids.size, links.length, `${lang} unique concept ids, no name-based links`);
    for (const c of nut.cons) assert.ok(ids.has(c.id), `${lang} constellation ${c.id} is linked`);
    // real sky layer name is shown next to each concept (e.g. the real constellation name).
    const firstCon = nut.cons[0];
    const realName = lang === "ar" ? firstCon.cn[0] : lang === "fr" ? firstCon.cn[2] : firstCon.cn[1];
    assert.ok(html.includes(realName.replace(/&/g, "&amp;")), `${lang} real IAU constellation name shown`);
    // no placeholder words and no external libraries.
    assert.doesNotMatch(html, /قريبًا|قريبا|coming soon|bientôt/i);
    assert.doesNotMatch(html, /<script[^>]+src="https?:\/\//i, `${lang} no external scripts`);
  }
});

test("nut: nav link appears on other pages in 3 languages", { skip }, async () => {
  for (const lang of LANGS) {
    const { html } = await fetchPage(`/?lang=${lang}`);
    assert.match(html, /href="\/nut"/, `${lang} home has Nut nav link`);
  }
});

test("nut: client assets exist, are local, lazy, interactive and respect reduced motion", { skip }, async () => {
  const js = readFileSync(path.join(webDir, "nut.js"), "utf8");
  const css = readFileSync(path.join(webDir, "nut.css"), "utf8");
  const dataSize = Buffer.byteLength(readFileSync(path.join(webDir, "nut-data.js"), "utf8"));
  assert.ok(dataSize < 220 * 1024, `nut-data.js size ${dataSize}`);
  assert.match(js, /nut-data\.js/, "nut.js loads the mapping file on demand");
  assert.match(js, /matchMedia\("\(prefers-reduced-motion: reduce\)"\)/, "reduced motion respected");
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(js, /addEventListener\("wheel"/, "mouse wheel zoom");
  assert.match(js, /addEventListener\("pointerdown"/, "pointer drag and touch pinch");
  assert.match(js, /mode: "pinch"/, "two-finger pinch and twist");
  assert.match(js, /localStorage/, "first-visit hint is remembered");
  assert.match(js, /closePanel\(\)/, "panel closes by button or outside click");
  assert.match(js, /SAL_SKY/, "reads the local sky dataset");
  assert.match(js, /zod\.length|sky\.zod/, "reads the 12 local zodiac constellations");
  assert.match(js, /kind: "edge"/, "relation lines are clickable");
  assert.match(js, /SAL_NUT_WORKSPACE/, "reads the local user workspace model");
  assert.match(js, /drawUserItems\(\)/, "draws user items over the sky");
  assert.match(js, /drawUserRelations\(\)/, "draws user relations with status markers");
  assert.match(js, /window\.confirm\(/, "confirms before deleting an item");
  assert.match(js, /\/api\/search\?q=/, "searches the live glossary by name for concepts");
  assert.match(js, /\/api\/nut\/sources/, "loads published library sources for citations");
  assert.match(js, /insert-citation/, "notes and draft offer insert citation");
  assert.match(js, /scheduleAutosave\(\)/, "notes and draft save automatically");
  assert.match(js, /nut-draft-text/, "workspace panel has the draft editor");
  assert.match(js, /nut-item-notes/, "item panel has the notes editor");
  assert.doesNotMatch(js, /https?:\/\//, "no external calls or libraries in nut.js");
  assert.doesNotMatch(js, /import\s+.*from|require\(/, "no external modules in nut.js");
  const modelJs = readFileSync(path.join(webDir, "nut-workspace-model.js"), "utf8");
  assert.match(modelJs, /sal-not-workspace-v1/, "workspace storage key");
  assert.match(modelJs, /formatSourceCitation/, "APA citation generator in the model");
  assert.match(modelJs, /renderMarkdown/, "simple Markdown renderer in the model");
  assert.doesNotMatch(modelJs, /https?:\/\//, "no external calls in the workspace model");
  assert.doesNotMatch(modelJs, /import\s+.*from|require\(/, "no external modules in the workspace model");
  for (const asset of ["/nut.js", "/nut.css", "/nut-data.js", "/nut-workspace-model.js"]) {
    const res = await fetch(`${baseUrl}${asset}`);
    assert.equal(res.status, 200, `${asset} served`);
    const body = await res.text();
    assert.ok(body.length > 500, `${asset} non-empty`);
  }
});

// ---- user workspace layer model ----
const nutModel = loadWindowScript("nut-workspace-model.js").SAL_NUT_WORKSPACE;
const host = (value) => JSON.parse(JSON.stringify(value));

function memoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    raw() { return Object.fromEntries(map); }
  };
}

test("nut workspace: adds all five item types with stable ids and validates concepts", () => {
  assert.equal(nutModel.STORAGE_KEY, "sal-not-workspace-v1");
  assert.equal(nutModel.VERSION, 2);
  assert.deepEqual(host(nutModel.ITEM_TYPES), ["concept", "idea", "question", "source", "note"]);
  const ws = nutModel.emptyWorkspace();
  assert.equal(ws.version, 2);
  const concept = nutModel.addItem(ws, { type: "concept", title: "مفهوم تجريبي", description: "وصف قصير", conceptId: "sal-con-000735" });
  const idea = nutModel.addItem(ws, { type: "idea", title: "فكرة أولى" });
  const question = nutModel.addItem(ws, { type: "question", title: "سؤال؟" });
  const source = nutModel.addItem(ws, { type: "source", title: "مصدر علمي" });
  const note = nutModel.addItem(ws, { type: "note", title: "ملاحظة" });
  assert.equal(concept.id, "USR-000001");
  assert.equal(concept.conceptId, "SAL-CON-000735");
  assert.equal(idea.id, "USR-000002");
  assert.deepEqual(host(ws.items.map((i) => i.type)), ["concept", "idea", "question", "source", "note"]);
  assert.equal(question.id, "USR-000003");
  assert.equal(source.description, "");
  assert.equal(note.type, "note");
  for (const it of ws.items) {
    assert.ok(it.position && Number.isFinite(it.position.ra) && Number.isFinite(it.position.dec), "item has a sky position");
    const off = Math.abs(((it.position.ra - 180 + 540) % 360) - 180);
    assert.ok(off < 60, `item sits near the sky middle (RA offset ${off})`);
    assert.ok(it.position.dec >= -70 && it.position.dec <= 70, "item Dec near the middle");
  }
  assert.throws(() => nutModel.addItem(ws, { type: "concept", title: "x", conceptId: "BAD" }), /invalid_concept/);
  assert.throws(() => nutModel.addItem(ws, { type: "idea", title: "   " }), /title_required/);
  assert.throws(() => nutModel.addItem(ws, { type: "book", title: "x" }), /invalid_type/);
  const updated = nutModel.updateItem(ws, idea.id, { title: "فكرة معدلة", description: "تحديث" });
  assert.equal(updated.title, "فكرة معدلة");
  assert.equal(updated.description, "تحديث");
  assert.equal(updated.position.ra, idea.position.ra, "editing keeps the same sky position");
});

test("nut workspace: adds typed relations with status and rejects bad ones", () => {
  assert.deepEqual(host(nutModel.REL_TYPES), ["related", "broader", "narrower", "part-of", "supports", "conflicts"]);
  assert.deepEqual(host(nutModel.REL_STATUSES), ["documented", "inference", "hypothesis", "proposed"]);
  const ws = nutModel.emptyWorkspace();
  const a = nutModel.addItem(ws, { type: "concept", title: "مفهوم أ", conceptId: "SAL-CON-000001" });
  const b = nutModel.addItem(ws, { type: "idea", title: "فكرة ب" });
  const rel = nutModel.addRelation(ws, { from: a.id, to: b.id, type: "broader", status: "hypothesis" });
  assert.equal(rel.id, "UREL-000001");
  assert.equal(rel.from, a.id);
  assert.equal(rel.to, b.id);
  assert.equal(rel.type, "broader");
  assert.equal(rel.status, "hypothesis");
  const rel2 = nutModel.addRelation(ws, { from: b.id, to: a.id, type: "supports", status: "inference" });
  assert.equal(rel2.id, "UREL-000002");
  assert.throws(() => nutModel.addRelation(ws, { from: a.id, to: a.id, type: "related", status: "documented" }), /same_item/);
  assert.throws(() => nutModel.addRelation(ws, { from: a.id, to: b.id, type: "broader", status: "documented" }), /duplicate_relation/);
  assert.throws(() => nutModel.addRelation(ws, { from: a.id, to: b.id, type: "unknown", status: "documented" }), /invalid_relation_type/);
  assert.throws(() => nutModel.addRelation(ws, { from: a.id, to: b.id, type: "related", status: "unknown" }), /invalid_status/);
  assert.throws(() => nutModel.addRelation(ws, { from: a.id, to: "USR-999999", type: "related", status: "proposed" }), /item_not_found/);
  assert.equal(nutModel.deleteRelation(ws, rel2.id), true);
  assert.equal(ws.relations.length, 1);
  assert.equal(nutModel.deleteRelation(ws, rel2.id), false);
});

test("nut workspace: deleting an item cascades its relations", () => {
  const ws = nutModel.emptyWorkspace();
  const a = nutModel.addItem(ws, { type: "idea", title: "أ" });
  const b = nutModel.addItem(ws, { type: "question", title: "ب" });
  const c = nutModel.addItem(ws, { type: "note", title: "ج" });
  nutModel.addRelation(ws, { from: a.id, to: b.id, type: "related", status: "documented" });
  nutModel.addRelation(ws, { from: b.id, to: c.id, type: "part-of", status: "proposed" });
  nutModel.addRelation(ws, { from: a.id, to: c.id, type: "conflicts", status: "inference" });
  assert.equal(ws.relations.length, 3);
  const out = nutModel.deleteItem(ws, b.id);
  assert.equal(out.item.id, b.id);
  assert.equal(out.removedRelations, 2, "both relations touching the deleted item go");
  assert.equal(ws.items.length, 2);
  assert.equal(ws.relations.length, 1);
  assert.equal(ws.relations[0].from, a.id);
  assert.equal(ws.relations[0].to, c.id);
  assert.ok(ws.relations.every((r) => r.from !== b.id && r.to !== b.id));
  assert.throws(() => nutModel.deleteItem(ws, b.id), /item_not_found/);
});

test("nut workspace: saves to one versioned localStorage key and restores project, items and relations", () => {
  const storage = memoryStorage();
  const ws = nutModel.emptyWorkspace();
  nutModel.setProject(ws, "بحث المكتبات", "دراسة عن تنظيم المعرفة");
  const a = nutModel.addItem(ws, { type: "concept", title: "تنظيم المعرفة", description: "وصف", conceptId: "SAL-CON-000735" });
  const b = nutModel.addItem(ws, { type: "source", title: "مصدر" });
  nutModel.addRelation(ws, { from: a.id, to: b.id, type: "supports", status: "documented" });
  nutModel.save(storage, ws);
  const raw = storage.raw();
  assert.deepEqual(Object.keys(raw), ["sal-not-workspace-v1"], "one localStorage key");
  const stored = JSON.parse(raw["sal-not-workspace-v1"]);
  assert.equal(stored.version, 2);
  assert.equal(stored.draft.name, "");
  assert.equal(stored.draft.text, "");
  assert.equal(Array.isArray(stored.draft.citations), true);
  assert.equal(stored.project.name, "بحث المكتبات");
  assert.equal(stored.project.description, "دراسة عن تنظيم المعرفة");
  assert.equal(stored.items.length, 2);
  assert.equal(stored.relations.length, 1);
  const loaded = nutModel.load(storage);
  assert.deepEqual(host(loaded.project), { name: "بحث المكتبات", description: "دراسة عن تنظيم المعرفة" });
  assert.equal(loaded.items.length, 2);
  assert.equal(loaded.items[0].conceptId, "SAL-CON-000735");
  assert.equal(loaded.relations[0].type, "supports");
  assert.equal(loaded.relations[0].status, "documented");
  assert.equal(nutModel.load(memoryStorage()).items.length, 0, "missing storage gives an empty workspace");
  const bad = memoryStorage();
  bad.setItem("sal-not-workspace-v1", "{not json");
  assert.equal(nutModel.load(bad).items.length, 0, "corrupt storage never breaks the sky");
  const dirty = memoryStorage();
  dirty.setItem("sal-not-workspace-v1", JSON.stringify({
    version: 99,
    project: { name: "مشروع", description: "" },
    items: [
      { id: "USR-000004", type: "concept", title: "ناقص", conceptId: "BAD" },
      { id: "USR-000005", type: "idea", title: "سليم" }
    ],
    relations: [
      { id: "UREL-000009", from: "USR-000005", to: "USR-000004", type: "related", status: "documented" },
      { id: "UREL-000010", from: "USR-000005", to: "USR-000005", type: "related", status: "documented" }
    ]
  }));
  const normalized = nutModel.load(dirty);
  assert.equal(normalized.version, 2);
  assert.equal(normalized.items.length, 1, "concept without a valid code is dropped on load");
  assert.equal(normalized.relations.length, 0, "relations pointing at missing items or self are dropped");
  assert.throws(() => nutModel.save(null, ws), /storage_unavailable/);
});

test("nut workspace v2: long Markdown notes, word count and autosave-compatible setters", () => {
  const storage = memoryStorage();
  const ws = nutModel.emptyWorkspace();
  const item = nutModel.addItem(ws, { type: "idea", title: "فكرة الملاحظة" });
  assert.equal(item.notes, "");
  assert.equal(Array.isArray(item.citations), true);
  const md = "فقرة أولى **مهمة**\n\n- بند أول\n- بند ثانٍ\n\n1. واحد\n2. اثنان\n\n> اقتباس قصير";
  nutModel.setItemNotes(ws, item.id, md);
  assert.equal(item.notes, md, "notes keep whitespace and line breaks");
  const html = nutModel.renderMarkdown(md);
  assert.ok(html.includes("<p>فقرة أولى <strong>مهمة</strong></p>"), "paragraph + bold");
  assert.ok(html.includes("<ul><li>بند أول</li><li>بند ثانٍ</li></ul>"), "unordered list");
  assert.ok(html.includes("<ol><li>واحد</li><li>اثنان</li></ol>"), "ordered list");
  assert.ok(html.includes("<blockquote><p>اقتباس قصير</p></blockquote>"), "quote");
  const unsafe = nutModel.renderMarkdown("<script>alert(1)</script>");
  assert.ok(!unsafe.includes("<script"), "raw HTML is escaped");
  assert.ok(unsafe.includes("&lt;script&gt;"), "escaped tags stay visible as text");
  assert.equal(nutModel.wordCount("   "), 0);
  assert.equal(nutModel.wordCount("كلمة كلمتان\nثلاثة"), 3);
  nutModel.save(storage, ws);
  const loaded = nutModel.load(storage);
  assert.equal(loaded.items[0].notes, md, "notes survive save and reload");
  assert.throws(() => nutModel.setItemNotes(ws, "USR-999999", "x"), /item_not_found/);
  assert.equal(nutModel.wordCount(nutModel.emptyWorkspace().draft.text), 0);
});

test("nut workspace v2: upgrades v1 data safely without losing items, relations or project", () => {
  const storage = memoryStorage();
  const v1 = {
    version: 1,
    project: { name: "مشروع قديم", description: "وصف قديم" },
    items: [
      { id: "USR-000003", type: "concept", title: "مفهوم قديم", description: "وصف", conceptId: "SAL-CON-000735", position: { ra: 181.5, dec: 1.2 }, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-02T00:00:00.000Z" },
      { id: "USR-000004", type: "note", title: "ملاحظة قديمة", description: "", position: { ra: 176, dec: -2 }, createdAt: "2026-01-03T00:00:00.000Z", updatedAt: "2026-01-03T00:00:00.000Z" }
    ],
    relations: [
      { id: "UREL-000002", from: "USR-000003", to: "USR-000004", type: "related", status: "proposed", createdAt: "2026-01-04T00:00:00.000Z", updatedAt: "2026-01-04T00:00:00.000Z" }
    ]
  };
  storage.setItem("sal-not-workspace-v1", JSON.stringify(v1));
  const ws = nutModel.load(storage);
  assert.equal(ws.version, 2, "v1 is upgraded to v2 on load");
  assert.deepEqual(host(ws.project), { name: "مشروع قديم", description: "وصف قديم" });
  assert.deepEqual(host(ws.items.map((i) => i.id)), ["USR-000003", "USR-000004"], "item ids survive");
  assert.equal(ws.items[0].conceptId, "SAL-CON-000735");
  assert.deepEqual(host(ws.items[0].position), { ra: 181.5, dec: 1.2 });
  assert.equal(ws.items[0].notes, "", "v1 items gain an empty notes field");
  assert.deepEqual(host(ws.items[0].citations), []);
  assert.equal(ws.relations.length, 1, "relations survive");
  assert.equal(ws.relations[0].id, "UREL-000002");
  assert.equal(ws.relations[0].from, "USR-000003");
  assert.equal(ws.relations[0].to, "USR-000004");
  assert.equal(ws.relations[0].type, "related");
  assert.deepEqual(host(ws.draft), { name: "", text: "", citations: [] }, "v1 gains an empty draft");
  nutModel.setItemNotes(ws, "USR-000003", "ملاحظة جديدة");
  nutModel.setDraft(ws, { name: "مسودة v2", text: "نص المسودة" });
  nutModel.save(storage, ws);
  const stored = JSON.parse(storage.raw()["sal-not-workspace-v1"]);
  assert.equal(stored.version, 2);
  const again = nutModel.load(storage);
  assert.equal(again.version, 2);
  assert.equal(again.items[0].notes, "ملاحظة جديدة");
  assert.equal(again.draft.name, "مسودة v2");
  assert.equal(again.draft.text, "نص المسودة");
  assert.equal(again.relations.length, 1);
  const nextItem = nutModel.addItem(again, { type: "idea", title: "جديد بعد الترقية" });
  assert.equal(nextItem.id, "USR-000005", "ids continue after migrated items");
});

test("nut workspace v2: draft autosaves name/text and keeps citations on items and draft", () => {
  const storage = memoryStorage();
  const ws = nutModel.emptyWorkspace();
  const item = nutModel.addItem(ws, { type: "concept", title: "مصدر", conceptId: "SAL-CON-000735" });
  nutModel.setDraft(ws, { name: "مسودة البحث", text: "أول فكرة في المسودة" });
  assert.equal(ws.draft.name, "مسودة البحث");
  assert.equal(ws.draft.text, "أول فكرة في المسودة");
  assert.equal(nutModel.wordCount(ws.draft.text), 4);
  nutModel.setDraft(ws, { name: "اسم محدث" });
  assert.equal(ws.draft.text, "أول فكرة في المسودة", "changing the name keeps the draft text");
  const source = { sourceId: "SAL-SRC-000001", title: "ISO 5127", author: "ISO", year: "2017", publisher: "ISO", url: "/sources/SAL-SRC-000001", text: "ISO (2017). ISO 5127. ISO. https://example.org", lang: "ar" };
  const itemCite = nutModel.addItemCitation(ws, item.id, source);
  assert.equal(itemCite.id, "CIT-000001");
  assert.equal(item.citations.length, 1);
  assert.equal(item.citations[0].sourceId, "SAL-SRC-000001");
  const draftCite = nutModel.addDraftCitation(ws, { ...source, sourceId: "SAL-SRC-000002", title: "ODLIS" });
  assert.equal(draftCite.id, "CIT-000002");
  assert.equal(ws.draft.citations.length, 1);
  assert.equal(ws.draft.citations[0].title, "ODLIS");
  assert.throws(() => nutModel.addItemCitation(ws, item.id, { sourceId: "BAD", text: "x" }), /invalid_citation/);
  assert.throws(() => nutModel.addDraftCitation(ws, { sourceId: "SAL-SRC-000003", text: "" }), /invalid_citation/);
  nutModel.save(storage, ws);
  const loaded = nutModel.load(storage);
  assert.equal(loaded.draft.name, "اسم محدث");
  assert.equal(loaded.draft.text, "أول فكرة في المسودة");
  assert.equal(loaded.draft.citations.length, 1);
  assert.equal(loaded.draft.citations[0].id, "CIT-000002");
  assert.equal(loaded.items[0].citations.length, 1);
  assert.equal(loaded.items[0].citations[0].text, source.text);
  const nextCite = nutModel.addDraftCitation(loaded, { ...source, sourceId: "SAL-SRC-000003" });
  assert.equal(nextCite.id, "CIT-000003", "citation ids continue across the workspace");
});

test("nut workspace v2: APA citation for complete sources in ar/en/fr and warning for incomplete data", () => {
  const source = {
    public_id: "SAL-SRC-000001",
    title: "ISO 5127:2017 — Information and documentation — Foundation and vocabulary",
    author: "International Organization for Standardization",
    publisher: "ISO",
    year: 2017,
    source_type: "standard",
    identifier: null,
    url: "https://www.iso.org/standard/63543.html",
    page_url: "/sources/SAL-SRC-000001"
  };
  for (const lang of ["ar", "en", "fr"]) {
    const ours = nutModel.formatSourceCitation(source, lang);
    assert.equal(ours.ok, true, `${lang} complete source is citable`);
    assert.deepEqual(host(ours.missing), []);
    assert.equal(ours.lang, lang);
    assert.equal(
      ours.text,
      "International Organization for Standardization (2017). ISO 5127:2017 — Information and documentation — Foundation and vocabulary. ISO. /sources/SAL-SRC-000001",
      `${lang} APA shape`
    );
    const existing = buildResourceCitations({
      lang,
      kind: "classification",
      title: source.title,
      authors: [source.author],
      year: String(source.year),
      venue: source.publisher,
      doi: null,
      url: source.page_url
    }).styles.find((s) => s.id === "apa").text;
    assert.equal(ours.text, existing, `${lang} matches the project resource citation generator`);
  }
  const incomplete = nutModel.formatSourceCitation({ public_id: "SAL-SRC-000099", title: "مصدر بلا بيانات" }, "ar");
  assert.equal(incomplete.ok, false, "incomplete source is flagged");
  for (const field of ["author", "year", "venue", "link"]) {
    assert.ok(incomplete.missing.includes(field), `missing field reported: ${field}`);
  }
  assert.equal(
    incomplete.text,
    "[المؤلف غير متوفر] ([السنة غير متوفرة]). مصدر بلا بيانات. [الدورية أو الناشر غير متوفر]. [الرابط غير متوفر]",
    "incomplete APA uses honest placeholders and invents no data"
  );
  assert.ok(!incomplete.text.includes("2026"), "no fabricated year");
  const incompleteEn = nutModel.formatSourceCitation({ title: "Incomplete source" }, "en");
  assert.equal(incompleteEn.ok, false);
  assert.ok(incompleteEn.text.includes("[Author not available]"));
  assert.ok(incompleteEn.text.includes("[Year not available]"));
  const existingIncomplete = buildResourceCitations({
    lang: "en",
    kind: "classification",
    title: "Incomplete source",
    authors: [],
    year: null,
    venue: null,
    doi: null,
    url: null
  }).styles.find((s) => s.id === "apa").text;
  assert.equal(incompleteEn.text, existingIncomplete, "incomplete APA matches the project generator");
  const noTitle = nutModel.formatSourceCitation({ author: "A", publisher: "P", year: 2020, page_url: "/sources/SAL-SRC-000001" }, "en");
  assert.equal(noTitle.ok, false);
  assert.ok(noTitle.missing.includes("title"));
  assert.ok(noTitle.text.includes("[Title not available]"));
});

test("nut: published library sources API returns a citable source list", { skip }, async () => {
  const res = await fetch(`${baseUrl}/api/nut/sources`, { headers: { accept: "application/json" } });
  assert.equal(res.status, 200, "sources API status");
  const data = await res.json();
  assert.ok(Array.isArray(data.items), "items array");
  assert.equal(data.total, data.items.length, "total matches items length");
  for (const item of data.items) {
    assert.match(item.public_id, /^SAL-SRC-[0-9]{6}$/);
    assert.ok(typeof item.title === "string" && item.title.length > 0, "each source has a title");
    assert.equal(item.page_url, `/sources/${item.public_id}`);
  }
});
// ---- piece 1: constellations (groups), all-terms API, account link ----
test("nut workspace: user constellations (groups) validate, persist and cascade on delete", () => {
  const storage = memoryStorage();
  const ws = nutModel.emptyWorkspace();
  assert.deepEqual(host(ws.groups), []);
  const a = nutModel.addItem(ws, { type: "concept", title: "استرجاع المعلومات", conceptId: "SAL-CON-000735" });
  const b = nutModel.addItem(ws, { type: "idea", title: "فكرة" });
  const c = nutModel.addItem(ws, { type: "note", title: "ملاحظة" });
  const grp = nutModel.addGroup(ws, "نظرية الاسترجاع");
  assert.equal(grp.id, "UGRP-000001");
  assert.equal(grp.name, "نظرية الاسترجاع");
  assert.throws(() => nutModel.addGroup(ws, "نظرية الاسترجاع"), /duplicate_group/);
  assert.throws(() => nutModel.addGroup(ws, "   "), /group_name_required/);
  nutModel.addGroupItem(ws, grp.id, a.id);
  nutModel.addGroupItem(ws, grp.id, b.id);
  assert.deepEqual(host(grp.itemIds), [a.id, b.id]);
  assert.throws(() => nutModel.addGroupItem(ws, grp.id, a.id), /already_in_group/);
  assert.throws(() => nutModel.addGroupItem(ws, grp.id, "USR-999999"), /item_not_found/);
  assert.throws(() => nutModel.addGroupItem(ws, "UGRP-999999", a.id), /group_not_found/);
  const renamed = nutModel.renameGroup(ws, grp.id, "كوكبة الاسترجاع");
  assert.equal(renamed.name, "كوكبة الاسترجاع");
  assert.equal(nutModel.findGroup(ws, grp.id).name, "كوكبة الاسترجاع");
  nutModel.save(storage, ws);
  const loaded = nutModel.load(storage);
  assert.equal(loaded.groups.length, 1);
  assert.equal(loaded.groups[0].name, "كوكبة الاسترجاع");
  assert.deepEqual(host(loaded.groups[0].itemIds), [a.id, b.id]);
  assert.ok(loaded.updatedAt, "save touches updatedAt for account sync comparison");
  const removed = nutModel.deleteItem(loaded, a.id);
  assert.equal(removed.removedFromGroups, 1, "deleting an item removes it from its constellations");
  assert.deepEqual(host(loaded.groups[0].itemIds), [b.id]);
  assert.equal(nutModel.removeGroupItem(loaded, grp.id, c.id), false);
  assert.equal(nutModel.removeGroupItem(loaded, grp.id, b.id), true);
  assert.deepEqual(host(loaded.groups[0].itemIds), []);
  assert.equal(nutModel.deleteGroup(loaded, grp.id), true);
  assert.equal(loaded.groups.length, 0);
  const dirty = memoryStorage();
  dirty.setItem("sal-not-workspace-v1", JSON.stringify({
    version: 2, project: { name: "", description: "" },
    items: [{ id: "USR-000001", type: "idea", title: "عنصر" }],
    relations: [],
    groups: [
      { id: "UGRP-000002", name: "كوكبة", itemIds: ["USR-000001", "USR-999999", "USR-000001"] },
      { id: "UGRP-000002", name: "مكررة" },
      { id: "UGRP-000003", name: "   " }
    ]
  }));
  const clean = nutModel.load(dirty);
  assert.equal(clean.groups.length, 1, "invalid and duplicate groups are dropped on load");
  assert.equal(clean.groups[0].id, "UGRP-000002");
  assert.deepEqual(host(clean.groups[0].itemIds), ["USR-000001"], "missing or duplicate members are dropped");
});

test("nut: all published concepts are listed by the terms API in 3 languages", { skip }, async () => {
  const res = await fetch(`${baseUrl}/api/nut/terms`, { headers: { accept: "application/json" } });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(Array.isArray(data.items));
  assert.equal(data.total, data.items.length);
  assert.ok(data.items.length >= 1, "published concepts are listed");
  // Other test files run in parallel and may rebuild the snapshot between two
  // requests, so retry once when the two counts differ by a concurrent publish.
  let statsMatched = false;
  for (let attempt = 0; attempt < 15 && !statsMatched; attempt++) {
    const statsRes = await fetch(`${baseUrl}/api/stats`, { headers: { accept: "application/json" } });
    const stats = await statsRes.json();
    const again = await (await fetch(`${baseUrl}/api/nut/terms`, { headers: { accept: "application/json" } })).json();
    if (again.total === stats.concepts_published && again.total === again.items.length) statsMatched = true;
    if (!statsMatched) await new Promise((r) => setTimeout(r, 350));
  }
  assert.ok(statsMatched, "the terms list carries every published concept");
  const seen = new Set();
  for (const item of data.items) {
    assert.match(item.id, /^SAL-CON-[0-9]{6}$/, `concept id ${item.id}`);
    assert.ok(!seen.has(item.id), "no duplicate concept");
    seen.add(item.id);
    assert.ok(item.ar || item.en || item.fr, "each term has a label");
    for (const key of ["ar", "en", "fr"]) assert.equal(typeof item[key], "string");
  }
});

function cookieFrom(headers) {
  const raw = headers.getSetCookie?.()[0] ?? headers.get("set-cookie") ?? "";
  const match = /sal-session=([^;]+)/.exec(raw);
  return match ? `sal-session=${match[1]}` : null;
}
function csrfFrom(html) {
  const meta = /<meta name="sal-csrf" content="([^"]+)"/.exec(html);
  if (meta?.[1]) return meta[1];
  const input = /name="csrf_token" value="([^"]+)"/.exec(html);
  return input?.[1] ?? null;
}
async function apiCall(path, { method = "GET", body, cookie, auth, headers = {} } = {}) {
  const h = { accept: "application/json", ...headers };
  if (body !== undefined && !h["content-type"]) h["content-type"] = "application/json";
  if (cookie) h.cookie = cookie;
  if (auth) h.authorization = `Bearer ${auth}`;
  const res = await fetch(`${baseUrl}${path}`, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  return { status: res.status, data, headers: res.headers };
}
async function registerNutUser(suffix, verify) {
  const email = `nut-${suffix}@example.com`;
  const reg = await apiCall("/api/auth/register", { method: "POST", body: { email, display_name: `nut ${suffix}`, password: "nut-password-123" } });
  assert.equal(reg.status, 201, JSON.stringify(reg.data));
  const cookie = cookieFrom(reg.headers);
  assert.ok(cookie);
  const account = await fetchPage("/account", cookie);
  const csrf = csrfFrom(account.html);
  if (!verify) return { cookie, csrf, email };
  assert.ok(csrf);
  const sent = await apiCall("/api/account/verify-email/request", { method: "POST", cookie, headers: { "x-csrf-token": csrf }, body: {} });
  assert.equal(sent.status, 200, JSON.stringify(sent.data));
  const outbox = await apiCall(`/api/auth/dev-outbox?to=${encodeURIComponent(email)}`, { auth: process.env.OWNER_TOKEN ?? "local-test-token" });
  assert.equal(outbox.status, 200);
  let link = null;
  for (const item of [...(outbox.data.items ?? [])].reverse()) {
    const m = /https?:\/\/[^\s]+(\/verify-email\?token=[A-Za-z0-9_-]+)/.exec(`${item.text ?? ""}\n${item.html ?? ""}`);
    if (m) { link = m[1]; break; }
  }
  assert.ok(link, "verification email link");
  const confirmed = await fetchPage(link, cookie);
  assert.equal(confirmed.status, 200);
  assert.ok(confirmed.html.includes("تم تأكيد بريدك"));
  return { cookie, csrf, email };
}

test("nut account link: workspace API needs a signed-in verified user, enforces CSRF and saves", { skip }, async () => {
  const suffix = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
  const anonGet = await apiCall("/api/nut/workspace");
  assert.ok([401, 403].includes(anonGet.status), `guest GET rejected (${anonGet.status})`);
  const anonPut = await apiCall("/api/nut/workspace", { method: "PUT", body: { workspace: { items: [], relations: [] } } });
  assert.ok([401, 403].includes(anonPut.status), `guest PUT rejected (${anonPut.status})`);
  const unverified = await registerNutUser(`${suffix}-unv`, false);
  const unvGet = await apiCall("/api/nut/workspace", { cookie: unverified.cookie });
  assert.equal(unvGet.status, 403);
  assert.equal(unvGet.data.error.code, "email_not_verified");
  const unvPut = await apiCall("/api/nut/workspace", { method: "PUT", cookie: unverified.cookie, headers: { "x-csrf-token": unverified.csrf || "x" }, body: { workspace: { items: [], relations: [] } } });
  assert.ok([401, 403].includes(unvPut.status));

  const guestPage = await fetchPage("/nut?lang=ar");
  assert.match(guestPage.html, /data-nut-account="guest"/);
  const unvPage = await fetchPage("/nut?lang=ar", unverified.cookie);
  assert.match(unvPage.html, /data-nut-account="unverified"/);
  assert.equal(unvPage.headers.get("cache-control"), "private, no-store");

  const user = await registerNutUser(`${suffix}-ok`, true);
  const page = await fetchPage("/nut?lang=ar", user.cookie);
  assert.match(page.html, /data-nut-account="verified"/);
  assert.match(page.html, /id="nut-side"/, "terms side panel is rendered");
  assert.match(page.html, /id="nut-terms-btn"/, "terms toggle button is rendered");
  assert.match(page.html, /id="nut-find"/, "sky search input is rendered");

  const empty = await apiCall("/api/nut/workspace", { cookie: user.cookie });
  assert.equal(empty.status, 200);
  assert.equal(empty.data.workspace, null);
  assert.equal(empty.data.account.verified, true);

  const ws = nutModel.emptyWorkspace();
  nutModel.setProject(ws, `مساحة ${suffix}`, "وصف للاختبار");
  const item = nutModel.addItem(ws, { type: "concept", title: "الفهرسة", conceptId: "SAL-CON-900002" });
  nutModel.addGroup(ws, "كوكبة الاختبار");
  nutModel.save(memoryStorage(), ws);
  const badCsrf = await apiCall("/api/nut/workspace", {
    method: "PUT", cookie: user.cookie, headers: { "x-csrf-token": "wrong-token" }, body: { workspace: host(ws) },
  });
  assert.equal(badCsrf.status, 403);
  const invalid = await apiCall("/api/nut/workspace", {
    method: "PUT", cookie: user.cookie, headers: { "x-csrf-token": user.csrf }, body: { workspace: { items: "no" } },
  });
  assert.equal(invalid.status, 400);

  const saved = await apiCall("/api/nut/workspace", {
    method: "PUT", cookie: user.cookie, headers: { "x-csrf-token": user.csrf }, body: { workspace: host(ws) },
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  assert.equal(saved.data.ok, true);
  assert.equal(saved.data.items, 1);
  assert.ok(saved.data.updated_at);

  const read = await apiCall("/api/nut/workspace", { cookie: user.cookie });
  assert.equal(read.status, 200);
  assert.equal(read.data.workspace.project.name, `مساحة ${suffix}`);
  assert.equal(read.data.workspace.items[0].conceptId, "SAL-CON-900002");
  assert.equal(read.data.workspace.items[0].id, item.id);
  assert.equal(read.data.workspace.groups[0].name, "كوكبة الاختبار");
  assert.equal(read.headers.get("cache-control"), "no-store");
});
// ---- piece 2: structured research draft ----
test("nut draft: structured fields, sections, ideas and word count save and reload", () => {
  const storage = memoryStorage();
  const ws = nutModel.emptyWorkspace();
  assert.deepEqual(host(ws.research), { title: "", question: "", intro: "", sections: [], ideas: [], conclusion: "" });
  nutModel.setResearch(ws, { title: "الفهرسة والذكاء الاصطناعي", question: "كيف تتغير الفهرسة الوصفية؟", intro: "مقدمة أولى", conclusion: "خلاصة أولى" });
  assert.equal(ws.research.title, "الفهرسة والذكاء الاصطناعي");
  assert.equal(ws.research.question, "كيف تتغير الفهرسة الوصفية؟");
  const sec1 = nutModel.addResearchSection(ws, "الإطار النظري");
  const sec2 = nutModel.addResearchSection(ws, "المنهجية", "منهج وصفي");
  assert.equal(sec1.id, "SEC-000001");
  assert.equal(sec2.id, "SEC-000002");
  assert.equal(sec2.body, "منهج وصفي");
  assert.throws(() => nutModel.addResearchSection(ws, "   "), /section_heading_required/);
  nutModel.updateResearchSection(ws, sec1.id, { heading: "الإطار النظري والدراسات السابقة", body: "محتوى المحور" });
  assert.equal(sec1.heading, "الإطار النظري والدراسات السابقة");
  assert.equal(sec1.body, "محتوى المحور");
  assert.throws(() => nutModel.updateResearchSection(ws, sec1.id, { heading: "" }), /section_heading_required/);
  assert.throws(() => nutModel.updateResearchSection(ws, "SEC-999999", { body: "x" }), /section_not_found/);
  const idea = nutModel.addResearchIdea(ws, "فكرة أولى", { refKind: "concept", refId: "SAL-CON-000002" });
  assert.equal(idea.id, "IDEA-000001");
  assert.equal(idea.refKind, "concept");
  assert.throws(() => nutModel.addResearchIdea(ws, "  "), /idea_text_required/);
  const before = nutModel.draftWordCount(ws);
  assert.ok(before > 10, `word count covers all draft fields (${before})`);
  nutModel.save(storage, ws);
  const loaded = nutModel.load(storage);
  assert.equal(loaded.research.title, "الفهرسة والذكاء الاصطناعي");
  assert.equal(loaded.research.question, "كيف تتغير الفهرسة الوصفية؟");
  assert.equal(loaded.research.sections.length, 2);
  assert.equal(loaded.research.sections[0].heading, "الإطار النظري والدراسات السابقة");
  assert.equal(loaded.research.sections[0].body, "محتوى المحور");
  assert.equal(loaded.research.ideas.length, 1);
  assert.equal(loaded.research.ideas[0].text, "فكرة أولى");
  assert.equal(loaded.research.ideas[0].refId, "SAL-CON-000002");
  assert.equal(nutModel.draftWordCount(loaded), before, "word count survives save and reload");
  assert.equal(nutModel.deleteResearchSection(loaded, sec2.id), true);
  assert.equal(loaded.research.sections.length, 1);
  assert.equal(nutModel.deleteResearchIdea(loaded, idea.id), true);
  assert.equal(loaded.research.ideas.length, 0);
  assert.equal(nutModel.deleteResearchIdea(loaded, idea.id), false);
  // Corrupt/extended research data is normalised safely on load.
  const dirty = memoryStorage();
  dirty.setItem("sal-not-workspace-v1", JSON.stringify({
    version: 2, project: { name: "", description: "" }, items: [], relations: [],
    research: {
      title: 5, question: "سؤال", intro: "مقدمة", conclusion: "",
      sections: [{ id: "SEC-000002", heading: "أول" }, { id: "SEC-000002", heading: "مكرر" }, { heading: "  " }, "bad"],
      ideas: [{ text: "فكرة", refKind: "other", refId: "x" }, { text: " " }, { id: "IDEA-000005", text: "ثانية", refKind: "item", refId: "USR-000001" }]
    }
  }));
  const clean = nutModel.load(dirty);
  assert.equal(clean.research.title, "", "non-string title becomes empty");
  assert.equal(clean.research.sections.length, 2, "blank and non-object sections are dropped");
  assert.notEqual(clean.research.sections[0].id, clean.research.sections[1].id, "duplicate section ids are reissued");
  assert.equal(clean.research.ideas.length, 2);
  assert.equal(clean.research.ideas[0].refKind, "", "unknown ref kind is dropped");
  assert.equal(clean.research.ideas[1].id, "IDEA-000005");
});

test("nut draft: dragging items, stars and sources goes to the right place (APA, no invented data)", () => {
  const ws = nutModel.emptyWorkspace();
  const concept = nutModel.addItem(ws, { type: "concept", title: "الفهرسة", description: "وصف قصير", conceptId: "SAL-CON-000002" });
  const question = nutModel.addItem(ws, { type: "question", title: "ما أثر الذكاء الاصطناعي على الفهرسة؟" });
  const note = nutModel.addItem(ws, { type: "note", title: "ملاحظة" });
  nutModel.setItemNotes(ws, note.id, "نص الملاحظة الطويل");
  const sourceItem = nutModel.addItem(ws, { type: "source", title: "ISO 5127" });
  nutModel.addItemCitation(ws, sourceItem.id, {
    sourceId: "SAL-SRC-000001", title: "ISO 5127", author: "ISO", year: "2017", publisher: "ISO",
    url: "/sources/SAL-SRC-000001", text: "ISO (2017). ISO 5127. ISO. /sources/SAL-SRC-000001", lang: "ar"
  });
  assert.equal(nutModel.draftTargetForType("question"), "question");
  assert.equal(nutModel.draftTargetForType("source"), "sources");
  assert.equal(nutModel.draftTargetForType("note"), "intro");
  assert.equal(nutModel.draftTargetForType("concept"), "ideas");
  assert.equal(nutModel.draftTargetForType("idea"), "ideas");
  // concept star -> ideas with its real SAL code
  const r1 = nutModel.addItemToDraft(ws, concept, "auto");
  assert.equal(r1.target, "ideas");
  assert.ok(ws.research.ideas[0].text.includes("الفهرسة") && ws.research.ideas[0].text.includes("(SAL-CON-000002)"));
  assert.equal(ws.research.ideas[0].refKind, "concept");
  assert.equal(ws.research.ideas[0].refId, "SAL-CON-000002");
  // a question item goes to the research question
  const r2 = nutModel.addItemToDraft(ws, question, "auto");
  assert.equal(r2.target, "question");
  assert.ok(ws.research.question.includes("ما أثر الذكاء الاصطناعي على الفهرسة؟"));
  // a note goes to the introduction with its full notes text
  const r3 = nutModel.addItemToDraft(ws, note, "auto");
  assert.equal(r3.target, "intro");
  assert.ok(ws.research.intro.includes("نص الملاحظة الطويل"));
  // a source item adds its citation to draft sources
  const r4 = nutModel.addItemToDraft(ws, sourceItem, "auto");
  assert.equal(r4.target, "sources");
  assert.equal(ws.draft.citations.length, 1);
  assert.equal(ws.draft.citations[0].sourceId, "SAL-SRC-000001");
  // dropping onto a specific section appends a line to that section
  const sec = nutModel.addResearchSection(ws, "المحور الأول");
  const r5 = nutModel.addItemToDraft(ws, concept, "section:" + sec.id);
  assert.equal(r5.target, "section:" + sec.id);
  assert.ok(sec.body.includes("• الفهرسة (SAL-CON-000002)"));
  assert.equal(ws.research.ideas.length, 1, "section drop does not add a duplicate idea");
  // dragging a published concept from the glossary/sky into the ideas
  const r6 = nutModel.addConceptToDraft(ws, "sal-con-000002", "استرجاع المعلومات", "auto");
  assert.equal(r6.target, "ideas");
  assert.equal(ws.research.ideas.length, 2);
  assert.ok(ws.research.ideas[1].text.includes("SAL-CON-000002"));
  assert.equal(ws.research.ideas[1].refKind, "concept");
  assert.throws(() => nutModel.addConceptToDraft(ws, "BAD", "x", "auto"), /invalid_concept/);
  // a source from the library gets an APA citation; missing data stays bracketed
  const complete = { public_id: "SAL-SRC-000002", title: "ODLIS", author: "Joan Reitz", year: 2020, publisher: "ABC-CLIO", page_url: "/sources/SAL-SRC-000002" };
  const s1 = nutModel.addSourceToDraft(ws, complete, "en", "sources");
  assert.equal(s1.target, "sources");
  assert.equal(s1.formatted.ok, true);
  assert.equal(s1.citation.text, "Joan Reitz (2020). ODLIS. ABC-CLIO. /sources/SAL-SRC-000002");
  assert.equal(ws.draft.citations.length, 2);
  const s1b = nutModel.addSourceToDraft(ws, complete, "en", "auto");
  assert.equal(s1b.duplicate, true, "the same source is not added twice");
  assert.equal(ws.draft.citations.length, 2);
  const incomplete = { public_id: "SAL-SRC-000003", title: "مصدر بلا بيانات" };
  const s2 = nutModel.addSourceToDraft(ws, incomplete, "ar", "auto");
  assert.equal(s2.formatted.ok, false);
  assert.ok(s2.formatted.missing.includes("author"));
  assert.ok(s2.formatted.missing.includes("year"));
  assert.ok(s2.citation.text.includes("[المؤلف غير متوفر]"), "missing author is a clear placeholder");
  assert.ok(s2.citation.text.includes("[السنة غير متوفرة]"), "missing year is a clear placeholder");
  assert.ok(!s2.citation.text.includes("2026"), "no year is invented");
  assert.equal(ws.draft.citations.length, 3);
  assert.equal(nutModel.removeDraftCitation(ws, s2.citation.id), true);
  assert.equal(ws.draft.citations.length, 2);
  assert.throws(() => nutModel.addSourceToDraft(ws, { public_id: "BAD", title: "x" }, "ar", "auto"), /invalid_citation/);
  // Word count covers sections, ideas, question, intro, conclusion.
  const wc1 = nutModel.draftWordCount(ws);
  nutModel.setResearch(ws, { conclusion: "خلاصة جديدة" });
  const wc2 = nutModel.draftWordCount(ws);
  assert.equal(wc2, wc1 + 2);
});

test("nut draft: UI copy never calls the draft approved or verified and Hypatia never writes for the user", () => {
  const js = readFileSync(path.join(webDir, "nut.js"), "utf8");
  assert.match(js, /ليست محتوى معتمدًا ولا موثقًا من SAL Gate/, "draft disclaimer says it is not approved or verified");
  assert.match(js, /ولا تكتب هيباتيا فقرات باسمك/, "draft disclaimer says Hypatia does not write paragraphs in the user name");
  assert.match(js, /nut-draft-note/, "draft note is rendered");
  assert.match(js, /data-draft-drop="question"/, "question is a drop zone");
  assert.match(js, /data-draft-drop="sources"/, "sources is a drop zone");
  assert.match(js, /data-form="section-add"/, "sections can be added");
  assert.match(js, /id="nut-research-question"/, "research question field");
  assert.match(js, /id="nut-research-intro"/, "introduction field");
  assert.match(js, /id="nut-research-conclusion"/, "conclusion field");
  assert.match(js, /data-ws-act="concept-to-draft"/, "a sky star can be added to the draft");
  assert.match(js, /data-drag-item-id=/, "workspace items are draggable to the draft");
  assert.match(js, /nut-source-row/, "library sources are draggable to the draft");
});
// ---- piece 3: Hypatia in research mode (suggestions only, quota, fallback) ----
async function nutTermsMap() {
  // Other test files publish concepts and rebuild the shared snapshot while
  // this file runs, so bypass the list cache and read the current snapshot.
  const res = await apiCall(`/api/nut/terms?fresh=${Date.now()}-${Math.random().toString(36).slice(2)}`);
  assert.equal(res.status, 200);
  const map = new Map();
  for (const t of res.data.items) map.set(t.id, t);
  return map;
}

function hypatiaBody(action, ws, lang = "ar") {
  return { action, lang, workspace: ws };
}

function baseNutWorkspace(title, extra = {}) {
  return {
    title,
    question: extra.question ?? "كيف تتغير الفهرسة الوصفية مع الذكاء الاصطناعي؟",
    intro: extra.intro ?? "مقدمة أولية.",
    conclusion: "",
    sections: [],
    ideas: [],
    items: extra.items ?? [
      { id: "USR-000001", type: "note", title: "ملاحظة عن الفهرسة الوصفية", notes: "البيانات الوصفية والمكتبات الجامعية" },
      { id: "USR-000002", type: "question", title: "ما أثر الذكاء الاصطناعي على جودة الفهرسة؟" }
    ],
    relations: extra.relations ?? []
  };
}

test("nut hypatia: suggestions are validated, real concepts only, cached, and never auto-applied", async () => {
  let terms = await nutTermsMap();
  assert.ok(terms.size >= 1, "published concepts exist");
  const ws = baseNutWorkspace("الفهرسة الوصفية والذكاء الاصطناعي");
  const r1 = await apiCall("/api/nut/hypatia", { method: "POST", body: hypatiaBody("suggest", ws) });
  assert.equal(r1.status, 200, JSON.stringify(r1.data));
  assert.equal(r1.data.ok, true);
  assert.equal(r1.data.action, "suggest");
  assert.equal(r1.data.source, "ai");
  assert.equal(r1.data.quota.limit, 10);
  assert.equal(r1.data.quota.used, 1);
  assert.equal(r1.data.quota.remaining, 9);
  assert.equal(r1.data.quota.global_limit, 60);
  assert.match(r1.data.notice, /اقتراحات من هيباتيا/, "clear suggestion-only notice in Arabic");
  assert.match(r1.data.notice, /لا تكتب فقرات باسمك/, "says Hypatia never writes paragraphs for the user");
  const kinds = new Set(r1.data.suggestions.map((s) => s.kind));
  for (const k of ["question", "idea", "star", "relation"]) assert.ok(kinds.has(k), `suggestion kind ${k} is present`);
  terms = new Map([...terms, ...(await nutTermsMap())]);
  for (const s of r1.data.suggestions) {
    assert.match(s.id, /^sug-[0-9]+$/);
    if (s.kind === "star") {
      assert.ok(terms.has(s.conceptId), `star ${s.conceptId} is a real published concept`);
      assert.ok(s.label && s.label.length > 0);
    }
    if (s.kind === "relation") {
      assert.ok(["USR-000001", "USR-000002"].includes(s.from));
      assert.ok(["USR-000001", "USR-000002"].includes(s.to));
      assert.notEqual(s.from, s.to);
      assert.ok(["related", "broader", "narrower", "part-of", "supports", "conflicts"].includes(s.relationType));
    }
    if (s.kind === "question" || s.kind === "idea") assert.ok(s.text && s.text.length > 5);
  }
  // Same workspace summary again -> cache, no extra quota.
  const r2 = await apiCall("/api/nut/hypatia", { method: "POST", body: hypatiaBody("suggest", ws) });
  assert.equal(r2.status, 200);
  assert.equal(r2.data.source, "cache");
  assert.equal(r2.data.quota.used, 1, "cache hit does not spend quota");
  assert.deepEqual(r2.data.suggestions.map((s) => s.id), r1.data.suggestions.map((s) => s.id));
  // Invalid ids in the request are dropped before reaching suggestions.
  const dirty = baseNutWorkspace("مسودة ثانية للاختبار", {
    items: [
      { id: "USR-000001", type: "note", title: "ملاحظة صحيحة" },
      { id: "BAD", type: "note", title: "عنصر غير صالح" }
    ],
    relations: [{ from: "USR-000001", to: "BAD", type: "related" }, { from: "USR-000001", to: "USR-000009", type: "related" }]
  });
  const r3 = await apiCall("/api/nut/hypatia", { method: "POST", body: hypatiaBody("suggest", dirty) });
  assert.equal(r3.status, 200);
  terms = new Map([...terms, ...(await nutTermsMap())]);
  for (const s of r3.data.suggestions) {
    if (s.kind === "relation") assert.ok(s.to !== "BAD" && s.to !== "USR-000009", "invalid relation targets are dropped");
    if (s.kind === "star") assert.ok(terms.has(s.conceptId));
  }
  // English and French notices.
  for (const lang of ["en", "fr"]) {
    const rl = await apiCall("/api/nut/hypatia", { method: "POST", body: hypatiaBody("suggest", baseNutWorkspace(`Lang test ${lang}`), lang) });
    assert.equal(rl.status, 200);
    assert.ok(rl.data.suggestions.length > 0);
    assert.match(rl.data.notice, lang === "en" ? /Suggestions from Hypatia/ : /Suggestions d’Hypatie/);
  }
});

test("nut hypatia: starter outline uses only real stars and needs at least one star", async () => {
  const terms = await nutTermsMap();
  const firstId = [...terms.keys()][0];
  const ws = baseNutWorkspace("هيكل مبدئي", {
    items: [
      { id: "USR-000001", type: "concept", title: "الفهرسة الوصفية", conceptId: firstId },
      { id: "USR-000002", type: "note", title: "ملاحظة عن البيانات الوصفية" }
    ]
  });
  const none = await apiCall("/api/nut/hypatia", { method: "POST", body: hypatiaBody("outline", baseNutWorkspace("بلا نجوم", { items: [] })) });
  assert.equal(none.status, 400);
  assert.equal(none.data.error.code, "no_items");
  const r = await apiCall("/api/nut/hypatia", { method: "POST", body: hypatiaBody("outline", ws) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.action, "outline");
  assert.equal(r.data.source, "ai");
  const freshTerms = new Map([...terms, ...(await nutTermsMap())]);
  const sections = r.data.suggestions;
  assert.ok(sections.length >= 1);
  const realTitles = new Set(["الفهرسة الوصفية", "ملاحظة عن البيانات الوصفية"]);
  for (const t of freshTerms.values()) for (const k of ["ar", "en", "fr"]) if (t[k]) realTitles.add(t[k]);
  for (const s of sections) {
    assert.equal(s.kind, "section");
    assert.ok(s.heading && s.heading.length > 0);
    assert.ok(Array.isArray(s.itemIds) && Array.isArray(s.conceptIds));
    for (const id of s.itemIds) assert.ok(["USR-000001", "USR-000002"].includes(id), "item ids are real workspace items");
    for (const id of s.conceptIds) assert.ok(freshTerms.has(id), "concept ids are real published concepts");
    assert.ok((s.itemIds.length + s.conceptIds.length) >= 1, "every section references at least one real star");
    for (const line of String(s.body || "").split("\n").filter(Boolean)) {
      assert.ok(line.startsWith("• "), "outline body is a bullet list built by the server");
      const clean = line.slice(2).replace(/ \(SAL-CON-[0-9]{6}\)$/, "");
      assert.ok(realTitles.has(clean), `outline line "${clean}" is a real star title`);
    }
  }
});

test("nut hypatia: AI failure falls back to real local suggestions and quota exhaustion is reported", async () => {
  let terms = await nutTermsMap();
  // [[ai-fail]] makes the local fake model throw, like an exhausted provider.
  const failWs = baseNutWorkspace("[[ai-fail]] اختبار الفشل");
  const rf = await apiCall("/api/nut/hypatia", { method: "POST", body: hypatiaBody("suggest", failWs) });
  assert.equal(rf.status, 200, JSON.stringify(rf.data));
  assert.equal(rf.data.source, "fallback");
  assert.equal(rf.data.quota_exhausted, false);
  terms = new Map([...terms, ...(await nutTermsMap())]);
  const fk = new Set(rf.data.suggestions.map((s) => s.kind));
  assert.ok(fk.has("question") && fk.has("idea") && fk.has("relation"));
  for (const s of rf.data.suggestions) {
    if (s.kind === "star") assert.ok(terms.has(s.conceptId), "fallback stars are real concepts");
    if (s.kind === "relation") assert.ok(["USR-000001", "USR-000002"].includes(s.from) && ["USR-000001", "USR-000002"].includes(s.to));
  }
  // Drain the rest of the per-client daily quota (10 calls/day) with unique inputs.
  let last = rf.data.quota;
  let guard = 0;
  while (last.used < last.limit && guard < 15) {
    guard += 1;
    const call = await apiCall("/api/nut/hypatia", { method: "POST", body: hypatiaBody("suggest", baseNutWorkspace(`استنزاف الحصة ${guard} ${Date.now()}`)) });
    assert.equal(call.status, 200);
    last = call.data.quota;
  }
  assert.equal(last.used, 10);
  const over = await apiCall("/api/nut/hypatia", { method: "POST", body: hypatiaBody("suggest", baseNutWorkspace(`بعد الحصة ${Date.now()}`)) });
  assert.equal(over.status, 200);
  assert.equal(over.data.source, "fallback");
  assert.equal(over.data.quota_exhausted, true);
  assert.equal(over.data.quota.remaining, 0);
  assert.equal(over.data.quota.used, 10, "no extra model call after the daily limit");
  assert.ok(over.data.suggestions.length > 0, "fallback keeps working after the quota ends");
  // A signed-in user gets a separate per-account quota bucket.
  const user = await registerNutUser("ai-quota", false);
  const mine = await apiCall("/api/nut/hypatia", { method: "POST", body: hypatiaBody("suggest", baseNutWorkspace("مسودة حساب مسجل")), cookie: user.cookie });
  assert.equal(mine.status, 200);
  assert.equal(mine.data.quota.used, 1, "signed-in users have their own quota");
});

test("nut hypatia: API validation and UI wiring", async () => {
  const ws = baseNutWorkspace("تحقق");
  const getRes = await apiCall("/api/nut/hypatia");
  assert.equal(getRes.status, 405);
  const badAction = await apiCall("/api/nut/hypatia", { method: "POST", body: { action: "write", workspace: ws } });
  assert.equal(badAction.status, 400);
  assert.equal(badAction.data.error.code, "invalid_action");
  const badWs = await apiCall("/api/nut/hypatia", { method: "POST", body: { action: "suggest", workspace: { items: "nope" } } });
  assert.equal(badWs.status, 400);
  assert.equal(badWs.data.error.code, "invalid_workspace");
  const badJson = await fetch(`${baseUrl}/api/nut/hypatia`, { method: "POST", headers: { "content-type": "application/json" }, body: "{oops" });
  assert.equal(badJson.status, 400);
  const huge = await fetch(`${baseUrl}/api/nut/hypatia`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "suggest", workspace: ws, pad: "x".repeat(20 * 1024) })
  });
  assert.equal(huge.status, 413);
  const js = readFileSync(path.join(webDir, "nut.js"), "utf8");
  assert.match(js, /\/api\/nut\/hypatia/, "UI calls the Hypatia research endpoint");
  assert.match(js, /data-ws-act="ai-suggest"/, "suggestion button");
  assert.match(js, /data-ws-act="ai-outline"/, "outline button");
  assert.match(js, /data-ws-act="ai-accept"/, "accept button");
  assert.match(js, /data-ws-act="ai-reject"/, "reject button");
  assert.match(js, /هيباتيا بوضع البحث/, "research mode label");
  assert.match(js, /اقتراحات فقط/, "copy says suggestions only");
  assert.match(js, /لا تكتب فقرات باسمك/, "copy says Hypatia does not write for the user");
  assert.match(js, /حصة هيباتيا المجانية/, "free quota is shown");
  assert.match(js, /quota_exhausted/, "quota exhaustion is handled");
  assert.match(js, /nut-ai-section/, "suggestions panel markup");
});
// ---- piece 4: export/import, question builder, literature matrix, mind map ----
test("nut export/import: JSON restores sky, draft and tools exactly from only workspace data", () => {
  const ws = nutModel.emptyWorkspace();
  nutModel.setProject(ws, "مشروع التصدير", "وصف");
  const a = nutModel.addItem(ws, { type: "concept", title: "الفهرسة الوصفية", description: "وصف قصير", conceptId: "SAL-CON-000002", position: { ra: 181.5, dec: 1.2 } });
  const b = nutModel.addItem(ws, { type: "note", title: "ملاحظة" });
  nutModel.setItemNotes(ws, b.id, "نص الملاحظة");
  nutModel.addRelation(ws, { from: a.id, to: b.id, type: "supports", status: "documented" });
  const grp = nutModel.addGroup(ws, "كوكبة التصدير");
  nutModel.addGroupItem(ws, grp.id, a.id);
  nutModel.setResearch(ws, { title: "بحث", question: "ما السؤال؟", intro: "مقدمة", conclusion: "خلاصة" });
  nutModel.addResearchSection(ws, "المحور الأول", "• نقطة أولى");
  nutModel.addResearchIdea(ws, "فكرة أولى", { refKind: "concept", refId: "SAL-CON-000002" });
  nutModel.addDraftCitation(ws, { sourceId: "SAL-SRC-000001", title: "ISO 5127", author: "ISO", year: "2017", publisher: "ISO", url: "/sources/SAL-SRC-000001", text: "ISO (2017). ISO 5127. ISO. /sources/SAL-SRC-000001", lang: "ar" });
  nutModel.addMatrixRow(ws, { source: "ISO 5127", topic: "التعريفات", method: "تحليل", findings: "نتائج", gap: "فجوة", note: "ملاحظة" });
  const exported = nutModel.exportJson(ws);
  const parsed = JSON.parse(exported);
  assert.equal(parsed.format, "sal-not-workspace");
  assert.equal(parsed.version, 2);
  assert.ok(parsed.exportedAt);
  assert.deepEqual(Object.keys(parsed.workspace).sort(), ["draft", "groups", "items", "matrix", "project", "relations", "research", "updatedAt", "version"], "only workspace fields are exported");
  const imported = nutModel.importJson(exported);
  assert.deepEqual(host(imported), host(nutModel.normalize(ws)), "export then import returns the exact same sky and draft");
  assert.equal(imported.items[0].position.ra, 181.5);
  assert.equal(imported.items[0].conceptId, "SAL-CON-000002");
  assert.equal(imported.items[1].notes, "نص الملاحظة");
  assert.equal(imported.relations[0].type, "supports");
  assert.equal(imported.groups[0].itemIds[0], a.id);
  assert.equal(imported.research.question, "ما السؤال؟");
  assert.equal(imported.research.sections[0].heading, "المحور الأول");
  assert.equal(imported.draft.citations[0].sourceId, "SAL-SRC-000001");
  assert.equal(imported.matrix[0].source, "ISO 5127");
  // Raw workspace JSON (the old localStorage shape) is also accepted.
  const rawImported = nutModel.importJson(JSON.stringify(host(ws)));
  assert.equal(rawImported.items.length, 2);
  assert.throws(() => nutModel.importJson("{not json"), /invalid_import/);
  assert.throws(() => nutModel.importJson("[]"), /invalid_import/);
  assert.throws(() => nutModel.importJson(JSON.stringify({ format: "other", workspace: host(ws) })), /invalid_import/);
  assert.throws(() => nutModel.importJson(JSON.stringify({ version: 2, items: "no", relations: [] })), /invalid_import/);
});

test("nut export markdown: draft fields, bulleted sections, ideas, APA placeholders, matrix and mind map", () => {
  const ws = nutModel.emptyWorkspace();
  nutModel.setProject(ws, "مشروع الملخص");
  const a = nutModel.addItem(ws, { type: "concept", title: "الفهرسة", conceptId: "SAL-CON-000002" });
  const b = nutModel.addItem(ws, { type: "idea", title: "فكرة السماء" });
  nutModel.addRelation(ws, { from: a.id, to: b.id, type: "related", status: "proposed" });
  const grp = nutModel.addGroup(ws, "كوكبة الملخص");
  nutModel.addGroupItem(ws, grp.id, a.id);
  nutModel.setResearch(ws, { title: "بحث الفهرسة", question: "كيف تتغير الفهرسة؟", intro: "مقدمة البحث", conclusion: "خلاصة البحث" });
  nutModel.addResearchSection(ws, "الإطار النظري", "نقطة أولى\n• نقطة ثانية");
  nutModel.addResearchIdea(ws, "فكرة أولى");
  nutModel.addDraftCitation(ws, { sourceId: "SAL-SRC-000009", title: "مصدر بلا بيانات", text: "x", lang: "ar" });
  nutModel.addMatrixRow(ws, { source: "ISO 5127", topic: "التعريفات", method: "تحليل", findings: "نتيجة | ثانية", gap: "فجوة", note: "" });
  const md = nutModel.exportMarkdown(ws, "ar");
  assert.match(md, /^# بحث الفهرسة/);
  assert.match(md, /## السؤال البحثي[\s\S]*كيف تتغير الفهرسة؟/);
  assert.match(md, /## المقدمة[\s\S]*مقدمة البحث/);
  assert.match(md, /### الإطار النظري\n\n- نقطة أولى\n- نقطة ثانية/);
  assert.match(md, /## الأفكار\n\n- فكرة أولى/);
  assert.match(md, /## الخلاصة[\s\S]*خلاصة البحث/);
  assert.match(md, /## المصادر \(APA\)[\s\S]*- .*\[المؤلف غير متوفر\].*\[السنة غير متوفرة\]/, "missing author/year stay honest placeholders");
  assert.ok(!md.includes("2026"), "no year is invented");
  assert.match(md, /## مصفوفة الأدبيات[\s\S]*\| ISO 5127 \| التعريفات \| تحليل \| نتيجة \\| ثانية \| فجوة \| — \|/);
  assert.match(md, /## الخريطة الذهنية[\s\S]*كوكبة «كوكبة الملخص»: الفهرسة/);
  assert.match(md, /الفهرسة ← مرتبط بـ → فكرة السماء/);
  const en = nutModel.exportMarkdown(ws, "en");
  assert.match(en, /## Research question/);
  assert.match(en, /## Literature matrix/);
  assert.match(en, /\[Author not available\]/);
  const fr = nutModel.exportMarkdown(ws, "fr");
  assert.match(fr, /## Question de recherche/);
  assert.match(fr, /\[Auteur non disponible\]/);
});

test("nut export png fallback: produces a real PNG from sky data without canvas", () => {
  const ws = nutModel.emptyWorkspace();
  const a = nutModel.addItem(ws, { type: "concept", title: "أ", conceptId: "SAL-CON-000002" });
  const b = nutModel.addItem(ws, { type: "idea", title: "ب" });
  nutModel.addRelation(ws, { from: a.id, to: b.id, type: "related", status: "proposed" });
  const bytes = nutModel.skyPngFallback(ws, 64, 32);
  assert.ok(ArrayBuffer.isView(bytes) && bytes.length > 8, "PNG bytes");
  assert.deepEqual([...bytes.slice(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], "PNG signature");
  assert.equal(bytes[12], 73); assert.equal(bytes[13], 72); assert.equal(bytes[14], 68); assert.equal(bytes[15], 82);
  assert.equal((bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19], 64);
  assert.equal((bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23], 32);
  assert.equal(bytes[24], 8, "bit depth");
  assert.equal(bytes[25], 2, "RGB colour type");
  assert.equal(String.fromCharCode(bytes[bytes.length - 8], bytes[bytes.length - 7], bytes[bytes.length - 6], bytes[bytes.length - 5]), "IEND");
  assert.ok(bytes.length > 1000, "carries pixel data");
});

test("nut thinking tools: question builder in ar/en/fr, matrix rows and mind map", () => {
  const qa = nutModel.buildResearchQuestion({ topic: "الفهرسة الوصفية", place: "المكتبات الجامعية", angle: "الذكاء الاصطناعي", time: "العقد الأخير" }, "ar");
  assert.equal(qa, "كيف يؤثر الذكاء الاصطناعي في الفهرسة الوصفية في المكتبات الجامعية خلال العقد الأخير؟");
  assert.equal(nutModel.buildResearchQuestion({ topic: "الفهرسة الوصفية" }, "ar"), "ما أبرز الأسئلة التي يطرحها الفهرسة الوصفية؟");
  assert.equal(nutModel.buildResearchQuestion({ topic: "Cataloguing", place: "Libraries", angle: "AI", time: "2020-2025" }, "en"), "How does AI affect Cataloguing in Libraries during 2020-2025?");
  assert.match(nutModel.buildResearchQuestion({ topic: "Catalogage" }, "fr"), /^Quelles sont les principales questions que pose Catalogage/);
  assert.throws(() => nutModel.buildResearchQuestion({ topic: "  " }, "ar"), /topic_required/);
  assert.throws(() => nutModel.buildResearchQuestion(null, "en"), /topic_required/);

  const storage = memoryStorage();
  const ws = nutModel.emptyWorkspace();
  assert.deepEqual(host(ws.matrix), []);
  assert.throws(() => nutModel.addMatrixRow(ws, { source: "  " }), /matrix_row_empty/);
  const row = nutModel.addMatrixRow(ws, { source: "ISO 5127", topic: "التعريفات", method: "تحليل" });
  assert.equal(row.id, "MAT-000001");
  assert.equal(row.findings, "");
  nutModel.updateMatrixRow(ws, row.id, { findings: "نتائج", gap: "فجوة" });
  assert.equal(row.findings, "نتائج");
  assert.throws(() => nutModel.updateMatrixRow(ws, "MAT-999999", { note: "x" }), /matrix_row_not_found/);
  const fromSrc = nutModel.addMatrixRowFromSource(ws, { public_id: "SAL-SRC-000002", title: "ODLIS", author: "Joan Reitz", year: 2020 });
  assert.equal(fromSrc.id, "MAT-000002");
  assert.equal(fromSrc.source, "ODLIS — Joan Reitz (2020)");
  const bare = nutModel.addMatrixRowFromSource(ws, { public_id: "SAL-SRC-000003", title: "بلا مؤلف" });
  assert.equal(bare.source, "بلا مؤلف", "missing author/year are not invented");
  nutModel.save(storage, ws);
  const loaded = nutModel.load(storage);
  assert.equal(loaded.matrix.length, 3);
  assert.equal(loaded.matrix[0].findings, "نتائج");
  assert.equal(nutModel.deleteMatrixRow(loaded, row.id), true);
  assert.equal(nutModel.deleteMatrixRow(loaded, row.id), false);
  assert.equal(loaded.matrix.length, 2);

  const map = nutModel.mindMap(ws);
  assert.equal(map.groups.length, 0);
  assert.equal(map.ungrouped.length, 0);
  const g = nutModel.addGroup(ws, "كوكبة الخريطة");
  const a = nutModel.addItem(ws, { type: "concept", title: "نجم <خطر>", conceptId: "SAL-CON-000002" });
  const b = nutModel.addItem(ws, { type: "note", title: "ملاحظة حرة" });
  nutModel.addGroupItem(ws, g.id, a.id);
  nutModel.addRelation(ws, { from: a.id, to: b.id, type: "supports", status: "documented" });
  const map2 = nutModel.mindMap(ws);
  assert.equal(map2.groups[0].name, "كوكبة الخريطة");
  assert.deepEqual(host(map2.groups[0].items.map((i) => i.title)), ["نجم <خطر>"]);
  assert.deepEqual(host(map2.ungrouped.map((i) => i.title)), ["ملاحظة حرة"]);
  assert.equal(map2.relations[0].type, "supports");
  const summary = nutModel.mindMapSummary(ws, "ar");
  assert.match(summary, /كوكبة «كوكبة الخريطة»: نجم <خطر>/);
  assert.match(summary, /بدون كوكبة: ملاحظة حرة/);
  assert.match(summary, /نجم <خطر> ← يدعم → ملاحظة حرة/);
  const svg = nutModel.mindMapSvg(ws, "ar");
  assert.match(svg, /^<svg /);
  assert.match(svg, /كوكبة الخريطة/);
  assert.match(svg, /نجم &lt;خطر&gt;/, "titles are XML-escaped");
  assert.ok(!svg.includes("<خطر>"), "raw markup is never injected");
  assert.match(svg, /data-rel-id=/);
  assert.match(nutModel.mindMapSvg(ws, "en"), /Ungrouped/);
});

test("nut piece 4 UI wiring: export, import, question builder, matrix and mind map", () => {
  const js = readFileSync(path.join(webDir, "nut.js"), "utf8");
  const css = readFileSync(path.join(webDir, "nut.css"), "utf8");
  for (const act of ["export-json", "export-md", "export-png", "question-build", "question-apply", "show-mindmap", "matrix-delete"]) {
    assert.match(js, new RegExp(`data-ws-act="${act}"`), `button ${act}`);
  }
  assert.match(js, /id="nut-import-file"/, "import file input");
  assert.match(js, /WS\.exportJson\(/, "JSON export uses the model");
  assert.match(js, /WS\.exportMarkdown\(/, "Markdown export uses the model");
  assert.match(js, /WS\.importJson\(/, "import uses the model");
  assert.match(js, /WS\.skyPngFallback\(/, "PNG fallback when canvas is unavailable");
  assert.match(js, /WS\.buildResearchQuestion\(/, "question builder uses the model");
  assert.match(js, /WS\.mindMapSvg\(/, "mind map uses the model");
  assert.match(js, /data-form="matrix-add"/, "matrix add form");
  assert.match(js, /id="nut-matrix-source"/, "matrix picks published sources");
  assert.match(js, /nut-import-label/, "import button markup");
  assert.match(css, /\.nut-mindmap svg/, "mind map styles");
  assert.match(css, /\.nut-matrix-row/, "matrix styles");
  assert.doesNotMatch(js, /https?:\/\//, "no external calls in nut.js");
});
