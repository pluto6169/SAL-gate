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
## Advanced batch — Literature Screening, Evidence Graph, Methodology Advisor (same day, later deploy)

Deployed Worker version `74ea104e-3387-4efe-ad16-99ee99266bcf`. No new D1 migration was needed (new data lives in `research_projects.data_json`; old projects are normalized on read, nothing is deleted). Live project: `RP-202612-UL30`.

### Literature Screening
- States saved in the project (D1) through `POST /api/research/project` with `action=screening_decision` (account + CSRF): relevant, not_relevant, maybe_relevant, duplicate, full_text_needed.
- Live API: relevant 200 · not_relevant without reason 400 `exclusion_reason_required` · not_relevant with list reason + note 200 · full_text_needed 200 then relevant 200 recorded at stage `full_text` with history `[full_text_needed/title_abstract, relevant/full_text]` · maybe_relevant 200 · duplicate 200 · free-text reason 200 · wrong CSRF token 403 · guest 401.
- Live page counts: relevant 2 · not_relevant 2 · maybe_relevant 1 · duplicate 1 · full_text_needed 0 · unscreened 32 (38 total). Status chips filter correctly: `?status=relevant` → the 2 expected records, `?status=maybe_relevant` → 1, `?status=not_relevant` → 2.
- Every record shows the 5 status controls (Relevant / Maybe Relevant / Duplicate / Full Text Needed / Not Relevant); Not Relevant opens a reason list (8 options) + note field. After a full-text decision the record shows the stage, date, reason, note and decision count.
- Research Memory shows a screening decisions log (6 entries on the live project) with status, stage, date, reason/note and history; 7 screening edits in memory.
- PRISMA was not built (left for a later batch, per instruction).

### Research Evidence Graph
- Live graph for the project: **200 nodes / 264 edges**, **0 nodes or edges missing source or reason**, built only from the project and the published SAL Gate snapshot.
  - topic 1 · concepts 5 · subjects 78 (published SAL Gate relations) · articles 38 (real fetched records) · authors 56 · institutions 10 · references 12.
  - Edge types: has_concept, broader, related, supported_by_source, includes_study, concept_in_title, authored_by, affiliated_with.
- Each edge has a source and a linking reason (e.g. concept `SAL-CON-000279` → source «قاموس SAL Gate — اللقطة المنشورة»; topic → article → provider + query; author → «مذكور في سجل DOAJ …»).
- Reference nodes are the bibliographic/context anchors recorded for concepts in the published snapshot; the graph states clearly that the current study sources do not return study reference lists, so no study reference nodes are invented.
- Rendering: server-rendered SVG, no external libraries; horizontally scrollable canvas inside the section so the 390px page does not scroll sideways; layer legend/counts; `<details>` node list and full edge-and-evidence table.
- Live browser checks: click on a concept node shows «الذكاء الاصطناعي», source «قاموس SAL Gate — اللقطة المنشورة», highlights 23 nodes / 24 edges and dims 177; keyboard Tab + Enter on an article node updates the detail panel; clicking an edge shows `includes_study` with its source/reason and highlights 1 edge; `prefers-reduced-motion` emulated for screenshots.

### Research Methodology Advisor
- In Hypatia research dialogue (stage done), a methodology question gets: 4 suggested methods tailored from the topic/concepts (comparative quasi-experimental, content/document analysis, descriptive survey, case study), each with data-collection tools and limits; real references from the project collection or a plain statement when there are not enough; SAL Gate concepts with published definitions.
- Live result: **sufficiency partial — 2 real methodology references** (all are real records of the project, 0 fabricated): QSpace «PRIVACY AND CONFIDENTIALITY OF FILE METADATA AND PERFORMANCE TRADE-OFFS IN DISTRIBUTED SYSTEMS…» (2026) and NDLTD «Exploration of RDA-Based MARC21 Subject Metadata in Worldcat Database…» (2020); 5 glossary anchors (`SAL-CON-000279`, `000467`, `000060`, `000083`, `000155`).
- Saved in the project (`methodology_advisor`) and recorded in memory edits/notes; workspace section `methodology` renders methods, tools, limits, references, glossary anchors and the sufficiency note. The guidance is rendered in the page language (ar/en/fr) from the saved data; reference titles stay in their original language.
- The finished-project reply offers a ready choice: «اقترح لي المنهجية المناسبة», and the workspace links to Hypatia with the methodology question prefilled.

