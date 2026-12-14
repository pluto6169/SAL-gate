# استيراد المحتوى وتصديره — SAL Gate

**التاريخ:** 2026-12-14
**الحالة:** المرحلة 6 — استيراد جماعي إداري وتصدير كامل محمي بالتوكن.

## 1. الحدود

| الحد | القيمة | عند التجاوز |
|---|---|---|
| الصفوف في الطلب الواحد | 1000 | **400** `too_many_rows` |
| حجم الملف | 5 ميجابايت | **413** `payload_too_large` |
| عدد الصفوف الفارغة | لا تُقبل | **400** `empty_import` |

## 2. الاستيراد

`POST /api/admin/import?dryRun=true|false` مع `Authorization: Bearer <OWNER_TOKEN>`.

- يقبل `application/json` أو CSV.
- **JSON:** مصفوفة مفاهيم، أو كائن فيه `concepts`.
- **CSV:** الصف الأول أسماء الأعمدة، والبيانات من الصف الثاني.
- **`dryRun=true`:** يفحص فقط ولا يكتب شيئًا. يرجع عدد الصفوف والصفوف الصحيحة وقائمة الأخطاء.
- **الاستيراد الحقيقي:** لو وُجد أي خطأ يُرفض الملف كله (all-or-nothing) ويرجع **400**
  `import_rejected` مع تفاصيل الصفوف. لو كل الصفوف صحيحة تُكتب كلها في معاملة
  واحدة (D1 `batch`).
- كل مفهوم جديد: الحالة `draft`، و`public_id` من المسلسل، ومعرّف دائم
  `/c/<public_id>`، وصف في `revisions` (revision_no = 1، `concept imported from file`).
- التسميات الجديدة تبدأ `pending`، والعبارات تبدأ `draft`، والوسوم الجديدة تبدأ `pending`.
- التسمية المفضلة المكررة في نفس اللغة — داخل الملف أو في القاعدة — ترفض الصف.
  المقارنة تتم بعد التطبيع العربي، فـ«فهرسة» و«فهرسه» تعتبران تكرارًا.
- المسؤول الافتراضي: وكيل باسم «استيراد المحتوى» (organization) يُنشأ عند الحاجة.
  يمكن تعيين اسم مسؤول لكل صف عبر الحقل `agent`؛ يُنشأ إن لم يوجد.
- المؤلف في المصدر يُنشأ كوكيل organization إن لم يوجد.

### ردود الاستيراد

`dryRun` ناجح أو فيه أخطاء → **200**:

```json
{
  "dryRun": true,
  "total": 3,
  "valid": 2,
  "invalid": 1,
  "errors": [{ "row": 3, "message": "التعريف مطلوب." }]
}
```

استيراد حقيقي ناجح → **201**:

```json
{
  "dryRun": false,
  "total": 3,
  "imported": 3,
  "errors": [],
  "items": [{ "row": 2, "public_id": "SAL-CON-000021", "canonical_url": "/c/SAL-CON-000021" }]
}
```

استيراد حقيقي فيه أخطاء → **400**:

```json
{
  "error": {
    "code": "import_rejected",
    "message": "الملف فيه أخطاء. لم تُكتب أي بيانات.",
    "details": { "total": 3, "valid": 2, "errors": [{ "row": 3, "message": "التعريف مطلوب." }] }
  }
}
```

رقم الصف في CSV = رقمه في الملف (الصف الأول للعناوين). في JSON = ترتيب العنصر بدءًا من 1.

## 3. أعمدة CSV

| العمود | إلزامي | ملاحظات |
|---|---|---|
| `preferred_label` | نعم | حتى 500 حرف |
| `alternative_labels` | لا | عدة قيم بفاصل `|` |
| `definition` | نعم | حتى 5000 حرف |
| `scope_note` | لا | حتى 5000 حرف |
| `page_title` | لا | الافتراضي: التسمية المفضلة |
| `scope` | لا | الافتراضي `general` |
| `concept_class` | لا | `field` أو `process` أو `tool` أو `data` أو `principle`. الافتراضي `field` |
| `lang` | لا | `ar` أو `en` أو `fr`. الافتراضي `ar` |
| `tags` | لا | عدة قيم بفاصل `|`، كل وسم حتى 80 حرفًا |
| `source_title` | لا | إن وُجد يُنشأ مصدر ويُربط بتعريف المفهوم |
| `source_year` | لا | 1400–2200 |
| `source_type` | لا | `book` أو `journal_article` أو `report` أو `standard` أو `thesis` أو `website` أو `dataset` أو `other` |
| `source_author` | لا | اسم المؤلف؛ يُنشأ كوكيل إن لم يوجد |
| `source_license` | لا | رمز ترخيص موجود مسبقًا (مثل `CC-BY-4.0`) |
| `source_identifier` | لا | مثل ISBN |
| `source_url` | لا | رابط المصدر |
| `source_locator` | لا | موضع الدليل، مثل «ص. 45» |

عمود غير معروف → خطأ في الصف الأول. الأعمدة الاختيارية يمكن حذفها من الملف.

مثال جاهز: `docs/examples/concepts-sample.csv` (3 صفوف).

### أمثلة JSON

```json
{
  "concepts": [
    {
      "preferred_label": "الفهرسة",
      "alternative_labels": ["فهرسة وصفية", "فهرسة موضوعية"],
      "definition": "تنظيم أوعية المعلومات وفق قواعد ثابتة.",
      "scope_note": "المعنى الوصفي.",
      "scope": "cataloging",
      "concept_class": "process",
      "lang": "ar",
      "tags": ["تنظيم", "استرجاع"],
      "source": {
        "title": "مدخل إلى علم المكتبات",
        "year": 2019,
        "source_type": "book",
        "author": "سارة المراجعة",
        "license": "CC-BY-4.0",
        "locator": "ص. 45"
      }
    }
  ]
}
```

## 4. أوامر التجربة

```bash
TOKEN=local-test-token

# تجربة بلا كتابة
curl -s -X POST "http://127.0.0.1:8787/api/admin/import?dryRun=true" \
  -H "Authorization: Bearer $TOKEN" \
  -H "content-type: text/csv" \
  --data-binary @docs/examples/concepts-sample.csv

# استيراد حقيقي
curl -s -X POST "http://127.0.0.1:8787/api/admin/import" \
  -H "Authorization: Bearer $TOKEN" \
  -H "content-type: text/csv" \
  --data-binary @docs/examples/concepts-sample.csv
```

## 5. التصدير

`GET /api/admin/export?format=json|csv` — للمسؤول فقط. بدون توكن → **401**.
لا يوجد أي تصدير عام.

- `format=json`: كل الجداول (`agents`, `licenses`, `concepts`, `labels`, `statements`,
  `sources`, `statement_evidence`, `tags`, `concept_tags`, `relations`,
  `relation_types`, `rights_assessments`, `revisions`, `review_events`).
- `format=csv`: صف لكل مفهوم بأعمدة الاستيراد نفسها، للاستيراد مرة أخرى.
- الرد فيه `content-disposition: attachment` باسم `sal-gate-export-YYYY-MM-DD.*`.

```bash
curl -s -D - -o /tmp/sal-gate.json \
  "http://127.0.0.1:8787/api/admin/export?format=json" \
  -H "Authorization: Bearer $TOKEN"
```

## 6. سياسة التصدير العام

ممنوع أي تصدير جماعي للعامة أو للزواحف. التصدير هنا مسار إداري محمي بتوكن
المالك، ويُسجَّل وصوله في سجلات الـ Worker. لا تُضاف واجهة تصدير عامة.
