# تقرير جاهزية هيباتيا التقنية — قراءة فقط

- **التاريخ:** 2026-12-22
- **المستودع:** `E:\websites\SAL-gate-main\SAL-gate-main\SAL-gate`
- **الفرع/الكوميت المقروء:** `main` عند `08482e5` (بدون أي تعديل كود أو كوميت لهذا التقرير)
- **الموقع المنشور الذي قُرئ للتحقق من الأعداد:** `https://sal-gate-api.mohammedtarek882.workers.dev`
- **منهجية التقرير:** كل حقيقة أدناه مأخوذة من الكود في المستودع أو من رد GET مباشر من الموقع المنشور. لا توجد افتراضات عن خصائص غير مكتوبة في الكود. حيث لا يظهر في الكود قياس أو تعريف، يُكتب ذلك صراحة.

> ملاحظة اصطلاح: المسارات أدناه نسبية من جذر المستودع. أسماء الدوال بين أقواس، والدوال التي تحمل اسم `handle*` هي نقاط التوجيه العليا.

---

## 1. مصادر البيانات

### 1.1 جداول D1 (قاعدة `sal-gate`)

قاعدة D1 مربوطة باسم `DB` (`worker/wrangler.toml`). المخطط مُعرَّف في `worker/db/migrations/0001_core_schema.sql` حتى `0018_research_ideation_cooldown.sql`. الجداول الفعلية في المخطط:

| المجموعة | الجداول | الصيغة/المحتوى |
|---|---|---|
| النواة المعرفية | `concepts`، `labels`، `statements`، `sources`، `statement_evidence`، `relations`، `relation_types` | صفوف علائقية. `concepts.public_id` بصيغة `SAL-CON-000000`، و`sources.public_id` بصيغة `SAL-SRC-000000`. `labels.text_normalized` و`statements.text_normalized` نصوص مطبَّعة للبحث. `statement_evidence` يربط `statement_id` بـ`source_id` مع `evidence_type` و`evidence_role` و`locator`. `relations` علاقات موجّهة بين مفاهيم. |
| الوكلاء والتراخيص والحقوق | `agents`، `licenses`، `rights_assessments` | `agents.public_id` بصيغة `SAL-AGT-000000`. `rights_assessments` تقييم استخدام لكل مصدر/نوع استخدام. |
| التصنيف والخطط | `knowledge_schemes`، `knowledge_nodes`، `concept_placements` | شجرة تصنيف/مكنز/تاكسونومي مع مواضع المفاهيم. |
| سير العمل والمراجعة | `revisions`، `review_events`، `tags`، `concept_tags`، `concept_editorial_metadata`، `collision_decisions`، `relation_suggestions_dismissed`، `editorial_audit` | `revisions.after_json` و`before_json` نصوص JSON. `editorial_audit` سجل تغييرات تحريرية. |
| الاستيراد | `import_batches`، `concept_identifiers`، `source_identifiers` | `import_batches.counters_json` و`errors_json` نصوص JSON. `concept_identifiers`/`source_identifiers` مفاتيح خارجية (`external_key`) تربط المستورد بالكيان. |
| الفهرسة النصية | `search_index` | جدول FTS5 ظاهري (`CREATE VIRTUAL TABLE ... USING fts5`) على `labels` و`statements` مع triggers. **غير مستخدم في مسار `/api/search` الحالي** (انظر البند 4). |
| RAG | `rag_chunks` (migration `0007_rag_embeddings.sql`) | لكل مقطع: `concept_id`، `chunk_kind` (`label` أو `definition`)، `source_id`، `lang`، `text`، `model`، `dims`، `vector` (BLOB float32)، `vector_json` (JSON نصي)، `content_hash`، `indexed_at`، `updated_at`. UNIQUE على `(chunk_kind, source_id, model)`. |
| الحسابات ومساحة العمل | `users`، `sessions`، `favorites`، `concept_notes`، `collections`، `collection_items`، `login_attempts`، `account_audit`، `email_tokens`، `email_request_attempts` | حسابات الزوار والجلسات والمفضلة والملاحظات والمجموعات. `users.password_hash` بصيغة `pbkdf2$100000$salt$hash`. |
| البحث العلمي المخبأ | `research_cache`، `research_cache_ext` | `payload_json` نص JSON بشكل `{ items: ResearchItem[] }` مع `fetched_at` و`expires_at` (TTL 7 أيام). |
| مشاريع البحث | `research_projects` | `id` نصي، `user_id`، `data_json` يحمل كائن `ResearchProject` كاملًا (تعريفه في `worker/src/lib/research-workspace.ts`). |
| مصادر البحث الإضافية | `research_sources_cache` | `items_json` نص JSON لمصفوفة `Work[]` مع `expires_at`. |
| تخزين مؤقت للذكاء | `research_ai_cache`، `research_provider_cooldown` | `payload_json` لكائن `AiStepRecord` (`at`, `source`, `data`, `prompt_version`). `research_provider_cooldown` يحفظ `cooldown_until` بعد HTTP 429. |
| سجل البناء | `build_runs` | `products_json` و`error` لنتيجة كل بناء Snapshot. |

تفاصيل مهمة من المخطط:
- `sources` يحتوي `author_agent_id` و`publisher_agent_id` و`year` و`source_type` و`license_id` و`identifier` و`url` و`access_note`. القيد على `source_type`: `book`, `journal_article`, `report`, `standard`, `thesis`, `website`, `dataset`, `other`. القيد على `year`: `NULL` أو بين 1400 و2200.
- `statements.authorship_type` يسمح بـ`ai_draft`، و triggers في `0010_bulk_publish.sql` تمنع نشر `ai_draft` إلا إذا وُجد `reviewed_by_agent_id` و`reviewed_at`.
- `concepts.public_id` و`sources.public_id` و`agents.public_id` لها قيود `GLOB` على الصيغة الرقمية السداسية، و`concepts` عليه triggers تمنع تغيير `public_id` و`canonical_slug`.

### 1.2 KV واللقطة العامة والواجهات المختصرة

- KV namespace `SAL_SNAPSHOT` (`worker/wrangler.toml`).
- `worker/src/lib/snapshot.ts`:
  - `catalogue` هو مفتاح الفهرس؛ إن كان Snapshot مقسّمًا يحمل `{"parts": N}` وتكون الأجزاء في `catalogue:0..N-1` (حد الجزء 8 MiB، وحد KV 25 MiB). النسخة السابقة في `catalogue_prev` بنفس التخطيط.
  - `loadSnapshot(kv)` يقرأ Snapshot الحالي فقط (مع إعادة محاولة واحدة) ويحتفظ به في الذاكرة 60 ثانية (`CACHE_TTL_MS = 60000`). يقرأ `catalogue_prev` فقط عند غياب/فراغ الحالي. يرفض Snapshot بلا مفاهيم إن وُجد بديل.
  - `build_status` مفتاح صغير يحمل `built_at` لتحديث بصمة الكاش.
  - الشكل: `format: "sal-catalogue-snapshot"`, `version: 1`, `built_at`, `stats`, `featured_id`, `latest_ids`, `home_sources`, `gates`, `concepts`, `relations`, `sources`, `used_by`, `relation_types`, `schemes`, `tags`, `tag_concepts`, `placements`, `scheme_nodes`, `schemes_full`.
- `worker/src/lib/views.ts`: نسخ قراءة مختصرة في نفس KV: `catalogue_view:glossary`، `catalogue_view:tags`، `catalogue_view:search`، تُكتب في `storeViews` وتُقرأ عبر `loadGlossaryView` و`loadTagsView` و`loadSearchView`. الشكل الفعلي لـ`SearchView` هو `{ docs: SearchViewDoc[], sources?: [...], tags?: [...] }`.
- `worker/src/lib/snapshot-build.ts`: `rebuildAndStoreSnapshot` يبني اللقطة من D1 ويكتبها إلى KV، ويسجل `build_runs`. ملف `worker/scripts/export-snapshot.mjs` يبني نفس شكل النسخة v1 عبر قراءة D1 عن بعد ورفعها إلى KV. عدد المفاهيم/المصادر داخل اللقطة يأتي من `snapshot.stats`.

### 1.3 الملفات الثابتة المغذية للواجهة

الـWorker يخدم مجلد `../web` عبر binding `ASSETS` (`[assets]` في `worker/wrangler.toml`). الملفات ذات البيانات الفعلية:

| الملف | الحجم التقريبي | الصيغة والمصدر |
|---|---|---|
| `web/nut-data.js` | 171,964 بايت | ملف JS مُولَّد (`scripts/build-nut-data.mjs`) يضع `window.SAL_NUT = {...}`. الرأس الفعلي يحمل `meta` منها: `published: 850`, `relations_published: 2316`, `mapped: 846`, `stars: 784`, `constellations: 62`, `unmapped: 4`, `snapshot_built_at: "2026-12-17T02:38:26.668Z"`, و`v: "2026-12-19"`. مبني من لقطة SAL Gate ومن `web/sky-data.js`. |
| `web/sky-data.js` | 85,534 بايت | ملف JS مُولَّد (`scripts/build-sky-data.mjs`) يضع `window.SAL_SKY = {...}`. مصادره المذكورة في الرأس: HYG Database v3.8 (CC BY-SA 4.0)، وStellarium modern sky culture / d3-celestial (BSD-3-Clause). |
| `web/nut-workspace-model.js` و`web/nut.js` | 21,889 و111,306 بايت | واجهة نوت. بيانات المستخدم المحلية تُخزَّن في `localStorage` بالمفتاح `sal-not-workspace-v1` (النسخة 2)، وليست في D1. |
| `web/llms.txt` و`web/llms-full.txt` | 2,923 و3,886 بايت | ملفات نصية ثابتة تُخدَم مباشرة من `ASSETS` في `index.ts`. |
| `docs/research-sources.json` | — | تقرير اختبار مرجعي لمصادر البحث (ليس ملف بيانات تشغيل يُخدَم للواجهة). يُقرأ في `tests/research-workspace.test.mjs` لمقارنة السجل. |

بقية ملفات `web/` هي CSS/JS/خطوط/صور/مكوّنات عرض، وليست مصادر بيانات.

### 1.4 المصادر الخارجية المغذية

**أ) استيراد المحتوى المعرفي (دفعات يدوية من المالك):**
- `POST /api/admin/import` (v1) عبر `importConcepts` في `worker/src/routes/import-export.ts`: يستورد صفوف مفاهيم/مصادر/وكلاء من JSON أو CSV. ثوابته في الكود: يتحقق من `LANGS = ar/en/fr`، و`source_type`، و`authorship_type`، إلخ. هذا المسار منفصل عن v2.
- `POST /api/admin/import/v2/:phase` عبر `handleImportV2` في `worker/src/routes/import-v2.ts`: ثلاث مراحل `sources` ثم `concepts` ثم `relations`. جسم الطلب يجب أن يكون كائن JSON بالحقول:
  - `format: "sal-gate-import-v2"`
  - `phase: "sources" | "concepts" | "relations"` (يطابق المسار)
  - `batch_id` (نص حتى 200 حرف)
  - `source_release` (نص أو null)
  - `checksum`
  - `sources` أو `concepts` أو `relations` (مصفوفة غير فارغة من كائنات)
  - حدود الكود: `MAX_BYTES = 5 MiB`، `MAX_SOURCES = 200`، `MAX_CONCEPTS = 75`، `MAX_RELATIONS = 500`.
- دوال `ensureImportAgent` و`INSERT INTO agents ... 'مستورد القاموس v2'`: وكيل الاستيراد هو الذي يُسجَّل كـ`publisher_agent_id` للمصادر المستوردة (إذا كان `organization` موجودًا). الكود لا يملأ `author_agent_id` ولا `license_id` في `importSourcesPhase`. المصادر المستوردة تحمل `access_note` نصيًا؛ المثال الحي: `"Imported as a bibliographic/context anchor from dictionary v0.2.0. Do not treat as exact support for a definition until a relevant section/page/locator is verified."`

**ب) البحث العلمي الخارجي (قراءة وقت الطلب مع تخزين مؤقت):**
- `worker/src/lib/research.ts` لصفحة `/research` القديمة/العامة: `RESEARCH_PROVIDERS = ["openalex", "crossref", "openlibrary", "lcsh", "wikidata", "doaj", "loc"]`. الروابط الفعلية في `providerUrl`:
  - OpenAlex: `api.openalex.org/works?search=...`
  - Crossref: `api.crossref.org/works?query=...`
  - OpenLibrary: `openlibrary.org/search.json?...`
  - LCSH: `id.loc.gov/authorities/subjects/suggest/?q=...`
  - Wikidata: `www.wikidata.org/w/api.php?action=wbsearchentities...`
  - DOAJ: `doaj.org/api/search/articles/...`
  - Library of Congress: `id.loc.gov/search/?q=...&format=json`
  - الناتج بعد التحويل `ResearchItem`: `{ kind, title, authors[], year, venue, doi, url, provider, scheme?, authority_id?, description?, subjects?, language? }`.
  - التخزين المؤقت: `research_cache` للخمسة الأولى (بحسب CHECK في `0012`)، و`research_cache_ext` لـDOAJ وLOC. TTL = 7 أيام (`RESEARCH_TTL_MS`). `collectResearch` يجلب المصادر واحدًا تلو الآخر (serial) ويعيد استخدام المخبأ.
- `worker/src/lib/research-sources.ts` لمساحة البحث داخل هيباتيا:
  - `LEGACY_LITERATURE_PROVIDERS = ["openalex", "crossref", "doaj", "openlibrary"]`.
  - `ADDED_PROVIDERS` (14): `openaire`, `qspace`, `ust`, `toubkal`, `najah`, `aub`, `tlemcen`, `batna`, `annaba`, `chlef`, `tiaret`, `ndltd`, `archive`, `thesesfr`.
  - الصيغ: DSpace 7 REST لـqspace/ust/toubkal/najah/aub/tlemcen/batna/annaba/chlef/tiaret، OpenAIRE JSON، NDLTD JSON، Internet Archive advancedsearch JSON، theses.fr JSON.
  - `fetchWorkspaceLiterature` يشغّل الدوال القديمة (4) + الإضافية (14)، ثم يدمج النتائج عبر `dedupeWorks`, ويرتب العربية أولًا `sortArabicFirst`, ويخزن في `research_sources_cache` (TTL 7 أيام، `WORKSPACE_CACHE_VERSION = "ws1"`).
  - الناتج `Work`: `{ key, title, authors[], year, venue, type, doi, handle, record_url, fulltext_url, language, access, source, source_label, abstract? }`.
  - `EXTERNAL_SOURCES` (6 روابط بحث في المتصفح فقط، بلا نداء خادم): `al-idrisi`, `theses-algerie`, `asjp`, `zagazig`, `aco`, `doab`. الشكل `{ id, label, arabic, url(query) }`.
- `docs/research-sources.json` يقول إن الاختبار جرى على 29 مصدرًا، وأن `machine_usable` يضم 16 مصدرًا (منها `thesesfr`)، و`excluded` يضم `ust`, `iasj`, `eulc`. لاحظ التعارض مع `ADDED_PROVIDERS` الذي يضم `ust` فعلًا (انظر الفجوات).

### 1.5 الأعداد المنشورة حاليًا (قراءة GET حية بتاريخ 2026-12-22)

من `GET /api/stats` على الموقع المنشور:

