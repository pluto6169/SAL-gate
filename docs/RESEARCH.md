# Research page (`/research`)

`/research` is a real, live page in Arabic, English and French. It combines
our own catalogue data with free, open, key-less external sources. It adds
Arabic library & information science sources that work from public
bibliographic metadata only (titles, subject headings/keywords, authors and
other bibliographic fields — never full-text scraping/subscriptions).

There is **no OCLC and no Dewey** anywhere in this feature, and no paid API
or API key.

## What the page shows

- **Similar topics (from our data):** related concepts found from explicit
  relations and shared approved tags, plus related tags and concepts that share
  label tokens. Each entry links to `/c/<PUBLIC_ID>` (with `?lang=`).
- **Scholarly works (DOAJ + OpenAlex + Crossref):** title, authors, year,
  venue, DOI link (`https://doi.org/…`) or source URL, and an
  "Open original source" link. DOAJ items also show their keywords/subject
  terms.
- **Books and sources (OpenLibrary + Library of Congress catalog + OpenAlex
  + Crossref):** title, authors where the record provides them, publish
  year, and a link to the OpenLibrary work, the Library of Congress record or
  the OpenAlex/Crossref record.
- **Subject classifications (LCSH / id.loc.gov + Wikidata):** official heading
  text (English or Arabic), authority ID (`sh…` / `Q…`), description in the
  right direction (RTL for Arabic), and a link to
  `https://id.loc.gov/…` or `https://www.wikidata.org/wiki/Q…`.
- **Result filters:** year, type (article / book / thesis), language, journal
  or venue, plus a quick **Last 5 years** control. Filters apply to all
  displayed external results (papers, books, classifications). Items without
  type or venue metadata stay visible under an explicit **Unspecified**
  option instead of disappearing. Invalid or old filter values in the URL are
  ignored/normalised so no filter stays in a wrong fixed state.
- **Citation for every result:** the same six styles and three languages as
  concept pages (APA 7, MLA 9, Chicago author-date, Harvard, IEEE, BibTeX) in
  ar/en/fr, built from the result's own title, authors, year, journal/publisher,
  DOI or URL. Missing metadata is marked in brackets and listed in a clear
  "Missing data" note; nothing is invented. Each style has its own copy button.
- **Shareable search link:** the full state (query or concept/tag, every
  filter, and the UI language) is in the URL. The page shows the link and a
  **Copy search link** button; opening the link reproduces the same filtered
  results.
- **Suggested research plan:** generated only from our published SAL Gate
  snapshot — top related concepts with their real definitions, and research
  questions built from real relations between concepts and shared tags. No
  paid AI and no "coming soon"; when no published concept matches, the section
  says so explicitly.

Entry points:

