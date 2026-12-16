# Research page (`/research`)

`/research` is a real, live page in Arabic, English and French. It combines
our own catalogue data with free, open, key-less external sources. There is
**no OCLC and no Dewey** anywhere in this feature, and no paid API or API key.

## What the page shows

- **Similar topics (from our data):** related concepts found from explicit
  relations and shared approved tags, plus related tags and concepts that share
  label tokens. Each entry links to `/c/<PUBLIC_ID>` (with `?lang=`).
- **Scholarly works (OpenAlex + Crossref):** title, authors, year, venue,
  DOI link (`https://doi.org/…`) or source URL, and an "Open original source"
  link.
- **Books and sources (OpenLibrary + OpenAlex):** title, authors, first
  publish year, and a link to the OpenLibrary work or the OpenAlex record.
- **Subject classifications (LCSH / id.loc.gov + Wikidata):** official heading
  text, authority ID (`sh…` / `Q…`), and a link to `https://id.loc.gov/…` or
  `https://www.wikidata.org/wiki/Q…`.

Entry points:

- `/research?q=<topic>[&lang=ar|en|fr][&refresh=1]` — direct search.
- `/research?concept=<PUBLIC_ID>[&lang=…]` — opened from the Research section
  of a concept page. The external search topic is the concept's preferred
  English label, then French, then Arabic, then the page title
  (`conceptSearchTopic`).
- `/research?q=<tag text>&tag=<slug>[&lang=…]` — opened from a tag page or the
  `/tags` list.
- Concept pages (`/c/<PUBLIC_ID>`) show a "Research" row with the link
  `/research?concept=<PUBLIC_ID>` (not added to the concept table of contents).
- Tag pages (`/tags/<slug>`) and each row on `/tags` show a Research link.

## External sources (free, no registration)

| Source | Provider key | Endpoint used | Notes |
| --- | --- | --- | --- |
| LCSH authorities | `lcsh` | `https://id.loc.gov/authorities/subjects/suggest/?q=…&count=5` | Public Library of Congress linked data suggest API; URLs upgraded from `http` to `https` in the transform. If id.loc.gov answers 429 after retries, LCSH authority IDs are resolved from Wikidata `P244` (Library of Congress subject headings) claims for the same topic and still link to `https://id.loc.gov/authorities/subjects/<id>`. |
| Wikidata | `wikidata` | `https://www.wikidata.org/w/api.php?action=wbsearchentities&language=en&format=json&limit=…` | Public MediaWiki API; links point to `https://www.wikidata.org/wiki/<QID>`. |
| OpenAlex | `openalex` | `https://api.openalex.org/works?search=…&per-page=…` and `https://api.openalex.org/works?filter=type:book&search=…` | Free polite pool; no key configured. |
| Crossref | `crossref` | `https://api.crossref.org/works?query=…&rows=…` | Public REST API; no key. |
| OpenLibrary | `openlibrary` | `https://openlibrary.org/search.json?q=…&limit=…&fields=…` | Public search API; no key. |

Request hygiene (`worker/src/lib/research.ts`):

- `User-Agent: SALGateResearch/1.0 (+https://sal-gate-api.mohammedtarek882.workers.dev/research)`
  on every outbound request.
- `Accept: application/json`; 8-second timeout per request via
  `AbortSignal.timeout(8000)`.
- Results are cached per provider/topic so normal visits do not hit the free
  services again (see below). Each pass makes one request per provider (two
  OpenAlex queries: works and books) with small page sizes: OpenAlex
  `per-page=8`, Crossref `rows=6`, OpenLibrary `limit=6`, Wikidata `limit=5`;
  at most 4 authors are kept per item.
- HTTP 429 with a short `Retry-After` (≤ 6s, as id.loc.gov sends) is retried
  up to 2 times. A long daily-budget window (OpenAlex sends hours when its
  keyless shared IP budget is exhausted) is reported, not waited on.
- Partial failure is isolated per provider; a failing source does not hide the
  others.
- Production note (Dec 2026): from Cloudflare Workers egress IPs, keyless
  OpenAlex answers HTTP 429 (`retry-after` ≈ 24h, shared daily budget per IP),
  and direct id.loc.gov suggest answers HTTP 429 (shared IP rate limit; the
  Wikidata P244 fallback above covers LCSH). Crossref, OpenLibrary, Wikidata
  and the LCSH fallback return live results; OpenAlex stays visible as an
  explicit provider error with a Retry link, and works normally from any IP
  with budget left or if a free OpenAlex API key is added later.

## Cache: D1 table `research_cache` (migration 0012)

Migration `worker/db/migrations/0012_research_cache.sql` is **additive only**
(one new table and its index; no existing table is altered or dropped):

```sql
CREATE TABLE IF NOT EXISTS research_cache (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cache_key TEXT NOT NULL UNIQUE,
  provider TEXT NOT NULL CHECK (provider IN ('openalex','crossref','openlibrary','lcsh','wikidata')),
  query TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_research_cache_provider ON research_cache(provider);
CREATE INDEX IF NOT EXISTS idx_research_cache_expires ON research_cache(expires_at);
```

