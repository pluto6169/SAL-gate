# تشغيل الاختبارات محليًا (البوابة الحتمية)

## الأمر الواحد

من مجلد `worker/`:

```bash
npm test
```

هذا الأمر هو البوابة: يشغّل التجهيز الحتمي ثم المجموعة الكاملة (155 اختبارًا في 34 ملفًا تحت `tests/`، من ضمنها `tests/assistant-multilingual.test.mjs` باسترجاع ar/en/fr و`tests/research-source.test.mjs` بمزوّدي بحث وهميين محليًا، ومنهم DOAJ ومكتبة الكونغرس والمطابقة العربية).

## ماذا يفعل بالترتيب

1. **Migrations محلية**: `wrangler d1 migrations apply sal-gate --local` (الملفات 0001–0013 بالترتيب؛ 0012 تضيف جدول `research_cache` و0013 تضيف جدول `research_cache_ext` للمصادر الجديدة، وكلاهما إضافي فقط).
2. **زرع نسخة Snapshot صالحة في KV المحلي**: `worker/scripts/seed-test-snapshot.mjs` يكتب JSON واحدًا بصيغة `sal-catalogue-snapshot` نسخة 1 في مفتاح `catalogue` بمحاكاة محلية فقط (`--local`)، من بيانات بذرة صغيرة ثابتة (3 مفاهيم: `SAL-CON-900001..900003` بثلاث لغات). لا تُستخدم نسخة الإنتاج إطلاقًا.
3. **تشغيل الـWorker**: `wrangler dev --local --port 8787 --ip 127.0.0.1`، وانتظار جاهزيته.
4. **تشغيل المجموعة كاملة** بـ`node --test` على `http://127.0.0.1:8787` بلا `SKIP_API_TESTS`، ثم إيقاف الخادم وإرجاع كود خروج المجموعة.

الهدف من الخطوة 2: لا يظهر `503 snapshot_unavailable` في أي اختبار، لأن الصفحات العامة والبحث يقرآن من نسخة KV فقط.

## المطلوب محليًا قبل التشغيل

- تثبيت تبعيات `worker/` (`npm install` داخل `worker/`).
- وجود `worker/.dev.vars` وفيه:

  ```
  OWNER_TOKEN=local-test-token
  RAG_FAKE_AI=ok
  ```

  هذا الملف في `.gitignore` ولا يُلزم أبدًا. التوكن المحلي يُقرأ منه فقط.
- منفذ `8787` حرّ على `127.0.0.1`.

## استقلالية الاختبارات

- كل اختبار ينشئ معرفات فريدة خاصة به (slug بأصل زمني + عشوائي) ولا يعتمد على أعداد إجمالية مثل «عدد المنشور قبل/بعد»؛ الاستعلامات مقيّدة بمعرّفات الاختبار نفسه.
- الاختبارات محلية فقط: ممنوع تشغيلها على الرابط الحي، وممنوع لمس D1/KV الحقيقي، وممنوع حذف صفوف.
- لا يوجد `skip` مقصود: المجموعة كاملة تعمل دائمًا (`SKIP_API_TESTS` لا يُضبط في البوابة).

## ملاحظة عن قاعدة محلية ملوثة

لو ظهرت أخطاء قديمة الجذع (مثل `d1_migrations` بلا جداول)، احذف مجلد `worker/.wrangler/state/v3` كاملًا ثم أعد `npm test`؛ الحذف الجزئي لمجلد D1 وحده يترك سجل migrations فيُقنع wrangler أنه لا جديد.

## المدة المتوقعة

على جهاز التطوير الحالي آخر تشغيل ناجح كامل: 155/155 بلا متخطٍّ، مدة المجموعة نفسها ~دقيقتين تقريبًا، والبوابة كاملة (تجهيز + إقلاع + قتل الخادم) أقل من ثلاث دقائق عادةً. وقت الإعداد وحده (migrations + زرع + إقلاع) أقل من دقيقة.

## مزوّدو البحث في الاختبارات (`RESEARCH_FAKE=ok`)

`worker/.dev.vars` المحلي (غير متتبَّع في git) يضبط `RESEARCH_FAKE=ok`. في `ENVIRONMENT !== "production"` فقط، `resolveResearchFetcher` في `worker/src/lib/research-fake.ts` يعيد `fakeResearchFetch`: يحاكي أشكال JSON الحقيقية لـOpenAlex وCrossref وOpenLibrary وLCSH (id.loc.gov) وWikidata وDOAJ ومكتبة الكونغرس (id.loc.gov/search) بلا أي شبكة. المواضيع التي تحتوي `information retrieval` أو `cataloguing` أو `metadata` أو `digital preservation` لها بيانات إنجليزية ثابتة، والمواضيع التي تحتوي `المكتبات` لها بيانات عربية ثابتة (DOAJ وLOC وOpenLibrary وWikidata)؛ غيرها يرجع استجابات فارغة صحيحة؛ `outage` يرجع 503 للجميع و`lcsherr` يرجع 503 لـLCSH وWikidata فقط. في الإنتاج يُستخدم `fetch` الحقيقي فقط. التفاصيل في `docs/RESEARCH.md`.
