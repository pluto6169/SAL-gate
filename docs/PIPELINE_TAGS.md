# Unified update pipeline + real tags (migration 0011)

One admin write (save / publish / approve) now refreshes **every** public
product at once, from the same D1 read. No per-product manual rebuilds.

## How it works

`runUnifiedPipeline(env, trigger)` in `worker/src/lib/snapshot-build.ts`:

1. `buildSnapshot` reads D1 and writes the catalogue to KV under the
   existing keys (`catalogue`, chunked `catalogue:N`, previous copy kept
   as `catalogue_prev`).
2. Each product step is then recorded with its own result:
   `snapshot`, `search`, `suggest`, `static`, `sitemap`, `tags`.
   Search/suggest read the just-built snapshot in-Worker; static pages
   and the sitemap render from it; the tags product is the derived-tag
   set inside the snapshot. A step that fails is retried once, then
   recorded as failed — it never blocks the other products.
3. The attempt is ledgered in D1 `build_runs` (status, built_at,
   per-product JSON, error) and mirrored to KV key `build_status`.
4. Cache invalidation is automatic: `bumpPublicCacheEpoch()` rotates the
   public-cache keys on every build fingerprint (`built_at`), and the
   Worker refreshes that fingerprint before the cache lookup (checked at
   most once per minute per isolate). A cache hit can therefore never
   keep an isolate on a previous build's key, so no surface keeps
   serving the previous snapshot.

All existing admin write paths already call
`rebuildAndStoreSnapshot`, which is now a thin wrapper over
`runUnifiedPipeline(env, "admin-write")` with the same boolean result.

## Admin panel status

- `GET /api/admin/review/build-status` — latest build + recent runs.
- `POST /api/admin/review/rebuild` — run the unified rebuild now.
- Panel tab «حالة التحديث الموحّد» shows each product by name: success
  with its update time, or failure with its reason, plus recent runs.

## Real tags (derived, not invented)

Every published concept carries two derived tags built from its own
fields, plus any approved free tags:

- **scope** tag from `concepts.scope` (e.g. `ai-systems` → «AI systems»)
- **class** tag from `concepts.concept_class` (field/process/tool/data/principle)

Derivation happens inside `buildSnapshot` (dedupe by `text_normalized`,
a seeded D1 row wins), so a scope/class-only edit surfaces on the next
rebuild even without reseeding. The same derivation is mirrored in
`scripts/export-snapshot.mjs`, and `scripts/build-static.mjs` emits
`/tags/` pages and a static `sitemap.xml` from the same snapshot.

Community-proposed tags still start `pending` for owner review;
derived tags are created `approved` immediately (owner decision
2026-12-15).

### `/tags` page

Search within the page, kind filter (free/scope/class), sort by name or
by concept count, per-tag concept counter, pagination — all state in
the URL (`?q=&kind=&sort=alpha|count&page=`).
`/tags/<slug>` lists the tag's concepts with the same glossary cards.
The concept page links each tag to `/tags/<slug>`, the glossary
filters with `?tag=`, and search returns a `reason: "tag"` hit.

## Migration 0011 (additive only)

`worker/db/migrations/0011_unified_pipeline.sql` — applied to the real
D1 before deploy; it never deletes or rewrites existing rows:

- `ALTER TABLE tags ADD COLUMN kind` (`free` default for existing rows).
- `INSERT OR IGNORE` derived scope tags (21 real scope values) and
  class tags (5), `status='approved'`, kind `scope`/`class`.
- `INSERT OR IGNORE` links in `concept_tags` for every published
  concept (unknown future scopes derive a spaced-word tag too).
- New `build_runs` ledger table + index.

## Verification

- `tests/pipeline-unified.test.mjs`: publishes one concept, runs one
  rebuild, asserts all six products report ok with timestamps, and
  that the concept page, glossary, tree, tags, search and sitemap all
  show the same change.
- `tests/tags-real.test.mjs`: derived tag appears on `/tags` with kind
  + count, URL filter/sort/search work, tag detail shows the concept,
  concept page links the tag, glossary `?tag=` and search-by-tag work.
- Gate: `npm run typecheck` + `npm test` — 149/149, 0 fail, 0 skip.
