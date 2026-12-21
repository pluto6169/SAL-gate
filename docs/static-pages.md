# Static fallback pages (GitHub Pages)

A read-only static copy of the published catalogue, used when
Cloudflare is down or the free quota is exhausted. Decision:
`عايز الاتنين مع بعض` (2026-12-14 23:32) — the live Worker stays
primary, this copy is the fallback.

## What it is

- **Published at:** https://pluto6169.github.io/sal-gate-static/
- **Repository:** `pluto6169/sal-gate-static` (public, separate from
  the private `SAL-gate` repo). It holds only built output. Do not
  edit pages there; rebuild from `SAL-gate`.
- **Source:** the same snapshot JSON that feeds KV
  (`sal-catalogue-snapshot` v1). The builder reads KV read-only
  (`catalogue`, falling back to `catalogue_prev`) and never writes
  to D1 or KV and never deploys the Worker.
- **Pages:** home, `glossary/`, `tree/`, `atlas/`, `lingua/`,
  `tags/` (index + one page per real derived tag), `c/<public_id>/`
  for every published concept, `sitemap.xml`, plus `404.html` and
  local `assets/` (CSS, fonts, brand). Content is printed inside
  the HTML: no JavaScript is needed to read a page, and no request
  goes to D1 or the Worker. Live search, the assistant and the
  admin panel are not part of this copy; every page shows a small
  banner linking to the live assistant on Cloudflare.

## Build command

From `worker/`:

```sh
npm run build:static
```

Equivalent direct form:

```sh
node scripts/build-static.mjs [--snapshot file.json] [--out dir]
```

- Default input: KV snapshot via wrangler (read-only).
- `--snapshot <file.json>`: build from a local snapshot file.
- Output: `worker/dist-static/` (gitignored build output).

GitHub Actions workflow `.github/workflows/static-pages.yml` runs
the same builder on every push to `main` and publishes the result
to the public repo. It needs these repository secrets (Settings →
Secrets and variables → Actions):

- `STATIC_REPO_TOKEN` — token with Contents + Pages read/write on
  `pluto6169/sal-gate-static` (the default workflow token cannot push
  to another repository).
- `CLOUDFLARE_API_TOKEN` — Cloudflare API token with **Account →
  Workers KV Storage → Edit** (read is what the build uses) for the
  `SAL_SNAPSHOT` namespace.
- `CLOUDFLARE_ACCOUNT_ID` — `1fa56202db56543bb2bb986c9cdb9f4e`.

Before any wrangler call, the workflow runs
`worker/scripts/ci-preflight.mjs`. It verifies the token and the KV
permission and prints a clear Arabic message with the exact permission
to add instead of a raw `401 Unauthorized`. Every wrangler step receives
`CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from the secrets.
Actions are pinned to current majors (`actions/checkout@v7`,
`actions/setup-node@v7`) to avoid the Node 20 runner warning.
Without the secrets the workflow fails with a clear message; the
manual build/push below still works.

## Manual publish (no secret needed)

1. Rebuild the snapshot if content changed, then build:

   ```sh
   cd worker
   node scripts/export-snapshot.mjs   # refresh KV snapshot (D1 read, bounded)
   npm run build:static
   ```

2. Copy the output to a checkout of `sal-gate-static`, commit and
   push its `main` branch. GitHub Pages serves it from `/`.

## After any content change

1. Publish content in D1 (admin/import flow) as usual.
2. Re-export the snapshot: `node scripts/export-snapshot.mjs`
   (worker/, after the daily D1 quota reset at 00:00 UTC).
3. Rebuild: `npm run build:static`.
4. Push `worker/dist-static/` to `pluto6169/sal-gate-static` `main`
   (or push `SAL-gate` `main` and let the Action do it).
5. Check https://pluto6169.github.io/sal-gate-static/ returns 200.

Last verified build: 860 pages (854 concepts), 13,174,351 bytes.
