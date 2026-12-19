#!/usr/bin/env node
// Builds web/nut-data.js for the «نوت / Nut» knowledge-sky page from published
// SAL Gate data and the real sky dataset in web/sky-data.js.
//
// Mapping strategy (see docs/NUT.md):
//  - The single root of the approved `broader` hierarchy is the whole sky and
//    is not drawn as a star or a constellation.
//  - A published concept becomes a constellation when it has at least 4 direct
//    broader children or at least 15 descendants in the broader hierarchy.
//  - Every other concept is a star inside the nearest such ancestor (the one
//    with the largest subtree when a concept has two parents). Concepts with
//    no such ancestor stay outside the map.
//  - Big concepts are paired, largest first, with the real constellations of
//    web/sky-data.js that have the most real stars (only constellations whose
//    star count fits the number of concepts are used; the pairing is stated in
//    the page as an interpretive teaching device, not a scientific taxonomy).
//  - Within a constellation, the most important concepts (approved relation
//    count, then descendants) get the brightest real stars (by real magnitude).
//  - Lines are approved SAL Gate relations whose two endpoints are mapped to
//    the same constellation.
//
// Usage:
//   node scripts/build-nut-data.mjs [--snapshot path.json] [--refresh] [--out web/nut-data.js]
// Without --snapshot the script fetches the published snapshot from the
// worker's KV namespace with wrangler and caches it in .nut-cache/.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const skyFile = path.join(root, "web", "sky-data.js");
const workerDir = path.join(root, "worker");
const cacheDir = path.join(root, ".nut-cache");
const cacheFile = path.join(cacheDir, "snapshot.json");

const MIN_CHILDREN = 4;
const MIN_SUBTREE = 15;

const B64 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
function dec(s) {
  let v = 0;
  for (const ch of s) v = v * 64 + B64.indexOf(ch);
  return v;
}

function parseArgs(argv) {
  const out = { snapshot: "", refresh: false, out: path.join(root, "web", "nut-data.js") };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--snapshot") out.snapshot = argv[++i] || "";
    else if (a === "--refresh") out.refresh = true;
    else if (a === "--out") out.out = path.resolve(root, argv[++i] || "");
  }
  return out;
}

function loadSky() {
  const sandbox = { window: {} };
  vm.runInNewContext(readFileSync(skyFile, "utf8"), sandbox, { filename: "sky-data.js" });
  const sky = sandbox.window.SAL_SKY;
  if (!sky || !sky.stars || !sky.starCount) throw new Error("web/sky-data.js did not expose SAL_SKY");
  const chunk = 13;
  const stars = [];
  for (let i = 0; i + chunk <= sky.stars.length; i += chunk) {
    const c = sky.stars.slice(i, i + chunk);
    stars.push({
      ordinal: i / chunk,
      ra: dec(c.slice(0, 3)) / 100,
      dec: dec(c.slice(3, 6)) / 100 - 90,
      mag: dec(c.slice(6, 8)) / 10 - 2,
      nameIndex: dec(c.slice(9, 11)),
      conIndex: dec(c.slice(11, 13))
    });
  }
  if (stars.length !== sky.starCount) throw new Error(`sky star count mismatch: ${stars.length} vs ${sky.starCount}`);
  return { sky, stars };
}

function fetchSnapshot() {
  const toml = readFileSync(path.join(workerDir, "wrangler.toml"), "utf8");
  const ns = /\[\[kv_namespaces\]\][\s\S]*?id\s*=\s*"([^"]+)"/.exec(toml)?.[1];
  if (!ns) throw new Error("KV namespace id not found in worker/wrangler.toml");
  const wrangler = path.join(workerDir, "node_modules", "wrangler", "bin", "wrangler.js");
  const kvGet = (key) =>
    execFileSync(process.execPath, [wrangler, "kv", "key", "get", key, "--namespace-id", ns, "--remote"], {
      cwd: workerDir,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"]
    });
  const head = JSON.parse(kvGet("catalogue"));
  let raw;
  if (head && Array.isArray(head.parts)) {
    raw = head.parts.map((_, i) => kvGet(`catalogue:${i}`)).join("");
  } else {
    raw = kvGet("catalogue");
  }
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(cacheFile, raw, "utf8");
  return JSON.parse(raw);
}

