# Research sources — test log (before implementation)

Script: `scripts/test-research-sources.mjs` · Raw machine report: `docs/research-sources.json`
Test date: run `node scripts/test-research-sources.mjs` to refresh. Query used: `البيانات الوصفية` (Arabic) and `metadata libraries` (English fallback).

Each source is tested on 5 checks: **Arabic search** (a real Arabic query returns Arabic records), **author/year/entity** (at least one record has author + year + venue), **stable link** (a record link resolves), **no-login access** (endpoint answers without registration), **machine-readable** (JSON/OAI parsed into records).

## Working machine-readable sources (11 / 22 tested — `machine_usable` in JSON)

| Source | Arabic search | Author/year/entity | Stable link | No login | Machine-readable | Terms of use |
|---|---|---|---|---|---|---|
| OpenAlex (`api.openalex.org`) | ✓ | ✓ | ✓ | ✓ | ✓ JSON | CC0 data, free public API, polite pool, no key |
| Crossref (`api.crossref.org`) | ✓ | ✓ | ✓ | ✓ | ✓ JSON | Free public REST API, polite pool, no key |
| DOAJ (`doaj.org/api`) | ✓ | ✓ | ✓ | ✓ | ✓ JSON | Free public API, CC BY-SA data, no key |
| OpenAIRE (`api.openaire.eu`) | ✓ | ✓ | ✓ | ✓ | ✓ JSON | Free public API, no key |
| QSpace — Qatar University (`qspace.qu.edu.qa`) | ✓ | ✓ | ✓ | ✓ | ✓ DSpace REST JSON | Public repository, DSpace 7 REST, no registration |
| UST Yemen (`repository.ust.edu.ye`) | ✓ | ✓ | ✓ | ✓ | ✓ DSpace REST JSON | Public repository, DSpace 7 REST, no registration |
| Toubkal — IMIST Morocco (`toubkal.imist.ma`) | ✓ | ✓ | ✓ | ✓ | ✓ DSpace REST JSON | Public repository, DSpace 7 REST, no registration |
| NDLTD (`search.ndltd.org/api`) | ✓ | ✓ | ✓ | ✓ | ✓ JSON (+ OAI-PMH) | Free public API, no key |
| Internet Archive (`archive.org/advancedsearch.php`) | ✓ | ✓ | ✓ | ✓ | ✓ JSON | Free public API, no key |
| theses.fr (`theses.fr/api/v1`) | ✗ (French only) | ✓ (EN) | ✓ | ✓ | ✓ JSON | Free public API, no key. English fallback works; no Arabic records |
| Open Library (`openlibrary.org/search.json`) | ✗ (Arabic returns 0) | ✓ (EN) | ✓ | ✓ | ✓ JSON | Free public API, no key. English fallback works |

Notes:
- theses.fr and Open Library have no Arabic coverage for this query. They are used only as secondary English-language sources, never claimed as Arabic sources.
- OAI-PMH was checked separately: NDLTD OAI Identify works; UST Yemen / Toubkal OAI endpoints failed, so DSpace REST is the machine interface used.
- LCSH (`id.loc.gov`) and Wikidata are not literature providers: they feed the terminology/concept map only.

## External search links only (6 usable, shown at the bottom, never mixed with results)

| Source | Public search page | Notes |
|---|---|---|
| Al-Idrisi | `https://academicssearchengine.com/en/?ald_q=QUERY&ald_src=t` | HTML only, no API found |
| Thèses-Algérie | `https://theses-algerie.com/?q=QUERY` | HTML/JS only |
| ASJP | `https://asjp.cerist.dz/en/advancedResearch` | HTML only, 11 MB page, no API found |
| Zagazig University | `https://publications.zu.edu.eg/` | HTML only |
| Arabic Collections Online (ACO) | `https://aco.dlib.nyu.edu/searchcollections` | HTML only |
| DOAB | `https://doabooks.org/search?q=QUERY` | HTML only for keyword search |

## Excluded (failed tests — not shown anywhere in the app)

| Source | Reason |
|---|---|
| ScientiGate | fetch failed (connection refused / unreachable) |
| IASJ | fetch failed (site unreachable from test runner) |
| Shamaa | main site answers, search returns 502 |
| EULC | search page returns HTTP 500 / fetch failure |
| Bibliotheca Alexandrina OPAC | timeout / 503 on repeated runs |

## Limits
- 50 subrequest limit per Worker invocation: literature fetch is split per provider with D1 cache (7 days) and bounded page sizes (5–8 records per provider per run).
- No paid API, no key, no registration used.
- Every record shown must carry a real `source` and record link from the provider; failed sources are not in the registry.
