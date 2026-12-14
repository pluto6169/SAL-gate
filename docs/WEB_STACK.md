# حزمة الويب المعتمدة — SAL Gate

**التاريخ:** 2026-12-14
**الحالة:** المرحلة 2 — مسار المحتوى (إدخال ← مراجعة ← نشر) مع مسارات قراءة عامة.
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
│   ├── lib/normalize.ts           تطبيع النص العربي
│   ├── lib/ids.ts                 توليد SAL-CON / SAL-AGT
│   ├── lib/audit.ts               كتابة revisions و review_events
│   └── routes/
│       ├── health.ts              /api/health و /api/health/db
│       ├── concepts.ts            قراءة عامة للمحتوى المنشور
│       └── admin.ts               مسارات إدارية محمية
└── db/migrations/
    ├── 0001_core_schema.sql       المخطط الأساسي (14 كيانًا + FTS5)
    └── 0002_content_workflow.sql  الوسوم ودورة المراجعة والنشر

web/                               صفحات ثابتة تُنشر على Pages
tests/                             بوابات الاختبار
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
node --test tests/schema.test.mjs tests/smoke.test.mjs tests/workflow.test.mjs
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
| `GET /api/concepts/:publicId` | عام | مفهوم منشور بتسمياته وعباراته ووسومه المعتمدة |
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

`approve` يحتاج `reviewer_agent_id`. لا يوجد تعديل بدون سجل: كل عملية تكتب صفًا
في `revisions`، وكل اعتماد يكتب صفًا في `review_events`.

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

## 9. ما ليس في هذه المرحلة

- لا واجهة لعرض المفاهيم أو إدارتها بعد.
- لا بحث عام (الفهرس موجود، والمسار غير موجود).
- لا رفع ملفات إلى R2.
- لا مصادقة مستخدمين متعددة؛ توكن مالك واحد.
- لا نشر ولا حساب Cloudflare.
