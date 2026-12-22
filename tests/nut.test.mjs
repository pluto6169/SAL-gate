import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";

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

async function fetchPage(pathname) {
  const res = await fetch(`${baseUrl}${pathname}`, { headers: { accept: "text/html" } });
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
  assert.doesNotMatch(js, /https?:\/\//, "no external calls or libraries in nut.js");
  assert.doesNotMatch(js, /import\s+.*from|require\(/, "no external modules in nut.js");
  const modelJs = readFileSync(path.join(webDir, "nut-workspace-model.js"), "utf8");
  assert.match(modelJs, /sal-not-workspace-v1/, "workspace storage key");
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
  assert.equal(nutModel.VERSION, 1);
  assert.deepEqual(host(nutModel.ITEM_TYPES), ["concept", "idea", "question", "source", "note"]);
  const ws = nutModel.emptyWorkspace();
  assert.equal(ws.version, 1);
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
  assert.equal(stored.version, 1);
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
  assert.equal(normalized.version, 1);
  assert.equal(normalized.items.length, 1, "concept without a valid code is dropped on load");
  assert.equal(normalized.relations.length, 0, "relations pointing at missing items or self are dropped");
  assert.throws(() => nutModel.save(null, ws), /storage_unavailable/);
});