| المفتاح | القيمة |
|---|---:|
| `concepts_published` | 850 |
| `concepts_draft` | 0 |
| `labels_published` | 2710 |
| `statements_published` | 5269 |
| `statements_ai_draft_published` | 5268 |
| `relations_approved` | 2316 |
| `relations_draft` | 0 |
| `sources_published` | 54 |

- `GET /api/health/db` أعاد `{"status":"ok","database":"d1"}`.
- `GET /api/nut/sources` أعاد `total: 54` و`items.length: 54`. منها 51 مصدرًا مرتبطًا بمفهوم واحد على الأقل و3 مصادر بلا اقتباسات (`cited_concepts: 0`).
- `statements_ai_draft_published = 5268` من أصل 5269 يعني أن 5268 بيانًا منشورًا مصنّف `authorship_type = ai_draft` مع وجود `reviewed_by_agent_id` و`reviewed_at` (بحسب trigger `0010`). هذا تصنيف تأليف، وليس حكمًا على جودة المحتوى.
- `web/nut-data.js` يحمل `published: 850` لكنه بُني من Snapshot بتاريخ `2026-12-17`؛ قد يسبق تحديثه أحدث تغييرات D1 ولا يوجد في الكود ما يجعل `build-nut-data.mjs` يعمل تلقائيًا عند النشر.
- `/api/stats` لا يعرض أعداد `rag_chunks` أو `research_projects` أو `users` أو `research_cache`، ولا يوجد endpoint عام يعرضها؛ لذلك لا يمكن الجزم بعددها الحي من دون استعلام D1 أو endpoint إداري.

---

## 2. الـAPIs الموجودة

### 2.1 قواعد مشتركة

- `worker/src/index.ts` هو الموجّه الرئيسي. كل مسارات API تمر عبر `route(request, env, ctx)`.
- أخطاء API الموحّدة عبر `apiError` في `worker/src/lib/responses.ts`: الشكل `{"error":{"code":"...","message":"...","details"?:...}}`. الرد الناجح عبر `json(data, status, headers)` يحمل `content-type: application/json; charset=utf-8` و`cache-control: no-store` افتراضيًا.
- `readJson(request)` يقرأ JSON بحد أقصى `MAX_BODY_BYTES = 16 * 1024` بايت، ويرفض غير الكائن بـ413/400. مسارات الاستيراد v2 لها حد 5 MiB منفصل.
- طرق غير مسموحة عادة `405` بالشكل `method_not_allowed`. غياب `OWNER_TOKEN` في مسارات الإدارة `503 admin_disabled`؛ غياب/خطأ Authorization `401 unauthorized`.
- أخطاء D1 العامة تتحول في `index.ts` إلى `503 database_busy` أو `accounts_unavailable`، وقيود UNIQUE إلى `409 conflict`.
- المسارات العامة المحمية من الكاش: `publicTtlFor` يحدد TTL؛ مسارات `/research` و`/api/research/*` و`/api/assistant` ليست ضمنها (أي لا تُخزَّن في الكاش العام العام)، بينما `/api/nut/sources` له `TTL.lists`.

### 2.2 الـAPIs العامة والذكاء الاصطناعي (مفصّلة)

#### `GET /api/health` و `GET /api/health/db`
- التنفيذ: `handleHealth` في `worker/src/routes/health.ts` (الموجّه في `index.ts` يمرر `resource === "health"`).
- الطريقة: GET فقط (`405` لغيرها).
- الرد 200: `/api/health` → `{"status":"ok","service":"sal-gate-api","environment":"...","time":"ISO"}`؛ `/api/health/db` → `{"status":"ok","database":"d1"}` أو `503 {"status":"error","database":"d1","message":"..."}`.
- مسارات أخرى تحت `health` ترجع `404 {"error":"not_found"}`.

#### `GET /api/discovery-path?from=&lang=`
- التنفيذ: `livingPathApi` في `worker/src/routes/living.ts`؛ GET/HEAD فقط (`405`).
- المدخل: `from` (يجب أن يطابق `SAL-CON-\d{6}`)، `lang` (`ar|en|fr` وإلا `ar`).
- الرد 200 دائمًا تقريبًا: `{ nodes: [{ publicId, label, href, rel }] }`؛ إن كان `from` غير صالح أو غير موجود أو المفهوم غير موجود → `{ nodes: [] }` مع 200. لا يعيد 404.
- المصدر: `discoveryPathSnap` فوق Snapshot.

#### `GET /api/discover?from=&lang=`
- التنفيذ: `livingDiscoverApi`؛ GET/HEAD فقط.
- المدخل: `from` اختياري، `lang`.
- الرد 200: `{ concept: { public_id, href, label, rel } | null }`. يختار جارًا عشوائيًا من علاقات `from` إن وُجد، وإلا مفهومًا عشوائيًا من Snapshot. لا أخطاء 404.

#### `GET /api/source-concepts?ref=&lang=`
- التنفيذ: `livingSourceConceptsApi`؛ GET/HEAD فقط.
- المدخل: `ref` بصيغة `SAL-SRC-\d{6}`، `lang`.
- الرد 200: `{ source: { public_id, title, type, kind, label } | null, items: [{ public_id, lifecycle_state, ar, en, fr, href }] }`. المدخل غير الصالح أو المصدر غير الموجود → `{ source: null, items: [] }` مع 200.

#### `GET /api/stats`
- التنفيذ: `statsApi` في `living.ts`؛ GET/HEAD؛ `405` لغيرها.
- المدخل: لا شيء.
- الرد 200: `{ concepts_published, concepts_draft, labels_published, statements_published, statements_ai_draft_published, relations_approved, relations_draft, sources_published }` من `snapshot.stats`.
- الرد 503 عند غياب Snapshot: `{"error":{"code":"snapshot_unavailable","message":"..."}}`.

#### `GET /api/nut/sources`
- التنفيذ: `librarySourcesApi` في `worker/src/routes/products.ts`؛ GET/HEAD فقط (`405`).
- المدخل: لا شيء.
- الرد 200: `{ total: number, items: [{ public_id, title, author: string|null, publisher: string|null, year: number|null, source_type, identifier: string|null, url: string|null, page_url: "/sources/<id>", cited_concepts: number }] }` مع `cache-control: public, max-age=300`، مرتبة بعدد المفاهيم الناقلة ثم العنوان ثم `public_id`.
- الرد 503: `apiError(503, "snapshot_unavailable", ...)`.
- المصدر: كل `snapshot.sources` (وليس فقط المصادر المقتبسة)، والعد `cited_concepts` يُحسب من `concept.evidence`.

#### `GET /api/concepts?lang=&limit=&offset=`
- التنفيذ: `listConcepts` في `worker/src/routes/concepts.ts`؛ GET فقط (`405`).
- المدخل: `lang` اختياري (`ar|en|fr` وإلا 400 `invalid_language`)، `limit` افتراضي 20 وأقصى 100، `offset` افتراضي 0.
- الرد 200: `{ items: PublicConcept[], limit, offset }`. الشكل الفعلي لكل عنصر (مؤكد من الكود وGET حي): `public_id`, `canonical_slug`, `canonical_url`, `page_title`, `scope`, `class`, `lifecycle_state: "published"`, `publication_date`, `version_identifier`, `updated_at`, `labels[]`, `statements[]`, `tags[]`, `relations[]`, `sources[]`, `placements[]`, `languages[]`.
  - `labels[]`: `{ lang, label_type, text }`.
  - `statements[]`: `{ lang, statement_type, authorship_type, text, status: "approved", reviewed_at, responsible_agent }`.
  - `relations[]`: `{ type, direction, public_id, canonical_url, page_title, titles:[{lang,text}] }`.
  - `sources[]` فعليًا: `{ title, author, year, source_type, license, access_note }` فقط (بلا `public_id`/`url`/`identifier`/`publisher`).
- الردود: 200، 400 `invalid_language`، 405، 503 `snapshot_unavailable`.

#### `GET /api/concepts/:publicId`
- التنفيذ: `getConceptByPublicId` → `loadConcept`؛ GET فقط.
- المدخل: `publicId` في المسار؛ `loadConcept` يتحقق من `^SAL-CON-[0-9]{6}$`.
- الرد 200: `{ concept: PublicConcept }` بنفس شكل العنصر أعلاه.
- الرد 404: `apiError(404, "concept_not_found", "No published concept has this public id.")`؛ 405؛ 503 عند غياب Snapshot (غير مُغلَّف صراحة في `getConceptByPublicId` إلا عبر `apiError`، والدالة `snap` قد تعيد null فتُرجع 404 لأن `loadConcept` يعيد null؛ لا يوجد فرق بين absent و«اللقطة غير متاحة» هنا).

#### `GET /api/schemes` و `GET /api/schemes/:codeOrId/tree`
- التنفيذ: `listPublicSchemes` و`publicSchemeTree` في `worker/src/routes/schemes.ts`؛ GET فقط.
- الأول: 200 `{ items: SchemeSummary[] }`.
- الثاني: 200 `{ scheme, tree, concept_count }`؛ 404 `scheme_not_found` إن لم يوجد.
- كلاهما يعتمد على Snapshot فقط: `listPublicSchemes` يستدعي `listSchemeSummaries`، و`publicSchemeTree` يستدعي `loadSchemeTree` الذي يستخدم `findScheme`/`schemeNodes` (كلها تقرأ `snapshot.schemes_full` و`scheme_nodes`). لا قراءة D1 هنا.

#### `GET /api/concept-preview/:SAL-CON-000000`
- التنفيذ: `previewConceptApi` في `worker/src/routes/pages.ts`؛ GET فقط (`405`).
- المدخل: `publicId` بصيغة `SAL-CON-\d{6}`.
- الرد 200: `{ public_id, title, definition, status, canonical_url }`، و`definition` نص أول تعريف أو `""`.
- الرد 404: `{"error":"concept_not_found"}` بصيغة غير موحّدة (ليست `error.code`).

#### `GET /api/preview/search`، `/api/preview/discovery-path`، `/api/preview/discover`، `/api/preview/source-concepts`
- التنفيذ: `previewSearchApi` (`974`)، `previewPathApi` (`1023`)، `previewDiscoverApi` (`1035`)، `previewSourceConceptsApi` (`1060`) في `worker/src/routes/preview.ts`؛ كلها GET فقط (`405`).
- `/api/preview/search?q=&limit=&lang=` → 200 `{ items, query, suggestions }` (وعند `q` الفارغ أو Snapshot غائب `{ items: [], query: q }`).
- `/api/preview/discovery-path?from=&lang=` → 200 `{ nodes }`.
- `/api/preview/discover?from=&lang=` → 200 `{ concept: { public_id, href, label, rel } | null }`.
- `/api/preview/source-concepts?ref=&lang=` → 200 `{ source: { public_id, title, type, kind, label } | null, items }`.
- هذه الـAPIs تخص واجهة المعاينة الداخلية `/preview`، وتعيد 200 مع نتائج فارغة للمدخلات غير الصالحة، ولا تفصل بين «غير موجود» و«غير صالح».

#### `GET /api/search`
- التنفيذ: `searchConcepts` و`runSearch` في `worker/src/routes/search.ts`؛ GET فقط (`405`).
- المدخل (query): `q` إلزامي فعليًا (وإن غاب يعطي `query_too_short`)، `lang` اختياري (`ar|en|fr`)، `limit` افتراضي 20 وأقصى 50.
- حدود: `MAX_QUERY_CHARS = 120`، `MAX_QUERY_TOKENS = 8` (من `worker/src/lib/fuzzy.ts`).
- الرد 200 الفعلي (مؤكد من GET حي):
  - `{ query, normalized, lang, limit, items, sources, tags, suggestions, fuzzy }`
  - `items[]` (مثال حي): `{ public_id, canonical_url, page_title, matched, lang, excerpt, distance, exact, reason, concept_class, sources?: [{public_id,title}] }`؛ حقول أخرى تظهر حسب النوع (`reuse_count`, `updated_at`، وقد تغيب في العناصر المختصرة من `SearchView`).
  - `sources[]`: `{ kind:"source", public_id, title, author, year, source_type, href }`.
  - `tags[]`: `{ kind:"tag", slug, text, lang, count, href }` (قد تكون فارغة حسب المحتوى).
  - `suggestions[]`: نصوص fuzzy قصيرة.
- الأخطاء: 400 `query_too_long` / `query_too_short` / `invalid_query` / `invalid_language`، 405، و503 عند تعذر اللقطة (في `index.ts`).
- المصدر الفعلي: `loadSearchView(env)` (عرض Snapshot) وإلا `snap(env)`؛ البحث داخل `runSearch` يطابق في الذاكرة على `snapshot.concepts` مع fuzzy layer من `lib/fuzzy.ts`. **لا يستعلم `search_index` FTS5**.

#### `GET /api/search-suggest` و `GET /api/search/suggest`
- التنفيذ: `searchSuggest` في `search.ts`؛ GET فقط.
- المدخل: `q` (يُقتطع إلى 120 حرفًا)، `lang` اختياري.
- الرد 200: `{ q, items, suggestions }` مع `cache-control: public, max-age=300`؛ إن غابت اللقطة: `{ q, items: [], suggestions: [] }` مع 200 و`max-age=60`. لا يوجد 404/400 للاستعلام الفارغ.

#### `POST /api/assistant` (هيباتيا — الوضع التنقلي/التفكيري)
- التنفيذ: `assistantApi` في `worker/src/routes/assistant.ts`، ويستدعي `askRag` و`retrieveChunks` و`validateQuestion` و`GEN_MODEL` و`extractGenerationText` من `worker/src/lib/rag.ts`.
- الطريقة: POST فقط (`405`). الجسم JSON (حد 16 KiB).
- المدخل المتوقع: `{ q: string, mode?: "navigate" | "think", lang?: "ar" | "en" | "fr", turn?: number }`.
  - `q` يُفحص بـ`validateQuestion`: طول ≤ 300 حرف، ≤ 40 كلمة، ≥ حرفين بعد التطبيع.
  - `turn` افتراضي 0؛ إذا `>= MAX_TURNS` (12) → 429 `{ ok:false, status:"limit", error:"turn_limit" }`.
  - `mode` غير `think` يُعامل `navigate`، و`lang` غير `en/fr` يُعامل `ar`.
- حالات status:
  - 400 invalid JSON/body أو `{ ok:false, status:"invalid", error:"..." }` عند فشل `validateQuestion` أو `askRag`.
  - 405 لغير POST.
  - 429 حد الجلسة (12) أو عند `askRag`؟ (لا يعيد `askRag` 429؛ 429 هنا فقط للـturn).
  - 200 في بقية الحالات.
- شكل الرد 200 (حسب المسار):
  - نجاح تنقلي مُولَّد: `{ ok:true, mode:"navigate", status:"generated", answer: string, hits: [{ id: "SAL-CON-...", url: "/c/...", title }], rows_read, rag_source, rag_reason }`.
  - نتيجة مباشرة بلا توليد (فشل/حصة/رفض الموديل): `{ ok:true, mode, status:"direct", answer:null, hits, busy?: true, rows_read, rag_source, rag_reason }`.
  - لا دليل: `{ ok:true, mode, status:"no_evidence", answer:null, hits: suggestionsFor(...) (≤3), ... }`.
  - وضع think:
    - إن غاب `run` أو `degraded`: `{ ok:true, mode:"think", status:"coverage", answer:null, hits: (مصادر أو directHits), busy: true عند غياب run, ... }`.
    - عند وجود مصادر دون إجابة: `status:"coverage"`, `answer:null`, `hits`.
    - عند توليد: `status:"generated"`, `answer` (≤ 2000 حرفًا في think)، `hits`.
    - عند فشل النموذج: `status:"coverage"`, `answer:null`, `busy:true`.
