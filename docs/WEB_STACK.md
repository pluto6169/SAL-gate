# حزمة الويب المعتمدة — SAL Gate

**التاريخ:** 2026-12-14
**الحالة:** المرحلة 4 — إدخال المحتوى من غير كود: علاقات ومصادر وحقوق وتراخيص + صفحة `web/admin/` + canonical/og.
**النشر:** مؤجل بقرار صاحب المشروع. كل الأوامر هنا محلية فقط.

## 1. القرار

كل المنصة على Cloudflare، بلا Python وبلا خادم تقليدي:

| الطبقة | الخدمة | الاستخدام |
|---|---|---|
| الواجهة | Cloudflare Pages | ملفات HTML/CSS/JS الثابتة من `web/` |
| المنطق | Cloudflare Workers | مسارات API من `worker/src/` |
| البيانات | Cloudflare D1 | قاعدة SQLite مُدارة، والمخطط في `worker/db/migrations/` |
| الملفات | Cloudflare R2 | المستندات والصور، ربط `FILES` |

**اللغة:** TypeScript للـ Worker، وJavaScript عادي للواجهة.
**الريبو:** الفرع `feat/web-platform`. فرع `main` لا يُدفع عليه.

## 2. الهيكل

```
worker/
├── wrangler.toml                  إعداد Worker و D1 و R2 (قيم مكانية)
├── package.json                   أوامر التشغيل والفحص
├── tsconfig.json                  إعداد TypeScript الصارم
├── .dev.vars                      توكن محلي فقط (مستثنى من git)
├── src/
│   ├── index.ts                   نقطة الدخول والموجّه
│   ├── types.ts                   نوع Env (DB, FILES, OWNER_TOKEN)
│   ├── lib/responses.ts           رد JSON وأخطاء وحد أقصى للحمولة
│   ├── lib/auth.ts                حماية bearer token
│   ├── lib/arabic.ts              تطبيع النص العربي (للتخزين والبحث)
│   ├── lib/ids.ts                 توليد SAL-CON / SAL-AGT
│   ├── lib/audit.ts               كتابة revisions و review_events
│   └── routes/
│       ├── health.ts              /api/health و /api/health/db
│       ├── concepts.ts            قراءة عامة للمحتوى المنشور
│       ├── search.ts              بحث FTS5 في المحتوى المنشور
│       ├── content-admin.ts       علاقات ومصادر وحقوق وتراخيص وقوائم الإدارة
│       └── admin.ts               مسارات إدارية محمية (يستدعي content-admin)
└── db/migrations/
    ├── 0001_core_schema.sql       المخطط الأساسي (14 كيانًا + FTS5)
    ├── 0002_content_workflow.sql  الوسوم ودورة المراجعة والنشر
    └── 0003_relations_catalog.sql كتالوج أنواع العلاقات (SKOS + SAL + مخصص)

web/                               الصفحة الرئيسية وصفحة المفهوم (Pages)
├── index.html                     الهيكل العام + وسوم og الافتراضية
├── app.js                         البحث وصفحة المفهوم وcanonical/og وتبديل الثيم
├── tokens.css                     الألوان الستة للوضعين
├── styles.css                     التنسيق و RTL
├── admin/                         لوحة الإدارة (توكن في sessionStorage)
│   ├── index.html                 شاشة الدخول والنماذج والقوائم
│   ├── admin.js                   النداءات والأخطاء العربية
│   └── admin.css                  تنسيق اللوحة
└── _redirects                     تحويل /c/* إلى التطبيق
tests/                             بوابات الاختبار
docs/screenshots/                  لقطات الواجهة
docs/                              الوثائق
```

## 3. التشغيل المحلي (الأوامر المجرَّبة)

من جذر الريبو:

```bash
cd worker
npm install
```

الخطوة الأولى مرة واحدة فقط. بعدها لا تحتاج حساب Cloudflare ولا تسجيل دخول:

```bash
npm run db:migrate:local
```

تطبّق الـ migrations على D1 المحلي داخل `.wrangler/`. لا تتصل بالشبكة.

من الصفر (حذف قاعدة التطوير المحلية وإعادة البناء):

```bash
rm -rf worker/.wrangler
cd worker && npm run db:migrate:local
```

شغّل الـ Worker:

```bash
npm run dev
```

العنوان: `http://127.0.0.1:8787`

قراءة عامة:

```bash
curl -s http://127.0.0.1:8787/api/health
curl -s http://127.0.0.1:8787/api/health/db
curl -s "http://127.0.0.1:8787/api/concepts?limit=20"
curl -s http://127.0.0.1:8787/api/concepts/SAL-CON-000001
```

