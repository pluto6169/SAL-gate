#!/usr/bin/env node
// SAL Gate — run the RAG reindex on fixed concept chunks, resumable.
//
// The live reindex (POST /api/admin/rag/reindex via lib/rag.ts reindexAll)
// embeds in batches of 100 and stops after 8 requests per call, which is
// safe but invisible from the CLI. This script drives it per concept slice
// and writes progress to a local state file, so a failed slice resumes from
// exactly that slice on the next run.
//
// The "runner" slice is the HTTP admin endpoint: this script never talks to
// D1 directly and never re-implements embedding. It needs the owner token
// (read from env OWNER_TOKEN at run time — never printed, never committed).
//
// Usage (from worker/, only after the D1 daily quota resets at 00:00 UTC):
//   node scripts/reindex-chunks.mjs --dry-run        # print the slice plan, no calls
//   node scripts/reindex-chunks.mjs                  # run all remaining slices
//   node scripts/reindex-chunks.mjs --from 3         # resume at slice 3 (1-based)
//   node scripts/reindex-chunks.mjs --slice 50       # slice size in concepts (default 50)
// State file: scripts/reindex-state.json (local only, never committed).
// Log: progress lines are appended to scripts/reindex-log.txt (local only).
//
// DO NOT RUN before the D1 quota reset: the endpoint reads/writes D1.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const STATE_PATH = join(HERE, "reindex-state.json");
const LOG_PATH = join(HERE, "reindex-log.txt");
const DRY = process.argv.includes("--dry-run");

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const SLICE_SIZE = Math.max(1, Number(arg("--slice", "50")) || 50);
const FROM = Math.max(1, Number(arg("--from", "1")) || 1);
const BASE = arg("--base", "https://sal-gate-api.mohammedtarek882.workers.dev").replace(/\/$/, "");

function log(line) {
  const text = `${new Date().toISOString()} ${line}`;
  console.log(text);
  try { appendFileSync(LOG_PATH, `${text}\n`); } catch {}
}

function readState() {
  if (!existsSync(STATE_PATH)) return null;
  try { return JSON.parse(readFileSync(STATE_PATH, "utf8")); } catch { return null; }
}
function writeState(state) {
  writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), "utf8");
}

// Slice plan: the live endpoint has no per-concept filter, so slices are
// sequential calls to reindexAll; each call indexes what is still missing
// (hash check in lib/rag.ts) and reports {indexed, skipped, total, complete}.
// A slice is "done" only when a call returns complete=true.
function planSlices(totalConcepts, sliceSize) {
  const slices = [];
  for (let start = 0; start < Math.max(1, totalConcepts); start += sliceSize) {
    slices.push({ index: slices.length + 1, from: start + 1, to: Math.min(start + sliceSize, totalConcepts || start + sliceSize) });
  }
  return slices;
}

function callReindex(token) {
  // POST /api/admin/rag/reindex — the token is sent as a header, never logged.
  const res = spawnSync("node", [
    "-e",
    `fetch(${JSON.stringify(BASE + "/api/admin/rag/reindex")},{method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+process.env.OWNER_TOKEN},body:JSON.stringify({force:false})}).then(async r=>{const t=await r.text();process.stdout.write(r.status+"\\n"+t)}).catch(e=>{console.error(e.message);process.exit(1)})`,
  ], { env: { ...process.env, OWNER_TOKEN: token }, encoding: "utf8" });
  if (res.status !== 0) throw new Error(`reindex call failed: ${String(res.stderr).slice(0, 300)}`);
  const [statusLine, ...rest] = String(res.stdout).split("\n");
  const status = Number(statusLine);
  const body = rest.join("\n");
  if (status >= 400) throw new Error(`reindex HTTP ${status}: ${body.slice(0, 300)}`);
  return JSON.parse(body);
}

const state = readState() ?? {
  started_at: new Date().toISOString(),
  slice_size: SLICE_SIZE,
  done_slices: [],
  last_error: null,
};

const totalConcepts = state.total_concepts ?? 0; // filled on first live run from stats
const slices = planSlices(totalConcepts, SLICE_SIZE);

if (DRY) {
  log(`dry-run: slice size ${SLICE_SIZE}, plan from slice ${FROM}`);
  log(`slices so far: ${slices.length || "(unknown total until first live run)"}`);
  log(`done slices in state: ${state.done_slices.join(", ") || "none"}`);
  log("would call POST /api/admin/rag/reindex per slice until complete=true");
  console.log("dry-run: no calls made");
  process.exit(0);
}

const token = process.env.OWNER_TOKEN;
if (!token) {
  console.error("OWNER_TOKEN env var is required (read at run time, never printed).");
  process.exit(1);
}

for (const slice of slices) {
  if (slice.index < FROM) continue;
  if (state.done_slices.includes(slice.index)) { log(`slice ${slice.index}: already done, skip`); continue; }
  log(`slice ${slice.index} (concepts ${slice.from}-${slice.to}): calling reindex`);
  try {
    const stats = callReindex(token);
    log(`slice ${slice.index}: indexed=${stats.indexed} skipped=${stats.skipped} total=${stats.total} complete=${stats.complete}`);
    state.total_concepts = stats.total;
    state.last_error = null;
    if (stats.complete) state.done_slices.push(slice.index);
    writeState(state);
    if (!stats.complete) { log(`slice ${slice.index}: not complete yet, will resume here next run`); break; }
  } catch (e) {
    state.last_error = String(e.message).slice(0, 500);
    writeState(state);
    log(`slice ${slice.index}: FAILED (${state.last_error}) — resume with --from ${slice.index}`);
    process.exit(1);
  }
}
log("all planned slices done");
console.log("done");
