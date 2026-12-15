// SAL Gate — two-level reindex driver (local only, never committed).
//
// Calls POST /api/admin/rag/reindex with {concepts:true, offset, limit}
// per slice. Owner token is read from the desktop token file at run time
// and never printed or written anywhere.
//
// Usage (from worker/):
//   node scripts/reindex-run.mjs --probe            # one slice only (offset 0)
//   node scripts/reindex-run.mjs --from 800         # continue from offset 800
//   node scripts/reindex-run.mjs --from 0 --to 5120 # explicit range
// State lines go to stdout (no state file: --from is the resume point).

import { readFileSync } from "node:fs";

const BASE = "https://sal-gate-api.mohammedtarek882.workers.dev";
const TOKEN_FILE = "C:/Users/Habib/Desktop/sal-gate-owner-token.txt";
const TOKEN = readFileSync(TOKEN_FILE, "utf8").trim();
if (!TOKEN) throw new Error("owner token file is empty");

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] !== undefined ? Number(process.argv[i + 1]) : fallback;
}
const PROBE = process.argv.includes("--probe");
const LIMIT = 800;
const FROM = Math.max(0, arg("--from", 0) || 0);
const TO = PROBE ? FROM + LIMIT : (arg("--to", Number.MAX_SAFE_INTEGER) || Number.MAX_SAFE_INTEGER);

function log(line) {
  console.log(`${new Date().toISOString()} ${line}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function callOnce(offset) {
  const t0 = Date.now();
  const res = await fetch(`${BASE}/api/admin/rag/reindex`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${TOKEN}` },
    body: JSON.stringify({ concepts: true, offset, limit: LIMIT, force: true }),
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { /* non-JSON */ }
  return { status: res.status, ms: Date.now() - t0, data, raw: text.slice(0, 300) };
}

async function call(offset) {
  const RETRYABLE = new Set([429, 500, 502, 503, 504]);
  const BACKOFF = [5000, 15000, 30000, 60000, 120000, 180000, 300000];
  for (let attempt = 0; ; attempt++) {
    const r = await callOnce(offset);
    if (r.status === 200 && r.data?.ok) return r;
    if (!RETRYABLE.has(r.status) || attempt >= BACKOFF.length) return r;
    log(`offset ${offset}: http=${r.status} attempt=${attempt + 1}, retrying in ${BACKOFF[attempt] / 1000}s`);
    await sleep(BACKOFF[attempt]);
  }
}

let offset = FROM;
let total = null;
let done = false;
while (!done) {
  const { status, ms, data, raw } = await call(offset);
  if (status !== 200 || !data?.ok) {
    log(`offset ${offset}: FAILED http=${status} ms=${ms} body=${raw}`);
    log(`resume with: node scripts/reindex-run.mjs --from ${offset}`);
    process.exit(1);
  }
  total = data.total;
  log(`offset ${offset}: indexed=${data.indexed} skipped=${data.skipped} total=${data.total} requests=${data.requests} complete=${data.complete} next=${data.next} ms=${ms}`);
  if (data.next == null || data.next <= offset || data.next >= TO) {
    done = true;
    if (data.next != null && data.next <= offset) log(`offset did not advance (next=${data.next}); stopping to avoid a loop`);
  } else {
    offset = data.next;
  }
}
log(`reindex run finished. last offset=${offset} total=${total}`);
console.log("done");