- `/research?q=<topic>[&lang=ar|en|fr][&refresh=1]` — direct search (Arabic,
  English or French).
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
| DOAJ articles | `doaj` | `https://doaj.org/api/search/articles/<query>?pageSize=6` | Public DOAJ API, verified live: Arabic title query `bibjson.title:المكتبات` returns 217 articles; `bibjson.title:<term> AND …` finds Arabic LIS articles. Query uses Arabic title terms (up to 6 `AND` terms), with a sequential `title OR keywords` fallback only when the AND result is empty. Transform reads title, author names, year, journal title, DOI (`bibjson.identifier` type `doi`), keywords and LCC subject terms. |
| Library of Congress catalog | `loc` | `https://id.loc.gov/search/?q=…&format=json` | Public id.loc.gov search (Atom-in-JSON records). Verified live: Arabic query `المكتبات` returns Arabic-language catalog records (titles/authors/places/years) with `id.loc.gov/resources/instances/…` links; `http:` links are upgraded to `https:`. Arabic query uses first + last key terms; if empty it retries once sequentially with the first term. |
| OpenLibrary | `openlibrary` | `https://openlibrary.org/search.json?q=…&limit=6&fields=…` | Public search API; no key. Verified live with Arabic: `q=المكتبات` returns 40 Arabic books (Arabic titles, authors, years, `/works/…` links). Arabic query uses first + last key terms with a sequential first-term fallback when empty. |
| OpenAlex | `openalex` | `https://api.openalex.org/works?search=…&per-page=8` | Free polite pool; no key configured. Keyless shared-IP budget can answer HTTP 429; the page treats that as a calm temporary provider error with a Retry link and still shows the other sources. |
| Crossref | `crossref` | `https://api.crossref.org/works?query=…&rows=6` | Public REST API; no key. |
| LCSH authorities | `lcsh` | `https://id.loc.gov/authorities/subjects/suggest/?q=…&count=5` | Public Library of Congress linked data suggest API. If id.loc.gov answers 429/5xx after retries, LCSH authority IDs are resolved from Wikidata `P244` (Library of Congress subject headings) claims for the same topic — using Arabic `wbsearchentities` for Arabic topics — and still link to `https://id.loc.gov/authorities/subjects/<id>`. |
| Wikidata | `wikidata` | `https://www.wikidata.org/w/api.php?action=wbsearchentities&…&language=ar\|en&format=json` | Public MediaWiki API; links point to `https://www.wikidata.org/wiki/<QID>`. For Arabic topics the search runs in Arabic (`language=ar&uselang=ar`, key term = last Arabic content word) and returns Arabic labels/descriptions; for other topics it uses English. |

### Verified unavailable / not added (kept as notes, not code)

Checked live during implementation (Dec 2026):

- **ARUC (الفهرس العربي الموحد)** — no public API (membership/subscription).
- **Dar Al-Manduma (دار المنظومة)** — paid subscription/membership, no public API.
- **VIAF** — returned HTTP 403.
- **ASJP** — home page works, `/en/subjects` returned 404; no usable public metadata endpoint.
- **Google Books API** — free keyless endpoint returned HTTP 429 (`Quota exceeded … Queries per day`); not added as a provider until a working free key/quota is available.
- **Z39.50** — not practical behind Cloudflare Workers egress (binary protocol / long-lived connections).
- **LOC LCSH Arabic subject suggest** — `https://id.loc.gov/authorities/subjects/suggest/?q=المكتبات` returns only the echoed query (`["المكتبات",[],[],[]]`), i.e. no Arabic-script LCSH headings through the suggest endpoint. The existing LCSH provider is kept for English topics + Wikidata P244 fallback; Arabic LOC catalog records are served by the verified `loc` provider above instead.

## Filters, citations, share link and plan

### Filters (all in the URL)

Query parameters: `year`, `type` (`paper` | `book` | `thesis` |
`unspecified`), `language` (`ar` | `en` | `fr` | `other` | `__none__`),
`venue` (exact venue text or `__none__`), `recent=5` (last 5 years), plus the
search context (`q`, `concept` or `tag`) and `lang`. The filter form is a plain
GET form (works without JavaScript). Options are built from the current
results; missing type/venue/language get an explicit **Unspecified** option
(`unspecified` / `__none__`). A filter value that is not valid for the current
result set is dropped instead of staying selected. `type=thesis` is supported
from OpenAlex/Crossref dissertation/thesis records. A zero-match filter shows
an explicit "No results match the current filters" message and a clear link.

### Citations per result

`buildResourceCitations` in `worker/src/lib/citation.ts` shares the same style
labels, languages and date helpers as the concept citation generator. It
formats the result itself (title, authors, year, journal/publisher, DOI or
URL). If authors, year, venue or link are missing, the citation shows a
localized bracket marker such as `[المؤلف غير متوفر]` / `[Author not
available]`, and the widget shows `Missing data: …`. BibTeX uses `@article`,
`@book`, `@phdthesis` or `@misc` and adds an `Incomplete data` note when
needed. Each of the six styles has a copy button handled by `web/preview.js`
(with a fallback for browsers without the clipboard API).