- ملاحظات دقيقة:
  - `askRag` يعيد `sources` كاملة، لكن `assistantApi` لا يعرض `sources` في رده؛ يعرض `hits` فقط (id/url/title). `hits` مشتقة من `sources` عبر `hitsFromSources`.
  - وضع `navigate` يستدعي `askRag` الذي يستخدم `retrieveChunks` (D1 `rag_chunks` ثم Snapshot fallback) ثم قد يولد عبر `GEN_MODEL`. لا يوجد حفظ للسؤال في D1 من داخل `/assistant` (المحادثة تبقى في المتصفح حسب `web/assistant.js`).

#### `POST /api/research/chat`
- التنفيذ: `researchChatApi` في `worker/src/routes/research-workspace.ts` → `researchChat` في `worker/src/lib/research-workspace.ts`.
- الطريقة: POST فقط (`405`). الجسم JSON (حد 16 KiB).
- المدخل: `{ q: string (يُقتطع 1200 حرف), lang?: "ar"|"en"|"fr", project_id?: string|null }`.
- الحالة: يتطلب جلسة مستخدم (`currentUser`)؛ غير مسجل → 401 `{ ok:false, status:"auth_required", error:"auth_required", message:"..." }`.
- الرد 200 (الشكل `ChatReply`): `{ ok:true, project_id, stage: "start_topics"|"questions"|"topics"|"done", reply: string, choices: [{label,value}], links: [{label,href}], summary: { concepts, literature, arabic, queries } }`.
- أخطاء العمل (من `ChatOutcome`): 403 إن `project_id` ليس للمستخدم (`forbidden`)؛ 400 لأخطاء `invalid` أو أخطاء `applyProjectAction`؛ 401 غير مسجل؛ 405؛ 503 عند تعذر D1.
- السلوك: آلة حالة حتمية (`researchChat`) مع 3 نداءات نموذج كحد أقصى (`runDirectionsStep`, `runTermsStep`, `runBriefStep` في `lib/research-ai.ts`) لكل مشروع، وحفظ النتائج في `data_json` و`research_ai_cache`، واحتياطي قوالب عند الفشل/الحصة. عند `stage: "done"` يجلب الأدبيات من `fetchWorkspaceLiterature` ثم يبني `evidence_graph` عبر `buildEvidenceGraph`.

#### `GET/POST /api/research/project`
- التنفيذ: `researchProjectApi` في `research-workspace.ts`.
- GET/HEAD: `?project=<id>` أو `?id=<id>`؛ يتطلب جلسة (401)؛ يتحقق أن `project.user_id` يطابق المستخدم (وإلا 404). الرد 200: `{ ok:true, project: ResearchProject }`؛ 404 `not_found`؛ 405.
- POST: الجسم JSON: `{ csrf_token: string, project_id: string, action: string, ... حقول الإجراء }`؛ يتحقق CSRF (403 `csrf_failed`) ثم `applyProjectAction`. الرد 200 `{ ok:true, project }`؛ 400 `{ error: { code: <err> , message:"Action failed." } }` حيث `<err>` أحد `unknown_action`, `unknown_study`, `unknown_screening_status` (من `applyScreeningDecision`)، `unknown_term`, `empty_title`, `unknown_plan_item`, `empty_step`, `empty_note`, `exclusion_reason_required`, `invalid_screening_status`؛ 404، 405.
- الإجراءات المدعومة في `applyProjectAction`:
  - `study_decision`: `{ key, decision: "selected"|"rejected" }` (أو قيمة غير ذلك تحذف القرار).
  - `screening_decision`: `{ key, status: relevant|not_relevant|maybe_relevant|duplicate|full_text_needed, reason?, note?, stage? (يُحسب داخليًا) }`.
  - `term_decision`: `{ id, approved: true|false }`.
  - `update_title`: `{ title }`.
  - `update_plan_item`: `{ id, text, done? }`.
  - `add_note`: `{ text }`.

#### `POST /api/workspace/concepts/:conceptPublicId/tags`
- التنفيذ: `addUserTag` في `worker/src/routes/tags.ts` عبر الموجّه المباشر في `index.ts`؛ POST فقط (`405`).
- المدخل: جلسة زائر + CSRF + جسم JSON `{ lang: "ar"|"en"|"fr", text (≤80 حرفًا) }`؛ يجب أن يطابق `publicId` النمط `SAL-CON-\d{6}` وأن يكون المفهوم منشورًا.
- الرد 201: `{ tag_id, concept_id, concept_public_id, public_id, lang, text, status }`؛ `status` هو `pending` للوسم الجديد أو حالة الوسم القائم عند إعادة استخدامه. الوسم يُربط بالمفهوم عبر `concept_tags` ولا يصبح عامًا حتى يعتمده المالك.
- الأخطاء: 400 `invalid_field`؛ 401 `unauthorized`؛ 403 `forbidden_role`/`csrf_failed`؛ 404 `concept_not_found`؛ 405 لغير POST. أخطاء هذه الدالة تُعيد `{ ok:false, error:{ code, message } }` وليس مغلف `apiError` القياسي.

### 2.3 حسابات الزوار (`/api/auth/*`، `/api/account/*`)

التنفيذ في `worker/src/routes/accounts.ts`؛ `readAuthBody` يقبل JSON أو `application/x-www-form-urlencoded` (نفس حد 16 KiB)؛ معظم الطرق غير GET تتطلب CSRF عبر `verifyCsrf` (403 `csrf_failed`).

| المسار | Method | المدخل المتوقع | الرد/الحالات |
|---|---|---|---|
| `/api/auth/register` | POST | `{ email, display_name, password (8–200 حرفًا), csrf_token? }` | 201 `{ user: {id,email,display_name,role:"visitor"} }` + Set-Cookie جلسة؛ 400 `invalid_field`؛ 403 `csrf_failed`؛ 409 `registration_conflict`؛ 429 `too_many_attempts`؛ 503 `accounts_unavailable`. |
| `/api/auth/login` | POST | `{ email, password, csrf_token? }` | 200 `{ user: publicUser }` + Set-Cookie؛ 401 `invalid_credentials`؛ 403؛ 429 `too_many_attempts`؛ 400. |
| `/api/auth/logout` | POST | نموذج/CSRF `csrf_token` | 200 `{ ok:true }` + حذف الكوكي؛ 403. |
| `/api/auth/me` | GET | جلسة | 200 `{ user: publicUser, csrf_token }`؛ 401 `unauthorized`. |
| `/api/auth/forgot` | POST | `{ email, csrf_token?, ttl_seconds? }` | 200 `{ ok:true, message }` موحّد دائمًا (لا تعداد للبريد)؛ 400؛ 403؛ 429 `too_many_requests`. |
| `/api/auth/reset` | POST | `{ token, password, csrf_token? }` | 200 `{ ok:true }`؛ 400 `invalid_token`/`invalid_field`؛ 403. |
| `/api/auth/dev-outbox` | GET | `?to=` | متاح فقط إذا `emailProvider(env) === "fake"` و owner token؛ 200 `{ items }`؛ 404/401/503 غير ذلك. |
| `/api/account/verify-email/request` | POST | جلسة + `{ csrf_token?, ttl_seconds? }` | 200 `{ ok:true, email_verified:false, delivery:"sent"|"disabled"|"failed" }` أو `{ ok:true, already_verified:true, delivery:"none" }`؛ 401؛ 403؛ 429؛ 503. |
| `/api/account/profile` | POST | جلسة + `{ display_name (≤100), csrf_token? }` | 200 `{ user, csrf_token }` + Set-Cookie؛ 400؛ 401؛ 403. |
| `/api/account/export` | GET | جلسة | 200 `{ exported_at, user, favorites, notes, collections[] }`؛ 401؛ 503. |
| `/api/account/delete` | POST | جلسة + `{ password, csrf_token? }` | 200 `{ ok:true }` + حذف الجلسة؛ 400؛ 401 `invalid_credentials`؛ 403؛ 503. |

### 2.4 مساحة عمل الزوار (`/api/workspace/*`)

`handleWorkspace` في `accounts.ts`: يتطلب مستخدمًا بدور `visitor` (403 `forbidden_role` لغير ذلك)، ويتطلب CSRF لكل طريقة غير GET (403 `csrf_failed`). يدعم `_method=DELETE|PATCH` عبر POST. الحدود في الكود: `MAX_FAVORITES = 1000`, `MAX_NOTES = 200`, `MAX_COLLECTIONS = 50`, `MAX_COLLECTION_ITEMS = 500` (409 `limit_reached` عند بلوغها).

| المسار | Method | جسم/مدخل | رد |
|---|---|---|---|
| `/api/workspace/favorites` | GET, POST | POST `{ concept_public_id }` | GET `{ items:[{public_id, canonical_url, page_title, created_at}] }`؛ POST 201 `{ concept_public_id }`؛ 404 `concept_not_found`؛ 409. |
| `/api/workspace/favorites/:publicId` | DELETE | `publicId` | `{ ok:true }`؛ 404? (التنفيذ يحذف بشرط الملكية). |
| `/api/workspace/notes` | GET, POST | POST `{ concept_public_id, body }` | GET `{ items:[{id,body,created_at,updated_at,...}] }` (استعلام JOIN)؛ POST 201 `{ id, concept_public_id, body }`؛ 404؛ 409. |
| `/api/workspace/notes/:id` | DELETE | `id` رقمي | `{ ok:true }`؛ 405 لغير DELETE. |
| `/api/workspace/concepts/:publicId` | GET | `publicId` (يُحوَّل uppercase) | `{ concept_public_id, favorited: boolean, collections:[{id,name,contains_concept:boolean}] }`؛ 404 `concept_not_found`. |
| `/api/workspace/collections` | GET, POST | POST `{ name, description?, is_private? (افتراضي true) }` | GET `{ items }`؛ POST 201 `{ id, name, description, is_private }`؛ 409. |
| `/api/workspace/collections/:id` | GET, PATCH, DELETE | GET عنصر واحد؛ PATCH `{ name?, description? }`؛ DELETE | GET `{ collection:{id,name,description,is_private,created_at,updated_at,items:[...]} }`؛ PATCH `{ id, name, description }`؛ DELETE `{ ok:true }`؛ 404. |
| `/api/workspace/collections/:id/items` | POST | `{ concept_public_id }` | `{ ok:true, concept_public_id }`؛ 404؛ 409. |
| `/api/workspace/collections/:id/items/:conceptPublicId` | DELETE | `conceptPublicId` | `{ ok:true }`؛ 404. (يوجد أيضًا مسار قديم `DELETE /collections/:id/:publicId` بمعالج `rawSub`.) |

### 2.5 مسارات الإدارة (تتطلب `Authorization: Bearer <OWNER_TOKEN>`)

التحقق `requireOwner` في `worker/src/lib/auth.ts` يتم في `index.ts` قبل توزيع `/api/admin/*`: 503 `admin_disabled` إن لم يُضبط `OWNER_TOKEN`، و401 `unauthorized` لغياب/خطأ التوكن. الدوال في `admin.ts`, `content-admin.ts`, `import-export.ts`, `import-v2.ts`, `rag.ts`, `admin-review.ts`, `schemes.ts`.

#### أ) الإدارة العامة (`/api/admin/*` عبر `handleAdmin` في `admin.ts`)

| المسار | Method | المدخل (بعد `readJson`) | الرد/الحالات |
|---|---|---|---|
| `/api/admin/agents` | POST | `{ display_name, agent_type: "person"|"organization", orcid?, url? }` | 201 `{ id, public_id: "SAL-AGT-…", ... }`؛ 400؛ 409. |
| `/api/admin/concepts` | GET, POST | GET `?public_id=`؛ POST `{ canonical_slug, page_title, scope?, concept_class }` | GET `{ items }` (حتى 100 مع labels/statements/identifiers/evidence)؛ POST 201 `{ id, public_id, canonical_slug, page_title, ... }`؛ 400/409. |
| `/api/admin/concepts/:id/labels` | POST | `{ lang, label_type, text }` | 201 `{ id, concept_id, lang, label_type, text, status }` |
| `/api/admin/concepts/:id/statements` | POST | `{ lang, statement_type, authorship_type, text, source_lang?, responsible_agent_id? }` | 201 `{ id, concept_id, ... }` |
| `/api/admin/concepts/:id/tags` | POST | `{ lang, text }` | 201 `{ id, ... }` |
| `/api/admin/concepts/:id/publish` | POST | لا جسم | 200 ملخص نشر المفهوم (يشمل `public_id` والحالات)؛ 409. |
| `/api/admin/labels/:id/(submit|approve|publish)` | POST | approve: `{ reviewer_agent_id }`؛ `submit`/`publish`: لا جسم | 200 `{ id, status: "in_review"|"approved", ... }`؛ 404؛ 400. |
| `/api/admin/statements/:id/(submit|approve|publish)` | POST | approve: `{ reviewer_agent_id }` | 200 `{ id, status, ... }`؛ 404؛ 409. |
| `/api/admin/statements/:id/evidence` | POST | `{ source_id, evidence_type?, evidence_role?, locator?, quoted_text?, note? }` | 201 `{ id, statement_id, source_id, ... }`؛ 404 `statement_not_found`؛ 400. |
| `/api/admin/tags` | GET | — | `{ items }` (pending tags). |
| `/api/admin/tags/:id/(approve|reject)` | POST | `{ reviewer_agent_id? }` | 200 `{ id, status, reviewer_agent_id }`؛ 404. |
| `/api/admin/relations` | GET, POST | POST `{ from_public_id, to_public_id, relation_type, relation_label?, relation_color?, status? }` | GET `{ items }`؛ POST 201 `{ id, from_public_id, to_public_id, relation_type, status }`؛ 404 `concept_not_found`؛ 409. |
| `/api/admin/relations/:id` | PATCH, DELETE | PATCH `{ relation_type?, status?, relation_label?, relation_color? }` | PATCH `{ id, relation_type, status }`؛ DELETE `{ id, status:"archived" }`؛ 404 `relation_not_found`. |
| `/api/admin/relation-types` | GET | — | `{ items }`. |
| `/api/admin/relation-types/:code` | PATCH | `{ color: string|null }` | `{ code, label, color }`؛ 404 `relation_type_not_found`؛ 400. |
| `/api/admin/sources` | GET, POST | POST `{ title, source_type?, year?, identifier?, url?, access_note?, author_agent_id?, publisher_agent_id?, license_id? }` | GET `{ items }` (آخر 50)؛ POST 201 `{ id, public_id, title, year, source_type, author_agent_id, license_id }`؛ 400؛ 409 `id_space_exhausted`. |
| `/api/admin/sources/:id/rights` | POST | `{ use_type, decision, ... }` | 200/201 `{ id, source_id, use_type, decision }`. |
| `/api/admin/licenses` | GET, POST | POST `{ code, name, uri?, conditions?, allows_*? }` | GET `{ items }`؛ POST 201 `{ id, code, name }`؛ 400/409. |
| `/api/admin/schemes` | GET, POST | POST حقول خطة (`code`, `title`, `language?`, `scope?`, `scheme_type`, `description?`) | GET `{ items }`؛ POST 201 `{ id, code, title, language, scope, scheme_type }`؛ 400. |
| `/api/admin/schemes/:id/nodes` | POST | حقول عقدة (`slug`/`label`, `parent_node_id?`, `sort_order?`) | 201 `{ id, ... }`؛ 404 `scheme_not_found`؛ 400. |
| `/api/admin/nodes/:id` | PATCH, DELETE | PATCH حقول العقدة | 200 `{ id, slug, node_label, parent_node_id, sort_order }`؛ DELETE `{ id, deleted:true }`؛ 404 `node_not_found`. |
| `/api/admin/nodes/:id/placements` | POST | `{ concept_id | public_id, is_primary?, sort_order? }` | 200 ملخص الموضع؛ 404 `node_not_found`/`concept_not_found`. |
| `/api/admin/import` | POST | جسم JSON أو CSV (v1): صفوف فيها `preferred_label`, `definition`, `lang`, `scope_note?`, `page_title?`, `scope?`, `concept_class?`, `source_*`, `_row_offset?`... (التفاصيل في `import-export.ts`) | 200 تقرير `{ dry_run?, rows, imported, skipped, errors, ... }`؛ 400 `empty_import`/`too_many_rows`/`invalid_payload`؛ 405. |
| `/api/admin/export` | GET | `?format=json|csv` | 200 ملف JSON `{ format_version:1, exported_at, site:"SAL Gate", tables:{...} }` أو CSV؛ 400 `invalid_format`؛ 405. |

