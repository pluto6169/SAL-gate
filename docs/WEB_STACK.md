# حزمة الويب المعتمدة — SAL Gate

**التاريخ:** 2026-12-14
**الحالة:** المرحلة 0 (هيكل فقط). لا يوجد منطق أعمال ولا محتوى بعد.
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
**الاعتماديات:** `wrangler` و`typescript` فقط، ولا مكتبة runtime.
**الريبو:** الفرع `feat/web-platform`. فرع `main` لا يُدفع عليه.

## 2. الهيكل

```
worker/
├── wrangler.toml            إعداد Worker و D1 و R2 (قيم مكانية)
├── package.json             أوامر التشغيل والفحص
├── tsconfig.json            إعداد TypeScript الصارم
├── src/
│   ├── index.ts             نقطة الدخول والموجّه
│   ├── types.ts             نوع Env (DB, FILES)
│   ├── lib/responses.ts     مساعد رد JSON
│   └── routes/health.ts     /api/health و /api/health/db
└── db/migrations/
    └── 0001_core_schema.sql المخطط الأساسي (14 كيانًا + FTS5)

web/                         صفحات ثابتة تُنشر على Pages
tests/                       بوابات الاختبار
docs/                        الوثائق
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

تطبّق الـ migration على D1 المحلي داخل `.wrangler/`. لا تتصل بالشبكة.

شغّل الـ Worker:

```bash
npm run dev
```

العنوان: `http://127.0.0.1:8787`

اختبار المسارين:

```bash
curl -s http://127.0.0.1:8787/api/health
curl -s http://127.0.0.1:8787/api/health/db
```

فحص الجداول المحلية:

```bash
npm run db:list:local
```

الواجهة وحدها (نافذة ثانية، من جذر الريبو):

```bash
npx wrangler pages dev web --port 8788
```

افتح `http://127.0.0.1:8788`. الصفحة تنادي `/api/health` على نفس المنفذ،
فلازم يكون الـ Worker خلف نفس المنفذ أو النطاق لاحقًا. الربط النسبي مؤجل مع
قرار النشر.

الاختبارات وفحص الأنواع:

```bash
node --test tests/
cd worker && npm run typecheck
```

## 4. النشر (مؤجل — لا تنفّذ الآن)

طلبت إدارة المشروع تأجيل النشر. عندما يصبح جاهزًا:

```bash
npx wrangler login
npx wrangler d1 create sal-gate
# انسخ database_id إلى worker/wrangler.toml
npx wrangler d1 migrations apply sal-gate --remote
npx wrangler r2 bucket create sal-gate-files
cd worker && npm run deploy
npx wrangler pages deploy web --project-name sal-gate
```

`database_id` و`bucket_name` في `wrangler.toml` قيمتان مكانيتان حتى ذلك الحين.
خطوات ربط `/api` بنطاق مخصص تُكتب في مرحلة النشر.

## 5. المخطط والمعايير المطبّقة

الملف `worker/db/migrations/0001_core_schema.sql` فيه 14 جدولًا:

`concepts`, `labels`, `statements`, `agents`, `sources`, `statement_evidence`,
`relations`, `knowledge_schemes`, `knowledge_nodes`, `concept_placements`,
`licenses`, `rights_assessments`, `revisions`, `review_events`.

القواعد المفروضة داخل القاعدة، مقابل الوثيقتين:

1. **فصل كامل:** `concepts` فيه الهوية والصنف والحالة فقط. الأسماء في `labels`،
   والنصوص في `statements`، والموضع في `concept_placements` + `knowledge_nodes`.
2. **حالة المفهوم مسارين:** `concepts.scope` و`concepts.lifecycle_state`
   منفصلان، ولا يوجد عمود `status` واحد للمفهوم. المراجعة في `review_events`.
3. **الوكيل مربوط فعلًا:** `statements.responsible_agent_id` إلزامي، و
   `sources.author_agent_id` و`publisher_agent_id`، و
   `review_events.reviewer_agent_id`، و`rights_assessments.reviewer_agent_id`.
4. **نوع التأليف:** `original` / `quoted` / `adapted` / `synthesized` /
   `translation` / `ai_draft`.
5. **نوع العبارة:** `definition` / `scope_note` / `usage_note` /
   `editorial_note` / `example`.
6. **نوع التسمية:** `preferred` / `alternative` / `abbreviation` / `variant` /
   `deprecated` / `hidden`.
7. **مسودة الآلة:** قيد `CHECK` يمنع `ai_draft` من `approved` إلا بعد وجود
   `reviewed_by_agent_id` و`reviewed_at` (اعتماد بشري).
8. **الترجمة:** `statements.source_lang` إلزامي عندما `authorship_type =
   'translation'`، والمترجم هو `responsible_agent_id`.
9. **اللغات:** `ar` / `en` / `fr` فقط.
10. **البحث:** كل تسمية وكل عبارة لها `text` أصلي و`text_normalized` مطبّع.
    جدول `search_index` من نوع FTS5 مع `remove_diacritics 2`.
11. **العلاقات:** أنواع SKOS (`broader`, `narrower`, `related`, `exact_match`,
    `close_match`) مع `part_of`, `used_in`, `supports`, `precedes`,
    `translation_of`. لا حلقة ذاتية.
12. **الحقوق:** `rights_assessments` بصف واحد لكل `source_id` + `use_type`،
    والأنواع حسب سياسة الاستخدام: حفظ، OCR، عرض كامل، مقتطف، اقتباس، ترجمة،
    فهرسة، embeddings، RAG، إعادة توزيع.
13. **الرابط الدائم:** `concepts.public_id` بصيغة `SAL-CON-000001`،
    و`canonical_url` بقيد `= '/c/' || public_id`، و`canonical_slug` فريد.
    تريجرات ترفض تغيير `public_id` أو `canonical_slug`.
14. **السجل:** `revisions` فيها `revision_no` فريد لكل كيان، و`review_events`
    فيها `event_type` والمراجع.

### حقول القسم 7 من وثيقة نموذج البيانات

| الحقل | مكانه |
|---|---|
| `page_title` | `concepts.page_title` |
| `canonical_url` | `concepts.canonical_url` (بقيد `/c/<public_id>`) |
| `responsible_agent_id` | `concepts` لا يحمل مسؤول صفحة بعد؛ المسؤول يظهر في `statements.responsible_agent_id` |
| `publication_date` | `concepts.publication_date` |
| `updated_at` | `concepts.updated_at` و`labels.updated_at` و`statements.updated_at` |
| `version_identifier` | `concepts.version_identifier` |
| `site_title` | ثابت في الكود: `SAL Gate` (لا يُخزَّن) |
| `language` | `labels.lang` و`statements.lang` و`knowledge_schemes.language` |
| `accessed_at` | وقت إنشاء الاستشهاد في الواجهة، لا يُخزَّن في المفهوم |

> ملاحظة: `concepts` لا يحمل `responsible_agent_id` منفصلًا. في الوثيقة هو
> «المؤلف أو الجهة المسؤولة عن الصفحة فقط عند وجود مسؤول محدد». المسؤول عن
> كل عبارة مسجل في `statements`. لو أردت مسؤولًا على مستوى الصفحة نفسها، هذا
> حقل جديد يحتاج قرارًا.

## 6. ما ليس في هذه المرحلة

- لا مسارات للمفاهيم أو البحث أو الوسوم.
- لا نشر تلقائي ولا CI.
- لا ربط بين Pages والـ Worker.
- لا بيانات seed ولا محتوى.
- لا حساب Cloudflare ولا قاعدة بعيدة.