### Share link

The page renders a read-only URL (`data-research-share-url`) and a **Copy
search link** button (`data-research-share`). The URL includes `q`/`concept`/
`tag`, `lang`, and every active filter. Reopening it returns the same filtered
results from the same D1 cache.

### Suggested research plan

`buildPlan` in `worker/src/routes/research.ts` reads only the published
snapshot: it scores concepts by normalized label/tag/definition overlap with
the topic (plus the focus concept or tag concepts), shows up to five concepts
with their published definitions (falling back across ar/en/fr), and builds up
to six questions from real relations (`researchPlanQuestionRelation`), shared
tags (`researchPlanQuestionTag` / `researchPlanQuestionTagSingle`), and
deterministic comparison/definition fallbacks. With no matching published
concepts it renders an explicit empty message (`data-plan-empty`). No external
AI call is made.

## Arabic matching and normalization

`worker/src/lib/research.ts` implements Arabic-aware matching for the new
sources:

- Normalization `normalizeResearchText`: hamza/alef forms (`أ إ آ ٱ` → `ا`),
  alef maqsura (`ى` → `ي`), ta marbuta (`ة` → `ه`), tashkeel/tatweel removal,
  Arabic-Indic digits to ASCII, lowercasing, and removal of the definite
  article `ال` (plus `وال`/`فال` conjoined prefixes) from each token.
- Query terms come from the topic with Arabic/English/French stop words
  removed; DOAJ uses up to 6 title terms with `AND` (fallback `OR` on
  title/keywords), book sources use first+last key terms (with a sequential
  first-term fallback), and Wikidata Arabic uses the last key term.
- Arabic provider results are scored over normalized **title** (4 points),
  **subject headings/keywords** (3), **authors** (2) and **venue/description**
  (1). Results with zero relevance are filtered out when any result matches,
  then sorted by score, year desc, title. The same results are rendered in
  ar/en/fr with `dir="auto"` on titles/authors and RTL/LTR matching on Arabic
  descriptions.

## Request hygiene and service limits

- `User-Agent: SALGateResearch/1.0 (+https://sal-gate-api.mohammedtarek882.workers.dev/research)`
  on every outbound request.
- `Accept: application/json`; 6-second timeout per request via
  `AbortSignal.timeout(6000)`.
- **One external request at a time per search:** `collectResearch` chains all
  live fetches and background refreshes through one sequential promise queue;
  providers never run in parallel. Providers that need a fallback do that
  fallback sequentially too.
- HTTP 429/5xx: up to 2 quick retries per request. Very short `Retry-After`
  (≤ 2s) is honored; longer windows (OpenAlex hours, id.loc.gov's 5s shared
  egress limit) are not waited on and are reported calmly as a temporary
  provider error. Failed providers show a clear message and a Retry link;
  partial failure never hides working sources.
- Results are cached per provider/topic so normal visits do not hit the free
  services again (see below). Small page sizes: OpenAlex `per-page=8`,
  Crossref `rows=6`, OpenLibrary `limit=6`, DOAJ `pageSize=6`, Wikidata/LCSH
  `limit/count=5`; at most 4 authors kept per item.

## Cache: D1 tables `research_cache` (0012) + `research_cache_ext` (0013)

Migration `worker/db/migrations/0012_research_cache.sql` created the original
cache table (additive only). Migration
`worker/db/migrations/0013_research_cache_ext.sql` is **additive only** and
adds a companion table for the new providers (DOAJ and Library of Congress),
because 0012's `CHECK` constraint lists only the first five providers. No
existing table/data is modified or dropped.

- Cache key: `v2:<provider>:<normalized topic>` (lowercase, whitespace
  collapsed). Each provider is stored separately, already transformed into
  `{ "items": ResearchItem[] }`, alongside its `fetched_at` and `expires_at`.
