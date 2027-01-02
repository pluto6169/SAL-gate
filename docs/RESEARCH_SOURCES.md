# Research sources — test log

Script: `scripts/test-research-sources.mjs` · Raw machine report: `docs/research-sources.json`
Test date: 2027-01-02. Query used: `البيانات الوصفية` (Arabic) and `metadata libraries` (English fallback).

Each source is tested on 5 checks: **Arabic search** (a real Arabic query returns Arabic records), **author/year/entity** (at least one record has author + year + venue), **stable link** (a record link resolves), **no-login access** (endpoint answers without registration), **machine-readable** (JSON/OAI parsed into records).

## Summary (this run)

- Sources tested: **35**.
- `machine_working` (all 5 checks pass): **18**.
- `machine_usable` (usable with the relevance gate): **20** (adds French-only `thesesfr` and English-fallback `openlibrary`).
- Machine sources with Arabic records: **20**.
- `machine_partial`: **6** (`toubkal`, `annaba`, `arabou`, `tindouf`, `thesesfr`, `openlibrary`).
- `flaky_registered`: **`ust`, `tlemcen`** — verified earlier, kept in the app registry with retries; when the test machine network times out they are reported partial/flaky, not excluded.
- `excluded` (failed checks, not shown in the app): **2** (`iasj`, `eulc`).
- External search links answering: **9**; shown in the app: **6**.
- New sources added to the app in this batch: **4** (`sba`, `setif2`, `boumerdes`, `adu`).
- New candidates tested and not enabled: **2** (`arabou`, `tindouf`).

## Machine-readable sources

| Source | Kind / endpoint | Arabic search | Author/year | Stable link | No login | Machine-readable | Records (Arabic) | Terms of use |
|---|---|---|---|---|---|---|---|---|
| OpenAlex (`openalex`) | CC0 / free public API, polite pool, no key | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| Crossref (`crossref`) | free public REST API, polite pool, no key | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (4) | Free public API/REST, no key, no registration |
| DOAJ (`doaj`) | free public API (CC BY-SA data), no key | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| OpenAIRE (`openaire`) | free public API, no key | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| QSpace (Qatar University) (`qspace`) | DSpace 7 REST API, free, no registration | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| UST Yemen Repository (`ust`) | DSpace 7 REST API, free, no registration | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| Toubkal (IMIST Morocco) (`toubkal`) | DSpace 7 REST API, free, no registration | ✓ | ✓ | ✗ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| An-Najah Repository (`najah`) | DSpace 7 REST API, free, no registration | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (4) | Free public API/REST, no key, no registration |
| AUB ScholarWorks (`aub`) | DSpace 7 REST API, free, no registration | ✓ | ✓ | ✓ | ✓ | ✓ | 4 (4) | Free public API/REST, no key, no registration |
| Tlemcen DSpace (`tlemcen`) | DSpace 7 REST API, free, no registration | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| Batna DSpace (`batna`) | DSpace 7 REST API, free, no registration | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| Annaba DSpace (`annaba`) | DSpace 7 REST API, free, no registration | ✓ | ✓ | ✗ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| Chlef DSpace (`chlef`) | DSpace 7 REST API, free, no registration | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| Tiaret DSpace (`tiaret`) | DSpace 7 REST API, free, no registration | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| SBA DSpace — Sidi Bel Abbès (`sba`) | DSpace 7 REST API, free, no registration | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| Setif2 DSpace — Sétif 2 (`setif2`) | DSpace 7 REST API, free, no registration | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| Boumerdes DSpace (`boumerdes`) | DSpace 7 REST API, free, no registration | ✓ | ✓ | ✓ | ✓ | ✓ | 2 (2) | Free public API/REST, no key, no registration |
| Abu Dhabi University Repository (`adu`) | DSpace 7 REST API, free, no registration | ✓ | ✓ | ✓ | ✓ | ✓ | 1 (1) | Free public API/REST, no key, no registration |
| NDLTD Union Catalog (`ndltd`) | free public API/OAI-PMH, no key | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (5) | Free public API/REST, no key, no registration |
| Internet Archive (`archive`) | free public advanced search API, no key | ✓ | ✓ | ✓ | ✓ | ✓ | 5 (3) | Free public API/REST, no key, no registration |
| theses.fr (`thesesfr`) | free public API, no key | ✗ | ✓ | ✓ | ✓ | ✓ | 0 (0) | Free public API/REST, no key, no registration |
| Open Library (`openlibrary`) | free public API, no key | ✗ | ✓ | ✓ | ✓ | ✓ | 0 (0) | Free public API/REST, no key, no registration |
| Arab Open University R-Gate (`arabou`) | DSpace 7 REST API, free, no registration | ✗ | ✗ | ✗ | ✓ | ✓ | 0 (0) | Free public API/REST, no key, no registration |
| Tindouf DSpace (`tindouf`) | DSpace 7 REST API, free, no registration | ✗ | ✓ | ✓ | ✓ | ✓ | 1 (0) | Free public API/REST, no key, no registration |

