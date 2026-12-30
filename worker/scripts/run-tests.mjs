// One-command deterministic test gate: local migrations -> seed a tiny
// fixed snapshot into local KV -> start `wrangler dev` on 127.0.0.1:8787
// -> wait until it answers -> run the whole node:test suite -> stop the
// dev server and exit with the suite's code.
//
// Local only. It never passes --remote, never touches the real D1/KV, and
// never runs tests against the live URL. The suite is order-independent:
// every test allocates its own unique slug/ids and scopes its assertions
// to those ids, so a re-run against an already-populated local DB (or a
// different file order) gives the same result.
//
// Usage (from worker/): npm test
// Requires: worker/node_modules installed and worker/.dev.vars present
// with OWNER_TOKEN=local-test-token (see docs/testing.md).
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const workerDir = path.resolve(here, "..");
const repoDir = path.resolve(workerDir, "..");
const wranglerBin = path.join(workerDir, "node_modules", "wrangler", "bin", "wrangler.js");
const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const token = process.env.OWNER_TOKEN ?? "local-test-token";

function run(label, args, opts = {}) {
  console.log(`[test-gate] ${label}`);
  const result = spawnSync(process.execPath, [wranglerBin, ...args], {
    cwd: workerDir,
    stdio: "inherit",
    ...opts,
  });
  if (result.status !== 0) {
    console.error(`[test-gate] FAILED at: ${label}`);
    process.exit(result.status ?? 1);
  }
}

run("applying local migrations (0001-0015)", [
  "d1",
  "migrations",
  "apply",
  "sal-gate",
  "--local",
]);

const seedResult = spawnSync(
  process.execPath,
  [path.join(workerDir, "scripts", "seed-test-snapshot.mjs")],
  { cwd: workerDir, stdio: "inherit" }
);
if (seedResult.status !== 0) {
  console.error("[test-gate] FAILED at: seeding fixed local snapshot into KV");
  process.exit(seedResult.status ?? 1);
}

console.log("[test-gate] starting wrangler dev on 127.0.0.1:8787");
const dev = spawn(
  process.execPath,
  [wranglerBin, "dev", "--local", "--port", "8787", "--ip", "127.0.0.1"],
  { cwd: workerDir, stdio: ["ignore", "pipe", "pipe"] }
);
dev.stdout.on("data", (chunk) => process.stdout.write(`[dev] ${chunk}`));
dev.stderr.on("data", (chunk) => process.stderr.write(`[dev] ${chunk}`));

let devExited = false;
dev.on("exit", (code) => {
  devExited = true;
  console.error(`[test-gate] wrangler dev exited early with code ${code}`);
});

async function waitReady() {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (devExited) return false;
    try {
      const res = await fetch(baseUrlableRoot());
      if (res.status > 0) {
        await res.text().catch(() => "");
        return true;
      }
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

function baseUrlableRoot() {
  return `${baseUrl.replace(/\/$/, "")}/`;
}

let exitCode = 1;
try {
  const ready = await waitReady();
  if (!ready) {
    console.error("[test-gate] dev server did not become ready in time");
  } else {
    console.log("[test-gate] dev server ready, running suite");
    // Test files share one local D1/KV and some rebuild the published snapshot.
    // Run the seed-snapshot atlas file first on its own, then run the rest one
    // file at a time so a parallel rebuild cannot race another file's checks.
    const suiteEnv = {
      ...process.env,
      BASE_URL: baseUrl,
      OWNER_TOKEN: token,
      SKIP_API_TESTS: "",
    };
    console.log("[test-gate] running atlas snapshot tests first");
    const atlasSuite = spawnSync(
      process.execPath,
      ["--test", "--test-concurrency=1", "tests/atlas.test.mjs"],
      { cwd: repoDir, stdio: "inherit", env: suiteEnv }
    );
    console.log("[test-gate] running the remaining suite serially");
    const suite = spawnSync(
      process.execPath,
      ["--test", "--test-concurrency=1", "tests/citation.test.mjs", "tests/shell.test.mjs", "tests/smoke.test.mjs", "tests/schema.test.mjs", "tests/workflow.test.mjs", "tests/search.test.mjs", "tests/search-suggest.test.mjs", "tests/assistant-start.test.mjs", "tests/visual-finish.test.mjs", "tests/design.test.mjs", "tests/design-fixes.test.mjs", "tests/p0-home-nav.test.mjs", "tests/nav-search-assistant.test.mjs", "tests/concept-toc-actions.test.mjs", "tests/glossary-usable.test.mjs", "tests/library-usable.test.mjs", "tests/lingua-truth.test.mjs", "tests/tree-interactive.test.mjs", "tests/ssr.test.mjs", "tests/i18n.test.mjs", "tests/languages.test.mjs", "tests/products.test.mjs", "tests/schemes.test.mjs", "tests/tags.test.mjs", "tests/fuzzy.test.mjs", "tests/rag.test.mjs", "tests/assistant-multilingual.test.mjs", "tests/research-source.test.mjs", "tests/research-workspace.test.mjs", "tests/compass.test.mjs", "tests/nut.test.mjs", "tests/collision-decisions.test.mjs", "tests/source-metadata.test.mjs", "tests/accounts.test.mjs", "tests/visitor-accounts.test.mjs", "tests/email-accounts.test.mjs", "tests/content-admin.test.mjs", "tests/import-export.test.mjs", "tests/import-v2.test.mjs", "tests/pipeline-unified.test.mjs", "tests/tags-real.test.mjs", "tests/p1-components.test.mjs", "tests/glossary-filters-a11y.test.mjs", "tests/ui-behavior.test.mjs", "tests/trust-submissions.test.mjs", "tests/seo.test.mjs", "tests/aeo.test.mjs", "tests/write.test.mjs", "tests/write-word.test.mjs", "tests/write-pdf-reading.test.mjs", "tests/write-analysis.test.mjs", "tests/write-snapshots.test.mjs", "tests/write-offline.test.mjs", "tests/write-sharing.test.mjs", "tests/write-semantic.test.mjs", "tests/gap-radar.test.mjs"],
      {
        cwd: repoDir,
        stdio: "inherit",
        env: suiteEnv,
      }
    );
    exitCode = (atlasSuite.status ?? 1) || (suite.status ?? 1);
  }
} finally {
  if (!devExited) {
    dev.kill("SIGTERM");
    // Give workerd a moment to release the sqlite files on Windows.
    await new Promise((r) => setTimeout(r, 1500));
    if (!devExited) dev.kill("SIGKILL");
  }
}

console.log(`[test-gate] suite exit code: ${exitCode}`);
process.exit(exitCode);
