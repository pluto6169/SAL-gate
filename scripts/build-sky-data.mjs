// Build the local real-sky dataset used by the site background.
//
// Reads open astronomical data (downloaded once into .sky-cache/, never at
// runtime) and writes web/sky-data.js (committed, < 150 KB uncompressed):
//   - Stars: HYG Database v3.8 (https://github.com/astronexus/HYG-Database),
//     by David Nash, licensed CC BY-SA 4.0. Stars down to magnitude 6.0,
//     capped at the 4500 brightest.
//   - Star proper names in Arabic: Stellarium / d3-celestial starnames.json
//     (https://github.com/ofrohn/d3-celestial, BSD-3-Clause).
//   - Constellation stick figures, IAU boundaries and AR/EN/FR names:
//     Stellarium "modern" sky culture via d3-celestial data files
//     (BSD-3-Clause, data derived from Stellarium, GPL-2.0).
//
// Usage (repo root): node scripts/build-sky-data.mjs [--refresh]
// Attribution and license notes: docs/SKY_DATA.md.

import { createWriteStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import zlib from "node:zlib";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cacheDir = path.join(root, ".sky-cache");
const outFile = path.join(root, "web", "sky-data.js");
const refresh = process.argv.includes("--refresh");

const SOURCES = {
  hyg: {
    url: "https://raw.githubusercontent.com/astronexus/HYG-Database/master/hyg/v3/hyg_v38.csv.gz",
    file: "hyg_v38.csv.gz",
  },
  lines: {
    url: "https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/constellations.lines.json",
    file: "constellations.lines.json",
  },
  bounds: {
    url: "https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/constellations.bounds.json",
    file: "constellations.bounds.json",
  },
  cons: {
    url: "https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/constellations.json",
    file: "constellations.json",
  },
  starnames: {
    url: "https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/starnames.json",
    file: "starnames.json",
  },
};

const MAX_MAG = 6.0;
const MAX_STARS = 4500;
const BUDGET = 150 * 1024;
const ZODIAC = ["Ari", "Tau", "Gem", "Cnc", "Leo", "Vir", "Lib", "Sco", "Sgr", "Cap", "Aqr", "Psc"];

// Permanent French names for the brightest stars (the starnames source only
// carries French for a few of them). Anything missing falls back to English.
const FR_NAMES = {
  Sirius: "Sirius", Canopus: "Canopée", Arcturus: "Arcturus", Vega: "Véga",
  Capella: "Capella", Rigel: "Rigel", Procyon: "Procyon", Achernar: "Achernar",
  Betelgeuse: "Bételgeuse", Hadar: "Hadar", Altair: "Altaïr", Acrux: "Acrux",
  Aldebaran: "Aldébaran", Antares: "Antarès", Spica: "L'Épi", Pollux: "Pollux",
  Fomalhaut: "Fomalhaut", Deneb: "Deneb", Mimosa: "Mimosa", Regulus: "Régulus",
  Adhara: "Adhara", Castor: "Castor", Gacrux: "Gacrux", Shaula: "Shaula",
  Bellatrix: "Bellatrix", Elnath: "Elnath", Miaplacidus: "Miaplacidus",
  Alnilam: "Alnilam", Alnair: "Alnair", Alnitak: "Alnitak", Alioth: "Alioth",
  Dubhe: "Dubhe", Mirfak: "Mirfak", Wezen: "Wezen", Sargas: "Sargas",
  "Kaus Australis": "Kaus Australis", Avior: "Avior", Alkaid: "Alkaïd",
  Menkalinan: "Menkalinan", Atria: "Atria", Alhena: "Alhena", Peacock: "Paon",
  Polaris: "Étoile Polaire", Mirzam: "Mirzam", Alphard: "Alphard",
  Algieba: "Algieba", Hamal: "Hamal", Diphda: "Diphda", Nunki: "Nunki",
  Menkent: "Menkent", Alpheratz: "Alphératz", Mirach: "Mirach", Almach: "Almach",
  Caph: "Caph", Schedar: "Schedar", Enif: "Enif", Scheat: "Schéat",
  Markab: "Markab", Algenib: "Algenib", Sadr: "Sadr", Albireo: "Albiréo",
  Denebola: "Denebola", Algorab: "Algorab", Mizar: "Mizar", Merak: "Merak",
  Phecda: "Phecda", Megrez: "Megrez", Alcyone: "Alcyone", Mintaka: "Mintaka",
  Saiph: "Saïph", Meissa: "Meissa", Rasalhague: "Rasalhague", Eltanin: "Eltanin",
  Vindemiatrix: "Vindemiatrix", Zubeneschamali: "Zubeneschamali",
  Zubenelgenubi: "Zubenelgenubi", Unukalhai: "Unukalhai", Alderamin: "Aldéramin",
  Aludra: "Aludra", Naos: "Naos", Suhail: "Suhail", Shedar: "Schedar",
  "Rigil Kentaurus": "Rigil Kentaurus", "Kaus Media": "Kaus Media",
  "Kaus Borealis": "Kaus Borealis", "Zeta Puppis": "Naos", "Beta Hydri": "Beta Hydri",
};

const B64 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
const B64I = {};
for (let i = 0; i < B64.length; i++) B64I[B64[i]] = i;

function enc(value, width) {
  let v = Math.max(0, Math.min(64 ** width - 1, Math.round(value)));
  let out = "";
  for (let i = 0; i < width; i++) {
    out = B64[v % 64] + out;
    v = Math.floor(v / 64);
  }
  return out;
}

function clean(value) {
  return String(value ?? "")
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normRa(deg) {
  return ((deg % 360) + 360) % 360;
}

function deg2rad(d) { return (d * Math.PI) / 180; }
function rad2deg(r) { return (r * 180) / Math.PI; }

async function ensureSource(key) {
  const src = SOURCES[key];
  const dest = path.join(cacheDir, src.file);
  if (!existsSync(dest) || refresh) {
    console.log(`[sky] downloading ${src.file} …`);
    const res = await fetch(src.url);
    if (!res.ok) throw new Error(`download failed ${src.url}: ${res.status}`);
    mkdirSync(cacheDir, { recursive: true });
    await pipeline(Readable.fromWeb(res.body), createWriteStream(dest));
  }
  return dest;
}

function parseHyg(file) {
  const text = zlib.gunzipSync(readFileSync(file)).toString("utf8");
  const rows = text.split("\n");
  const header = rows[0].split(",").map((s) => s.replace(/^"|"$/g, "").trim());
  const col = (name) => header.indexOf(name);
  const idx = {
    id: col("id"), hip: col("hip"), proper: col("proper"), ra: col("ra"),
    dec: col("dec"), mag: col("mag"), ci: col("ci"), con: col("con"),
  };
  const stars = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row) continue;
    const c = row.split(",").map((s) => s.replace(/^"|"$/g, ""));
    if (c[idx.id] === "0") continue;
    const mag = parseFloat(c[idx.mag]);
    if (!Number.isFinite(mag) || mag > MAX_MAG) continue;
    const ra = parseFloat(c[idx.ra]);
    const dec = parseFloat(c[idx.dec]);
    if (!Number.isFinite(ra) || !Number.isFinite(dec)) continue;
    const ciRaw = c[idx.ci] === "" ? NaN : parseFloat(c[idx.ci]);
    stars.push({
      hip: c[idx.hip] || "",
      proper: clean(c[idx.proper]),
      // HYG `ra` is in decimal hours; the pack format stores degrees.
      ra: normRa(ra * 15),
      dec,
      mag,
      ci: Number.isFinite(ciRaw) ? ciRaw : 0.6,
      con: c[idx.con] || "",
    });
  }
  stars.sort((a, b) => a.mag - b.mag || a.ra - b.ra);
  return stars.slice(0, MAX_STARS);
}