#### ب) الاستيراد v2 (`handleImportV2`)

| المسار | Method | المدخل | الرد/الحالات |
|---|---|---|---|
| `/api/admin/import/v2/status` | GET | `?batch_id=` | 200 `{ batch_id, found:boolean, phases:[{phase,status,checksum,source_release,counters,errors,created_at,updated_at}] }`؛ 400 `invalid_batch`. |
| `/api/admin/import/v2/sources` | POST | جسم v2 (`format`, `phase:"sources"`, `batch_id`, `source_release`, `checksum`, `sources[]`)؛ `?dryRun=true` | 200 `{ dryRun:true, phase, batch_id, checksum, total, valid, invalid, errors, warnings, counters }` أو تقرير الإدراج؛ 400 `invalid_format`/`invalid_phase`/`invalid_batch`/`empty_batch`/`too_many_rows`/`batch_rejected`؛ 409 `batch_checksum_mismatch`؛ 413 `payload_too_large`. |
| `/api/admin/import/v2/concepts` | POST | نفس الشكل مع `concepts[]` (`MAX_CONCEPTS = 75`) | نفس عائلة الحالات والردود. |
| `/api/admin/import/v2/relations` | POST | نفس الشكل مع `relations[]` (`MAX_RELATIONS = 500`) | نفس عائلة الحالات والردود. |

تنسيق الاستيراد v2 يحفظ كل شيء غير منشور: `concepts.lifecycle_state = 'draft'`، labels/statements بحالات pending/draft، ثم المراجعة عبر `/api/admin/review/*`.

#### ج) RAG الإداري (`handleRagAdmin` في `worker/src/routes/rag.ts`)

| المسار | Method | المدخل | الرد/الحالات |
|---|---|---|---|
| `/api/admin/rag/reindex` | POST | JSON اختياري `{ force?: boolean, concepts?: boolean, offset?: number, limit?: number }` (قراءة الجسم محاطة بـtry/catch؛ الجسم الفارغ مقبول) | 200 `{ ok:true, ...stats }` حيث stats من `reindexAll` أو `reindexSlice`: `{ indexed, skipped, total, requests, complete }`؛ مع `concepts:true`: `{ ok:true, mode:"concepts", ...stats, offset, next }`؛ مع `limit>0`: `{ ok:true, mode:"slice", ...stats }`؛ 503 `ai_unavailable` عند فشل/غياب Workers AI؛ 405. |
| `/api/admin/rag/export` | GET | — | 200 ملف JSON للتنزيل: `{ format:"sal-rag-index", version:1, model:"@cf/baai/bge-m3", exported_at, chunks:[{concept_id,chunk_kind,source_id,lang,text,model,dims,vector_json,content_hash}] }`؛ 405. |
| `/api/admin/rag/import` | POST | JSON `{ chunks:[{ public_id?|concept_id, chunk_kind, source_id, lang, text, vector_json?|vector?, ... }], concept_ids? }` | 200 `{ ok:true, imported, skipped }`؛ 400 invalid JSON؛ قد يرمي خطأ JSON عند `vector_json` نصي غير صالح (غير مُلتقط داخل `importRagIndex`)؛ 405. |

#### د) مراجعة المحتوى (`/api/admin/review/*` عبر `handleAdminReview` في `admin-review.ts`)

كل المسارات تتطلب owner token. `parts` نسبية بعد `/api/admin/review`.

| المسار | Method | المدخل | الرد/الحالات |
|---|---|---|---|
| `/api/admin/review/build-status` | GET | — | 200 `{ build: status, recent }` (آخر 10 من `build_runs`)؛ 405. |
| `/api/admin/review/rebuild` | POST | لا جسم | 200 أو 207 `result` من `rebuildNow`؛ 405. |
| `/api/admin/review/queue` | GET | `?filter=all|unreviewed|collision|missing_relations|no_source&scope=drafts|...&q=&offset=&limit=` | 200 `{ items, counters, filter, offset, limit }`؛ 400 `invalid_field`؛ 405. |
| `/api/admin/review/collisions` | GET | — | 200 `{ items }`. |
| `/api/admin/review/collisions/decide/:from/:to` | POST | `{ decision, note? }` | 200 `{ ... }`؛ 409 `no_collision`؛ 400؛ 404. |
| `/api/admin/review/concept/:publicId` | GET, PATCH | PATCH جسم فيه `page_title?`, `scope?`, و`labels?`/`statements?`/`tags?` (`parsePatches`): كل عنصر label `{ id?, lang, label_type?, text }`، statement `{ id?, lang, statement_type?, text }`، tag `{ lang, text }` | GET 200 محرر المفهوم الكامل؛ PATCH 200 `{ public_id, saved_at, labels, statements }`؛ 404 `concept_not_found`؛ 409 `preferred_exists`/`no_owner_agent`؛ 400. |
| `/api/admin/review/concept/:publicId/suggestions` | GET | — | 200 `{ public_id, title, suggestions }`؛ 404. |
| `/api/admin/review/concept/:publicId/approve` | POST | `{ reviewer_agent_id?, note? }` | 200 `{ public_id, approved, reviewer_agent_id, approved_at }`؛ 404؛ 409؛ 400. |
| `/api/admin/review/concept/:publicId/return` | POST | `{ reason, reviewer_agent_id? }` | 200 تفاصيل الإرجاع؛ 409 `already_published`؛ 404؛ 400. |
| `/api/admin/review/concept/:publicId/publish` | POST | `{ confirm: true, public_id }` (يجب تطابق `public_id`) | 200 تفاصيل النشر؛ 409 `not_ready_to_publish` مع `{ missing: checks }` أو `ai_draft_needs_reviewer`؛ 400؛ 404. |
| `/api/admin/review/concept/:publicId/evidence` | POST | `{ statement_id, source_id, evidence_type?, evidence_role?, locator? }` | 201 `{ id, statement_id, source_id, source_public_id, source_title, evidence_type, evidence_role, locator, needs_locator }`؛ 400 `invalid_field`؛ 404 `statement_not_found`/`concept_not_found`؛ 409 `record_approved`. |
| `/api/admin/review/evidence/:id` | DELETE | `id` رقمي | 200 `{ id, removed:true }`؛ 404 `evidence_not_found`؛ 409 `record_approved`؛ 404 `not_found` إن لم يكن رقمًا. |
| `/api/admin/review/relations/suggestion` | POST | `{ from_public_id, to_public_id, relation_type? }` | 201 `{ id, from_public_id, to_public_id, relation_type, status:"draft" }`؛ 404 `concept_not_found`؛ 409 `relation_exists`. |
| `/api/admin/review/suggestions/dismiss` | POST | `{ from_public_id, to_public_id, relation_type? }` | 200 `{ dismissed:true, from_public_id, to_public_id, relation_type }`؛ 404. |

### 2.6 مسارات الصفحات والملفات (غير API) المسجلة في نفس الموجّه

هذه ليست JSON APIs، لكنها مسارات HTTP مسجلة في `worker/src/index.ts`، وتخدم HTML/ملفات:
- `/admin` و`/admin/*` (تتطلب owner token ثم `ASSETS`)، `/sitemap.xml`، `/robots.txt`، `/llms.txt`، `/llms-full.txt`، مسارات مقالات SEO (`isSeoArticlePath` → `seoArticlePage`).
- `/` → `livingHomePage`؛ `/c/:id` → `livingConceptPage` إن طابق `SAL-CON-\d{6}` وإلا `conceptPage`/`missingConceptPage`؛ `/search` → `searchPage`؛ `/index.html` → `livingHomePage`؛ `/preview`, `/preview/c/:id`؛ `/rag` → تحويل 301 إلى `/assistant`؛ `/assistant` → `assistantPage`؛ `/research` → `researchProjectPage`/`researchHomePage`/`researchPage` حسب الاستعلام؛ `/compass`، `/tags`، `/tags/:slug`، `/glossary`، `/sources` و`/library`، `/sources/:id`، `/lingua`، `/tree`، `/tree/:id`، `/atlas`، `/nut`، `/login`، `/register`، `/account`، `/logout`، `/forgot`، `/reset`، `/verify-email`، `/t`، `/t/:id`، `/t/:id/:node`؛ أي مسار آخر غير `/api/*` يعيد `missingConceptPage` (GET/HEAD) أو 405.
- الصفحات تُغلَّف بـ`shell` وتضيف ترويسات الكاش عبر `publicTtlFor` عند GET/HEAD.

---

## 3. الـIDs والـmetadata

### 3.1 توليد `public_id` وأنواعها

| النوع | الصيغة | مكان التوليد | الطريقة |
|---|---|---|---|
| المفهوم | `SAL-CON-000001` | `nextConceptPublicId` في `worker/src/lib/ids.ts`؛ وأيضًا `import-v2.ts` (`conceptPublicId`/`nextNumber`) و`import-export.ts` (v1) | `SELECT COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1` ثم `padStart(6, "0")`. الحد الأقصى 999999. في الاستيراد v2 يُعاد استخدام `public_id` الموجود إن وُجد `external_key` سابق في `concept_identifiers`، وإلا يُولَّد رقم جديد. |
| المصدر | `SAL-SRC-000001` | `import-v2.ts` (`importSourcesPhase`)، `content-admin.ts` (`createSource`)، `import-export.ts` (v1) | نفس أسلوب `MAX + 1`. الاستيراد v2 يربط `external_key` في `source_identifiers`. |
| الوكيل | `SAL-AGT-000001` | `nextAgentPublicId` في `ids.ts`؛ `import-v2.ts` (`ensureImportAgent`)؛ v1 | `MAX + 1`؛ الوكيل المستورد باسم `"مستورد القاموس v2"` يُعاد استخدامه عبر `ensureImportAgent`. |
| مشروع البحث | `RP-YYYYMM-<4 base36>` | `newProjectId` في `worker/src/lib/research-workspace.ts` | تاريخ UTC + `Math.random().toString(36).slice(2, 6).toUpperCase()`. |
| مساحة نوت المحلية | `USR-000001` (عنصر مستخدم)، `UREL-000001` (علاقة مستخدم)، `CIT-000001` (استشهاد) | `web/nut-workspace-model.js` (`nextId`, `nextCitationId`) | عدّ أقصى رقم في المصفوفة المحلية + 1؛ تخزين محلي فقط. |
| كيانات D1 الأخرى | أرقام صحيحة (`id INTEGER PRIMARY KEY`) | SQLite autoincrement | `users`, `collections`, `concept_notes`, `relations`, `statement_evidence`, `revisions`, إلخ. |
| مفاتيح خارجية | سلاسل حرة | `concept_identifiers` و`source_identifiers` (`scheme`, `identifier`, `external_key`) | تُستخدم في إعادة الاستيراد (مثال: `lis:marc21`)؛ ليست `public_id`. |

ملاحظات:
- توليد `MAX + 1` غير ذرّي بالكامل: طلبان متزامنان قد يحسبان الرقم نفسه، ثم يفشل أحدهما بخطأ UNIQUE (يعيده `index.ts` كـ409 `conflict`). لا توجد معالجة إعادة محاولة تلقائية لـ`public_id` في `ids.ts` أو `createSource`.
- المعرّفات تسلسلية وقابلة للتخمين؛ مشروع البحث يعتمد على عشوائية 4 أحرف فقط لقاعدة 36 (نحو 1.7 مليون احتمال لكل شهر) مع التحقق من الملكية في `researchProjectApi`.

### 3.2 الحقول الناقصة فعليًا (بيانات حية + كود)

**أ) جدول `sources` والـAPI:**
- قراءة `GET /api/nut/sources` (54 مصدرًا) أظهرت:
  - `author = null` في **54/54**.
  - `year = null` في **54/54**.
  - `identifier = null` في **54/54**.
  - `publisher` غير فارغ في 54/54، وقيمته `"مستورد القاموس v2"` (وكيل الاستيراد، وليس ناشرًا ببليوغرافيًا حقيقيًا).
  - `url` موجود في 54/54.
- `GET /api/concepts?limit=100` (100 مفهوم، 296 صف مصدر بعد إزالة التكرار) أظهر أن كل صفوف `sources` فيها `author: null`، `year: null`، `license: null`، ولا تحمل `public_id`.
- سبب مباشر في الكود: `importSourcesPhase` في `import-v2.ts` يُدرج `sources (public_id, title, publisher_agent_id, year, source_type, identifier, url, access_note)` فقط؛ لا يكتب `author_agent_id` ولا `license_id`، و`year`/`identifier` يأتيان من الملف المستورد (وهو فارغان حاليًا في المحتوى المنشور).
- في مسار v1 (`importConcepts`) يمكن إنشاء وكيل مؤلف وربطه إن وُجد في الصف؛ لكن المحتوى المنشور الحالي نتج من v2 بحسب `access_note` و`publisher`.

**ب) شكل `sources` داخل رد المفهوم (`/api/concepts` و`/api/concepts/:id`):**
- دالة `shapeFromSnapshot` في `worker/src/routes/concepts.ts` تبني:
  `sources.push({ title, author: s.author ?? null, year: s.year, source_type, license: s.license ?? null, access_note: s.access_note ?? null })`.
- هذا **يُسقط** `public_id` (المعرّف `SAL-SRC-…`)، و`publisher`، و`identifier`، و`url` من الكائن. لذلك مستهلك `/api/concepts` لا يستطيع ربط المصدر بصفحته أو بجداول `sources` إلا بالعنوان/السنة/النوع (وهي حاليًا ناقصة).
- كما أن إزالة تكرار المصادر في `shapeFromSnapshot` تعتمد على مفتاح `${s.title}|${s.year ?? ""}|${s.source_type}`، وليس على `source_id`.

