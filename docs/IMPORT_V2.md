# SAL Gate — مستورد القاموس ثلاثي اللغة v2

المستورد v2 يقع **بجانب** مستورد v1 (`worker/src/routes/import-export.ts`،
المسارات `/api/admin/import` و`/api/admin/export`) دون تغيير سلوكه. ملف v2
مستقل: `worker/src/routes/import-v2.ts`، ويُوصَّل من `worker/src/index.ts`
خلف `requireOwner` نفسه.

## المسارات

كل المسارات تتطلب `OWNER_TOKEN` (Bearer) — بلا توكن أو بتوكن خاطئ الاستجابة
`401`. لا يوجد بلا مالك أي استيراد.

| المسار | الغرض |
|---|---|
| `POST /api/admin/import/v2/sources?dryRun=true\|false` | مصادر + معرفاتها |
| `POST /api/admin/import/v2/concepts?dryRun=true\|false` | مفاهيم ثلاثية اللغة |
| `POST /api/admin/import/v2/relations?dryRun=true\|false` | علاقات بين المفاهيم المستوردة |
| `GET /api/admin/import/v2/status?batch_id=...` | دفتر الدفعات: حالة كل phase وعداداتها وأخطائها |

الترتيب الإلزامي: **مصادر ← مفاهيم ← علاقات**. مرجع evidence غير مستورد
يرفض دفعة المفاهيم، ومفتاح مفهوم غير محلول يرفض دفعة العلاقات كلها.

## صيغة الحمولة

`format: "sal-gate-import-v2"` و`phase` مطابقة للـendpoint و`batch_id`
إلزامي (≤200 حرف). القائمة حسب الـphase: `sources` / `concepts` /
`relations`. المخطط الكامل في `docs/examples/v2/sal-gate-import-v2.schema.json`
وعيّنة كاملة في `docs/examples/v2/pilot-sample.json`
(المصدر نفسه في `tests/fixtures/v2-pilot.json` للاختبارات الدائمة).

### مصدر

```json
{
  "external_key": "src:w3c-skos",
  "title": "SKOS Simple Knowledge Organization System",
  "organization": "World Wide Web Consortium (W3C)",
  "year": 2009,
  "source_type": "standard",
  "identifier": "W3C Recommendation",
  "url": "https://www.w3.org/TR/skos-reference/",
  "source_note": "Reference vocabulary for the package."
}
```

`external_key` بصيغة `scheme:identifier` ويُحفظ كما هو في
`source_identifiers`. `url` يجب أن يكون http(s). الأنواع المقبولة:
`book, journal_article, report, standard, thesis, website, dataset, other`.
رابط مكرر داخل الدفعة = **تحذير** `duplicate_url`؛ مفتاح مكرر = **خطأ**
`duplicate_external_key` يرفض الدفعة. مصدر موجود سابقًا يُتخطى
(`skipped_existing`) ولا يُستبدل.

### مفهوم (سجل واحد ثلاثي اللغة)

```json
{
  "external_key": "lis:computer-vision",
  "page_title": "Computer Vision",
  "scope": "general",
  "concept_class": "field",
  "terminological_status": "established",
  "translation_review_status": "pending",
  "classification_review_status": "pending",
  "source_dictionary_release": "0.2.0",
  "labels": [
    { "lang": "ar", "label_type": "preferred", "text": "الرؤية الحاسوبية" },
    { "lang": "en", "label_type": "preferred", "text": "Computer Vision" },
    { "lang": "fr", "label_type": "preferred", "text": "Vision par ordinateur" },
    { "lang": "ar", "label_type": "alternative", "text": "الرؤية الآلية" }
  ],
  "statements": [
    { "lang": "ar", "statement_type": "definition",
      "authorship_type": "ai_draft",
      "text": "فرع من علوم الحاسب…",
      "evidence": [
        { "source_external_key": "src:apple-vision",
          "evidence_type": "paraphrase", "evidence_role": "context",
          "locator": "Vision framework overview" }
      ] }
  ]
}
```

قواعد التحقق قبل أي كتابة:

