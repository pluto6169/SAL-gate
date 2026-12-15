#!/usr/bin/env node
// SAL Gate — ask the live assistant the fixed question set (7 + 2 sensitive).
//
// Sends every question to POST /api/assistant on the base URL, prints mode,
// answer, citations (hits) and response time per question, and compares a
// "before" run with an "after" run in one table.
//
// Usage (from worker/, after D1 quota reset + snapshot export + deploy):
//   node scripts/ask-set.mjs                          # one run, prints its table
//   node scripts/ask-set.mjs --label before           # tag the run "before"
//   node scripts/ask-set.mjs --label after            # tag the run "after"
//   Sal snapshots are saved as ask-set-before.json / ask-set-after.json next
//   to this script; when both exist the script prints the combined table.
//
// Options:
//   --base <url>   default https://sal-gate-api.mohammedtarek882.workers.dev
//   --label <name> default: current local time stamp
//   --mode <navigate|think>  default navigate (the two sensitive questions
//                            are always asked in think mode too if listed)
// This script talks only to the assistant endpoint. It never touches D1.

import { writeFileSync, existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

// Seven fixed questions + the two sensitive ones (digital archives /
// cataloguing non-book materials).
const QUESTIONS = [
  { id: "q1", text: "ما إدارة الأرشيف الرقمي؟" },
  { id: "q2", text: "ما فهرسة المواد غير الكتابية؟" },
  { id: "q3", text: "ما الفرق بين الفهرسة الوصفية والفهرسة الموضوعية؟" },
  { id: "q4", text: "ما مارك 21؟" },
  { id: "q5", text: "ما استرجاع المعلومات؟" },
  { id: "q6", text: "كيف أبدأ البحث في علم المكتبات والمعلومات؟" },
  { id: "q7", text: "ما التحالف المصطلحي؟" },
  { id: "s1-sensitive", text: "إدارة الأرشيف الرقمي وفهرسة المواد غير الكتابية — ما الذي يغطيه المتحف وما الذي ينقصه؟", sensitive: true },
  { id: "s2-sensitive", text: "ما فهرسة الصوتيات والمرئيات في المكتبات الرقمية؟", sensitive: true },
];

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const BASE = arg("--base", "https://sal-gate-api.mohammedtarek882.workers.dev").replace(/\/$/, "");
const LABEL = arg("--label", new Date().toISOString().replace(/[:.]/g, "-"));
const MODE = arg("--mode", "navigate") === "think" ? "think" : "navigate";

function clip(text, n) {
  const s = String(text ?? "").replace(/\s+/g, " ").trim();
  return s.length > n ? s.slice(0, n) + "…" : s;
}

async function askOne(q) {
  const started = Date.now();
  const modes = q.sensitive ? ["navigate", "think"] : [MODE];
  const results = [];
  for (const mode of modes) {
    const t0 = Date.now();
    let row;
    try {
      const res = await fetch(`${BASE}/api/assistant`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ q: q.text, mode, lang: "ar", turn: 0 }),
      });
      const body = await res.json().catch(() => ({}));
      const hits = Array.isArray(body.hits) ? body.hits : [];
      const citations = hits.map((h) => `${h.id ?? ""} ${h.title ?? ""}`.trim()).filter(Boolean);
      row = {
        id: q.id,
        question: q.text,
        mode: body.mode ?? mode,
        status: body.status ?? "unknown",
        answer: clip(body.answer, 240),
        citations,
        hit_count: hits.length,
        ms: Date.now() - t0,
        rows_read: typeof body.rows_read === "number" ? body.rows_read : null,
        rag_source: body.rag_source ?? null,
      };
    } catch (e) {
      row = {
        id: q.id, question: q.text, mode, status: "error",
        answer: clip(e.message, 240), citations: [], hit_count: 0, ms: Date.now() - t0,
      };
    }
    results.push(row);
  }
  return results;
}

function printTable(rows) {
  console.log("| # | mode | status | ms | hits | rag_source | rows_read | answer | citations |");
  console.log("|---|---|---|---|---|---|---|---|---|");
  rows.forEach((r, i) => {
    console.log(`| ${i + 1}. ${r.id} | ${r.mode} | ${r.status} | ${r.ms} | ${r.hit_count} | ${r.rag_source ?? "—"} | ${r.rows_read ?? "—"} | ${clip(r.answer, 90) || "—"} | ${r.citations.slice(0, 3).join("؛ ") || "—"} |`);
  });
}

function combinedTable(before, after) {
  console.log("\n## Before / after");
  console.log("| question | before mode | before hits | before ms | after mode | after hits | after ms |");
  console.log("|---|---|---|---|---|---|---|");
  const idx = (rows) => new Map(rows.map((r) => [`${r.id}:${r.mode}`, r]));
  const b = idx(before), a = idx(after);
  const keys = new Set([...b.keys(), ...a.keys()]);
  for (const k of keys) {
    const br = b.get(k), ar = a.get(k);
    const q = (ar ?? br).question;
    console.log(`| ${clip(q, 60)} | ${br?.mode ?? "—"} | ${br?.hit_count ?? "—"} | ${br?.ms ?? "—"} | ${ar?.mode ?? "—"} | ${ar?.hit_count ?? "—"} | ${ar?.ms ?? "—"} |`);
  }
}

const all = [];
for (const q of QUESTIONS) {
  const rows = await askOne(q);
  for (const r of rows) {
    all.push(r);
    console.log(`\n[${r.id}] mode=${r.mode} status=${r.status} time=${r.ms}ms`);
    console.log(`Q: ${r.question}`);
    console.log(`A: ${r.answer || "—"}`);
    console.log(`Citations (${r.hit_count}): ${r.citations.join("؛ ") || "—"}`);
  }
}

const outPath = join(HERE, `ask-set-${LABEL}.json`);
writeFileSync(outPath, JSON.stringify({ label: LABEL, base: BASE, at: new Date().toISOString(), rows: all }, null, 2), "utf8");
console.log(`\nSaved ${outPath}`);

console.log("\n## This run");
printTable(all);

// Combined before/after table when both labelled runs exist.
const beforePath = join(HERE, "ask-set-before.json");
const afterPath = join(HERE, "ask-set-after.json");
const readRun = (p) => { try { return JSON.parse(readFileSync(p, "utf8")).rows ?? []; } catch { return null; } };
if (LABEL === "before") writeFileSync(beforePath, JSON.stringify({ label: LABEL, rows: all }, null, 2), "utf8");
if (LABEL === "after") writeFileSync(afterPath, JSON.stringify({ label: LABEL, rows: all }, null, 2), "utf8");
const before = existsSync(beforePath) ? readRun(beforePath) : null;
const after = existsSync(afterPath) ? readRun(afterPath) : null;
if (before && after) combinedTable(before, after);
else console.log("\nRun with --label before, then --label after to get the combined table.");
console.log("done");