المسارات الإدارية تحتاج توكن. محليًا يُقرأ من `worker/.dev.vars`:

```
OWNER_TOKEN=local-test-token
```

مثال إنشاء وكيل ثم مفهوم:

```bash
TOKEN=local-test-token
curl -s -X POST http://127.0.0.1:8787/api/admin/agents \
  -H "Authorization: Bearer $TOKEN" -H "content-type: application/json" \
  -d '{"display_name":"Reviewer One","agent_type":"person"}'

curl -s -X POST http://127.0.0.1:8787/api/admin/concepts \
  -H "Authorization: Bearer $TOKEN" -H "content-type: application/json" \
  -d '{"canonical_slug":"knowledge-organization","page_title":"تنظيم المعرفة","scope":"general","concept_class":"field"}'
```

الاختبارات وفحص الأنواع (الـ Worker لازم يكون شغّالًا):

```bash
node --test tests/schema.test.mjs tests/smoke.test.mjs tests/workflow.test.mjs tests/search.test.mjs tests/content-admin.test.mjs
cd worker && npm run typecheck
```

> `node --test tests/` لا يعمل على Node 24 لأنه يعامل المجلد كملف. اكتب أسماء
> الملفات كما في الأمر أعلاه.

الواجهة وحدها (نافذة ثانية، من جذر الريبو):

```bash
npx wrangler pages dev web --port 8788
```

افتح `http://127.0.0.1:8788`. الصفحة تنادي `/api/health` على نفس المنفذ.
الربط النسبي مؤجل مع قرار النشر.

## 4. المسارات

| المسار | الحماية | الوظيفة |
|---|---|---|
| `GET /api/health` | عام | حالة الخدمة |
| `GET /api/health/db` | عام | اتصال D1 |
| `GET /api/concepts` | عام | المفاهيم المنشورة فقط |
| `GET /api/concepts/:publicId` | عام | مفهوم منشور بتسمياته وعباراته ووسومه ومصادره وعلاقاته |
| `GET /api/search?q=&lang=&limit=` | عام | بحث FTS5 في المحتوى المنشور فقط |
| `POST /api/admin/agents` | توكن | إنشاء وكيل |
| `POST /api/admin/concepts` | توكن | إنشاء مفهوم بحالة `draft` |
| `POST /api/admin/concepts/:id/labels` | توكن | إضافة تسمية بحالة `pending` |
| `POST /api/admin/concepts/:id/statements` | توكن | إضافة عبارة بحالة `draft` |
| `POST /api/admin/concepts/:id/tags` | توكن | ربط وسم؛ الجديد يرجع `pending` |
| `POST /api/admin/concepts/:id/publish` | توكن | نشر المفهوم |
| `POST /api/admin/labels/:id/submit` | توكن | تقديم للمراجعة |
| `POST /api/admin/labels/:id/approve` | توكن | اعتماد بمراجع |
| `POST /api/admin/labels/:id/publish` | توكن | نشر |
| `POST /api/admin/statements/:id/submit` | توكن | تقديم للمراجعة |
| `POST /api/admin/statements/:id/approve` | توكن | اعتماد بمراجع |
| `POST /api/admin/statements/:id/publish` | توكن | نشر |
| `POST /api/admin/tags/:id/approve` | توكن | اعتماد وسم |
| `GET /api/admin/concepts` | توكن | كل المفاهيم بحالتها وتسمياتها وعباراتها |
| `GET /api/admin/relation-types` | توكن | كتالوج أنواع العلاقات |
| `GET/POST /api/admin/relations` | توكن | عرض/إنشاء علاقة بين مفهومين |
| `PATCH/DELETE /api/admin/relations/:id` | توكن | تعديل علاقة أو حذفها ناعمًا (`archived`) |
| `GET/POST /api/admin/sources` | توكن | عرض/إنشاء مصدر بكل حقول السجل |
| `POST /api/admin/statements/:id/evidence` | توكن | ربط مصدر بعبارة مع `locator` و`evidence_role` |
| `POST /api/admin/sources/:id/rights` | توكن | تسجيل/تحديث `rights_assessment` لاستخدام معين |
| `GET/POST /api/admin/licenses` | توكن | بحث/إنشاء ترخيص |

`approve` يحتاج `reviewer_agent_id`. لا يوجد تعديل بدون سجل: كل عملية تكتب صفًا
في `revisions`، وكل اعتماد يكتب صفًا في `review_events`.