- Storage: original five providers → `research_cache`; `doaj` and `loc` →
  `research_cache_ext`. All rows are read/written in D1 and served from our
  database.
- TTL: **7 days** (`RESEARCH_TTL_MS = 7 days`). Rows are only valid while
  `expires_at > now`.
- Fresh hit: served from D1, shown with `data-research-cache="cache"` and the
  stored `data-research-fetched`. Rows older than half their TTL trigger a
  background refresh via `ctx.waitUntil` (still sequential with any live
  fetch).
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
seven provider URLs and returns JSON in the real shapes (OpenAlex works,
Crossref message.items, OpenLibrary docs, LCSH JSON array, Wikidata search,
DOAJ results/bibjson, LOC id.loc.gov/search Atom-in-JSON). Fixtures exist for
English topics containing `information retrieval`, `cataloguing`, `metadata`
and `digital preservation`; topics containing `المكتبات` return Arabic
fixtures (DOAJ with an unrelated result to test filtering, LOC records,
OpenLibrary Arabic books, Wikidata Arabic item). Any other topic returns valid
empty responses. Topics containing `outage` return 503 for every provider;
topics containing `lcsherr` return 503 for LCSH and Wikidata only. In
production the fake is never used; the real `fetch` runs.

## Failure and empty states

- Empty: "No external results for this topic…" plus per-section empty notes
  (papers DOAJ/OpenAlex/Crossref, books OpenLibrary/Library of Congress/OpenAlex,
  classifications LCSH/Wikidata) — never a "coming soon" message.
- Provider down/429: "Could not fetch results from <Provider> right now." with
  the stale note if old data exists and a **Retry** link (`refresh=1`) that
  keeps the query/language/tag context.
- Partial outage: working providers still render normally.
- Short query (`q` shorter than 2 characters): a clear prompt to type at least
  two letters; no network call.
- Page responses use `Cache-Control: private, no-store`, and `/research` is in
  `run_worker_first` so the Worker renders it.

## Code map

- `worker/src/lib/research.ts` — provider URLs, transforms
  (`transformOpenAlex`, `transformCrossref`, `transformOpenLibrary`,
  `transformLcsh`, `transformWikidata`, `transformDoaj`, `transformLoc`,
  `transformProvider`), Arabic normalization/matching/ranking
  (`normalizeResearchText`, `scoreResearchItem`, `rankResearchItems`), D1
  cache read/write with TTL and background refresh, sequential
  `collectResearch`, `similarFromConcept`, `similarFromTag`,
  `similarFromQuery`, `conceptSearchTopic`. `ResearchItemKind` includes
  `thesis` (OpenAlex/Crossref dissertation types).
- `worker/src/lib/citation.ts` — `buildCitations` (concept) and
  `buildResourceCitations` (research results, six styles, missing-data flags).
- `worker/src/lib/research-fake.ts` — local fixtures, `fakeResearchFetch`,
  `resolveResearchFetcher`.
- `worker/src/routes/research.ts` — SSR page (AR/EN/FR), sections with
  `data-research-section`, `data-research-cache`, `data-research-fetched`,
  `data-provider-error` attributes used by tests, RTL/LTR handling, filter
  parsing/normalisation, share URL, citation widgets and `buildPlan`.
- `web/preview.js` — copy handlers for research citations and the share link;
  `web/preview.css` — filter, citation, share and plan styles.
- `worker/src/lib/i18n.ts` — all `research*` strings in Arabic, English and
  French.
- `worker/src/routes/living.ts` — concept page Research row
  (`id="pv-sec-research"`).
- `worker/src/lib/html.ts` — tag detail and `/tags` Research links
  (`data-tag-research`).
- `web/preview.css` — `.pv-research-*` styles (two-column grid ≥ 900px, single
  column on narrow screens).
- `worker/db/migrations/0012_research_cache.sql` — original cache table.
- `worker/db/migrations/0013_research_cache_ext.sql` — additive cache table
  for DOAJ and Library of Congress.