- Cache key: `v1:<provider>:<normalized topic>` (lowercase, whitespace
  collapsed). Each provider is stored separately, already transformed into
  `{ "items": ResearchItem[] }`, alongside its `fetched_at`.
- TTL: **7 days** (`RESEARCH_TTL_DAYS = 7`). Rows are only valid while
  `expires_at > now`.
- Fresh hit: served from D1, shown with `data-research-cache="cache"` and the
  stored `data-research-fetched`. Rows older than half their TTL trigger a
  background refresh via `ctx.waitUntil`.
- Expired hit: the stale row is shown immediately
  (`data-research-cache="stale"`) and a background refresh updates it.
- Forced refresh: `?refresh=1` (`data-research-cache="live"`) fetches
  synchronously and rewrites the row.
- Failure with an old row: the old row is still shown with a stale warning
  (`data-research-cache="stale_error"`). Failure with no row: an explicit error
  message and a "Retry" link (`refresh=1`) appear
  (`data-research-cache="error"`). Failures are never cached.
- Empty results are cached too, so an empty answer is fast on repeat.

Apply on production (additive):

```bash
cd worker
npx wrangler d1 migrations apply sal-gate --remote
```

## Local fake provider (`RESEARCH_FAKE=ok`)

For local tests only (`ENVIRONMENT !== "production"`), `resolveResearchFetcher`
returns `fakeResearchFetch` from `worker/src/lib/research-fake.ts` when
`RESEARCH_FAKE=ok` is set (`worker/.dev.vars`, gitignored). It intercepts the
five provider URLs and returns JSON in the real shapes (OpenAlex works,
Crossref message.items, OpenLibrary docs, LCSH JSON array, Wikidata search).
Fixtures exist for topics containing `information retrieval`, `cataloguing`,
`metadata` and `digital preservation`; any other topic returns valid empty
responses. Topics containing `outage` return 503 for every provider; topics
containing `lcsherr` return 503 for LCSH and Wikidata only. In production the
fake is never used; the real `fetch` runs.

## Failure and empty states

- Empty: "No external results for this topic…" plus per-section empty notes
  (papers, books, classifications) — never a "coming soon" message.
- Provider down: "Could not fetch results from <Provider> right now." with the
  stale note if old data exists and a **Retry** link (`refresh=1`) that keeps
  the query/language/tag context.
- Partial outage: working providers still render normally.
- Short query (`q` shorter than 2 characters): a clear prompt to type at least
  two letters; no network call.
- Page responses use `Cache-Control: private, no-store`, and `/research` is in
  `run_worker_first` so the Worker renders it.

## Code map

- `worker/src/lib/research.ts` — provider URLs, transforms
  (`transformOpenAlex`, `transformCrossref`, `transformOpenLibrary`,
  `transformLcsh`, `transformWikidata`, `transformProvider`), D1 cache
  read/write with TTL and background refresh, `collectResearch`,
  `similarFromConcept`, `similarFromTag`, `similarFromQuery`,
  `conceptSearchTopic`.
- `worker/src/lib/research-fake.ts` — local fixtures, `fakeResearchFetch`,
  `resolveResearchFetcher`.
- `worker/src/routes/research.ts` — SSR page (AR/EN/FR), sections with
  `data-research-section`, `data-research-cache`, `data-research-fetched`,
  `data-provider-error` attributes used by tests.
- `worker/src/lib/i18n.ts` — all `research*` strings in Arabic, English and
  French.
- `worker/src/routes/living.ts` — concept page Research row
  (`id="pv-sec-research"`).
- `worker/src/lib/html.ts` — tag detail and `/tags` Research links
  (`data-tag-research`).
- `web/preview.css` — `.pv-research-*` styles (two-column grid ≥ 900px, single
  column on narrow screens).
- `worker/db/migrations/0012_research_cache.sql` — cache table.

## Tests

`tests/research-source.test.mjs` (4 tests, no real network — runs against
`RESEARCH_FAKE=ok` in the local dev server) covers:

1. Direct search transform of OpenAlex/Crossref/OpenLibrary/LCSH/Wikidata
   payloads, live → cache → `refresh=1` transitions, ar/en/fr UI, short-query
   message.
2. Explicit empty state (and that empty payloads are cached, not errors).
3. Full outage (all five provider errors + retry link that retries) and
   partial outage (LCSH/Wikidata fail while papers still render).
4. Concept page link `/research?concept=…`, concept research with similar
   topics from our data (shared tag), tag page and `/tags` Research links, tag
   research listing its concept.

## Live verification (production)

Production checks after deploy:

- `curl "https://sal-gate-api.mohammedtarek882.workers.dev/research?q=information+retrieval&lang=ar"`
  (also `lang=en`, `lang=fr`, and other topics such as `metadata`,
  `digital preservation`): real results from the five sources, links to
  DOI/OpenAlex/OpenLibrary/id.loc.gov/Wikidata.
- Screenshots in `docs/screenshots/`: `research-1440.png` and
  `research-390.png`.