### OpenAlex 429 and Arabic coverage
- OpenAlex live at verification: HTTP 429 (free daily budget for the Worker egress). It is now mapped to `state: "skipped", error: "rate_limited"` with **no user-visible provider errors** (0 on the live project); cached rows are served as `stale` without an error when a cache copy exists; the legacy request path waits out short Retry-After windows (≤5 s) and retries briefly for long windows. No negative cache was added.
- Arabic coverage: live literature rose to **38 records** with **13 Arabic** (was 34 / 9): archive 11, doaj 6, crossref 6, thesesfr 5, ndltd 4, openaire 3, qspace 3. Added OpenAIRE Arabic second pass, a 4th DOAJ Arabic title pass (`مارك 21`) and a 3rd Internet Archive Arabic pass. Arabic is still 13/38; UST, Toubkal and Open Library returned no rows passing the relevance gate, and `theses.fr` has no Arabic records.

### Tests
- `npm run typecheck`: green.
- `npm test`: **194 passed, 0 failed**, including the extended research workspace test: screening states/API rules/history/stage/filter/counts/memory, evidence graph from real data (every node and edge has source + reason, endpoints exist, concept→article edges only on real label matches, embedded graph JSON parses), methodology flow (4 methods with tools/limits, saved in project, references all real project records, honest sufficiency, en/fr rendering, no placeholder text).
- Pre-existing intermittent flakes were seen in unrelated suites during repeated runs: fixed-slug/public-id races in `glossary-usable` / `import-export` under parallel test files (409), and the `visitor-accounts` tampered-cookie check. The green run above is with the unchanged parallel test runner.

### Live screenshots (docs/screenshots/)
- `research-workspace-{ar,en,fr}-light-1440.png` (full workspace, new sections included)
- `research-graph-node-ar-light-1440.png`, `research-evidence-graph-{ar,en,fr}-light-1440.png`
- `research-methodology-{ar,en,fr}-light-1440.png`, `research-memory-screening-ar-light-1440.png`
- `research-screening-{ar,en}-light-1440.png`, `research-screening-card-ar-light-1440.png`
- `research-workspace-{ar,en}-light-390.png`, `research-workspace-ar-mobile-{top,graph,graph-selected,methodology,screening}-390.png`, `research-workspace-en-mobile-graph-390.png`
- Mobile check: `scrollWidth = clientWidth = 390` in Arabic and English; the graph canvas scrolls inside its own box (`clientWidth 296`, `scrollWidth 5620`).

### Known gaps (advanced batch)
- OpenAlex stays skipped while its free daily budget is exhausted; no negative cache/cooldown row is stored yet, so each fresh uncached run retries it once.
- Arabic coverage improved but is still thin (13/38); DSpace repositories (UST, Toubkal) and Open Library contribute 0 rows for this topic after the relevance gate; theses.fr has no Arabic.
- Institutions for QSpace thesis records show the repository host (`qspace.qu.edu.qa`) because those records do not expose a `dc.publisher` value in the fetched metadata; every institution comes from a real venue field of a thesis record.
- Methodology references are selected by real methodological keywords in record titles/abstracts; for this topic only 2 matched, so the advisor states «partial» plainly. Reference titles keep their original language in all UI languages.
- Screening history keeps the last 30 decisions per study; there is no PRISMA flow or bulk screening.
- Earlier batch items still apply: deferred-only placeholders were replaced by real screening/graph/methodology; the legacy public `/research?q=` search is unchanged.

## Creative ideation + Arabic coverage batch (2026-12-21)

Deployed Worker version `bfcd8d2c-ce4b-48fd-8d7c-17c3f36dca30` (D1 migration `0018_research_ideation_cooldown.sql` applied remotely).

### 1) Topic narrowing from the model (not the glossary)
- Live Workers AI produced 5 narrower directions with 5 research approaches and different title formats (question, comparative, applied, descriptive), each with an English title. Real live example (topic: MARC21/LLM):
  1. «ما مدى دقة النماذج اللغوية الكبيرة في استخراج الحقول الأساسية بمعيار MARC21؟» — EN: How accurate are Large Language Models in extracting core MARC21 fields?
  2. «مقارنة بين الكفاءة الزمنية والجودة الوصفية بين الفهرسة التقليدية والفهرسة المدعومة بالذكاء الاصطناعي» — EN: A Comparative Study of Efficiency and Quality: Traditional Cataloging vs. AI-Assisted Cataloging
  3. «نموذج مقترح لدمج النماذج اللغوية الكبيرة في سير عمل الفهرسة بالمكتبات الجامعية المصرية» — EN: A Proposed Model for Integrating LLMs into the Cataloging Workflow of Egyptian University Libraries
