# Research sources — test log

Script: `scripts/test-research-sources.mjs` · Raw machine report: `docs/research-sources.json`
Test date: 2026-12-20. Query used: `البيانات الوصفية` (Arabic) and `metadata libraries` (English fallback).

Each source is tested on 5 checks: **Arabic search** (a real Arabic query returns Arabic records), **author/year/entity** (at least one record has author + year + venue), **stable link** (a record link resolves), **no-login access** (endpoint answers without registration), **machine-readable** (JSON/OAI parsed into records).

## Machine-readable sources (14 working of 18 tested)

`machine_working`: all 5 checks pass. `machine_usable`: usable with the relevance gate (includes French-only `thesesfr`). `machine_partial`: some checks pass (e.g. Arabic search fails or link check flaps).

| Source | Kind / endpoint | Arabic search | Author/year | Stable link | No login | Machine-readable | Records (Arabic) | Terms of use |
|---|---|---|---|---|---|---|---|---|
| OpenAlex (`openalex`) | CC0 / free public API, polite pool, no key | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| Crossref (`crossref`) | free public REST API, polite pool, no key | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (4) | Free public API/REST, no key, no registration |
| DOAJ (`doaj`) | free public API (CC BY-SA data), no key | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| OpenAIRE (`openaire`) | free public API, no key | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| QSpace (Qatar University) (`qspace`) | DSpace 7 REST API, free, no registration | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| UST Yemen Repository (`ust`) | DSpace 7 REST API, free, no registration | ✗ | ✗ | ✗ | ✗ | ✗ | 0 (0) | Free public API/REST, no key, no registration |
| Toubkal (IMIST Morocco) (`toubkal`) | DSpace 7 REST API, free, no registration | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| An-Najah Repository (`najah`) | DSpace 7 REST API, free, no registration | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (4) | Free public API/REST, no key, no registration |
| AUB ScholarWorks (`aub`) | DSpace 7 REST API, free, no registration | ✓ | ✓ | ✓ | ✓ | ✓ | 4 (4) | Free public API/REST, no key, no registration |
| Tlemcen DSpace (`tlemcen`) | DSpace 7 REST API, free, no registration | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| Batna DSpace (`batna`) | DSpace 7 REST API, free, no registration | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| Annaba DSpace (`annaba`) | DSpace 7 REST API, free, no registration | ✓ | ✓ | ✗ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| Chlef DSpace (`chlef`) | DSpace 7 REST API, free, no registration | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| Tiaret DSpace (`tiaret`) | DSpace 7 REST API, free, no registration | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| NDLTD Union Catalog (`ndltd`) | free public API/OAI-PMH, no key | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| Internet Archive (`archive`) | free public advanced search API, no key | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| theses.fr (`thesesfr`) | free public API, no key | ✗ | ✓ | ✓ | ✓ | ✓ | 0 (0) | Free public API/REST, no key, no registration |
| Open Library (`openlibrary`) | free public API, no key | ✗ | ✓ | ✗ | ✓ | ✓ | 0 (0) | Free public API/REST, no key, no registration |

Machine IDs — working (14): `openalex`, `crossref`, `doaj`, `openaire`, `qspace`, `toubkal`, `najah`, `aub`, `tlemcen`, `batna`, `chlef`, `tiaret`, `ndltd`, `archive`.
Usable with gate (15): `openalex`, `crossref`, `doaj`, `openaire`, `qspace`, `toubkal`, `najah`, `aub`, `tlemcen`, `batna`, `chlef`, `tiaret`, `ndltd`, `archive`, `thesesfr`.
With Arabic records (15): `openalex`, `crossref`, `doaj`, `openaire`, `qspace`, `toubkal`, `najah`, `aub`, `tlemcen`, `batna`, `annaba`, `chlef`, `tiaret`, `ndltd`, `archive`.
Partial (3): `annaba`, `thesesfr`, `openlibrary`.

New Arabic repositories added in this batch (all DSpace 7 REST, verified in the script and tested with fixtures in `tests/research-workspace.test.mjs`):