- تسمية مفضلة واحدة على الأقل لكل لغة `ar`/`en`/`fr`، وتعريف واحد على
  الأقل لكل لغة في `statements` (النوع `definition`).
- `concept_class` ∈ `field|process|tool|data|principle`.
- `terminological_status` ∈ `established|emerging|contested|unreviewed`.
- `label_type` ∈ `preferred|alternative|abbreviation|variant|deprecated|hidden`.
- `statement_type` ∈ `definition|scope_note|usage_note|editorial_note|example`.
- `authorship_type` ∈ `original|quoted|adapted|synthesized|translation|ai_draft`
  (الترجمة تتطلب `source_lang`).
- تسمية مفضلة متطابقة (بعد التطبيع العربي) على مفهومين في الدفعة أو مقابل
  مفهوم مستورد سابقًا = تحذير `preferred_label_collision(_existing)` فقط،
  **بلا دمج آلي** أبدًا (في الحزمة الكاملة 9 حالات؛ التفاصيل في قسم «قرارات التصادم» أدناه).

### علاقة

```json
{ "from_external_key": "lis:document-image-analysis",
  "to_external_key": "lis:computer-vision",
  "relation_type": "broader" }
```

- `broader` باتجاه SKOS: الأخص (الابن) هو `from` والأعم (الأب) هو `to`؛
  شجرة الواجهة تتبع ذلك (`loadTreeGraph`).
- `related` تُحفظ حافة واحدة؛ تُقرأ واردة وصادرة من صفحتي الطرفين.
- `use` / `used_for` نوعان مخصصان منفصلان (`relation_types` باسم `sal`)؛
  لا تتحولان بصمت إلى `related`. كلاهما يُحفظ باتجاه الحزمة كما هو.
- أي مفتاح غير محلول (`unknown_concept_key`) يرفض الدفعة كلها، بلا كتابة جزئية.

## سياسة الحالات — لا نشر تلقائي

النضج التحريري منفصل عن النشر. `established` تعني درجة نضج المصطلح فقط؛
لا تعني `reviewed` ولا `approved` أبدًا.

| الكيان | القيمة عند الاستيراد |
|---|---|
| `concepts.lifecycle_state` | `draft` |
| `concepts.public_id` | يُولّده النظام `SAL-CON-xxxxxx`؛ الـ`external_key` يُحفظ في `concept_identifiers` كما هو |
| `labels.status` | `pending` |
| `statements.status` | `draft` (مع `authorship_type` كما في الحمولة؛ الـPilot كله `ai_draft`) |
| `statements.responsible_agent_id` | وكيل الاستيراد «مستورد القاموس v2» |
| `relations.status` | `draft` |
| `concept_editorial_metadata` | `terminological_status` من الحمولة؛ مراجعات الترجمة/التصنيف `pending` افتراضيًا؛ `source_release`/`source_dictionary_version` من الحمولة |
| `rights_assessments` | `pending` لكل الاستخدامات الستة الحساسة: `quotation`, `display_excerpt`, `translation_or_adaptation`, `embeddings`, `rag_use`, `redistribution_or_export` |
| `statement_evidence.evidence_role` | **`context` دائمًا** لأدلة الحزمة — لا تُرقّى أبدًا إلى `supporting_evidence` أو `wording_source` |

النشر والاعتماد قرار تحريري لاحق عبر لوحة الإدارة؛ المستورد لا ينشر ولا
يعتمد ولا يغيّر أي سجل منشور أو مُراجَع موجود (سجلات موجودة بالمعرّف
الخارجي تُتخطى، ونصوصها لا تُستبدل).

## دفتر الدفعات وchecksum

جدول `import_batches` (مفتاح مركّب `batch_id + phase`): `checksum` =
SHA-256 للجسم بعد ترتيب المفاتيح، `status`, `counters_json`, `errors_json`,
`source_release`, `created_at`, `updated_at`.