Machine IDs — working (18): `openalex`, `crossref`, `doaj`, `openaire`, `qspace`, `ust`, `najah`, `aub`, `tlemcen`, `batna`, `chlef`, `tiaret`, `sba`, `setif2`, `boumerdes`, `adu`, `ndltd`, `archive`.
Usable with gate (20): `openalex`, `crossref`, `doaj`, `openaire`, `qspace`, `ust`, `najah`, `aub`, `tlemcen`, `batna`, `chlef`, `tiaret`, `sba`, `setif2`, `boumerdes`, `adu`, `ndltd`, `archive`, `thesesfr`, `openlibrary`.
With Arabic records (20): `openalex`, `crossref`, `doaj`, `openaire`, `qspace`, `ust`, `toubkal`, `najah`, `aub`, `tlemcen`, `batna`, `annaba`, `chlef`, `tiaret`, `sba`, `setif2`, `boumerdes`, `adu`, `ndltd`, `archive`.
Partial (6): `toubkal`, `annaba`, `arabou`, `tindouf`, `thesesfr`, `openlibrary`.
Excluded (2): `iasj`, `eulc`.

## New Arabic repositories added in this batch

All are DSpace 7 REST, pass the 5 checks in `scripts/test-research-sources.mjs`, and are wired in the app and fake fixtures:

- SBA DSpace — Sidi Bel Abbès (`sba`) — https://dspace.univ-sba.dz — status 200, records 5 (Arabic 5).
- Setif2 DSpace — Sétif 2 (`setif2`) — https://dspace.univ-setif2.dz — status 200, records 5 (Arabic 5).
- Boumerdes DSpace (`boumerdes`) — https://dspace.univ-boumerdes.dz — status 200, records 2 (Arabic 2).
- Abu Dhabi University Repository (`adu`) — https://repository.adu.ac.ae — status 200, records 1 (Arabic 1).

Tested and **not** enabled in the app:

- Arab Open University R-Gate (`arabou`) — https://r-gate.arabou.edu.kw — status 200, 0 Arabic metadata rows; partial, not shown.
- Tindouf DSpace (`tindouf`) — https://dspace.univ-tindouf.dz — status 200, 1 record (0 Arabic); partial, not shown.

Other candidates tested this round, still not enabled: Ain Shams Scholar (`research.asu.edu.eg`, unreachable), Yarmouk (404), Birzeit FADA (403), Khartoum (unreachable/500), Thèses.tn (unreachable), QNL Manara (202 HTML only), ADOAJ (HTML only), KAU journals OAI (works but no search API), Shamaa / EULC / Bibliotheca Alexandrina (HTML or no machine API), Effat / AUS (403), KAUST (anti-bot), KAU repository (DNS fails). Failed or unauthorized sources are never shown in results.

## Diagnosis: UST Yemen and Toubkal relevance-filter zeros

- DSpace/Solr treats unquoted Arabic queries as OR terms and alternates them; a bare word like `الفهرسة` on UST returned 0, while unquoted metadata on Toubkal returned unrelated GIS rows at the top. The strict relevance gate then dropped those rows, so both showed 0.
- Fix: one combined quoted OR query per DSpace repository (`("البيانات الوصفية" OR "الفهرسة" OR "مارك 21" OR "MARC21")`), `size=10`, plus targeted Arabic passes. In the script both repositories now return Arabic records (UST 5/5; Toubkal 5/5).
- In the live MARC21 topic both still return **0 relevant rows** because their metadata/MARC-titled Arabic collections do not contain on-topic titles; this is a genuine absence after the query fix, not a fetch failure. The relevance gate was not relaxed to force records in.

## Arabic search paths added to existing sources

- **DOAJ**: up to 4 targeted Arabic passes with `pageSize=10` (preferred terms: `الفهرسة`, `الفهرسة الوصفية`, `مارك 21`, `البيانات الوصفية`, `الميتاداتا`, `فهارس`, `رؤوس الموضوعات`, `الوصف الببليوجرافي`, `الذكاء الاصطناعي`, `النماذج اللغوية الكبيرة`).
- **Crossref**: up to 2 targeted Arabic passes with `rows=8`.
- **OpenAIRE**: up to 3 targeted Arabic passes with `size=10`, plus the full Arabic topic string if needed.
- **Internet Archive**: up to 4 quoted Arabic passes with `rows=20` and Arabic language filter (`language:Arabic OR ara OR ar`).
- **NDLTD**: up to 2 targeted Arabic passes with page size 10.
- **DSpace repositories (all 14)**: combined quoted OR query plus targeted Arabic passes, `size=10`.
- Legacy provider calls and added providers now run in parallel (concurrency 5) within the 26 s budget; live MARC21 runtime is about 6–9 s.
- Language count fix: DOAJ journals whose journal language is `ar` no longer make English-titled articles count as Arabic (`normalizeWorkLanguage` now checks title/language of the article).