- Glossaries are link-only on exact topic match. Live: MARC21 direction linked 3 concepts (AI, LLM, MARC 21) and the term search used topic terms (OpenAlex query: LLM / metadata / MARC21 fields).
- Off-glossary example: second topic direction linked only «الإعارة الذاتية» and plainly reported «غير موجود في القاموس: المكتبات العامة», then searched with the Arabic/English topic terms (digitization, lending services, public libraries).
- Workers AI budget: max 3 calls per project. D1 stores each step (`research_ai_cache`) and reloads it; live runs show `ai_calls 0–3` and steps `directions:cache/ai`, `terms:cache/ai`, `brief:cache/ai`. Quota/parse failure falls back to templates; tested with `[[ai-fail]]` fixture (quota fallback).
- Prompts live in one place: `worker/src/lib/prompts/research-ideation.ts` (Arabic + English prompts, strong-title examples, parsers, 5-direction templates).

### 2) Arabic sources and relevance
- Source test (`scripts/test-research-sources.mjs`, 2026-12-20): 29 tested · 14 machine_working · 15 machine_usable · 15 with Arabic records. 7 new DSpace 7 REST repositories: `najah`, `aub`, `tlemcen`, `batna`, `annaba`, `chlef`, `tiaret`.
- External browser links shown: 6 (al-idrisi, theses-algerie, asjp, zagazig, aco, doab). Excluded and never shown: iasj, eulc, scientigate, shamaa, bibalex. UST Yemen flaked on the test machine network; it stays registered with retries/browser UA.
- OpenAlex: HTTP 429 returns `openalex:skipped:0` with a D1 cooldown (`research_provider_cooldown`, 0018); live provider list has no user-visible OpenAlex error.
- Relevance gate is strict domain-phrase based (metadata, MARC 21, cataloging, LLM with library context, lending/digitization with library context). Ambiguous words alone («الإعارة», «الرقمنة», a lone «ميتاداتا», LLM-only papers outside libraries) do not pass.

### Live run — MARC21 topic
Project `RP-202612-1604` (account `research-live3-mxwj7oro@example.com`), topic: «تقييم استخدام النماذج اللغوية الكبيرة في إنشاء البيانات الوصفية وفق معيار MARC21 بالمكتبات الجامعية».
- Literature: **48 records**, **18 Arabic** (was 13/38 before this batch; 17/47 mid-run).
- Sources: DOAJ 18 (13 Arabic), Crossref 12, NDLTD 10, OpenAIRE 3, Internet Archive 1 Arabic, Tlemcen DSpace 2 Arabic, Tiaret DSpace 2 Arabic. OpenAlex skipped (cooldown).
- Arabic sample: «معيار مارك 21 ومدى الالتزام بتطبيقه في فهرس مكتبة مركز دراسات الموصل» (DOAJ), «تقييم جودة البيانات الوصفية بالمجلات العلمية…» (DOAJ), «الحقول الموضوعية في تسجيله مارك 21 الببليوغرافية» (DOAJ), «فن فهرسة المخطوطات العربية الإسلامية…» (Tlemcen), «الفهرسة ودورها في حفظ التراث الوثائقي المخطوط…» (Tiaret), «نموذج البيانات الوصفية للصور الفوتوغرافية» (Archive).
- **Target check: 18 of 20.** The shortfall is 2. Reason: after removing off-topic rows, free Arabic sources do not expose more MARC21/metadata/cataloging records through their public search APIs; DSpace repositories answer 0 for most queries, UST/Toubkal/najah/aub/batna/chlef/annaba gave 0 relevant rows in the live run. We did not relax the filter to reach 20.

### Live run — second Arabic topic
Project `RP-202612-VBKY` (same account), seed topic «أثر الرقمنة على خدمات الإعارة في المكتبات العامة», chosen model direction: «ما مدى فعالية أنظمة الإعارة الذاتية الرقمية في تقليل زمن انتظار المستفيدين بالمكتبات العامة؟».
- Literature: **33 records**, **14 Arabic** (3/22 at the first strict run, 16 then 14 after tightening ambiguous «الإعارة»).
- Related Arabic rows include: «جاهزية مكتبات المطالعة العمومية لإنشاء شبكة تعاونية في مجال الإعارة التبادلية» (DOAJ), «تطبيق آليات التنقيب عن البيانات في تحسين مستوى خدمة الإعارة…» (DOAJ), «التحليل التنبؤي للطلب على المجموعات في المكتبات العامة…» (OpenAIRE), «خدمات الإعارة في المكتبة المركزية بجامعة الإمام محمد بن سعود الإسلامية», «خدمات المعلومات في المكتبات الجامعية مع التركيز على خدمة الإعارة», QSpace self-checkout / renew-loan records. A historical article on book lending among scholars and one duplicate across DOAJ/OpenAIRE still pass the library-context rule.