**ج) أين تظهر النواقص في المكتبة وفي الاستشهادات:**
- **المكتبة `/sources` و`/library`** (`sourcesPage` في `products.ts` و`renderSourcesPage` في `html.ts`):
  - تعرض فقط المصادر التي استشهد بها مفهوم منشور واحد على الأقل (`rows = snapshot.sources.filter((s) => conceptCount.has(s.public_id))`) → 51 مصدرًا في البيانات الحية، بينما `/api/nut/sources` يعرض 54.
  - `authorOf = s.author || s.publisher || ""`؛ لذلك يظهر اسم وكيل الاستيراد في موضع المؤلف/الناشر.
  - السنة لا تظهر إن كانت `null` (`source.year ? ... : null`)، فلا يظهر بديل «بلا سنة» في البطاقة.
  - شارة الاكتمال لا تُستنتج إلا من كلمة `partial|excerpt|مقتطف|جزء|ناقص` في `access_note`، وإلا تبقى فارغة؛ التعليق في الكود يقول صراحة إن المخطط ليس فيه عمود اكتمال.
  - صفحة المصدر `renderSourcePage` تضيف السنة/المؤلف/الترخيص/المعرّف فقط إن كانت غير فارغة؛ في البيانات الحية يبقى الظاهر النوع والناشر والرابط والملاحظة.
  - زر الاستشهاد في بطاقة المكتبة وفي صفحة المصدر يستدعي `resourceCitationPopoverHtml` → `buildResourceCitations` في `worker/src/lib/citation.ts`، الذي يعيد قائمة `missing` ويعرض `[Author not available]`/`[Year not available]`/`[Journal or publisher not available]`/`[Link not available]` (حسب اللغة) بدل اختلاق قيم.
- **صفحة المفهوم** (`renderConceptPage` في `html.ts`): سطر المصدر يعرض المؤلف والسنة والترخيص فقط إن وُجدت؛ مع البيانات الحية يظهر العنوان فقط. كما لا يوجد رابط لصفحة المصدر في قائمة `sources` لأن `public_id` غير موجود أصلًا في رد المفهوم.
- **نتائج البحث** (`/api/search` و`runSearch`): بطاقات المصادر في البحث السريع تعرض `[it.author, it.year].filter(Boolean).join(" · ")` → وصف فارغ حاليًا؛ في صفحة البحث النصية تُعرض حقول المصدر حسب توفرها.
- **البحث العلمي `/research`** (`citationWidget` في `routes/research.ts`): يستخدم `buildResourceCitations` للمصادر الخارجية ويعرض `cites.missing` عبر `data-research-cite-missing` («بيانات ناقصة: …») عند غياب المؤلف/السنة/الجهة/الرابط.
- **نوت (الملاحظات والمسودة)** (`web/nut.js` + `web/nut-workspace-model.js`): `formatSourceCitation` يعيد `{ ok, missing, text }`؛ عند نقص المؤلف/السنة/الناشر/الرابط/العنوان يضع عبارات بين أقواس مثل `[المؤلف غير متوفر]` و`[السنة غير متوفرة]`، ويعرض `#nut-item-notes-warning` أو `#nut-draft-warning` برسالة تحذير قصيرة. جميع المصادر الحية تُنتج `ok: false` بسبب غياب المؤلف والسنة (وغالبًا `identifier`/`venue` غير مؤثر إن وُجد الناشر).
- **سجل الأدلة** (`statement_evidence.access_note`): للمصادر المستوردة ملاحظة صريحة بأنها «مرساة ببليوغرافية/سياقية» وليست دليلًا دقيقًا حتى يُتحقق من موضع الصفحة/المقطع. ومع ذلك يعرضها الكود ضمن `sources` للمفهوم.

**د) نواقص metadata أخرى:**
- `concepts`: 850 مفهومًا منشورًا، منها 846 فقط لها موضع في سماء نوت (4 غير مرتبطة `unmapped` حسب `web/nut-data.js`)؛ هذا ليس نقص بيانات ببليوغرافية بل تغطية ربط فلكي.
- `statements` المنشورة: 5268 من 5269 `authorship_type = ai_draft`؛ هذا يعني أن أغلبية المتن التعريفي مصنّف كمسودة آلية رغم نشره ومراجعته وفق trigger. الكود يعرض في واجهة المساعد عبارة «مبني على محتوى منشور · مراجعة علمية معتمدة» في `web/assistant.js` وفي صفحة `/assistant`، بينما تصنيف التأليف الفعلي يظل `ai_draft` — تعارض دلالي يجب معالجته قبل أي اعتماد.
- `license`: يظهر `null` في كل صفوف `sources` التي فُحصت عبر واجهة المفهوم (296 صفًا لـ100 مفهوم)، وفي `snapshot.sources` الحقل موجود لكنه فارغ؛ لا توجد تراخيص مرتبطة حاليًا.
- `search`/`views`: لا يحمل `SearchView` حقول `public_id` للمصادر داخل `evidence` إلا `source_id` و`title` (بحسب تعريف `SearchViewDoc`)، وهو كافٍ للعرض لكن لا يحمل بقية metadata المصدر.
- `research step AI`: `project.ai_steps` يسجل `source: "ai"|"cache"|"template"` لكل خطوة؛ لا يوجد schema يضمن أن `data` يطابق الواجهات عند القراءة (`normalizeProject` يضبط القوائم الفارغة فقط).

---

## 4. إعادة الاستخدام لـHybrid RAG: ما هو موجود فعلًا

### 4.1 الموجود في الكود

**أ) بحث نصي/FTS:**
- مخطط FTS5 موجود: جدول `search_index` في `0001_core_schema.sql` مع triggers على `labels` و`statements` (tags لها triggers في `0002`). هذا FTS حقيقي على مستوى SQLite/D1.
- لكن **مسار البحث الحالي لا يستخدمه**: `searchConcepts` (`routes/search.ts`) يحمّل `loadSearchView` أو `snap` ثم `runSearch` يطابق داخل الذاكرة على `labels` و`statements` و`tags` و`evidence`، مع مسافة حروف عربية مطبعة (`normalizeArabic`) وطبقة fuzzy عبر `worker/src/lib/fuzzy.ts` (`bestWordDistance`, `maxDistanceFor`, `bestFuzzy`). `toMatchExpression` لا يزال يُحسب ويُتحقق منه فقط لرفض الاستعلامات غير الصالحة؛ لا يوجد `MATCH` فعلي في `worker/src` (grep لا يجد استعلام `search_index`).
- `runSearch` يبني نتائج غنية: `matched`, `lang`, `excerpt`, `reason`, `sources[]`, `distance`, `exact`، لكنها كلها من Snapshot/View لا من D1.

**ب) التضمينات (Embeddings):**
- الجدول `rag_chunks` (migration `0007`) يخزن `vector` كـ`Float32Array` blob و`vector_json` كنص JSON.
- `worker/src/lib/rag.ts`:
  - `EMBED_MODEL = "@cf/baai/bge-m3"`، `EMBED_DIMS = 1024`.
  - `embedTexts(run, texts)` يستدعي `run(EMBED_MODEL, { text: texts })` ويقرأ `data` أو `response`.
  - `reindexAll(env, run, { force, offset, chunks })`: يحمّل القطع (الافتراضي `loadApprovedChunks` الذي يجلب تسميات معتمدة منشورة + تعريفات معتمدة منشورة **مع استبعاد `authorship_type = 'ai_draft'`**)، يقارن `content_hash`، يجمع حتى `REINDEX_BATCH = 100` لكل نداء و`REINDEX_MAX_REQUESTS = 8` أي حد 800 قطعة في التشغيل، ويكتب الصفوف.
  - `reindexSlice` و`loadConceptChunks`: `loadConceptChunks` يبني قطعتين لكل مفهوم/لغة (label + definition مع scope note) من `concepts WHERE lifecycle_state='published'` و`labels`/`statements` منشورة، لكنه **لا يستبعد `ai_draft`**.
  - `hashText` (FNV-1a مزدوج)، `cosine`، `vectorToBlob`، `blobToVector`.
- إعادة الفهرسة ليست تلقائية: لا يوجد استدعاء لـ`reindexAll` من مسارات النشر؛ فقط من `POST /api/admin/rag/reindex` و`worker/scripts/reindex-*.mjs`. (نشر مفهوم يُحدِّث Snapshot عبر `rebuildAndStoreSnapshot` لكنه لا يعيد فهرسة `rag_chunks`.)

**ج) الاسترجاع والوصول إلى Workers AI:**
- `resolveAiRunner` في `worker/src/lib/rag-fake.ts`:
  - إن وُجد `RAG_FAKE_AI` و`ENVIRONMENT !== "production"` يعيد `fakeAiRunner(ok|fail)` (متجهات وهمية 256 بُعدًا مبنية على hash الكلمات، ورد توليد تجريبي).
  - وإلا إن وُجد `env.AI.run` يعيد غلافًا حول `ai.run`؛ وإلا `null`.
- `retrieveFromD1(env, question, lang, run)`:
  1. `tokenizeQuestion` يزيل كلمات الوقف ar/en/fr ويقتطع أول 6 رموز.
  2. استعلام `rag_chunks` مع JOIN `concepts` المنشورة؛ المرشحون بأعلى 12 مفهومًا (`RAG_CANDIDATE_CONCEPTS`) عبر `LOWER(rc.text) LIKE ?` لكل رمز (لا FTS ولا متجهات في SQL).
  3. يجلب مقاطع تلك المفاهيم (لغة السؤال + كل مقاطع label) بحد `RAG_CANDIDATE_LIMIT = 60` (تعليق الكود يذكر أن 120 كان يسبب 503 على الحدود المجانية).
  4. يستدعي `embedTexts(run, [question])` ثم يحسب `cosine` لكل صف في Worker، يضيف مكافأة `preferDefinition` (±0.03) ومكافأة لغة السؤال (+0.02)، يرشّح `MIN_SCORE = 0.35`، يأخذ `TOP_CHUNKS = 8`، ويعيد `RagSource[]`.
  5. يثري مقاطع label القصيرة بتعريف من Snapshot لتحسين التوليد.
- `retrieveChunks(env, question, run, lang)`:
  - يحاول D1 أولًا (`retrieveFromD1`)؛ إن أعاد مصادر يعيد `source:"d1"`.
  - وإلا (فشل D1/متجهات أو لا نتائج) يعيد المطابقة الرمزية على Snapshot: `snapshot.concepts`، كل labels وكل definitions، مع تطبيع عربي، درجات `overlap + kindBonus + langBonus`، أعلى 8. يعيد `degraded = !run`.
  - يسجل `RAG_META` (`rows_read`, `lang`, `source`, `reason`) و`console.log` لمسارات التشخيص.
- `askRag(env, rawQuestion, runOverride, lang)`:
  - `validateQuestion`؛ إن لا مصادر: `no_evidence` مع رسالة بلغة الطلب.
  - إن `!run || degraded`: `fallback` (answer null + sources).
  - خلاف ذلك: يستدعي `GEN_MODEL` مع `messages: [system, user(buildPrompt)]` و`chat_template_kwargs: { enable_thinking: false }` و`max_tokens: 800`، يستخرج النص بـ`extractGenerationText`، يقتطع إلى `MAX_ANSWER_CHARS = 1200`، ويحوّل `(n)` إلى `[n]` أو يضيف `[1]` إن لم يوجد أي ترقيم (إلا إن كانت الإجابة تحتوي عبارات رفض).
- `assistantApi` فوق ذلك:
  - `navigate`: يستدعي `askRag`؛ يبني `hits` من `result.sources`؛ يفحص وجود `[n]` وعبارات الرفض (`modelSaidNoInfo`)؛ إن رفض الموديل أو لم يستشهد يعيد `direct` مع `hits` الحقيقية أو `no_evidence` مع اقتراحات `suggestionsFor`؛ وإن فشل الموديل/الحصة يعيد `direct` مع `busy:true`.
  - `think`: `retrieveChunks` ثم `directHits` (بحث رمزي في Snapshot) إن لم توجد مصادر؛ ينادي `GEN_MODEL` بـ`max_tokens: 700` وسياق مقاطع مختصرة `[n] (title) text`؛ إن تعذر التوليد يعيد `coverage` مع المصادر.
  - `directHits` و`suggestionsFor` تعملان على Snapshot مباشرة (تطبيع عربي، إزالة «ال»، لواحق، أفضل 6/3 نتائج).
- اختبارات RAG في `tests/rag.test.mjs` و`tests/assistant-multilingual.test.mjs` تستخدم `RAG_FAKE_AI` (وهمي محلي) ولا تستدعي الموديل الحي.

### 4.2 ما هو قابل لإعادة الاستخدام لهيباتيا (كما هو مكتوب)

| المكوّن | الملف/الدوال | قابلية إعادة الاستخدام |
|---|---|---|
| تنظيف/تقطيع السؤال متعدد اللغات | `normalizeArabic` (`lib/arabic.ts`)، `tokenizeQuestion`, `QUESTION_STOPWORDS`, `validateQuestion` (`lib/rag.ts`) | عالية؛ دوال نقية بلا تبعية على AI. |
| تقسيم المحتوى المنشور إلى قطع | `loadConceptChunks` و`loadApprovedChunks` (`lib/rag.ts`) | عالية مع مراجعة استبعاد `ai_draft` ومصادر الأدلة. |
| التمثيل المتجهي والفهرسة | `embedTexts`, `reindexAll`, `reindexSlice`, `hashText`, `exportRagIndex`, `importRagIndex`, `rag_chunks` | متوسطة/عالية؛ تحتاج مسار تحديث تلقائي وحالة فهرس قابلة للقياس. |
| الاسترجاع الهجين الحالي | `retrieveFromD1` + `retrieveChunks` | متوسط؛ هجين فعليًا بين مطابقة LIKE للمرشحين ثم cosine في Worker، مع fallback رمزي على Snapshot. لا يوجد دمج BM25/FTS ولا Vectorize. |
| بناء الـprompt والتحقق من الرد | `buildPrompt`, `askRag`, `extractGenerationText`, `assistantApi` | متوسط؛ الـprompt جاهز للتوسيع، لكن منطق التحقق من الاستشهادات ضعيف (البند 7). |
| البحث الرمزي وfuzzy | `runSearch`, `bestWordDistance`, `suggestFromSnapshot`, `SearchView` | عالية للبحث/الاقتراح؛ يعمل على Snapshot/View بلا AI. |
| إخفاقات/fallback | `RAG_META`, `resolveAiRunner`, `RAG_FAKE_AI` | عالية للاختبار المحلي والسلوك عند نفاد الحصة. |
| تتبّع حدود الموارد | `RAG_CANDIDATE_LIMIT=60`, `TOP_CHUNKS=8`, `MIN_SCORE=0.35`, تجزئة/تقطيع المخرجات | متوسطة؛ قيم مضبوطة لظروف Worker Free الحالية وليست عامة. |

### 4.3 ما هو غير موجود

- **لا Vectorize** ولا فهرس ANN أو مشغّل متجهات في D1؛ التشابه يُحسب في Worker بعد جلب المرشحين بـLIKE.
- **لا استخدام لـ`search_index` FTS5** في أي مسار RAG أو `/api/search` الحالي (المخطط والـtriggers موجودان فقط).
- **لا Hybrid Fusion فعلي** بمعنى دمج BM25 + dense بدرجات موحدة؛ الموجود ترشيح رمزي (LIKE) ثم cosine + مكافآت صغيرة.
- **لا Reranker** ولا Cross-Encoder ولا خطوة تحقق دلالي من أن كل جملة مدعومة بالمقطع.
- **لا تقييم جودة/قياس استرجاع** (golden set، precision/recall، faithfulness) في المستودع؛ الاختبارات الحالية تتحقق من السلوك الوظيفي والوهمي فقط.
- **لا فهرسة تلقائية** لـ`rag_chunks` عند نشر/تعديل مفهوم، ولا آلية كشف انحراف الفهرس عن D1.
- **لا دعم لاسترجاع الأدلة/المصادر نفسها كمقاطع**؛ الوحدات هي `label` و`definition` فقط، ولا تُفهرس `statement_evidence` أو نصوص المصادر أو `scope_note` كقطعة مستقلة (scope يُدمج نصًا مع التعريف في `loadConceptChunks`).
- **لا تخزين لسجل محادثات/أسئلة** في الخادم لـ`/api/assistant`؛ (`research_projects` فقط يحفظ حالة البحث وذاكرته).