العلاقة تُنشأ بحالة `draft` إن لم يُحدَّد غيرها، وتُعرض عامًّا فقط عندما
`status = 'approved'` والمفهومان منشوران. النوع من `relation_types`؛ النوع
المخصص يُسجَّل فيه `code` و`label` ويحتاج `relation_label` عند الإنشاء.
الحذف ناعم دائمًا: `DELETE` يجعل الحالة `archived` ولا يحذف الصف.

## 5. قواعد القراءة العامة

- المفهوم يظهر فقط عندما `lifecycle_state = 'published'`.
- التسمية تظهر فقط عندما `status = 'approved'` و`published_at` موجود.
- العبارة تظهر فقط عندما `status = 'approved'` و`published_at` موجود و
  `authorship_type <> 'ai_draft'`.
- الوسم يظهر فقط عندما `tags.status = 'approved'`.
- لا يظهر أي حقل داخلي مثل `id` الرقمي أو `reviewed_by_agent_id`.

## 6. قواعد مسار الكتابة

1. **الحماية:** `OWNER_TOKEN` إلزامي لكل `/api/admin/*`. إذا لم يكن موجودًا
   ترجع الخدمة **503** لكل المسارات الإدارية. التوكن الخاطئ أو الغائب يرجع **401**.
2. **التحقق:** كل حقل يُفحص على الخادم: اللغة، النوع، طول النص، وجود الوكيل،
   صيغة الـ slug، وأن الترجمة لها `source_lang`.
3. **حد الحمولة:** 16 كيلوبايت لكل طلب. الزيادة ترجع **413**.
4. **`ai_draft`:** يرفض الكود نشره برمز `ai_draft_not_publishable`، وقاعدة
   البيانات ترفضه أيضًا بتريجر.
5. **النشر:** لا تُنشر عبارة أو تسمية قبل `approved`. ولا يُنشر مفهوم بلا تسمية
   معتمدة ومنشورة.
6. **الأخطاء:** كلها JSON بالشكل `{"error":{"code":"...","message":"..."}}`.

## 7. المخطط

الملف `0001_core_schema.sql`: 14 كيانًا + `search_index` FTS5.
الملف `0002_content_workflow.sql`: `tags` و`concept_tags`، وأعمدة
`submitted_at` و`reviewed_at` و`reviewed_by_agent_id` و`published_at`،
وتريجرات منع النشر، وإضافة الوسوم للفهرس، وتوسيع أنواع الكيانات في
`revisions` و`review_events` لتشمل `tag`.
الملف `0003_relations_catalog.sql`: جدول `relation_types` (code، label،
vocabulary = skos/sal/custom) مع بذور SKOS وSAL، وإعادة بناء `relations`
بمفتاح أجنبي إلى الكتالوج وعمود `updated_at`.

### حقول القسم 7 من وثيقة نموذج البيانات

| الحقل | مكانه |
|---|---|
| `page_title` | `concepts.page_title` |
| `canonical_url` | `concepts.canonical_url` (بقيد `/c/<public_id>`) |
| `publication_date` | `concepts.publication_date` |
| `updated_at` | أعمدة `updated_at` في الجداول |
| `version_identifier` | `concepts.version_identifier` |
| `site_title` | ثابت في الكود: `SAL Gate` |
| `language` | `labels.lang` و`statements.lang` |
| `accessed_at` | وقت الاستشهاد في الواجهة، لا يُخزَّن |

`scope` نص حر كما اعتمدت، وبلا CHECK. القيم المقترحة للواجهة لاحقًا:
general, classification, cataloging, indexing, reference_services,
information_retrieval, archives, metadata.

## 8. النشر (مؤجل — لا تنفّذ الآن)

```bash
npx wrangler login
npx wrangler d1 create sal-gate
# انسخ database_id إلى worker/wrangler.toml
npx wrangler d1 migrations apply sal-gate --remote
npx wrangler r2 bucket create sal-gate-files
cd worker && npm run deploy
npx wrangler pages deploy web --project-name sal-gate
```

`database_id` و`bucket_name` قيمتان مكانيتان حتى ذلك الحين.

## 9. البحث

المسار: `GET /api/search?q=...&lang=ar&limit=20`.

- التطبيع في `worker/src/lib/arabic.ts`: الهمزات والألف، الياء والألف المقصورة،
  التاء المربوطة والهاء، التشكيل والتطويل، الأرقام العربية، والمسافات. نفس
  الدالة تُستخدم عند تخزين `text_normalized` وعند البحث، فلا يختلف الطرفان.