## Relevance filter changes (Arabic-aware)

- `TopicAnalysis.libraryContext` marks topics about libraries/repositories; in that context bare `البيانات الوصفية` is ambiguous and needs library/cataloguing evidence.
- Removed generic false-positive context words (`خدمات`, `معلومات`, `دوريات`, `كتاب`, bare `archive`, `public`, `service`, `تصنيف` alone, `موضوعات` alone, `authorit`, and `rda` without a word boundary which matched "toward").
- Added safe combinations: metadata + cataloguing/MARC together pass; compact matching handles `مارك21` / `MARC 21`; target phrases such as `فهرسة وتصنيف` are accepted.
- Live local counts after tightening (real network, caches cleared):
  - **MARC21 topic**: before this batch **5 Arabic / 25 total** (user-cited baseline 13/38 from production); after **53 Arabic / 74 total** in 6.4 s.
  - **«الذكاء الاصطناعي في المكتبات الجامعية»**: before **38 Arabic / 66 total** (old gate kept off-topic AI records); after **11 Arabic / 30 total** in 6.0 s — all 11 are library/AI records; off-topic AI (eye-diagnosis engineering thesis, Jordan corruption article) were removed.
- Missing relevant rows such as `نموذج البيانات الوصفية للنقوش` and inscription metadata are dropped only when they have no library/cataloguing context; metadata-quality + cataloguing studies stay.

## External search links only (9 pages answer in the script; 6 are shown in the app)

Shown in the app bottom section, never mixed with results:

| Source | Public search page | Notes |
|---|---|---|
| Al-Idrisi (Academic Search Engine) | `https://academicssearchengine.com/en/?q=QUERY` | HTML only, no machine API found; `machine_readable` = false |
| Thèses-Algérie | `https://theses-algerie.com/?q=QUERY` | HTML only, no machine API found; `machine_readable` = false |
| ASJP (Algerian Scientific Journal Platform) | `https://asjp.cerist.dz/en/advancedResearch?q=QUERY` | HTML only, no machine API found; `machine_readable` = false |
| Zagazig University publications | `https://publications.zu.edu.eg/?q=QUERY` | HTML only, no machine API found; `machine_readable` = false |
| Arabic Collections Online (ACO) | `https://aco.dlib.nyu.edu/search?q=QUERY` | HTML only, no machine API found; `machine_readable` = false |
| DOAB (Directory of Open Access Books) | `https://doabooks.org/search?q=QUERY` | HTML only, no machine API found; `machine_readable` = false |

Other HTML pages answering in the script but **not** enabled in the app (unstable or unauthorized for reuse): ScientiGate (`scientigate`), Shamaa (`shamaa`), Bibliotheca Alexandrina (`bibalex`). Not shown in the app.

## Excluded (failed tests — not shown anywhere in the app) — 2

| Source | Reason |
|---|---|
| IASJ (Iraqi Academic Scientific Journals) | fetch failed (status 0) |
| EULC (Egyptian Universities Libraries Consortium) | HTTP 500 (status 500) |

Note: `tlemcen` timed out on the test machine network during part of this batch (`fetch failed`). It is registered and treated as **flaky like UST**: when reachable it passes all 5 checks (last run: 5/5 Arabic), and when the network drops it is reported in `machine_partial` / `flaky_registered`, never silently marked excluded. `toubkal` and `annaba` link checks flap from the test machine; they stay registered with browser User-Agent and retries.

## OpenAlex cooldown

- A single HTTP 429 now sets a cooldown in D1 (`research_provider_cooldown`, migration 0018) instead of repeated calls.
- `cooldownUntilFromError` parses `Retry-After` in seconds or as an HTTP date; if absent it falls back to next 00:00 UTC (minimum 5 s from now).
- While cooling, no external OpenAlex request is made: cached records are served as stale/skipped, otherwise the provider is skipped without a user-visible error.
- When the cooldown expires, the next call retries automatically and clears the cooldown on success.

## Limits

- 50 subrequest limit per Worker invocation: literature fetch is split per provider with D1 cache (7 days) and bounded page sizes (DOAJ 10, Crossref 8, OpenAIRE 10, Archive 20, NDLTD 10, DSpace 10), with a 26 s total budget.
- No paid API, no key, no registration used.
- Every record shown must carry a real `source` and record link from the provider; failed sources are not in the registry.
- `thesesfr` is French-only: no Arabic records. `openlibrary` works only in English fallback. Neither is counted as an Arabic source in live claims.

## Tests

- `npm --prefix worker run typecheck`: green.
- `npm test` (worker): **313 passed, 0 failed** (10 atlas snapshots + 303 suite tests), unchanged from the pre-batch baseline of **313 passed**.