---

## 5. فصل Knowledge / Research / Writing

الفصل **جزئي وموجود على مستوى المسارات والملفات والحالات، وليس على مستوى معمارية موحّدة**.

| الطبقة | أين توجد في الكود | حدودها الفعلية | أمثلة prompts/حالات |
|---|---|---|---|
| **Knowledge (المعرفة/المساعد)** | `worker/src/lib/rag.ts`؛ `worker/src/routes/assistant.ts`؛ `worker/src/routes/rag.ts`؛ واجهة `web/assistant.js` | مساحة معرفة مغلقة على المحتوى المنشور: `askRag` + `retrieveChunks` + `GEN_MODEL`؛ `assistantApi` بوضعين `navigate` و`think`؛ `/rag` يحوّل 301 إلى `/assistant`. يعتمد `rag_chunks` + Snapshot، ولا يكتب مشاريع. | `buildPrompt(lang)` في `rag.ts` (ar/en/fr)؛ system prompts في `assistantApi` (`think`)؛ رسالة `no_evidence`؛ `suggestionsFor`/`directHits` حتمية. لا يوجد prompt كتابة هنا. |
| **Research (البحث العلمي)** | `worker/src/lib/research-workspace.ts` (آلة الحالة `researchChat`، `ResearchProject`، `applyProjectAction`)؛ `worker/src/lib/research-ai.ts`؛ `worker/src/lib/prompts/research-ideation.ts`؛ `worker/src/routes/research-workspace.ts`؛ `worker/src/lib/research.ts` و`research-sources.ts` و`research-advanced.ts`؛ `worker/src/routes/research.ts` | مسار منفصل: مشروع في D1 `research_projects`، مراحل `start_topics → questions → topics → done`، حد 3 نداءات نموذج لكل مشروع (`MAX_AI_CALLS = 3`)، تخزين `research_ai_cache`، مصادر خارجية مخبأة 7 أيام، وذاكرة/سجل بحث. واجهة `/assistant` تعرض وضع «البحث العلمي» (`mode=research`) لكن `web/assistant.js` توجّهه إلى `/api/research/chat` (وليس إلى `/api/assistant`). | `ideationSystemPrompt` (`research_ideation` — 5 اتجاهات)، `termsSystemPrompt` (`research_terms` — ar/en/fr)، `briefSystemPrompt` (`research_brief` — idea/problem/questions/objectives)، جميعها في `prompts/research-ideation.ts`. `researchChat` يولّد أيضًا نصوصًا حتمية للأسئلة والردود والقوالب. |
| **Writing (الكتابة)** | لا يوجد endpoint كتابة بالذكاء الاصطناعي. الموجود: `web/nut.js` و`web/nut-workspace-model.js` (ملاحظات Markdown ومسودة بحث محلية بحفظ تلقائي وعدّ كلمات)؛ `worker/src/lib/citation.ts` (استشهادات)؛ `worker/src/lib/prompts/research-ideation.ts` (`brief` فقط نص قصير)؛ صفحة النشر/التصدير v1/v2 | «الكتابة» الحالية محلية في المتصفح (`localStorage key sal-not-workspace-v1`) وليست على الخادم. لا توجد prompts لكتابة أقسام أو تحرير أسلوب أو مراجعة لغوية. | لا يوجد prompt كتابة. `nut` يستخدم `formatSourceCitation` و`renderMarkdown`؛ المسودة والملاحظات لا تتصلان بـWorkers AI. |

خلاصة الفصل:
- توجد **مسارات وأسماء ملفات وحدود بيانات** واضحة بين Knowledge (`/api/assistant`, `rag.ts`) وResearch (`/api/research/*`, `research-workspace.ts`) وWriting (عميل نوت المحلي).
- لا توجد **حالة موحّدة** (`session/thread`) تربط الطبقات الثلاث؛ `AssistantPage` يذكر وضع البحث كواجهة فقط، ومشروع البحث منفصل تمامًا عن محادثة المساعد.
- لا يوجد **prompt مشترك** أو موجه تنسيق موحد؛ ثلاثة prompts بحثية فقط + prompt المعرفة. لا يوجد «وضع كتابة» في `assistantApi` (`mode === "think"` وإلا `navigate`).
- Research mode واجهةً في `assistantPage` (`data-initial-mode`) و`web/assistant.js` ينادي `/api/research/chat` ويعرض `choices`/`links`، لكنه لا يمر عبر `/api/assistant`.

---

## 6. JSON schemas: هل توجد schemas حقيقية؟

**لا توجد JSON Schemas رسمية** (لا ملفات JSON Schema، ولا Zod، ولا Ajv، ولا OpenAPI). يوجد:
- أنواع TypeScript (`interface`) تُستخدم للتحقق وقت الترجمة فقط (مثل `Snapshot`, `ResearchProject`, `Work`, `RagResult`, `Env`) ولا تُفحص وقت التشغيل.
- تحقق يدوي في نقاط محددة: `readJson` (JSON object + حد الحجم)، `validateQuestion`، `validateSearchQuery`، `readBatchPayload`، `validateSources`/`validateConcepts`/`validateRelations` في `import-v2.ts`، `parseDirectionsJson`/`parseTermsJson`/`parseBriefJson` في `prompts/research-ideation.ts`، `normalizeProject` (يملأ القوائم الفارغة فقط)، `parsePatches`، `applyProjectAction`، `applyScreeningDecision`.
- الردود تُبنى بـ`JSON.stringify` من كائنات عادية أو `json()`/`apiError()`؛ شكلها مُعرَّف بالكود ومُختبر سلوكيًا، وليس بعقد قابل للتحقق آليًا للعملاء.

### 6.1 الأشكال الفعلية للمدخلات والمخرجات الموجودة

**أ) مغلف الخطأ العام:**
```json
{ "error": { "code": "string", "message": "string", "details": "optional any" } }
```

**ب) `/api/assistant`**
- Input: `{ "q": "string ≤300 chars ≤40 words", "mode": "navigate|think", "lang": "ar|en|fr", "turn": "number" }` (كل الحقول عدا `q` اختيارية).
- Output 200: `{ "ok": true, "mode": "navigate|think", "status": "generated|direct|no_evidence|coverage", "answer": "string|null", "hits": [{ "id": "SAL-CON-…", "url": "/c/…", "title": "string" }], "busy": "optional boolean", "rows_read": "number", "rag_source": "d1|snapshot|none", "rag_reason": "string" }`.
- Errors: `{ "ok": false, "status": "invalid|limit", "error": "string" }` مع 400/429.

**ج) `/api/search`**
- Query input: `q`, `lang?`, `limit?`.
- Output 200: `{ "query", "normalized", "lang", "limit", "items": [...], "sources": [...], "tags": [...], "suggestions": [...], "fuzzy": true|false }` (تفاصيل الحقول في البند 2.2).
- Error: مغلف `apiError` مع 400.

**د) `/api/concepts` و`/api/concepts/:id`**
- Output list: `{ "items": PublicConcept[], "limit": number, "offset": number }`؛ single: `{ "concept": PublicConcept }`.
- `PublicConcept` الفعلي: `{ public_id, canonical_slug, canonical_url, page_title, scope, class, lifecycle_state, publication_date, version_identifier, updated_at, labels, statements, tags, relations, sources, placements, languages, treeChildren? }`.
- `source` في هذا الرد: `{ title, author, year, source_type, license, access_note }`.

**هـ) `/api/research/chat`**
- Input: `{ "q": "string", "lang?": "ar|en|fr", "project_id?": "string|null" }`.
- Output: `ChatReply` كما في 2.2، أو خطأ `{ "ok": false, "status": "invalid|forbidden|auth_required", "message": "string" }`.

**و) `/api/research/project`**
- GET output: `{ "ok": true, "project": ResearchProject }`؛ POST input `{ "csrf_token", "project_id", "action", ... }` output `{ "ok": true, "project": ResearchProject }`.
- `ResearchProject` (اختصارًا، التعريف الكامل في `research-workspace.ts`): `{ id, user_id, lang, created_at, updated_at, stage, topic, answers[], proposed_topics[], chosen_topic, title_override, concepts[], queries[], literature[], providers[], literature_fetched_at, literature_elapsed_ms, searches[], memory{terms_adopted[],terms_removed[],studies{},edits[],notes[]}, plan[], profile{topic,title,scope{...},discovery_plan[],outputs[]}, brief{idea,problem,questions[],objectives[]}, directions[], search_terms, glossary_not_found[], ai_calls, ai_steps{}, screening{}, evidence_graph, methodology_advisor, deferred{...} }`.

**ز) مخرجات النموذج في البحث (`research-ideation.ts`)**
- `research_ideation` JSON: `{ "directions": [{ "approach": "specific_question|comparison|applied_context|gap|case_study", "format": "descriptive|question|comparative|applied", "title_ar": "...", "title_en": "...", "question": "...", "keywords_ar": ["..."], "keywords_en": ["..."] }] }` — يُقبل فقط إن كان 4–5 اتجاهات صالحة وبأساليب غير مكررة (`parseDirectionsJson`).
- `research_terms` JSON: `{ "ar": ["..."], "en": ["..."], "fr": ["..."] }` — يُقبل إن كان `ar.length + en.length >= 3`؛ يُقتطع إلى 10/10/8.
- `research_brief` JSON: `{ "idea": "≥10 chars", "problem": "≥8 chars", "questions": ["≥2"], "objectives": ["≥2"] }` — وإلا يُستخدم `templateBrief`.
- كلها تُستخرج بـ`extractJson` (يقبل سياج ```json```) ثم تُقصّ الحقول؛ أي فشل → قالب حتمي (`templateDirections`, `analyzeTopicTerms`, `templateBrief`).

**ح) `/api/nut/sources`**
```json
{ "total": 54, "items": [{ "public_id": "SAL-SRC-000001", "title": "…", "author": null, "publisher": "مستورد القاموس v2", "year": null, "source_type": "standard", "identifier": null, "url": "https://…", "page_url": "/sources/SAL-SRC-000001", "cited_concepts": 217 }] }
```

**ط) تخزين المشاريع/البحث:**
- `research_projects.data_json`: كائن `ResearchProject` كاملًا (نص JSON غير مُقيَّد بـschema في D1؛ الحجم محدود بحد جسم D1/Workers وليس في الكود).
- `research_cache.payload_json`: `{ "items": ResearchItem[] }`.
- `research_sources_cache.items_json`: `Work[]` (بحسب `cachePut` في `research-sources.ts`).
- `research_ai_cache.payload_json`: `{ "at": "ISO", "source": "ai", "data": any, "prompt_version": "ideation-v1" }`.
- `import-v2`: للـsources/`concepts`/`relations` حقول محددة في `validateSources`/`validateConcepts`/`validateRelations` (cghecked يدويًا، رسائل أخطاء صف-بصف `RowError`).

---

## 7. التحقق من Evidence IDs: هل الكود يتحقق أن المراجع في الرد موجودة فعلًا في قاعدة البيانات؟

### 7.1 في ردود المساعد/RAG: لا يوجد تحقق حقيقي

- **`askRag`** (`worker/src/lib/rag.ts`):
  - المصادر التي يعيدها (`RagSource[]`) مبنية من صفوف `rag_chunks` أو Snapshot مطابقة فعلًا في قاعدة البيانات/اللقطة؛ لكل مصدر `n` (1..حتى 8) و`public_id` حقيقي.
  - لكن النص الذي يكتبه الموديل لا يُفحص رقميًا ولا دلاليًا:
    - إذا لم يجد الكود أي `[n]` في الجواب، يحوّل `(n)` إلى `[n]`؛ وإن لم يجد شيئًا يضيف `[1]` تلقائيًا في نهاية أي جواب طوله ≥24 حرفًا ولا يحتوي عبارات رفض. هذا **لا يثبت** أن الجملة مدعومة بالمصدر [1].
    - إذا كتب الموديل `[9]` بينما المصادر 3 فقط، أو `[0]`، أو نسب معلومة لمقطع مختلف، **لا يتحقق الكود من المدى ولا من التطابق**؛ يمر النص كما هو (بعد اقتطاع 1200 حرف).
    - لا يوجد تحقق من أن كل رقم `[n]` في النص يشير إلى `RagSource` موجود، ولا من أن الجملة التي يليها الرقم مذكورة في `text` المصدر.
- **`assistantApi`** (`worker/src/routes/assistant.ts`):
  - يفحص فقط وجود نمط `\[\d+\]` (`hasCitation`) وكلمات رفض (`modelSaidNoInfo`) إن لم يوجد استشهاد أصلًا:
    - إن كان الجواب من النموذج بلا أي `[n]` أو يحتوي عبارة رفض → لا يعرض الجواب؛ يعرض `direct` مع `hits` الحقيقية أو `no_evidence`.
    - إن كان الجواب يحتوي `[n]` (حتى لو كان الرقم خارج النطاق) → يُعرض `generated` بلا فحص إضافي.
  - `hits` التي تظهر في الرد مشتقة من `result.sources` (أو `directHits`/`suggestionsFor`)، وكلها عناصر حقيقية من `rag_chunks`/Snapshot؛ لكن **ربط أرقام `[n]` في النص بـ`hits` غير مُتحقَّق منه في الكود**.
  - في `think`: `answer` نص حر من الموديل مع تعليمات `[n]`، ولا يوجد أي تحقق برمجي من الاستشهادات؛ إذا فشل التوليد يعيد `coverage` مع `hits`.
- **`/api/assistant` لا يعيد `sources` النصية**، بل `hits` (id/url/title)؛ الواجهة `web/assistant.js` تعرض `hits` كروابط تحت الإجابة. هذا يحمي المستخدم جزئيًا لأن الروابط تشير لمفاهيم حقيقية، لكنه لا يضمن أن `[n]` في النص يطابق المصدر الصحيح.

### 7.2 في الروابط الإدارية للأدلة: تحقق حقيقي من وجود السجل

- `linkConceptEvidence` و`removeEvidence` في `admin-review.ts`:
  - `linkConceptEvidence` يقرأ `statement_id` و`source_id` ويتحقق:
    - `SELECT id, status, published_at FROM statements WHERE id = ? AND concept_id = ?` → إن لم يوجد 404 `statement_not_found`.
    - `SELECT id, public_id, title FROM sources WHERE id = ?` → إن لم يوجد 400 `invalid_field` على `source_id` (رسالة `source_id must be an existing source.`).
    - يرفض التعديل على بيان معتمد/منشور بـ409 `record_approved`.
    - يعيد `needs_locator` إن كان الدور `context` بلا locator.
  - `removeEvidence`: يتحقق من وجود `statement_evidence.id` ويرفض حذف دليل بيان معتمد/منشور (409)، ويعيد 404 `evidence_not_found`.
- `linkEvidence` في `content-admin.ts` (المسار `/api/admin/statements/:id/evidence`) يتحقق من وجود البيان والمصدر قبل الإدراج (400 `source_not_found`/`statement_not_found`).
- `removeEvidence` في `admin-review.ts` هو المسار الفعّال للحذف؛ أما `/api/admin/review/evidence/:id` فيتحقق من أن `id` رقمي.

### 7.3 في الاستيراد والبحث العلمي والاستشهادات