function packLines(features) {
  const byId = new Map();
  for (const f of features) {
    const id = f.id;
    const entry = byId.get(id) || [];
    for (const seg of f.geometry.coordinates) {
      const pts = seg.map(([ra, dec]) => enc(normRa(ra) * 10, 2) + enc((dec + 90) * 10, 2)).join("");
      if (pts) entry.push(pts);
    }
    byId.set(id, entry);
  }
  return byId;
}

function centroid(packedPolylines) {
  let x = 0, y = 0, z = 0, n = 0;
  for (const poly of packedPolylines) {
    for (let i = 0; i + 4 <= poly.length; i += 4) {
      const ra = deg2rad(dec(poly, i, 2) / 10);
      const decd = deg2rad(dec(poly, i + 2, 2) / 10 - 90);
      x += Math.cos(decd) * Math.cos(ra);
      y += Math.cos(decd) * Math.sin(ra);
      z += Math.sin(decd);
      n++;
    }
  }
  if (!n) return [0, 0];
  const len = Math.hypot(x, y, z) || 1;
  return [rad2deg(Math.atan2(y, x)), rad2deg(Math.asin(z / len))];
}

function dec(s, i, n) {
  let v = 0;
  for (let k = 0; k < n; k++) v = v * 64 + B64I[s[i + k]];
  return v;
}

function packBounds(feature) {
  const rings = [];
  for (const ring of feature.geometry.coordinates) {
    let pts = "";
    for (const [ra, decd] of ring) {
      pts += enc(normRa(ra) * 10, 2) + enc((decd + 90) * 10, 2);
    }
    if (pts) rings.push(pts);
  }
  return rings;
}