## Tests

`tests/research-source.test.mjs` (7 tests, no real network — runs against
`RESEARCH_FAKE=ok` in the local dev server) covers:

1. Direct search transform of OpenAlex/Crossref/OpenLibrary/LCSH/Wikidata
   payloads, live → cache → `refresh=1` transitions, ar/en/fr UI, short-query
   message.
2. Explicit empty state (and that empty payloads are cached, not errors).
3. Full outage (all seven provider errors + retry link that retries) and
   partial outage (LCSH/Wikidata fail while papers still render).
4. Concept page link `/research?concept=…`, concept research with similar
   topics from our data (shared tag), tag page and `/tags` Research links, tag
   research listing its concept.
5. Arabic DOAJ + Library of Congress transform and matching: normalized
   Arabic query (ة written as ه) matches titles, irrelevant DOAJ result is
   filtered, authors/years/DOIs/https LOC links/Wikidata RTL description
   render, live → D1 cache transition, same results in ar/en/fr UI, no errors.
6. Filters and share link: year, type (paper/book/thesis/unspecified),
   language (ar/en), venue (including `__none__`), last 5 years, invalid/old
   filter normalisation, zero-match state, and reopening the share URL gives
   the same filtered count and results.
7. Citations: all six styles on a real DOAJ item with author/journal/year/DOI,
   six copy buttons, explicit missing-author marker and note on a LOC item,
   and localized citation UI/markers in Arabic, English and French.

The full gate (`cd worker && npm test`) covers 157 tests; typecheck with
`cd worker && npm run typecheck`.

## Live verification (production)

Checked live on `https://sal-gate-api.mohammedtarek882.workers.dev` on
2026-12-16 (deployed version `fddd55c1-64b1-4c1d-ae08-3de99ef34885`, migration
0013 applied remotely).

### Topic: `تقنيات معالجة اللغة الطبيعية في المكتبات` (`lang=ar`, `refresh=1`)

Outcomes: DOAJ `live` 2, Crossref `live` 6, openlibrary `stale_error`
(HTTP 521 from OpenLibrary; the cached 1 Arabic book was still shown),
Wikidata `live` 4, LCSH `live` 1 (via Wikidata P244 fallback because id.loc.gov
answered 429 to the Cloudflare egress), LOC catalog `error` (HTTP 429 from
id.loc.gov, clear message + Retry link; verified 200 locally with Arabic
records), OpenAlex `error` (HTTP 429 free-budget window, calm temporary notice
+ Retry). The second call without `refresh=1` returned `cache,cache,cache`
from D1.

Real DOAJ items shown:

- **توظيف تقنيات معالجة اللغة الطبيعية (NLP) في تحليل المشاعر لآراء القراء
  باستخدام Orange Data Mining: دراسة تطبيقية لمراجعات كتب علوم المكتبات
  والمعلومات في LibraryThing.** — أحمد محمد علي عبد المختار — 2024 —
  المجلة المصرية لعلوم المعلومات — DOI
  [`10.21608/jesi.2024.303325.1133`](https://doi.org/10.21608/jesi.2024.303325.1133)
- **تقنيات معالجة اللغة الطبيعية لأغراض البحث والاسترجاع في مجال المكتبات
  والمعلومات** — مصطفى محمد ابراهيم يوسف الهلالي، أسامة القلش — 2024 —
  المجلة العربية الدولية لتكنولوجيا المعلومات والبيانات — DOI
  [`10.21608/aijtid.2024.289543.1091`](https://doi.org/10.21608/aijtid.2024.289543.1091)

Other live items on the same page:

- OpenLibrary: **علم المعلومات (مفاهيم تمهيدية-قضايا معلوماتية-تطبيقات تقنية)**
  — 2018 — <https://openlibrary.org/works/OL44317234W>
- LCSH: **المكتبات ومجتمع الميم** — `sh2006008543` —
  <https://id.loc.gov/authorities/subjects/sh2006008543>
- Wikidata (Arabic): **المكتبات** `Q68167963`، **المكتبات في الجزائر**
  `Q111905657`، **المكتبات ومجتمع الميم** `Q17064524`، **قائمة المكتبات
  كارنيجي في مدينة كانساس** `Q14689752`.

### Topic: `التكشيف والاستخلاص` (`lang=ar`, `refresh=1`)

DOAJ `live` 6 (e.g. **جودة المصطلحات التكشيفية وأثرها على دقة الإسترجاع** —
محمود الضوي — 2024 — DOI `10.21608/jslmf.2023.206813.1159`; **التكشيف الآلي
للدوريات العربية: مراجعة علمية** — محمود الضوي — 2023 — DOI
`10.21608/ijlis.2023.206801.1194`), Crossref `live` 5 (e.g. **التكشيف
والاستخلاص بين النظرية والتطبيق** — فردريك ويلفرد لانكستر، حشمت محمد علي قاسم
— 2001 — DOI `10.37183/0193-006-002-012`), Wikidata `live` 4 Arabic items;
second call served from D1 cache (`cache,cache,cache`). OpenAlex 429 and LOC
429 were shown as temporary provider errors; OpenLibrary briefly returned 521.

### Additions verification (deployed version `56eac62f-9f33-4c2f-8e0e-69457f19eb42`)

Topic `تقنيات معالجة اللغة الطبيعية في المكتبات` (`lang=ar`): 12 displayed
results (DOAJ 2, Crossref 6, OpenLibrary 1, LCSH 1, Wikidata 4; OpenAlex and
LOC catalog showed calm 429 notices).

- **Filters on real results:** `type=paper` → 6/12; `type=book` → 1/12;
  `type=thesis` → 0/12 with the explicit filter-empty state; `type=unspecified`
  → 5/12; `year=2024` → 2/12; `venue=__none__` → 6/12; `language=ar` → 12/12;
  `recent=5` → 6/12.
- **Real citation (DOAJ item, APA 7):** «احمد محمد علي عبد المختار (2024).
  توظيف تقنيات معالجة اللغة الطبيعية (NLP) في تحليل المشاعر لآراء القراء
  باستخدام Orange Data Mining: دراسة تطبيقية لمراجعات كتب علوم المكتبات
  والمعلومات في LibraryThing.. المجلة المصرية لعلوم المعلومات.
  https://doi.org/10.21608/jesi.2024.303325.1133» — and the same item in MLA 9,
  Chicago, Harvard, IEEE and BibTeX, with 6 copy buttons.
- **Share link:** `/research?q=…&lang=ar&year=2024&type=paper` reopened with
  summary `2/12` and the same two DOAJ 2024 articles.
- **Research plan (from our snapshot):** 5 concepts with real definitions
  (e.g. «تقنيات المكتبات» `SAL-CON-000297`, «معالجة اللغات الطبيعية»
  `SAL-CON-000281`, «علم المكتبات والمعلومات» `SAL-CON-000002`) and 6 real
  questions, e.g. «كيف ترتبط «تقنيات المكتبات» بـ«ميكنة المكتبات» من خلال
  علاقة أعم؟» and «ما الأسئلة البحثية التي يفتحها وسم «Digital» داخل «تقنيات
  المكتبات»؟».

### Screenshots

- `docs/screenshots/research-ar-1440.png` (1440 wide, full page, topic above,
  first citation expanded)
- `docs/screenshots/research-ar-390.png` (390 wide, full page, topic above,
  first citation expanded)

Both were captured after the live fetch. Checked with CDP: at 390 CSS px the
viewport is 390, `document.documentElement.scrollWidth` is 390 and no element
extends past the viewport (no horizontal overflow); at 1440 the same check
reports 1440 and no overflowing element.