- An-Najah Repository (`najah`) — https://repository.najah.edu/server/api/discover/search/objects?query=%D8%A7%D9%84%D8%A8%D9%8A%D8%A7%D9%86%D8%A7%D8%AA%20%D8%A7%D9%84%D9%88%D8%B5%D9%81%D9%8A%D8%A9&size=5 — status 200, records 5 (Arabic 4).
- AUB ScholarWorks (`aub`) — https://scholarworks.aub.edu.lb/server/api/discover/search/objects?query=%D8%A7%D9%84%D8%A8%D9%8A%D8%A7%D9%86%D8%A7%D8%AA%20%D8%A7%D9%84%D9%88%D8%B5%D9%81%D9%8A%D8%A9&size=5 — status 200, records 4 (Arabic 4).
- Tlemcen DSpace (`tlemcen`) — https://dspace.univ-tlemcen.dz/server/api/discover/search/objects?query=%D8%A7%D9%84%D8%A8%D9%8A%D8%A7%D9%86%D8%A7%D8%AA%20%D8%A7%D9%84%D9%88%D8%B5%D9%81%D9%8A%D8%A9&size=5 — status 200, records 5 (Arabic 5).
- Batna DSpace (`batna`) — https://dspace.univ-batna.dz/server/api/discover/search/objects?query=%D8%A7%D9%84%D8%A8%D9%8A%D8%A7%D9%86%D8%A7%D8%AA%20%D8%A7%D9%84%D9%88%D8%B5%D9%81%D9%8A%D8%A9&size=5 — status 200, records 5 (Arabic 5).
- Annaba DSpace (`annaba`) — https://dspace.univ-annaba.dz/server/api/discover/search/objects?query=%D8%A7%D9%84%D8%A8%D9%8A%D8%A7%D9%86%D8%A7%D8%AA%20%D8%A7%D9%84%D9%88%D8%B5%D9%81%D9%8A%D8%A9&size=5 — status 200, records 5 (Arabic 5).
- Chlef DSpace (`chlef`) — https://dspace.univ-chlef.dz/server/api/discover/search/objects?query=%D8%A7%D9%84%D8%A8%D9%8A%D8%A7%D9%86%D8%A7%D8%AA%20%D8%A7%D9%84%D9%88%D8%B5%D9%81%D9%8A%D8%A9&size=5 — status 200, records 5 (Arabic 5).
- Tiaret DSpace (`tiaret`) — https://dspace.univ-tiaret.dz/server/api/discover/search/objects?query=%D8%A7%D9%84%D8%A8%D9%8A%D8%A7%D9%86%D8%A7%D8%AA%20%D8%A7%D9%84%D9%88%D8%B5%D9%81%D9%8A%D8%A9&size=5 — status 200, records 5 (Arabic 5).

Notes:
- `thesesfr` is French-only: no Arabic records. It is used only as a secondary English/French source and is never claimed as Arabic.
- `openlibrary` (Open Library) works only in English fallback; Arabic returns 0 rows; it is not counted as an Arabic source.
- `ust` (UST Yemen) and `annaba` flap on handle pages from the test machine; the Worker keeps them in the registry with the browser-compatible User-Agent and retries. `annaba` keeps partial status (Arabic search works, link check can time out).
- LCSH (`id.loc.gov`) and Wikidata are not literature providers: they feed the terminology/concept map only.

## External search links only (11 pages answer in the script; 6 are shown in the app)

Shown in the app bottom section, never mixed with results:

| Source | Public search page | Notes |
|---|---|---|
| Al-Idrisi (Academic Search Engine) | `https://academicssearchengine.com/en/?q=QUERY` | HTML only, no machine API found; `machine_readable` = false |
| Thèses-Algérie | `https://theses-algerie.com/?q=QUERY` | HTML only, no machine API found; `machine_readable` = false |
| ASJP (Algerian Scientific Journal Platform) | `https://asjp.cerist.dz/en/advancedResearch?q=QUERY` | HTML only, no machine API found; `machine_readable` = false |
| Zagazig University publications | `https://publications.zu.edu.eg/?q=QUERY` | HTML only, no machine API found; `machine_readable` = false |
| Arabic Collections Online (ACO) | `https://aco.dlib.nyu.edu/search?q=QUERY` | HTML only, no machine API found; `machine_readable` = false |
| DOAB (Directory of Open Access Books) | `https://doabooks.org/search?q=QUERY` | HTML only, no machine API found; `machine_readable` = false |

Probe-OK HTML pages **not** enabled in the app (kept out of results and external list because search is unstable/unauthorized for reuse, no machine API):

- ScientiGate (`scientigate`) — status 200, `machine_readable` = false; not shown in the app.
- IASJ (Iraqi Academic Scientific Journals) (`iasj`) — status 0, `machine_readable` = false; not shown in the app.
- Shamaa (Arab Educational Information Network) (`shamaa`) — status 200, `machine_readable` = false; not shown in the app.
- EULC (Egyptian Universities Libraries Consortium) (`eulc`) — status 500, `machine_readable` = false; not shown in the app.
- Bibliotheca Alexandrina catalog (`bibalex`) — status 200, `machine_readable` = false; not shown in the app.

## Excluded (failed tests — not shown anywhere in the app) — 3

| Source | Reason |
|---|---|
| UST Yemen Repository | fetch failed (status 0) |
| IASJ (Iraqi Academic Scientific Journals) | fetch failed (status 0) |
| EULC (Egyptian Universities Libraries Consortium) | HTTP 500 (status 500) |

## Limits
- 50 subrequest limit per Worker invocation: literature fetch is split per provider with D1 cache (7 days) and bounded page sizes (5–8 records per provider per run), with a 24 s total budget.
- No paid API, no key, no registration used.
- Every record shown must carry a real `source` and record link from the provider; failed sources are not in the registry.
- OpenAlex free daily limit returns HTTP 429; the Worker stores a cooldown in D1 (`research_provider_cooldown`, 0018) and skips calls until it expires, then retries automatically.