function loadSnapshot(opts) {
  if (opts.snapshot) return JSON.parse(readFileSync(path.resolve(root, opts.snapshot), "utf8"));
  if (!opts.refresh && existsSync(cacheFile)) {
    try {
      return JSON.parse(readFileSync(cacheFile, "utf8"));
    } catch {
      /* re-fetch below */
    }
  }
  console.log("[nut] fetching published snapshot from KV …");
  return fetchSnapshot();
}

function preferredLabel(concept, lang) {
  const labels = Array.isArray(concept.labels) ? concept.labels : [];
  const pref = labels.find((l) => l.lang === lang && l.type === "preferred" && l.text);
  if (pref) return pref.text;
  const any = labels.find((l) => l.lang === lang && l.text);
  if (any) return any.text;
  return "";
}

function namesOf(concept) {
  const ar = preferredLabel(concept, "ar") || concept.page_title || concept.public_id;
  const en = preferredLabel(concept, "en") || preferredLabel(concept, "ar") || concept.page_title || concept.public_id;
  const fr = preferredLabel(concept, "fr") || preferredLabel(concept, "en") || preferredLabel(concept, "ar") || concept.page_title || concept.public_id;
  return { ar, en, fr };
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const snapshot = loadSnapshot(opts);
  const { sky, stars: skyStars } = loadSky();

  const concepts = snapshot.concepts || [];
  const relations = snapshot.relations || [];
  const byId = new Map(concepts.map((c) => [c.public_id, c]));
  if (!concepts.length) throw new Error("snapshot has no concepts");

  // Approved broader/narrower hierarchy (parent = broader concept).
  const children = new Map();
  const parents = new Map();
  const addEdge = (parent, child) => {
    if (parent === child || !byId.has(parent) || !byId.has(child)) return;
    if (!children.has(parent)) children.set(parent, new Set());
    children.get(parent).add(child);
    if (!parents.has(child)) parents.set(child, new Set());
    parents.get(child).add(parent);
  };
  for (const r of relations) {
    if (r.type === "broader") addEdge(r.to_id, r.from_id);
    else if (r.type === "narrower") addEdge(r.from_id, r.to_id);
  }

  const roots = concepts.filter((c) => !(parents.get(c.public_id)?.size));
  if (roots.length !== 1) throw new Error(`expected exactly one broader root, found ${roots.length}`);
  const rootId = roots[0].public_id;

  // Descendant counts (cycle-safe).
  const subCache = new Map();
  const subtree = (id, stack = new Set()) => {
    if (subCache.has(id)) return subCache.get(id);
    if (stack.has(id)) return 0;
    stack.add(id);
    const seen = new Set();
    let total = 0;
    for (const kid of children.get(id) || []) {
      if (seen.has(kid)) continue;
      seen.add(kid);
      total += 1 + subtree(kid, stack);
    }
    stack.delete(id);
    subCache.set(id, total);
    return total;
  };

  // Approved relation degree (every approved relation, both directions).
  const degree = new Map();
  for (const r of relations) {
    degree.set(r.from_id, (degree.get(r.from_id) || 0) + 1);
    degree.set(r.to_id, (degree.get(r.to_id) || 0) + 1);
  }

  const isBig = new Set();
  for (const c of concepts) {
    if (c.public_id === rootId) continue;
    const kids = (children.get(c.public_id) || new Set()).size;
    const sub = subtree(c.public_id);
    if (kids >= MIN_CHILDREN || sub >= MIN_SUBTREE) isBig.add(c.public_id);
  }

  // Assign every non-root non-big concept to its nearest big ancestor.
  // A big concept may have no direct stars of its own when all of its
  // branches are themselves constellations (e.g. علم المكتبات, whose children
  // المكتبة and إدارة المكتبات are constellations). It stays on the map as a
  // constellation node with its own concept page and relation count.
  const members = new Map([...isBig].map((id) => [id, []]));
  const unmapped = [];
  for (const c of concepts) {
    if (c.public_id === rootId || isBig.has(c.public_id)) continue;
    let cur = c.public_id;
    const seen = new Set();
    let owner = null;
    while (!seen.has(cur)) {
      seen.add(cur);
      const ps = [...(parents.get(cur) || [])].sort(
        (a, b) => subtree(b) - subtree(a) || a.localeCompare(b)
      );
      if (!ps.length) break;
      cur = ps[0];
      if (isBig.has(cur)) {
        owner = cur;
        break;
      }
    }
    if (owner) members.get(owner).push(c.public_id);
    else unmapped.push(c.public_id);
  }

  // Real constellations and their real stars (from web/sky-data.js only).
  const starsByCon = new Map();
  for (const s of skyStars) {
    if (!starsByCon.has(s.conIndex)) starsByCon.set(s.conIndex, []);
    starsByCon.get(s.conIndex).push(s);
  }
  for (const list of starsByCon.values()) list.sort((a, b) => a.mag - b.mag || a.ra - b.ra || a.ordinal - b.ordinal);
  const realCons = sky.cons
    .map((entry, index) => ({
      index,
      abbr: entry[0],
      name: [entry[1], entry[2], entry[3]],
      labelRa: entry[4],
      labelDec: entry[5],
      capacity: (starsByCon.get(index) || []).length
    }))
    .filter((c) => c.capacity > 0)
    .sort((a, b) => b.capacity - a.capacity || a.abbr.localeCompare(b.abbr));

  const bigSorted = [...isBig].sort(
    (a, b) =>
      members.get(b).length - members.get(a).length ||
      (degree.get(b) || 0) - (degree.get(a) || 0) ||
      a.localeCompare(b)
  );
  if (bigSorted.length > realCons.length) {
    throw new Error(`too many big concepts (${bigSorted.length}) for ${realCons.length} real constellations`);
  }
  for (let i = 0; i < bigSorted.length; i++) {
    const need = members.get(bigSorted[i]).length;
    if (need > realCons[i].capacity) {
      throw new Error(
        `constellation capacity exceeded for ${bigSorted[i]}: needs ${need} stars, ${realCons[i].abbr} has ${realCons[i].capacity}`
      );
    }
  }

  const conceptMap = new Map(); // publicId -> { con, star }
  const consOut = [];
  for (let i = 0; i < bigSorted.length; i++) {
    const bigId = bigSorted[i];
    const real = realCons[i];
    const bigConcept = byId.get(bigId);
    const starIds = members.get(bigId)
      .slice()
      .sort(
        (a, b) =>
          (degree.get(b) || 0) - (degree.get(a) || 0) ||
          subtree(b) - subtree(a) ||
          a.localeCompare(b)
      );
    const realStars = starsByCon.get(real.index).slice(0, starIds.length);
    const starsOut = starIds.map((id, idx) => {
      const c = byId.get(id);
      const n = namesOf(c);
      const rs = realStars[idx];
      conceptMap.set(id, { con: i, star: idx });
      return {
        id,
        n: [n.ar, n.en, n.fr],
        sky: rs.ordinal,
        mag: Math.round(rs.mag * 10) / 10,
        imp: degree.get(id) || 0,
        desc: subtree(id),
        out: 0
      };
    });
    conceptMap.set(bigId, { con: i, star: -1 });
    const bn = namesOf(bigConcept);
    consOut.push({
      id: bigId,
      n: [bn.ar, bn.en, bn.fr],
      abbr: real.abbr,
      cn: real.name,
      ra: real.labelRa,
      dec: real.labelDec,
      imp: degree.get(bigId) || 0,
      desc: subtree(bigId),
      stars: starsOut,
      edges: [],
      external: 0,
      capacity: real.capacity
    });
  }

  // Relations: lines only inside the same constellation.
  const seenEdges = new Set();
  for (const r of relations) {
    const a = conceptMap.get(r.from_id);
    const b = conceptMap.get(r.to_id);
    if (!a || !b) continue;
    if (a.con === b.con) {
      if (a.star === b.star) continue;
      const lo = Math.min(a.star, b.star);
      const hi = Math.max(a.star, b.star);
      const key = `${a.con}|${lo}|${hi}|${r.type}`;
      if (seenEdges.has(key)) continue;
      seenEdges.add(key);
      consOut[a.con].edges.push([lo, hi, r.type]);
    } else {
      consOut[a.con].external += 1;
      consOut[b.con].external += 1;
    }
  }
  // Per-star counts of drawn lines (for the detail panel).
  for (const con of consOut) {
    for (const [lo, hi] of con.edges) {
      if (lo >= 0) con.stars[lo].out += 1;
      if (hi >= 0) con.stars[hi].out += 1;
    }
  }

  const mappedStars = consOut.reduce((n, c) => n + c.stars.length, 0);
  const mapped = mappedStars + consOut.length;
  const internalEdges = consOut.reduce((n, c) => n + c.edges.length, 0);
  const unmappedOut = [rootId, ...unmapped].map((id) => {
    const c = byId.get(id);
    const n = namesOf(c);
    return { id, n: [n.ar, n.en, n.fr], reason: id === rootId ? "root" : "no-big-ancestor" };
  });

  const payload = {
    v: new Date().toISOString().slice(0, 10),
    meta: {
      built_at: new Date().toISOString(),
      snapshot_built_at: snapshot.built_at || "",
      published: concepts.length,
      relations_published: relations.length,
      mapped,
      stars: mappedStars,
      constellations: consOut.length,
      unmapped: unmappedOut.length,
      real_constellations_total: sky.cons.length,
      real_constellations_used: consOut.length,
      real_stars_total: sky.starCount,
      relations_within: internalEdges,
      rule: { minChildren: MIN_CHILDREN, minSubtree: MIN_SUBTREE }
    },
    cons: consOut,
    unmapped: unmappedOut
  };

  const banner = `// SAL Gate — «نوت / Nut» knowledge sky. Generated file; do not edit by hand.
// Regenerate with: node scripts/build-nut-data.mjs
// Built from the published SAL Gate snapshot (concepts, labels, approved
// relations) and the real sky dataset in web/sky-data.js (HYG v3.8 + IAU
// constellation names via d3-celestial). The concept-to-sky mapping is an
// interpretive teaching device, not a scientific classification. See docs/NUT.md.
`;
  const out = banner + "window.SAL_NUT = " + JSON.stringify(payload) + ";\n";
  mkdirSync(path.dirname(opts.out), { recursive: true });
  writeFileSync(opts.out, out, "utf8");

  // Server-rendered summary for /nut (worker bundle cannot read web/ at runtime).
  const metaOut = {
    ...payload.meta,
    cons: consOut.map((c, i) => ({
      i,
      id: c.id,
      n: c.n,
      abbr: c.abbr,
      cn: c.cn,
      stars: c.stars.length,
      edges: c.edges.length,
      external: c.external
    })),
    unmapped: unmappedOut
  };
  const metaFile = path.join(root, "worker", "src", "lib", "nut-meta.ts");
  const metaTs =
    "// Generated by scripts/build-nut-data.mjs — do not edit by hand.\n" +
    "// Summary of web/nut-data.js for the server-rendered /nut page.\n" +
    "export const NUT_META = " + JSON.stringify(metaOut, null, 1) + " as const;\n";
  writeFileSync(metaFile, metaTs, "utf8");

  console.log(`[nut] wrote ${path.relative(root, opts.out)}: ${Buffer.byteLength(out)} bytes (${(Buffer.byteLength(out) / 1024).toFixed(1)} KB)`);
  console.log(`[nut] wrote ${path.relative(root, metaFile)}: ${Buffer.byteLength(metaTs)} bytes`);
  console.log(
    `[nut] published=${concepts.length} mapped=${mapped} (${consOut.length} constellations + ${mappedStars} stars) unmapped=${unmappedOut.length} within-relations=${internalEdges}`
  );
  console.log(`[nut] real constellations used=${consOut.length}/${sky.cons.length}, stars data=${sky.starCount}`);
  if (unmappedOut.length) console.log("[nut] unmapped:", unmappedOut.map((u) => `${u.id} ${u.n[1]} (${u.reason})`).join("; "));
}

main();