### Tests, screenshots, mobile
- `npm run typecheck`: green.
- `npm test`: **196 passed, 0 failed**.
- Live browser (headless Edge) on `RP-202612-1604`: ar/en/fr at 1440 px, mobile 390 px Arabic and English; `scrollWidth = clientWidth` (1440/1440, 390/390); 11 sections rendered; literature link anchor present; 6 external links; Arabic records first (10/10 first page).
- New/updated screenshots in `docs/screenshots/`: `research-workspace-{ar,en,fr}-light-1440.png`, `research-literature-{ar,en,fr}-light-1440.png`, `research-concepts-{ar,en,fr}-light-1440.png`, `research-workspace-{ar,en}-light-390.png`, `research-workspace-{ar,en}-mobile-literature-390.png`, `research-workspace-{ar,en}-mobile-top-390.png`.

### Known gaps (this batch)
- MARC21 topic: 18 related Arabic records, 2 short of the 20 target (reason above).
- Live AI direction call can fail parse/quota and fall back to templates (live6 used real model output; later runs reused D1 cache with `ai_calls 0`).
- DSpace/NDLTD/OpenAIRE coverage of Arabic MARC21/metadata research is thin; UST/Annaba handle pages still flap from the test network.
- Second topic still keeps a few broadly matching lending records (historical book lending, one cross-source duplicate) under the library-context rule.

## Arabic research coverage expansion batch (2027-01-02)

Deployed Worker version `0e059ab5-4c84-4890-8523-1b257ec25df4` from commit `0e4994d` on `main`.

### Sources and local real-network run
- Source script: **35 tested, 18 machine_working, 20 machine_usable, 20 machine sources with Arabic records, 6 partial, 2 excluded** (`iasj`, `eulc`). `flaky_registered`: `ust`, `tlemcen` (JSON records them as flaky/partial when the test network drops; they are not permanently excluded).
- New app sources (4): `sba` (5/5 Arabic records), `setif2` (5/5), `boumerdes` (2/2), `adu` (1/1). New failed/partial candidates recorded and not shown: `arabou` (0 Arabic), `tindouf` (1 record, 0 Arabic).
- Local real-network run with caches cleared and `RESEARCH_FAKE` disabled:
  - MARC21 topic: **53 Arabic / 74 total** in 6.4 s (before this batch: 5/25 local old code; production baseline cited by the user: 13/38).
  - «الذكاء الاصطناعي في المكتبات الجامعية»: **11 Arabic / 30 total** in 6.0 s (before: 38/66 with off-topic AI rows). All 11 Arabic records are library/AI records; the eye-diagnosis engineering thesis and Jordan corruption article were removed by the tightened gate.
  - Providers in the MARC run: DOAJ 19, Internet Archive 21, OpenAIRE 15, OpenAlex 8, Crossref 6, Tiaret 3, NDLTD 2, QSpace and Tlemcen timed out on that run; UST/Toubkal returned 0 relevant rows (genuine absence after the quoted-OR query fix).
- Tests: baseline **313 passed** (10 atlas + 303) → final **313 passed, 0 failed**; `npm run typecheck` green.

### Live production verification (public app)
- Headless Edge on production (`https://sal-gate-api.mohammedtarek882.workers.dev`), 12 checks: home ar/en/fr desktop 1440, search pages in Arabic (`المكتبات`), English (`metadata`), French (`métadonnées`) desktop 1440 and mobile 390, research landing ar/en/fr.
- All 12 pages returned 200; **0 console errors** on every page; mobile 390 had `scrollWidth = clientWidth = 390` in Arabic/English/French.
- Search pages rendered results in all three languages; lang/dir correct (`ar` rtl, `en`/`fr` ltr).

### Live research-flow blocker (production D1)
- Production D1 hit Cloudflare's free daily row read limit (error code 7500) during this batch. The Worker maps this to 503 `accounts_unavailable` for account routes; register and `/api/research/chat` need D1 reads, so a new production project could not be created for the two live topics.
- The deployed Worker is live and public verification passed; full research-flow verification for the new sources remains pending D1 quota reset (00:00 UTC) or a D1 plan change (no paid API was used). Local real-network numbers above are the verified flow for this batch.

### Known gaps (this batch)
- UST Yemen and Toubkal still return 0 relevant rows for the MARC21 topic (no on-topic Arabic metadata/MARC titles exposed by their APIs).
- Production research workspace live check (login + project chat) is blocked until the D1 daily read limit resets.
- `tlemcen`/`annaba`/`toubkal` handle links flap from the test network; they stay registered with retries and are reported as partial/flaky, not excluded.