- نفس `batch_id` + نفس `checksum` + `completed`: إعادة التشغيل `idempotent` —
  صفر مفاهيم/مصادر جديدة (تُبلَّغ `skipped_existing`)، العلاقات `INSERT OR IGNORE`.
- نفس `batch_id` + checksum مختلف: `409 batch_checksum_mismatch`.
- دفعة مرفوضة تُسجَّل `rejected` مع كل الأخطاء، ولا تكتب أي محتوى.
- `dryRun=true` لا يكتب أي شيء — لا محتوى ولا دفتر — ويعيد التحذيرات والأخطاء
  والعدادات ومعاينة.

الاستئناف: `GET .../status?batch_id=...` يعيد كل الـphases المسجلة بهذا
الـ`batch_id` (بلا أسرار)؛ أعد إرسال الـphase الناقصة/المرفوضة بعد تصحيحها
بنفس `batch_id` أو جديد كما يلزم — نفس الـchecksum يعيد الآمن، والمختلف
يُرفض بـ409 حتى لا تُستبدل دفعة مطبقة بصمت.

## الحدود

| الحد | القيمة |
|---|---|
| حجم الجسم | 5 MiB (`413 payload_too_large`) |
| مصادر / دفعة | 200 |
| مفاهيم / دفعة | **75** (كما في ملفات الحزمة: 12 دفعة ×75) |
| علاقات / دفعة | **500** (5 دفعات في الحزمة) |
| `batch_id` | ≤ 200 حرف |

كل دفعة تُكتب في `DB.batch([...])` واحدة بعد تحقق كامل؛ أي خطأ تحقق يرفض
الدفعة كلها قبل أول كتابة.

## الاستجابة

نجاح استيراد حقيقي (`201`):

```json
{
  "dryRun": false, "phase": "concepts", "batch_id": "…", "checksum": "…",
  "total": 3, "imported": 3, "skipped_existing": 0,
  "errors": [], "warnings": [],
  "counters": {
    "concepts": 3, "inserted": 3, "preferred_labels": 9, "labels": 11,
    "statements": 18, "definitions": 9, "evidence": 78, "identifiers": 3
  },
  "items": [{ "row": 1, "external_key": "lis:ocr",
              "public_id": "SAL-CON-001046",
              "canonical_url": "/c/SAL-CON-001046", "status": "inserted" }]
}
```

رفض دفعة (`400 batch_rejected`): `{ error: { code, message, details:
{ batch_id, errors[], warnings[], counters } } }` — لا كتابة حدثت.

`dryRun` (`200`): نفس العدادات + `preview` (مصادر: مفاتيح وعناوين؛ مفاهيم:
عدادات التسميات والتعريفات لكل صف) + `valid`/`invalid`.

الأكواد: `invalid_format`, `invalid_phase`, `invalid_batch`, `empty_batch`,
`payload_too_large`, `too_many_rows`, `batch_rejected`,
`batch_checksum_mismatch` (409)، و401 من `requireOwner`.

### أمثلة curl (محليًا)

```bash
TOKEN=local-test-token  # من worker/.dev.vars — لا يُكتب في Git أبدًا
curl -s -X POST "http://127.0.0.1:8787/api/admin/import/v2/sources?dryRun=true" \
  -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  --data-binary @pilot-sources.json

curl -s -X POST "http://127.0.0.1:8787/api/admin/import/v2/concepts" \
  -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  --data-binary @pilot-concepts.json

curl -s "http://127.0.0.1:8787/api/admin/import/v2/status?batch_id=sal-gate-pilot-concepts" \
  -H "Authorization: Bearer $TOKEN"
```

## Rollback / Retry

- **Retry آمن**: أعد إرسال نفس الجسم ونفس `batch_id` — الـchecksum يطابق
  والدفتر `completed` فيعيد صفر تكرار. دفعة `rejected`: صحّح الأخطاء
  المُبلَّغة وأعد الإرسال (نفس الـ`batch_id` مسموح بعد تغيّر الجسم ما دامت
  الدفعة لم تُطبَّق؛ الدفتر يُحدَّث للحالة الجديدة).
