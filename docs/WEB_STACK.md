# حزمة الويب المعتمدة — SAL Gate

**التاريخ:** 2026-12-14
**الحالة:** المرحلة 6 — الحسابات ومساحة العمل (مستخدم عادي، جلسة آمنة، مفضلة وملاحظات ومجموعات خاصة بالمستخدم)، فوق الأطلس التفاعلي مع التوسيع واللون المخصص. اختبارات: 60/60 (منها 3 للبحث التقريبي).
**النشر:** مؤجل بقرار صاحب المشروع. كل الأوامر هنا محلية فقط.

## 1. القرار

كل المنصة على Cloudflare، بلا Python وبلا خادم تقليدي:

| الطبقة | الخدمة | الاستخدام |
|---|---|---|
| الواجهة | Cloudflare Workers (Assets) | ملفات HTML/CSS/JS الثابتة من `web/` |
| المنطق | Cloudflare Workers | مسارات API وصفحة المفهوم على الخادم من `worker/src/` |
| البيانات | Cloudflare D1 | قاعدة SQLite مُدارة، والمخطط في `worker/db/migrations/` |
| الملفات | Cloudflare R2 | المستندات والصور، ربط `FILES` |

**اللغة:** TypeScript للـ Worker، وJavaScript عادي للواجهة.
**الريبو:** الفرع الحالي `feat/fuzzy-search` (من `main`). فرع `main` لا يُدفع عليه في جولة البحث التقريبي.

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
│   ├── lib/fuzzy.ts               مسافة التحرير المحدودة وميزانية البحث التقريبي والبادئات العربية
│   ├── lib/ids.ts                 توليد SAL-CON / SAL-AGT
│   ├── lib/audit.ts               كتابة revisions و review_events
│   ├── lib/html.ts                قوالب HTML: المفهوم، 404، sitemap، robots
│   ├── lib/accounts.ts            تجزئة PBKDF2 وجلسات آمنة وrate limit للدخول
│   ├── lib/csv.ts                 محلل وكاتب CSV
│   └── routes/
│       ├── health.ts              /api/health و /api/health/db
│       ├── concepts.ts            قراءة عامة للمحتوى المنشور
│       ├── search.ts              بحث FTS5 + طبقة تقريبية و«هل تقصد» في المحتوى المنشور
│       ├── pages.ts               /c/:id و /sitemap.xml و /robots.txt وصفحة نتائج /search على الخادم
│       ├── import-export.ts       /api/admin/import و /api/admin/export
│       ├── schemes.ts             الخطط والعقد والمواضع + صفحات الشجرة
│       ├── atlas.ts               بيانات الأطلس (محور + جولة أولى + توسيع) وصفحة /atlas
│       ├── accounts.ts            تسجيل/دخول/جلسة + مساحة العمل + تصدير وحذف الحساب وصفحات /login و/register و/account
│       ├── content-admin.ts       علاقات ومصادر وحقوق وتراخيص وقوائم الإدارة
│       └── admin.ts               مسارات إدارية محمية (يستدعي content-admin)
└── db/migrations/
    ├── 0001_core_schema.sql       المخطط الأساسي (14 كيانًا + FTS5)
    ├── 0002_content_workflow.sql  الوسوم ودورة المراجعة والنشر
    ├── 0003_relations_catalog.sql كتالوج أنواع العلاقات (SKOS + SAL + مخصص)
    ├── 0004_scheme_tree.sql       حذف ناعم للخطط/العقد وموضع أساسي لكل خطة
    ├── 0005_relation_type_color.sql لون hex اختياري لنوع العلاقة المخصص + نوع كيان المراجعة relation_type
    └── 0006_accounts_workspace.sql حسابات وجلسات ومساحة عمل (مفضلة وملاحظات ومجموعات) + أنواع كيانات مستخدم في revisions/review_events