async function main() {
  const [hygFile, linesFile, boundsFile, consFile, namesFile] = await Promise.all(
    Object.keys(SOURCES).map((k) => ensureSource(k))
  );

  const allStars = parseHyg(hygFile);
  const linesFeatures = JSON.parse(readFileSync(linesFile, "utf8")).features;
  const boundsFeatures = JSON.parse(readFileSync(boundsFile, "utf8")).features;
  const consFeatures = JSON.parse(readFileSync(consFile, "utf8")).features;
  const starNames = JSON.parse(readFileSync(namesFile, "utf8"));

  // name lookup by HIP from d3-celestial
  const byHip = new Map();
  for (const rec of Object.values(starNames)) {
    const hip = rec.hip ? String(rec.hip).replace(/[^0-9]/g, "") : "";
    if (hip && !byHip.has(hip)) byHip.set(hip, rec);
  }

  // constellations: unique ids in IAU order, names in ar/en/fr, stick figure.
  // Built first so every star can carry its constellation index (0..87).
  const linesById = packLines(linesFeatures);
  const seen = new Set();
  const cons = [];
  const conNames = {};
  for (const f of consFeatures) {
    const p = f.properties || {};
    if (seen.has(f.id)) continue;
    seen.add(f.id);
    conNames[f.id] = [clean(p.ar), clean(p.en), clean(p.fr)];
    const packed = (linesById.get(f.id) || []).filter((poly) => poly.length >= 8);
    if (!packed.length) continue;
    const [lra, ldec] = centroid(packed);
    cons.push([
      f.id,
      clean(p.ar), clean(p.en), clean(p.fr),
      Math.round(lra * 10) / 10, Math.round(ldec * 10) / 10,
      packed.join("/"),
    ]);
  }
  const conIndexByAbbr = new Map(cons.map((c, i) => [c[0], i]));
  const missingCons = [...new Set(allStars.map((s) => s.con))].filter((c) => !conIndexByAbbr.has(c));
  if (missingCons.length) console.warn("[sky] HYG constellations not in IAU list:", missingCons.join(", "));

  // star name table: [en, ar, fr, constellationAbbr]; index 0 is empty.
  // Packed star chunk (13 base64 chars): ra*100 (3), (dec+90)*100 (3),
  // (mag+2)*10 (2), B-V bucket (1), name index (2), constellation index (2).
  const names = [["", "", "", ""]];
  const nameIndex = new Map();
  const stars = [];
  for (const s of allStars) {
    let ni = 0;
    if (s.proper) {
      const key = s.proper + "|" + s.con;
      if (nameIndex.has(key)) {
        ni = nameIndex.get(key);
      } else {
        const rec = byHip.get(s.hip) || {};
        const en = s.proper;
        const ar = clean(rec.ar) || en;
        const fr = FR_NAMES[en] || clean(rec.fr) || en;
        names.push([en, ar, fr, s.con]);
        ni = names.length - 1;
        nameIndex.set(key, ni);
      }
    }
    const ciIdx = enc(((Math.max(-0.3, Math.min(2.1, s.ci)) + 0.3) / 2.4) * 44, 1);
    const conIdx = conIndexByAbbr.get(s.con) ?? 0;
    stars.push(
      enc(s.ra * 100, 3) +
      enc((s.dec + 90) * 100, 3) +
      enc((s.mag + 2) * 10, 2) +
      ciIdx +
      enc(ni, 2) +
      enc(conIdx, 2)
    );
  }

  // boundaries of the 12 zodiac constellations (light shading + outline).
  const zod = [];
  for (const id of ZODIAC) {
    const f = boundsFeatures.find((x) => x.id === id);
    if (!f) continue;
    const rings = packBounds(f);
    if (rings.length) zod.push([id, rings.join("/")]);
  }

  const payload = {
    v: "2026-12-18",
    obs: { lat: 31.2, lon: 29.9 },
    stars: stars.join(""),
    starCount: stars.length,
    names,
    cons,
    zod,
  };

  const banner = `// SAL Gate — real sky dataset for Alexandria (31.2 N, 29.9 E). Generated file; do not edit by hand.
// Regenerate with: node scripts/build-sky-data.mjs
// Sources & licences (see docs/SKY_DATA.md):
//  - Stars (J2000, mag <= ${MAX_MAG}, ${stars.length} brightest, RA/Dec/B-V, constellation index): HYG Database v3.8 by David Nash, CC BY-SA 4.0.
//  - Star names / constellation lines, IAU boundaries and ar/en/fr names: Stellarium "modern" sky culture via d3-celestial (Olaf Frohn), BSD-3-Clause.
`;
  const out = banner + "window.SAL_SKY = " + JSON.stringify(payload) + ";\n";
  writeFileSync(outFile, out, "utf8");

  const bytes = Buffer.byteLength(out, "utf8");
  const breakdown = {
    stars: Buffer.byteLength(stars.join("")),
    names: Buffer.byteLength(JSON.stringify(names)),
    cons: Buffer.byteLength(JSON.stringify(cons)),
    zod: Buffer.byteLength(JSON.stringify(zod)),
  };
  console.log(`[sky] wrote ${path.relative(root, outFile)}: ${bytes} bytes (${(bytes / 1024).toFixed(1)} KB), budget ${BUDGET / 1024} KB`);
  console.log(`[sky] stars=${stars.length} names=${names.length - 1} constellations=${cons.length} zodiac=${zod.length}`);
  console.log("[sky] breakdown", breakdown);
  if (bytes >= BUDGET) {
    console.error(`[sky] OVER BUDGET by ${bytes - BUDGET} bytes`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
