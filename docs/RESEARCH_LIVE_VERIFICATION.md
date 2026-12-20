# Research workspace — live verification (2026-12-20)

Base: `https://sal-gate-api.mohammedtarek882.workers.dev` · Worker version `194ebed2-170d-4bb5-901e-49ae4281a95a` · D1 migration `0017_research_projects.sql` applied remotely.

## Source tests (before code)
- Script: `scripts/test-research-sources.mjs` → `docs/research-sources.json` + `docs/RESEARCH_SOURCES.md`.
- 22 sources tested on 5 checks each.
- 11 machine-usable: openalex, crossref, doaj, openaire, qspace, ust, toubkal, ndltd, archive, thesesfr, openlibrary.
- 6 external-link-only (bottom section): al-idrisi, theses-algerie, asjp, zagazig, aco, doab.
- 5 excluded and never shown: scientigate, iasj, shamaa, eulc, bibalex.

## Live run — acceptance topic
Topic: «تقييم استخدام النماذج اللغوية الكبيرة في إنشاء البيانات الوصفية وفق معيار MARC21 بالمكتبات الجامعية»
Project: `RP-202612-EAGX` (test account `research-live-…@example.com`).

- Guest `GET /research` → 200; home + Explore nav contain `/research`; `POST /api/research/chat` without session → 401 `auth_required`; guest `GET /research?project=…` → 401 sign-in page.
- Dialogue: topic → 3 questions → answers → 3 narrower topics (choices) → chosen topic → `done`.
- Concepts from the live SAL Gate snapshot (5):
  - SAL-CON-000279 الذكاء الاصطناعي / Artificial Intelligence (AI) / Intelligence artificielle (IA)
  - SAL-CON-000467 نموذج لغوي كبير / Large Language Model / Grand modèle de langage
  - SAL-CON-000060 الفهرسة الوصفية / Descriptive Cataloguing / Catalogage descriptif
  - SAL-CON-000083 مارك 21 / MARC 21 / MARC 21
  - SAL-CON-000155 البيانات الوصفية / Metadata / Métadonnées
- Literature: **34 real records** from live providers, fetched in 4.2 s:
  - Arabic first: **9** Arabic, 17 English, 5 French, 3 other.
  - By source: DOAJ 5, Internet Archive 8, OpenAIRE 3, QSpace 3, NDLTD 4, Crossref 6, theses.fr 5.
  - Top Arabic rows include «تقييم جودة البيانات الوصفية بالمجلات العلمية الصادرة عن الجامعات الليبية» (DOAJ 2026), «افتتاحية العدد: تقنين ميلفل ديوى فى الفهرسة الوصفية» (DOAJ 2018), «محاكاة القصيدة العربية القديمة عبر النماذج اللغوية الكبرى للذكاء الاصطناعي» (DOAJ 2025), «نموذج البيانات الوصفية للصور الفوتوغرافية» و«موسوعة الفهرسة الوصفية للمكتبات» (Internet Archive).
  - Page 1 shows 10 records with "load more"; language filter, abstract-on-request (`<details>`), memory controls and reproducibility log render.
  - External-link section renders last, with the 6 usable external-only sources; excluded sources absent.
- Browser check (headless Edge, live): ar/en/fr desktop 1440; mobile 390px Arabic and English with `scrollWidth = clientWidth = 390` (no horizontal scroll); Research mode button active on `/assistant?mode=research`.
- Screenshots in `docs/screenshots/`: `research-workspace-{ar,en,fr}-light-1440.png`, `research-workspace-{ar,en}-light-390.png` + focused mobile shots, `research-home-ar-light-1440.png`, `research-assistant-mode-ar-light-1440.png`.

## Provider states in the live run
- Record rows kept: doaj 5, archive 8, openaire 3, qspace 3, ndltd 4, crossref 6, thesesfr 5.
- OpenAlex: HTTP 429 (free daily budget exhausted for the Worker egress at test time); shown as a provider error notice, no records invented.
- Open Library, UST Yemen, Toubkal: answered but returned no rows passing the relevance gate for this topic.

## Tests
- `npm run typecheck`: green.
- `npm test`: 194 passed, 0 failed (suite includes the new `tests/research-workspace.test.mjs`).
- Two unrelated pre-existing flakes were seen once each during development (glossary slug 409, visitor-accounts tampered-cookie check); both passed on rerun.

## Known gaps
- Arabic scholarly recall for this niche topic is thin in free sources: 9 of 34 live rows are Arabic (DOAJ Arabic title pass + Internet Archive Arabic books). Arabic-first ordering is implemented and tested.
- OpenAlex free daily limit can block rows (HTTP 429); cached rows return once fetched.
- DSpace repositories (QSpace/UST/Toubkal) match loosely; the relevance gate drops off-topic rows, so UST/Toubkal contributed 0 rows for this topic.
- theses.fr and Open Library have no Arabic coverage.
- The legacy public `/research?q=` search is kept as before; the new project workspace, memory and API need an account.
- Deferred and stored as placeholders only (not built): Literature Screening, Evidence Graph, Methodology Advisor.