web/                               الملفات الثابتة (Worker Assets)
├── index.html                     الصفحة الرئيسية + وسوم og الثابتة
├── app.js                         البحث وnoindex النتائج وتبديل الثيم فقط
├── workspace.js                   تعزيز JS لنماذج الحساب/مساحة العمل (النماذج تعمل بلا JS أيضًا)
├── tokens.css                     الألوان الستة للوضعين
├── styles.css                     التنسيق و RTL
├── favicon.svg                    أيقونة العلامة
├── admin/                         لوحة الإدارة (توكن في sessionStorage)
│   ├── index.html                 شاشة الدخول والنماذج والقوائم
│   ├── admin.js                   النداءات والأخطاء العربية
│   └── admin.css                  تنسيق اللوحة
└── _redirects                     ملاحظة فقط: /c/* يخدمها الـ Worker
tests/                             بوابات الاختبار (منها schemes.test.mjs)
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

العنوان: `http://127.0.0.1:8787`. نفس الـ Worker يخدم الموقع الثابت من
`../web` (ربط `ASSETS`) وصفحات المفهوم من الخادم، فلا تحتاج خادمًا ثانيًا.

قراءة عامة:

```bash
curl -s http://127.0.0.1:8787/api/health
curl -s http://127.0.0.1:8787/api/health/db
curl -s "http://127.0.0.1:8787/api/concepts?limit=20"
curl -s http://127.0.0.1:8787/api/concepts/SAL-CON-000001
curl -s -o /dev/null -w "%{http_code} %{content_type}\n" http://127.0.0.1:8787/c/SAL-CON-000001
curl -s http://127.0.0.1:8787/sitemap.xml
curl -s http://127.0.0.1:8787/robots.txt
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:8787/c/SAL-CON-999999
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
node --test tests/schema.test.mjs tests/smoke.test.mjs tests/workflow.test.mjs tests/search.test.mjs tests/content-admin.test.mjs tests/ssr.test.mjs tests/import-export.test.mjs tests/schemes.test.mjs tests/languages.test.mjs tests/atlas.test.mjs tests/accounts.test.mjs tests/fuzzy.test.mjs
cd worker && npm run typecheck
```

> `node --test tests/` لا يعمل على Node 24 لأنه يعامل المجلد كملف. اكتب أسماء
> الملفات كما في الأمر أعلاه.

صفحة المفهوم تُقرأ كما هي من الخادم: `curl -s http://127.0.0.1:8787/c/SAL-CON-000001`
يرجع HTML كاملًا فيه العنوان والتعريف وcanonical وog. لا حاجة إلى تشغيل JS
لرؤية المحتوى.

## 4. المسارات

| المسار | الحماية | الوظيفة |
|---|---|---|
| `GET /api/health` | عام | حالة الخدمة |
| `GET /api/health/db` | عام | اتصال D1 |
| `GET /api/concepts` | عام | المفاهيم المنشورة فقط |
| `GET /api/concepts/:publicId` | عام | مفهوم منشور بتسمياته وعباراته ووسومه ومصادره وعلاقاته |
| `GET /api/search?q=&lang=&limit=` | عام | بحث FTS5 + طبقة تقريبية عند قلة النتائج، مع `suggestions` و`distance` لكل نتيجة |
| `GET /c/:publicId` | عام | صفحة مفهوم HTML كاملة على الخادم (SSR) |
| `POST /api/auth/register` | عام | إنشاء مستخدم عادي + جلسة (كوكي) |
| `POST /api/auth/login` | عام | دخول بالبريد وكلمة السر؛ حد 5 محاولات فاشلة/15 دقيقة (IP+بريد) ثم 429 |
| `POST /api/auth/logout` | جلسة | إنهاء الجلسة الحالية |
| `GET /api/auth/me` | جلسة | بيانات المستخدم الحالي فقط |
| `GET/POST/DELETE /api/workspace/favorites` | جلسة | مفضلتي: مفاهيم محفوظة للمستخدم نفسه |
| `GET/POST/DELETE /api/workspace/notes[/:id]` | جلسة | ملاحظاتي: ملاحظة حرة على مفهوم منشور |
| `GET/POST/PATCH/DELETE /api/workspace/collections[/:id]` + عناصرها | جلسة | مجموعاتي: خاصة افتراضيًا، عناصرها مفاهيم منشورة |
| `GET /api/account/export` | جلسة | تصدير JSON لبيانات المستخدم نفسه فقط (بلا جداول إدارية ولا تجزئة كلمة سر) |
| `POST /api/account/delete` | جلسة + كلمة سر | حذف الحساب وتعطيله وحذف بياناته فعليًا، وتسجيله في revisions |
| `GET /login` و`/register` و`/account` و`/logout` | — | صفحات الحساب ومساحة العمل على الخادم |
| `GET /sitemap.xml` | عام | كل المفاهيم المنشورة من القاعدة |
| `GET /robots.txt` | عام | توجيه الزواحف إلى الخريطة |
| `POST /api/admin/import?dryRun=true` | توكن | استيراد JSON/CSV؛ التجربة لا تكتب شيئًا |
| `GET /api/admin/export?format=json\|csv` | توكن | تصدير كامل كملف (لا تصدير عام) |
| `GET/POST /api/admin/schemes` | توكن | عرض/إنشاء خطة معرفة |
| `POST /api/admin/schemes/:id/nodes` | توكن | إنشاء عقدة في الجذر أو تحت أب |
| `PATCH/DELETE /api/admin/nodes/:id` | توكن | نقل/إعادة ترتيب/حذف ناعم (مع الشجرة الفرعية) |
| `POST /api/admin/nodes/:id/placements` | توكن | وضع مفهوم في عقدة |
| `GET /api/schemes` | عام | الخطط مع عدد العقد والمفاهيم المنشورة |
| `GET /api/schemes/:id/tree` | عام | الشجرة كاملة للمنشور فقط |
| `GET /api/search?q=&lang=` | عام | `lang` اختياري؛ غيابه = كل اللغات |
| `GET /t/` و`/t/:code` و`/t/:code/:node` | عام | صفحات الخطط والعقد على الخادم |
| `PATCH /api/admin/relation-types/:code` | توكن | لون hex لنوع مخصص فقط |
| `GET /atlas?focus=&relation=&branch=&limit=&expand=` | عام | أطلس المفاهيم: SVG على الخادم وفلترة وتوسيع عند الطلب |
| `PATCH /api/admin/relation-types/:code` | توكن | لون hex لنوع مخصص فقط؛ الأنواع العشرة الأساسية مرفوضة |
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

#### 6.5 الحسابات وصلاحياتها

- المستخدم العادي لا يملك أي صلاحية إدارية: `/api/admin/*` يرجع **401**
  (لا يوجد توكن مالك)، وصفحة `/admin/` ترجع **403** له. دور `owner` يبقى
  على `OWNER_TOKEN` وحده كما هو، ولم يُكسر.
- كلمة السر تُجزَّأ بـ PBKDF2-SHA256 (100000 دورة، ملح عشوائي) من Web Crypto،
  والجلسة توكن عشوائي 32 بايت يُخزَّن مُجزَّأً (SHA-256) فقط. الكوكي
  `sal-session` بـ `HttpOnly; Secure; SameSite=Lax`، بعمر 30 يومًا وتجديد
  عند النشاط بعد 24 ساعة. لا تجزئة كلمة سر ولا توكن جلسة خام في أي تصدير.
- كل مسارات مساحة العمل تمر عبر `requireUser()`: بلا جلسة **401**، وكل استعلام
  مقيَّد بـ `user_id` الحالي — مستخدم لا يرى ولا يحذف بيانات غيره أبدًا
  (مختبر بالعزل بين مستخدمين مفاهيم منشورة فعليًا).
- النشر على Cloudflare ما زال مؤجلًا: مفيش D1 remote ولا secrets ولا deploy
  في هذه الجولة. مفيش دخول بجوجل ومفيش رسائل بريد تُرسَل.

## 7. المخطط

الملف `0001_core_schema.sql`: 14 كيانًا + `search_index` FTS5.
الملف `0002_content_workflow.sql`: `tags` و`concept_tags`، وأعمدة
`submitted_at` و`reviewed_at` و`reviewed_by_agent_id` و`published_at`،
وتريجرات منع النشر، وإضافة الوسوم للفهرس، وتوسيع أنواع الكيانات في
`revisions` و`review_events` لتشمل `tag`.
الملف `0003_relations_catalog.sql`: جدول `relation_types` (code، label،
vocabulary = skos/sal/custom) مع بذور SKOS وSAL، وإعادة بناء `relations`
بمفتاح أجنبي إلى الكتالوج وعمود `updated_at`.

الملف `0006_accounts_workspace.sql`: جداول `users` و`sessions` و`favorites`
و`concept_notes` و`collections` و`collection_items` و`login_attempts`، وإعادة
بناء `revisions` و`review_events` بقيم كيانات `user` و`user_favorite`
و`user_note` و`user_collection`.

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
```

النشر الواحد يرفع الـ Worker مع ملفات `../web` (ASSETS) وصفحات المفهوم معًا.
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

### الطبقة التقريبية (fuzzy) و«هل تقصد»

- لو البحث الدقيق رجع أقل من 3 مفاهيم، تُشغَّل طبقة تقريبية محلية على الخادم
  (`worker/src/lib/fuzzy.ts`) بلا أي خدمة خارجية أو مفاتيح أو AI: مسافة تحرير
  محدودة (optimal string alignment) على الكلمات، مع تحمّل قلب حرفين متجاورين،
  وحروف متشابهة كتابيًا (مثل ت/ط وث/ذ) بتكلفة أخف، وحرف ناقص/زائد، وبادئات
  عربية (ال، و، ب، ف، ل، ك) كمتغيرات للكلمة فلا يعاقب «الببليوجرافي» مقابل
  «ببليوجرافي». حد المسافة حسب طول التوكن: 1 للقصير (≤3)، 2 (≤7)، 3 للأطول.
- يجب أن يطابق **كل** توكن في الاستعلام داخل مسافة (دلالة AND مثل FTS)، فكلمة
  عامة واحدة داخل تعريف لا تسحب مفهومًا بعيدًا، ولا يظهر وسم معلّق أبدًا:
  المرشحات بنفس قواعد الرؤية (معتمد ومنشور، و`ai_draft` مستبعد).
- الترتيب: المطابق تمامًا أولًا، ثم مسافة أقل، ثم الشعبية (عدد وسوم المفهوم)،
  ثم الحداثة، ثم `public_id`. كل مفهوم يظهر مرة واحدة كحد أقصى.
- «هل تقصد»: حد أقصى 3 اقتراحات مرتبة بالمسافة، بلا تكرار بالصيغة المطبّعة،
  وتُرجع أيضًا في `suggestions` بمسار API، وتُعرض في صفحة `/search` من الخادم
  (HTML كامل بلا JS) بروابط تبحث بالكلمة المصححة، وفي الواجهة JS بنفس الشكل.
- الميزانية: 150ms للطبقة التقريبية وحد أقصى 800 صف مرشح (300 تسمية + 150 وسم
  + 350 عبارة) و4 توكنات كحد أقصى. الـ150ms اختيار تحفّظي: الـFTS الدقيق عادة
  أقل من 50ms، فالمجموع يبقى في حدود ربع ثانية، والطبقة التقريبية لا يجب أبدًا
  أن تتحول إلى مسح كامل — عند انتهاء الوقت تُرجع ما وُجد حتى لحظته.
- حماية الإدخال: أكثر من 120 حرفًا أو 8 كلمات → **400** بالرمز `query_too_long`،
  والفارغ/الأقل من حرفين يبقى كما هو (`query_too_short`/`invalid_query`).
- الاختبارات في `tests/fuzzy.test.mjs`: خطأ حرف، حرف ناقص، تشكيل عربي، خطأ
  إنجليزي، بلا اقتراحات عبثية، بلا تكرار، حد زمن، رفض الاستعلام الطويل،
  وصفحة `/search` فيها «هل تقصد». اللقطة: `docs/screenshots/fuzzy-did-you-mean.png`.

## 10. الواجهة

- `/` صفحة البحث: مربع بحث عربي، النتائج روابط `/c/<public_id>`.
- `/c/<public_id>` صفحة المفهوم تُبنى على الخادم: العنوان، التسميات البديلة،
  التعريف، ملاحظة النطاق، العلاقات، الوسوم، المصادر، ثم سطر ثابت بالرابط الدائم
  وآخر تحديث ومعرّف النسخة — كل ذلك داخل HTML الأول.
- `?lang=ar|en|fr` يختار لغة الصفحة (الافتراضي `ar`). المحتوى يُفلتر باللغة تمامًا:
  تسميات وعبارات ووسوم تلك اللغة فقط، بلا خلط.
- إن لم يكن المفهوم منشورًا في اللغة المطلوبة، تعرض الصفحة رسالة عربية صريحة
  «هذا المفهوم متاح العربية فقط حالياً» وروابط للنسخ المتاحة، ولا تعرض محتوى لغة أخرى.
- شريط اللغات يعرض المتاح فعلًا (تسمية مفضلة معتمدة ومنشورة)؛ الحالي غير قابل للنقر.
- `<html lang dir>` يتبع اللغة: `rtl` للعربية و`ltr` للإنجليزية والفرنسية، والواجهة
  تستخدم خصائص منطقية فتتبع الاتجاه.
- `<link rel="alternate" hreflang>` لكل لغة متاحة + `x-default` للعربية،
  وcanonical للصفحة نفسها (`?lang=fr` مثلًا).
- اللغة المختارة تُحفظ في كوكي `sal-lang` سنة واحدة، وتُستخدم كافتراضي عند غياب `?lang`.
- الصفحة تبقى مقروءة لو أُوقف JS؛ يبقى JS فقط لتبديل الثيم وزر النسخ.
- `title` و`meta description` و`<link rel="canonical">` و`og:*` تُكتب في الـ HTML
  على الخادم، بلا JavaScript. الـ canonical = `origin + /c/<public_id>`.
- صفحة غير موجودة أو غير منشورة → **404** حقيقية مع صفحة عربية، وليست شاشة بيضاء.
- الصفحة تبقى مقروءة لو أُوقف JS؛ يبقى JS فقط لتبديل الثيم.
- `/` صفحة البحث تعمل على العميل، وفيها عنوان ووصف ثابتان في HTML. عند وجود
  `?q=` يضيف السكربت `robots=noindex` ويجعل canonical للجذر.
- `sitemap.xml` يتولد من `concepts` حيث `lifecycle_state = 'published'`،
  و`robots.txt` يشير إليه. لا ملف ثابت.
- `/admin/`: صفحة إدارة منفصلة، `noindex`، توكن المالك في `sessionStorage` بمفتاح
  `sal-owner-token`، ولا توكن في الكود. قبل التحقق تظهر شاشة الدخول فقط؛
  التوكن الغلط يرجع 401 فتبقى اللوحة مخفية مع رسالة عربية.
  - إنشاء مفهوم = وكيل (اسم المسؤول) + مفهوم + تسمية عربية + عبارة تعريف.
  - إضافة علاقة من قائمة الأنواع، أو نوع مخصص بـ code واسم.
  - إنشاء ترخيص، ثم مصدر بكل حقوله، وربطه برقم عبارة مع `locator`.
  - قائمة المفاهيم بحالتها وأزرار: تقديم للمراجعة، اعتماد، نشر.
  - كل الأخطاء تُترجم إلى رسالة عربية من رمز الخطأ.

## 10.1 الاستيراد والتصدير

- `POST /api/admin/import` يقبل JSON أو CSV، حتى 1000 صف و5 ميجابايت.
- `?dryRun=true` يرجع تقريرًا فقط: العدد والصفوف الصحيحة والأخطاء بالعربي مع رقم الصف.
- الاستيراد الحقيقي all-or-nothing: أي خطأ يرفض الملف كله، وكل الصفوف الصحيحة تُكتب
  في معاملة واحدة. الحالة بعد الاستيراد `draft`، و`public_id` من المسلسل، ولكل صف
  صفّ في `revisions`.
- التسمية المفضلة المكررة في نفس اللغة (بعد التطبيع) ترفض الصف.
- التفاصيل وأعمدة CSV والمثال: `docs/IMPORT_EXPORT.md` و
  `docs/examples/concepts-sample.csv`.
- `GET /api/admin/export` للمسؤول فقط: JSON لكل الجداول، أو CSV بأعمدة الاستيراد.

## 10.2 الخطط والشجرة

- `knowledge_schemes` ← `knowledge_nodes` (أب/ابن + `sort_order`) ← `concept_placements`.
- موضع أساسي واحد لكل مفهوم **في كل خطة** (فهرس فريد على `concept_id, scheme_id` حيث `is_primary = 1`).
- نقل عقدة تحت إحدى عقدها الفرعية مرفوض بـ `cycle_not_allowed` ورسالة عربية.
- الحذف ناعم: العقدة وكل شجرتها الفرعية تُخفى (`deleted_at`) ولا تُحذف صفوفها.
- القراءة العامة تعرض المفاهيم المنشورة فقط، وتخفي العقد التي لا مفهوم منشور فيها ولا ابن ظاهر لها.
- `/t/:code` شجرة `<details>` تعمل بلا JS، و`/t/:code/:node` فيها breadcrumb وأبناء ومفاهيم.
- صفحة المفهوم تعرض «موضعه في الشجرة» كمسار روابط لكل خطة.

## 10.3 الاستشهاد

- بلوك «استشهد بهذا المفهوم» في صفحة المفهوم، بنسختين مولّدتين على الخادم:
  استشهاد نصي، وAPA مبسّط (`العنوان. (السنة). SAL Gate. الرابط`).
- النصان يظهران في HTML الأول ويحتويان العنوان والرابط الدائم وتاريخ آخر تحديث
  ومعرّف النسخة، مع زر «نسخ» لكل نص. النسخ JS فقط، وله بديل `execCommand`.
- لا زر تنزيل أو تصدير في أي صفحة عامة.
- في صفحات `en`/`fr` يُقرأ عنوان المفهوم الهدف من تسميته المفضلة بنفس اللغة.
  إن غابت، يُعرض العنوان العربي مع `lang="ar"` ووسم واضح «in Arabic». المصادر تُوسم
  كذلك لأن بياناتها محفوظة بالعربية.

## 10.4 الأطلس التفاعلي

- `/atlas` صفحة عامة: مفهوم محور + جيرانه من العلاقات المعتمدة، بجولة أولى فقط
  (حد أقصى 24 جارًا، `limit` يقبل قيمة أقل للاختبار).
- **التوسيع عند الطلب:** رابط «توسيع» على أي جار (في لوحة العقدة وفي البديل النصي)
  يطلب جيرانها من الخادم (`?expand=<public_id>` متكرر، مع الحفاظ على المحور).
  حد أقصى 12 عقدة جديدة لكل توسيع و60 عقدة إجمالًا في الرسم، مع منع التكرار في
  العقد والعلاقات وتنبيه عربي عند الوصول للحد. زر «رجوع إلى الجولة الأولى» يعيد
  الرسم كما بدأ. الأطلس يبقى مقروءًا، والمفتاح والبديل النصي `<details>` محدّثان
  بعد كل توسيع.
- **لون النوع المخصص:** عمود `color` (hex) اختياري في `relation_types` (migration 0005).
  تُضبط الأنواع المخصصة فقط من لوحة الإدارة (حقل لون عند الإنشاء، وزر حفظ لون لقائمة
  الأنواع المخصصة عبر `PATCH /api/admin/relation-types/:code`). الأنواع العشرة الأساسية
  ألوانها ثابتة في `tokens.css` وتُرفض أي محاولة تغييرها (400). عند استخدام لون مخصص،
  يُحترم فقط لو حقق تباينًا مقبولًا (≥3:1) ضد سطح الغامق `#131018` وضد الأبيض؛ وإلا
  يُستبدل بأقرب درجة من ألوان المشروع (`safeRelationColor` في `worker/src/lib/atlas.ts`)،
  والرمادي قليل التشبع يتحول إلى `var(--text-muted)`. اللون الفعلي يظهر في المفتاح والرسم.
- الرسم SVG يُبنى على الخادم بلا مكتبات وبلا CDN. كل عقدة رابط إلى صفحة المفهوم،
  وكل علاقة عنصر قابل للتركيز يحمل نوعها واتجاهها.
- لكل نوع علاقة لون ثابت في `web/tokens.css` (`--rel-broader` … إلخ) ومقابله في
  الوضع الفاتح، مع شكل خط مختلف (متصل/متقطع/منقّط) ورمز مختلف (مثلث/معين/مربع/دائرة).
  مفتاح الألوان يعرض الأنواع العشرة المتاحة وأي نوع مخصص مستخدم في الرسم.
- التفاعل في `web/atlas.js`: لوحة تفاصيل للعقدة (تسمية، تعريف، حالة، رابط، رابط توسيع)
  أو للعلاقة، تكبير/تصغير وتحريك بـ `viewBox`، وتكبير بالقرص (pinch) بلمستين على الموبايل.
  يحترم `prefers-reduced-motion`، والكيبورد يعمل بلا JS في البديل النصي.
- الفلترة على الخادم: `relation` لنوع العلاقة، `branch` لفرع شجرة المعرفة،
  و`focus` لمعرّف المفهوم أو جزء من تسميته.
- البديل النصي داخل `<details>`: قائمة العقد والعلاقات كاملة وتعمل بلا JS.
- الأداء: لا تُحمّل كل المفاهيم. الصفحة تقرأ المفهوم المحور، علاقاته بحد أقصى،
  وتفاصيل الجيران فقط، بالإضافة لجيران العقد الموسّعة (بحدود التوسيع أعلاه).
- موبايل 375px: تحكمات الأطلس عمودية بعرض كامل، ولوحة التفاصيل بعرض الشاشة، ومفتاح
  الألوان شبكة قابلة للالتفاف بلا فيض أفقي (لقطة `atlas-mobile.png` في `docs/screenshots/`).

## 10.5 الحسابات ومساحة العمل

- `/login` و`/register`: نماذج على الخادم تعمل بلا JS (POST)، ويعززها
  `web/workspace.js` بلا كسر عند غيابه. أخطاء الدخول عربية واضحة
  (بيانات خاطئة، بريد مسجل، تجاوز حد المحاولات **429**).
- `/account` «مساحة العمل»: المفضلة والملاحظات والمجموعات (مع عناصرها)،
  وزر تصدير بياناتي (JSON للمستخدم نفسه فقط)، ومنطقة خطر لحذف الحساب
  بتأكيد مزدوج: كتابة كلمة السر الحالية. الحذف يُعطّل الحساب
  (`status='deleted'`) ويصفّر البريد والاسم والتجزئة، ويحذف فعليًا
  المفضلة والملاحظات والمجموعات والجلسات، ويُسجَّل في `revisions`.
- صفحة المفهوم تعرض «احفظ في مفضلتي» وحقل ملاحظة وإضافة لمجموعة
  **للمسجل فقط**؛ الزائر العادي لا يرى هذه الأدوات. الهيدر يعرض رابط
  «مساحة العمل» واسم المستخدم للمسجل، ورابط «دخول» للزائر.
- المجموعات خاصة افتراضيًا (`is_private = 1`). لا API عامة ولا تصدير عام:
  التصدير يتطلب جلسة ويرجع بيانات صاحبها فقط وبلا أي جدول إداري.
- موبايل 375px: النماذج والأزرار بعرض كامل ولقطة
  `account-anon-mobile.png` في `docs/screenshots/` بلا فيض أفقي.

اللقطات في `docs/screenshots/`: `home-dark.png`، `search-results.png`،
`concept-dark.png`، `home-mobile.png`، `concept-light-mobile.png`،
`admin-panel.png`، `admin-concepts.png`، `concept-relations.png`،
`ssr-concept-dark.png`، `ssr-concept-light.png`، `tree-dark.png`،
`concept-tree-path.png`، `concept-fr-ltr.png`، `atlas-dark.png`، `atlas-light.png`، `atlas-mobile.png`،
`account-anon-mobile.png`، `fuzzy-did-you-mean.png`.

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

- لا صفحات تصنيف أو فهرس مفاهيم على الخادم بعد.
- لا رفع ملفات إلى R2.
- لا أدوار فريق بعد (محرر/مراجع منفصلان)؛ `owner` بالتوكن الحالي فقط، والمستخدم العادي بلا أي صلاحية إدارية. النظام يسمح بتوسيع الأدوار لاحقًا على جدول `users` بلا إعادة كتابة.
- لا دخول بجوجل ولا إرسال بريد (تحقق بريد/استعادة كلمة سر) بعد.
- لا نشر ولا حساب Cloudflare.
- لا صفحة للسجل أو المراجعة داخل الواجهة.