- **Rollback**: المستورد لا ينشر شيئًا، فالتراجع المحتوائي = حذف بعينات
  محلية (`DELETE` على مفاهيم الـ`external_key` المستوردة مع تسلسل
  identifiers/metadata/labels/statements/evidence/relations في D1 المحلي).
  على الإنتاج لا يتم أي حذف تلقائي من هذه المسارات — أي تراجع إنتاج
  يدوي موثّق. صف الدفتر يبقى سجلًا تاريخيًا بعد الحذف المحلي.
- **حدود معروفة**: الـ`slug` المولّد
  `v2-<scheme>-<identifier>` لقراءة بشرية فقط (`canonical_url` هو
  `/c/SAL-CON-xxxxxx`)؛ تصادمات التسمية المفضلة تبقى تحذيرات تحتاج حسمًا
  تحريريًا قبل النشر؛ علاقات `use`/`used_for` محفوظة كأنواع، وعرضها في
  الواجهة العامة (ألوان الأطلس) يتبع معالجة لاحقة إن لزم.

## قرارات التصادم

9 حالات تسمية مفضلة متكررة في الحزمة الكاملة، مسجلة تحذيرات أثناء
الاستيراد دون أي دمج آلي. كل صف يحتاج قرار بلوتو وحده قبل أي نشر.
المعرفان هما المعرفان العامان (`SAL-CON-…`) للمفهومين المتصادمين.

| # | اللغة | التسمية المفضلة المكررة | المفهوم الأول | المفهوم الثاني |
|---|---|---|---|---|
| 1 | ar | الوصف الببليوجرافي | SAL-CON-000001 (الوصف الببليوجرافي، منشور قديم) | SAL-CON-000062 (الوصف الببليوجرافي) |
| 2 | ar | رقم الاستدعاء | SAL-CON-000100 (رقم الاستدعاء) | SAL-CON-000302 (رقم الاستدعاء) |
| 3 | en | Call Number | SAL-CON-000100 (رقم الاستدعاء) | SAL-CON-000302 (رقم الاستدعاء) |
| 4 | fr | Cote | SAL-CON-000100 (رقم الاستدعاء) | SAL-CON-000302 (رقم الاستدعاء) |
| 5 | en | COUNTER Code of Practice | SAL-CON-000250 (معيار كونتر لإحصاءات الاستخدام) | SAL-CON-000359 (مدونة ممارسات COUNTER) |
| 6 | fr | Code de bonnes pratiques COUNTER | SAL-CON-000250 (معيار كونتر لإحصاءات الاستخدام) | SAL-CON-000359 (مدونة ممارسات COUNTER) |
| 7 | fr | Bibliothèque universitaire | SAL-CON-000024 (المكتبة الأكاديمية) | SAL-CON-000025 (مكتبة جامعية) |
| 8 | fr | Recherche d’information | SAL-CON-000012 (البحث عن المعلومات) | SAL-CON-000147 (استرجاع المعلومات) |
| 9 | ar | رسوم معالجة المقال | SAL-CON-000232 (رسوم معالجة المقال) | SAL-CON-000780 (رسوم معالجة المقال) |

تحذير إضافي غير متعلق بهذه الجدول: رابط المصدر
`https://iiif.io/api/` مكرر داخل دفعة المصادر (`duplicate_url`).

## الاختبارات

`tests/import-v2.test.mjs` (بيانات في `tests/fixtures/v2-pilot.json`):
401 بلا توكن لكل الـphases، `dryRun` مصادر (مفتاح مكرر/رابط فاسد)،
`dryRun` مفاهيم (3 مفاهيم/9 مفضلة/9 تعريفات)، استيراد Pilot يبقى `draft`
غير عام ولا يحرّك عدادات النشر، إعادة استيراد بصفر تكرار، رفض دفعة علاقات
بمفتاح ناقص، اتجاه `broader` و`related` حافة واحدة، بقاء v1 عاملًا.
تشغيل: `BASE_URL=http://127.0.0.1:8787 OWNER_TOKEN=local-test-token node --test tests/import-v2.test.mjs`