- `import-v2.ts`: `validateConcepts`/`validateRelations` تربط الأدلة بمفاتيح مصادر مستوردة (`sourceExternalKey`) وتتحقق منها قبل الإدراج (`batch_rejected` عند أخطاء). هذا تحقق من مفاتيح الاستيراد، لا من صحة اقتباس نصي.
- `buildEvidenceGraph` في `research-advanced.ts`: يبني العقد/الحواف من بيانات المشروع المنشورة واللقطة (مفاهيم `SAL-CON` حقيقية وأدبيات من `Work[]`)، ولا يستخدم نصًا مولَّدًا كعقدة؛ العقد `reference` تشير إلى `snapshot.sources` فقط للمفاهيم المطابقة. لا يوجد تحقق خارجي من صحة DOI/الرابط.
- `citation.ts` / `formatSourceCitation`: لا تتحقق من قاعدة البيانات؛ تستقبل كائن المصدر من الـAPI/العميل وتعرض القيم مع بدائل للناقص. مصدر `SAL-SRC-…` يُحفظ في نوت من نتيجة بحث `/api/nut/sources` (قائمة من الخادم)؛ الخادم لا يعيد التحقق من `sourceId` عند حفظ الملاحظات المحلية (لأن الحفظ في `localStorage`).
- إذا كانت الإحالة **خاطئة أو مفقودة** في رد نموذجي:
  - في `navigate`: بلا استشهاد → يُستبدل الرد بـ`direct`/`no_evidence`؛ باستشهاد خاطئ الرقم → يمر كما هو ويعرض للمستخدم بلا تحقق.
  - في `think`: يمر أي نص مع `hits` الحقيقية؛ لا تحقق من أرقام `[n]`.
  - في الأدلة الإدارية: يُرفض الربط إن لم يوجد `statement_id`/`source_id`، مع 404/400/409 كما أعلاه.
- لا توجد دالة اسمها `validateEvidenceIds` أو ما يعادلها في `worker/src` (grep على `evidence` لا يظهر فحصًا لردود النموذج).

---

## 8. المهام التي لا تحتاج fine-tuning (الكود الحالي يقدر عليها بالـprompt والاسترجاع فقط)

| المهمة | لماذا لا تحتاج fine-tuning فعليًا في الكود الحالي | الدليل/الدوال |
|---|---|---|
| الإجابة التنقلية عن مفهوم منشور (تعريف/تسمية) | الاسترجاع يحدد المقاطع المعتمدة، والتعليمات تطلب الإجابة فقط من المقاطع مع `[n]`. لا يحتاج النموذج معرفة جديدة؛ دور النموذج تنسيق/تلخيص. | `assistantApi` (navigate), `askRag`, `buildPrompt`, `retrieveChunks`؛ `RAG_FAKE_AI` يختبر المسار بلا نموذج حقيقي. |
| البحث متعدد اللغات (ar/en/fr) عن مفهوم | التطبيع العربي وكلمات الوقف والترجمة عبر التسميات المثلثة تجعل الاسترجاع لغويًا؛ النموذج يقرأ المقاطع (حتى العربية) ويجيب بلغة الطلب. | `tokenizeQuestion`, `QUESTION_STOPWORDS`, `normalizeArabic`, `retrieveFromD1`, `buildPrompt(lang)`؛ اختبار `assistant-multilingual`. |
| القول الصادق «لا دليل» عند غياب التغطية | `askRag` يعيد `no_evidence` دون نداء توليد، و`/api/assistant` يرفض أجوبة الرفض/غير المستشهدة ويعرض `direct` أو اقتراحات حقيقية. هذا قرار برمجي لا يحتاج تدريبًا. | `askRag` (noEvidence messages), `modelSaidNoInfo`, `suggestionsFor`, `directHits`. |
| اقتراح أفكار/اتجاهات بحثية (5 اتجاهات) | Prompt صريح + أمثلة عناوين + مخرجات JSON + قالب حتمي عند الفشل؛ المهمة إبداعية/توليدية عامة ولا تحتاج بيانات تدريب خاصة. | `ideationSystemPrompt`, `runDirectionsStep`, `parseDirectionsJson`, `templateDirections`, `MAX_AI_CALLS=3`. |
| استخراج مصطلحات البحث ar/en/fr | Prompt قصير يطلب مصطلحات اسمية، ثم تحليل حتمي (`analyzeTopicTerms`) و`templateTerms` عند الفشل؛ الاسترجاع الخارجي يعتمد على Boolean queries مبنية برمجيًا. | `termsSystemPrompt`, `runTermsStep`, `parseTermsJson`, `buildQueries`, `research-topic.ts`. |
| موجز بحثي قصير (فكرة/مشكلة/أسئلة/أهداف) | ثلاث نداءات كحد أقصى مع تخزين مؤقت وقوالب؛ لا حقائق خارجية مطلوبة. | `briefSystemPrompt`, `runBriefStep`, `parseBriefJson`, `templateBrief`, `research_ai_cache`. |
| مسودة ملاحظات/تقرير محلي + استشهاد APA | العمل كله قواعد وعميل محلي: `formatSourceCitation` و`renderMarkdown` و`wordCount`؛ لا نداء نموذج أصلًا. | `web/nut-workspace-model.js`, `web/nut.js`؛ اختبارات `tests/nut.test.mjs`. |
| ترشيح الأدبيات وبناء خريطة الأدلة ونصيحة المنهجية | دوال حتمية على بيانات المشروع/المصادر المخبأة؛ لا تستدعي نموذجًا (فحص `research-advanced.ts` لا يظهر `resolveAiRunner`). | `applyScreeningDecision`, `buildEvidenceGraph`, `buildMethodologyAdvice`, `formatMethodologyReply`, `isMethodologyQuestion`. |
| فهرسة/بحث/fuzzy/اقتراحات | خوارزميات مطابقة ونطاقات تحرير (Levenshtein) في `fuzzy.ts` و`runSearch`/`suggestFromSnapshot`؛ لا AI. | `worker/src/lib/fuzzy.ts`, `routes/search.ts`. |

**مهام لا يستطيع الكود الحالي القيام بها أصلًا** (لا prompt ولا استرجاع يكفيان): الكتابة الطويلة المولَّدة بأسلوب باحث (لا endpoint/prompt)، التحقق الدلالي من الاقتباس، الإجابة عن أسئلة خارج المحتوى المنشور بغير تصريح النقص، تلخيص كتب/مصادر خارجية كاملة (لا يوجد تحميل نص كامل للمصادر)، ترجمة/تحرير نصوص طويلة على الخادم، إنتاج إحصائيات دقيقة من جداول غير مفهرسة.

---

## 9. الحد الأدنى للنموذج وعلاقته بحدود Workers AI المجانية المكتوبة في الكود

### 9.1 النماذج المستخدمة فعليًا وحدودها

من `worker/src/lib/rag.ts` و`worker/wrangler.toml` و`docs/WEB_STACK.md` (كل ما يلي مكتوب في الكود/الوثائق، وليس استنتاجًا خارجيًا):

| العنصر | القيمة/الحد كما هي مكتوبة |
|---|---|
| ربط Workers AI | `[ai] binding = "AI"` في `worker/wrangler.toml` |
| حصة Workers AI المجانية | `10,000 Neurons/day`، تُصفَّر `00:00 UTC`، «بدون API مدفوع وبدون كارت» (`rag.ts` رأس الملف، `wrangler.toml`، `WEB_STACK §10.6`) |
| نموذج الإمبيدينج | `@cf/baai/bge-m3`، متعدد اللغات ar/en/fr، بُعد `EMBED_DIMS = 1024`; `RagChunk` يخزن `dims` و`vector_json`. |
| تكلفة الإمبيدينج (كما في التعليق) | ~`1,073 Neurons` لكل مليون توكن إدخال؛ سؤال ~15 توكنًا ≈ `0.02 Neurons`؛ فهرسة مقطع ~40 توكنًا ≈ `0.04 Neurons`. |
| نموذج التوليد | `GEN_MODEL = "@cf/google/gemma-4-26b-a4b-it"` (26B A4B IT). التعليق يصفه كأصغر موديل نصي «حالي غير مهجور» يدعم العربية ضمن 140+ لغة بسياق 256k. |
| تكلفة التوليد (كما في التعليق) | `9,091 Neurons` لكل مليون توكن إدخال و`27,273` لكل مليون إخراج؛ إجابة ~800 إدخال + ~200 إخراج ≈ `13 Neurons` ⇒ «نحو 750 إجابة/يوم» على الحصة المجانية. |
| بديل مرفوض في الوثيقة | `@cf/meta/llama-3.2-3b-instruct` موسوم `Deprecated` مع «قطع 2026-11-20 ويرجع 410 Gone» حسب `WEB_STACK §10.6`، فلا يُبنى عليه. |
| حدود سؤال/جواب RAG | `MAX_QUESTION_CHARS = 300`، `MAX_QUESTION_TOKENS = 40`، `MAX_ANSWER_CHARS = 1200`، `MAX_CANDIDATES = 200`، `MIN_SCORE = 0.35`، `TOP_CHUNKS = 8`، `RAG_CANDIDATE_LIMIT = 60`، `RAG_CANDIDATE_CONCEPTS = 12`، `RAG_VECTOR_LIMIT = 40`. |
| حدود الفهرسة | `REINDEX_BATCH = 100`، `REINDEX_MAX_REQUESTS = 8` (أي 800 قطعة/تشغيل)، `CONCEPT_REINDEX_MAX = 800`. |
| إعداد التوليد | `messages` بنمط system+user، `chat_template_kwargs: { enable_thinking: false }`، `max_tokens: 800` في `askRag`، و`max_tokens: 700` في `think`؛ `research-ai`: `max_tokens` 1500 للاتجاهات، 420 للمصطلحات، 520 للموجز. |
| `extractGenerationText` | يقرأ `response` النصي أو `choices[0].message.content` (نص أو أجزاء نصية)؛ التعليق يذكر أن Gemma يعيد OpenAI-style. |
| اختبار محلي | `rag-fake.ts`: `TEST_MODELS` يضم فقط النموذجين أعلاه؛ متجهات وهمية `dims=256`؛ `RAG_FAKE_AI` يُتجاهل عندما `ENVIRONMENT=production`. |

### 9.2 حدود أخرى مكتوبة في الكود وتؤثر على اختيار النموذج/الاستخدام

- D1 free tier في تعليق `wrangler.toml`: «`100k reads/day`, `1k writes/day`»؛ وKV لحفظ اللقطة لتقليل قراءات D1.
- Workers Free: تعليق `index.ts` يذكر «`10 ms CPU budget`» للـisolate الباردة؛ وتعليق `snapshot.ts` يذكر «`128 MB limit`» و«اللقطة الإنتاجية ~15.5 MB JSON عبر جزأين 8 MB». تعليق `rag.ts` يوضح أن `RAG_CANDIDATE_LIMIT = 60` اختير لأن `120` تسبب `HTTP 503 Worker exceeded resource limits`.
- Timeout الشبكة الخارجية: `RESEARCH_FETCH_TIMEOUT_MS = 6000` في `research.ts`، و`WORKSPACE_TIMEOUT_MS = 5000` و`budgetMs = 26000` في `research-sources.ts`.
- حد جلسات المساعد: 12 دورة (`MAX_TURNS = 12`) في `assistant.ts`.

### 9.3 ما يعنيه ذلك «للحد الأدنى للنموذج»

- الكود لا يحتوي نموذجًا محليًا ولا أوزانًا ولا قياسًا لدقة نموذج أصغر. الحد الأدنى المثبت بالكود هو **النموذجين المضبوطين أعلاه**: `@cf/baai/bge-m3` للتمثيل (1024 بعدًا) و`@cf/google/gemma-4-26b-a4b-it` للتوليد. أي حديث عن «نموذج أصغر» هو خارج ما يثبته الكود.
- من متطلبات المهام الحالية المستخرجة من الكود (لا من خصائص غير موجودة):
  - فهم/اتباع تعليمات ar/en/fr (بما فيها قراءة مقطع عربي والإجابة بالإنجليزية/الفرنسية).
  - إخراج JSON صالح بالحقول المطلوبة في واجهات البحث الثلاث (`research_ideation`, `research_terms`, `research_brief`) مع قبول استخراج سياج الكود.
  - استقبال سياق من 8 مقاطع نصية قصيرة كحد أقصى + سؤال ≤300 حرف، وتوليد ≤800 توكن مع `enable_thinking: false`.
  - إخراج استشهادات نصية `[n]` (المطلوب تعليميًا، وليس مضمونًا بنيويًا كما في البند 7).
- فيما يخص الحصة المجانية: وفق أرقام الكود، ~750 إجابة/يوم هي السقف النظري للتوليد إذا كانت كل الإجابات ~800/200 توكن؛ الفهرسة الكاملة لعدد كبير من القطع تُنفَق منها أيضًا، والاسترجاع نفسه لا يستهلك Neurons (التعليق: «D1 has no vector index ... cosine in Worker»). عند انتهاء الحصة/فشل AI، الكود يعيد `fallback`/`direct`/`template` ولا يتحول لخدمة مدفوعة.
- لا يوجد في الكود أي دعم لنموذج محلي (ONNX/llama.cpp/Transformers.js) ولا تنزيل أوزان؛ التشغيل المحلي يقتصر على `RAG_FAKE_AI`/`RESEARCH_FAKE` أو غياب AI مع السلوك الاحتياطي.

---

## 10. أقل بنية محلية تكفي للتجربة (بدون كارت شاشة مفترض)

مبني على الاعتماديات الموجودة فعليًا في `worker/package.json` و`worker/scripts/run-tests.mjs` و`worker/wrangler.toml` و`tests/fixtures/chromium.mjs`:

### 10.1 الحد الأدنى الإلزامي لتشغيل الـWorker محليًا

- **Node.js + npm**: المستودع لا يعلن `engines` في `worker/package.json`، لكن سكربتات الاختبار والتشغيل تستخدم `node:test`, `fetch`, `WebSocket`, `spawnSync` (Node حديث). النسخة المرصودة على هذا الجهاز: Node `v24.22.3` وnpm `11.19.1`. لا يوجد اعتماد Python/Docker/Java.
- **حزم التطوير في `worker/package.json`** (لا توجد `dependencies` تشغيلية):
  - `wrangler` `^4.0.0` (يشمل `workerd` المحلي ويدير D1/KV المحليين).
  - `typescript` `^5.7.2`.
  - `@cloudflare/workers-types` `^4.20241205.0`.
- **Wrangler dev محلي**: `worker/scripts/run-tests.mjs` يشغّل:
  - `wrangler d1 migrations apply sal-gate --local` (مجلد `worker/db/migrations`، 18 ملف SQL، قاعدة SQLite محلية).
  - `node scripts/seed-test-snapshot.mjs` (يكتب Snapshot تجريبيًا صغيرًا في KV المحلي، 3 مفاهيم `SAL-CON-900001..3`).
  - `wrangler dev --local --port 8787 --ip 127.0.0.1` ثم `node --test ...` ثم إيقاف الخادم.