- البحث في `search_index` (FTS5) على التسميات والعبارات والوسوم المعتمدة فقط.
- النتائج تستبعد المسودات، و`ai_draft`، والوسوم `pending`، والمفاهيم غير المنشورة.
- `limit` الافتراضي 20 والأقصى 50.
- `q` أقل من حرفين → **400** بالرمز `query_too_short`.
- استعلام بلا حروف أو أرقام بعد التطبيع (مثل `"*()`) → **400** بالرمز
  `invalid_query`. لا يصل أي رمز من رموز FTS إلى المحلل، فلا يوجد **500**.
- كل نتيجة ترجع `public_id` و`canonical_url` و`page_title` ومقتطفًا من النص.

أمثلة مجرَّبة: «فهرسه» تجد «فهرسة»، و«ارشيف» تجد «أرشيف»، و«مكتبه» تجد
«مكتبة». الاختبارات في `tests/search.test.mjs`.

## 10. الواجهة

- `/` صفحة البحث: مربع بحث عربي، النتائج روابط `/c/<public_id>`.
- `/c/<public_id>` صفحة المفهوم: العنوان، التسميات البديلة، التعريف، ملاحظة
  النطاق، العلاقات، الوسوم، المصادر، ثم سطر ثابت بالرابط الدائم وآخر تحديث
  ومعرّف النسخة.
- النداء نسبي `/api/...`. لو تعذّر الاتصال تظهر رسالة عربية واضحة، لا شاشة بيضاء.
- RTL كامل و`_redirects` يخدم صفحة المفهوم على Pages.
- canonical: عند فتح المفهوم يُضاف `<link rel="canonical">` بقيمة `origin + canonical_url`
  (أي `/c/<public_id>`)، ومعه `og:title` و`og:description` (من التعريف) و`og:url`
  و`og:type=article` و`og:site_name`. العرض على الخادم مؤجل، فالزاحف الذي لا
  يشغّل JS يرى الوسوم الافتراضية فقط.
- `/admin/`: صفحة إدارة منفصلة، `noindex`، توكن المالك في `sessionStorage` بمفتاح
  `sal-owner-token`، ولا توكن في الكود. قبل التحقق تظهر شاشة الدخول فقط؛
  التوكن الغلط يرجع 401 فتبقى اللوحة مخفية مع رسالة عربية.
  - إنشاء مفهوم = وكيل (اسم المسؤول) + مفهوم + تسمية عربية + عبارة تعريف.
  - إضافة علاقة من قائمة الأنواع، أو نوع مخصص بـ code واسم.
  - إنشاء ترخيص، ثم مصدر بكل حقوله، وربطه برقم عبارة مع `locator`.
  - قائمة المفاهيم بحالتها وأزرار: تقديم للمراجعة، اعتماد، نشر.
  - كل الأخطاء تُترجم إلى رسالة عربية من رمز الخطأ.

اللقطات في `docs/screenshots/`: `home-dark.png`، `search-results.png`،
`concept-dark.png`، `home-mobile.png`، `concept-light-mobile.png`،
`admin-panel.png`، `admin-concepts.png`، `concept-relations.png`.

## 11. الألوان

`web/tokens.css` فيه ستة ألوان أساسية ومقابلها في الوضع الفاتح:

| اللون | الداكن | الفاتح | الاستخدام |
|---|---|---|---|
| الأسود | `#07060a` | `#fbf9f6` | الخلفية الأساسية |
| البنفسجي | `#b79cff` | `#5b2e9e` | لون العلامة والأزرار |
| الأصفر الفاتح | `#f5e6a8` | `#6b4e00` | النصوص المهمة والتركيز |
| السماوي | `#6fe3ee` | `#0b6470` | الروابط |
| النبيتي | `#d76a8c` | `#7a1d3c` | الحالات القوية |
| الوردي | `#ff9ab8` | `#a3245a` | التنبيهات |

الأسود هو الافتراضي. زر التبديل يحفظ الاختيار في `localStorage` باسم
`sal-theme`. قياس التباين على الخلفية: الداكن 8.86–18.37، والفاتح 6.51–18.77،
أي أعلى من 4.5 للنص العادي في الحالتين.

## 12. ما ليس في هذه المرحلة

- لا عرض على الخادم (SSR) لصفحة المفهوم؛ الـ canonical والـ og يُضافان في المتصفح.
- لا رفع ملفات إلى R2.
- لا مصادقة مستخدمين متعددة؛ توكن مالك واحد بلا أدوار.
- لا نشر ولا حساب Cloudflare.
- لا صفحة للسجل أو المراجعة داخل الواجهة.