- **`worker/.dev.vars` محلي (غير متعقب في git)**: `run-tests.mjs` يفترض `OWNER_TOKEN` (القيمة الافتراضية في السكربت `local-test-token`)؛ للاختبارات التي تحتاج AI/مصادر وهمية: `RAG_FAKE_AI=ok|fail` و`RESEARCH_FAKE=ok` (تُفعّل فقط عندما `ENVIRONMENT !== "production"`). بدون هذه المتغيرات تعمل الصفحات وRAG بسلوك `fallback`/`no_evidence` (لا موديل حقيقي).
- **المساحة/الذاكرة**: لا يوجد شرط GPU؛ ملفات SQLite المحلية + Snapshot صغير لا يحتاجان إلا قرصًا عاديًا وذاكرة كافية لتشغيل Node/workerd. لا توجد في الكود أرقام حد محلية؛ أرقام `10 ms CPU` و`128 MB` تخص بيئة Cloudflare Workers في التعليقات وليست متطلبات جهاز محلي.
- **الشبكة**: لا يحتاج اتصالًا خارجيًا لتشغيل الاختبارات مع `RESEARCH_FAKE=ok` و`RAG_FAKE_AI=ok`؛ لكن أي اختبار بدون الوهمي قد يحاول نداء مزودي البحث الخارجيين (OpenAlex/Crossref/…). Workers AI الحقيقي يحتاج حساب Cloudflare وربط `AI` (وعادة تشغيل `wrangler dev --remote` أو نشر)، وليس نموذجًا محليًا.

### 10.2 مكوّنات اختيارية لاختبارات الواجهة

- **متصفح Chromium/Edge/Chrome محلي** لاختبارات التخطيط الحقيقية: `tests/fixtures/chromium.mjs` يبحث عن `msedge.exe` أو `chrome.exe` في مسارات Windows أو متغيرات `CHROME_PATH`/`BROWSER_PATH`، ويشغّله headless بلا GPU (`--headless=new --disable-gpu`). إن لم يوجد متصفح يعيد `launchBrowser()` قيمة `null` وتتراجع الاختبارات إلى حرّاس CSS الحتمية (بحسب تعليق الملف).
- **لا حاجة لبطاقة شاشة**؛ المتصفح يعمل headless.

### 10.3 ما لا يلزم

- لا Docker، لا قاعدة بيانات خارجية، لا Python، لا Redis، لا خدمة مدفوعة، ولا تنزيل نموذج. لا يوجد في المستودع أي ملف أوزان/نموذج محلي (`grep` على استدعاءات AI يظهر فقط `env.AI`/واجهات Workers AI والوهمي المحلي).

### 10.4 التحقق الذي أجري لهذا التقرير

- `cd worker && npm run typecheck` → exit 0.
- `cd worker && rm -rf .wrangler/state .wrangler/tmp && npm test` (سكربت `run-tests.mjs` المحلي فقط؛ لا `--remote`) → exit 0، والنتيجة: **`tests 220`, `pass 220`, `fail 0`**.
- ملاحظة: هذه الاختبارات تستخدم `RAG_FAKE_AI`/`RESEARCH_FAKE` ولا تختبر الموديل الحي ولا تتصل بـD1/KV الإنتاجيين.

---

## الفجوات والمخاطر (مرتبة بالأولوية)

### P0 — تمنع أي اعتماد على هيباتيا كمساعد بحثي موثوق

1. **لا تحقق من Evidence IDs في ردود النموذج.** `askRag` و`assistantApi` يفحصان وجود `[n]` فقط، ويضيفان `[1]` تلقائيًا عند غيابه؛ لا فحص للمدى (1..عدد المصادر) ولا لوجود الرقم في `RagSource` ولا لكون الجملة مدعومة بالنص. النتيجة: إحالة خاطئة أو غير مدعومة قد تظهر للمستخدم كأنها موثقة. (المسار الإداري للأدلة يتحقق من `statement_id`/`source_id` فقط، وليس من الاستشهاد داخل نص.)
2. **metadata المصادر ناقص جوهريًا.** 54/54 مصدرًا بلا مؤلف وسنة ومعرّف، والناشر هو وكيل الاستيراد `"مستورد القاموس v2"`، والتراخيص `null`. الاستشهادات تعرض بدائل بين أقواس وتنبيهات، لكن المكتبة/صفحة المصدر تُخفي الحقول الناقصة بدل إظهار حالة النقص، و`access_note` يقول إن المصادر مراسٍ سياقية لا أدلة دقيقة.
3. **`/api/concepts` يُسقط `public_id` (وحقولًا أخرى) من `sources`.** لا يمكن للمستهلك ربط مصدر المفهوم بـ`/sources/:id` أو بجدول `sources` إلا بالعنوان/السنة/النوع، وهي نفسها ناقصة. هذا يمنع أي «إحالة مصدر» دقيقة من صفحات المفاهيم.
4. **معظم المتن المنشور مصنّف `ai_draft` (5268/5269) مع تضارب في مسار RAG.** `loadConceptChunks` (المستخدم عند `concepts:true`) لا يستبعد `ai_draft`، بينما `loadApprovedChunks` يستبعده؛ وواجهة المساعد تقول «مراجعة علمية معتمدة» بينما التصنيف الفعلي `ai_draft`. يجب حسم سياسة المحتوى وما يُفهرس قبل بناء أي إجابة/استشهاد.
5. **لا حالة موثوقة لفهرس `rag_chunks` ولا فهرسة تلقائية.** إعادة الفهرسة يدوية عبر endpoint إداري، ولا يوجد endpoint عام/إداري لعرض عدد الصفوف أو تاريخ آخر فهرسة، ولا ربط بين نشر مفهوم وإعادة الفهرسة. الاسترجاع يتأثر بذلك مباشرة (خصوصًا مع تعليق الكود بأن الفهرس الحي كان صغيرًا).

### P1 — تمنع التوسّع أو تسبب عدم استقرار

6. **غياب JSON Schema/تحقق تشغيلي موحد.** الردود والمشاريع المخزنة (`data_json`) والمخرجات التوليدية تُتحقق يدويًا بشكل متفاوت؛ لا عقد آلي للعملاء ولا اختبار تباين (contract tests) بين الـAPI والواجهات. `ResearchProject` المخزن قد يحتوي أشكالًا قديمة تُملأ جزئيًا في `normalizeProject`.
7. **تعارض سجل مصادر البحث.** `ADDED_PROVIDERS` يضم `ust` بينما `docs/research-sources.json` يضعه في `excluded`؛ `EXTERNAL_SOURCES` (6) لا يطابق `external_links_usable` (9 في التقرير: يوجد `scientigate`, `shamaa`, `bibalex` في التقرير وليسوا في الكود). أي اعتماد على «سجل المصادر» يجب أن يحسم مصدر الحقيقة.
8. **توليد IDs بـ`MAX+1` غير ذرّي** لـ`SAL-CON`/`SAL-SRC`/`SAL-AGT`؛ تتطلب الطلبات المتزامنة إعادة محاولة/تعاملًا مع 409. معرفات المستخدمين/المشاريع أقل صلابة (مشروع `RP-...` بـ4 أحرف عشوائية).
9. **حدود المنصة المجانية جزء من التصميم.** حصة Workers AI (10k Neurons/يوم) وD1 (100k قراءة/1k كتابة يوميًا حسب التعليقات) وذاكر Worker 128 MB و10 ms CPU في الـisolate الباردة؛ الاسترجاع الحالي يحسب cosine في Worker ويستخدم `LIKE` على `rag_chunks` بدل فهرس متجهات/FTS. لا توجد قياسات أداء أو تكلفة في المستودع.
10. **لا تقييم جودة حي/آلي للموديل.** الاختبارات كلها بـfake AI؛ لا golden set ولا قياس faithfulness/دقة استرجاع، ولا اختبار حي للموديل الحقيقي ضمن `npm test`.
11. **`search_index` FTS5 موجود وغير مستخدم.** البحث الحالي يعتمد على Snapshot/view في الذاكرة وfuzzy؛ إن كبرت اللقطة (~15.5 MB في تعليق `views.ts`) تصبح تكلفة التحميل/الذاكرة والـCPU عامل خطر على الحافة (وقد عولجت جزئيًا بالـviews).
12. **Writing غير موجود كطبقة خادم.** ملاحظات/مسودة نوت محلية فقط (`localStorage`)، بلا نسخ احتياطي/مزامنة/حساب، وبلا endpoint كتابة أو تاريخ مراجعة؛ أي منتج «هيباتيا للكتابة» يحتاج تعريفًا جديدًا خارج الكود الحالي.

---

## الاعتماديات التي يجب حلها قبل أي اقتراح تنفيذ (مرتبة)

1. **سياسة الأدلة والتحقق (Evidence contract):** تعريف برمجي لما يعنيه `[n]` ولماذا يجب رفض/تعليم الإحالة الخاطئة أو المفقودة (تحقق من المدى، من وجود المصدر في القائمة/DB، ومن دعم الجملة). هذا يعتمد على قرار المحتوى أولًا: هل `ai_draft` المنشور يُعد دليلًا؟ (يعتمد أيضًا على البند 4).
2. **تنظيف metadata المصادر والتراخيص:** قرار ومصدر لإدخال المؤلف/السنة/المعرّف/الناشر الببليوغرافي/الترخيص لكل المصادر الـ54، وتصحيح `publisher` كي لا يكون اسم وكيل الاستيراد. بدونه تبقى المكتبة والاستشهادات ناقصة بنيويًا.
3. **عقد بين الـAPI والواجهات (Schema):** تثبيت أشكال `PublicConcept.sources` (إعادة `public_id`/`url`/`publisher`/`identifier`)، و`/api/assistant`، و`/api/search`، و`ResearchProject`، والـerror envelope، ثم التحقق الآلي منها (JSON Schema/اختبارات عقد).
4. **جاهزية فهرس RAG وتشغيله:** تحديد مصدر الحقيقة للفهرس (`rag_chunks`)، وسياسة إعادة الفهرسة بعد النشر/التعديل، وقياس حالته وعدد صفوفه، وحسم مسار `loadConceptChunks` مقابل `loadApprovedChunks` و`ai_draft`. لا يمكن تقييم «Hybrid RAG» قبل ذلك.
5. **سجل المصادر الخارجية:** توحيد `ADDED_PROVIDERS` و`EXTERNAL_SOURCES` مع `docs/research-sources.json` وإزالة التناقض (`ust` وأسماء الروابط الخارجية)، وتحديد مزودين يعملون فعليًا ضمن مهلة/حصة Workers.
6. **خط أساس للنموذج والقياس:** اختيار نموذج/بديل ضمن الحصة المجانية مع مجموعة اختبار ذهبية (faithfulness، recall@8، صحة JSON، زمن/Neurons) قبل الحديث عن «أصغر نموذج»؛ أي بديل يجب أن يجتاز متطلبات ar/en/fr وJSON وحدود 800 توكن المثبتة.
7. **تشغيل محلي قابل للتكرار:** توثيق `worker/.dev.vars` (OWNER_TOKEN، `RAG_FAKE_AI=ok`, `RESEARCH_FAKE=ok`)، وتثبيت نسخة Node المدعومة، واعتماد Edge/Chrome الاختياري؛ لا حاجة لعتاد GPU.
8. **قرار المنتج حول Writing:** هل تبقى الملاحظات/المسودة محلية أم تصبح مرتبطة بالحساب/الخادم؟ هذا قرار خارج الكود الحالي ولا يمكن افتراضه.

---

## ما لم يُعدَّل

- **لم يُعدَّل أي ملف كود** في هذا العمل. الملف الوحيد الذي أُنشئ هو هذا التقرير `docs/HYPATIA_TECHNICAL_READINESS.md`.
- **لم يُنفَّذ أي كوميت أو دفع أو نشر.**
- شغّلت `npm run typecheck` و`npm test` للقراءة فقط؛ الاختبارات المحلية تُنشئ حالة `worker/.wrangler` محلية (غير متعقبة) ولا تعدّل ملفات المستودع المتعقبة.

## قائمة الملفات التي قُرئت (كليًا أو جزئيًا)

**Worker — التوجيه والـAPI:**
`worker/src/index.ts`، `worker/src/types.ts`، `worker/src/routes/health.ts`، `worker/src/routes/assistant.ts`، `worker/src/routes/rag.ts`، `worker/src/routes/concepts.ts`، `worker/src/routes/search.ts`، `worker/src/routes/living.ts`، `worker/src/routes/preview.ts`، `worker/src/routes/pages.ts`، `worker/src/routes/products.ts`، `worker/src/routes/nut.ts`، `worker/src/routes/research.ts`، `worker/src/routes/research-workspace.ts`، `worker/src/routes/accounts.ts`، `worker/src/routes/admin.ts`، `worker/src/routes/admin-review.ts`، `worker/src/routes/content-admin.ts`، `worker/src/routes/import-export.ts`، `worker/src/routes/import-v2.ts`، `worker/src/routes/schemes.ts`.

**Worker — المكتبات:**
`worker/src/lib/rag.ts`، `worker/src/lib/rag-fake.ts`، `worker/src/lib/research-ai.ts`، `worker/src/lib/prompts/research-ideation.ts`، `worker/src/lib/research.ts`، `worker/src/lib/research-sources.ts`، `worker/src/lib/research-workspace.ts`، `worker/src/lib/research-advanced.ts`، `worker/src/lib/ids.ts`، `worker/src/lib/snapshot.ts`، `worker/src/lib/snapshot-read.ts`، `worker/src/lib/snapshot-build.ts`، `worker/src/lib/views.ts`، `worker/src/lib/citation.ts`، `worker/src/lib/responses.ts`، `worker/src/lib/fuzzy.ts`، `worker/src/lib/accounts.ts`، `worker/src/lib/auth.ts`، `worker/src/lib/html.ts` (مقاطع), `worker/src/lib/components.ts` (مقاطع).

**المخططات والإعداد والنشر:**
`worker/wrangler.toml`، `worker/package.json`، `worker/db/migrations/0001_core_schema.sql`، `0002_content_workflow.sql`، `0007_rag_embeddings.sql`، `0010_bulk_publish.sql`، `0012_research_cache.sql`، `0013_research_cache_ext.sql`، `0017_research_projects.sql`، `0018_research_ideation_cooldown.sql` (وقائمة أسماء الجداول من كل ملفات الترحيل 0001–0018 عبر البحث).

**السكربتات والوثائق والواجهة والاختبارات:**
`worker/scripts/run-tests.mjs`، `worker/scripts/export-snapshot.mjs` (مقاطع)، `worker/scripts/seed-test-snapshot.mjs`، `web/nut-workspace-model.js` (مقاطع)، `web/nut.js` (بحث في مقاطع الاستشهاد)، `web/assistant.js` (بحث/مقاطع)، `web/app-b.js` (مقاطع)، `web/nut-data.js` (رأس وبيانات meta)، `web/sky-data.js` (رأس)، `docs/WEB_STACK.md` (القسم 10.6)، `docs/research-sources.json` (رأس)، `docs/testing.md` (مقاطع)، `tests/rag.test.mjs` (مقاطع)، `tests/research-workspace.test.mjs` (مقاطع)، `tests/nut.test.mjs` (بحث)، `tests/assistant-start.test.mjs` و`tests/assistant-multilingual.test.mjs` و`tests/research-source.test.mjs` و`tests/citation.test.mjs` (أسماء الاختبارات/مقاطع)، `tests/fixtures/chromium.mjs` (مقاطع).

**قراءات حية GET (بدون كتابة):**
`/api/stats`، `/api/health/db`، `/api/nut/sources`، `/api/concepts?limit=1`، `/api/concepts?limit=100`، `/api/concepts/SAL-CON-000001` (لم يوجد/غير منشور)، `/api/search?q=الفهرسة&limit=2`، `/api/discovery-path?from=SAL-CON-000002`.
