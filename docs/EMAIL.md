# البريد الإلكتروني: التحقق من البريد واستعادة كلمة المرور

الإرسال اختياري ومجاني بالكامل، ولا يحتاج بطاقة. الشغل كله يعمل من غير أي مفتاح؛ لو المفتاح غير مضبوط تظهر رسالة هادئة أن الإرسال غير مفعّل حاليًا، ولا تنكسر أي صفحة أو مسار.

## الإعدادات الثلاثة

| الإعداد | مكانه | القيمة |
|---|---|---|
| `EMAIL_PROVIDER` | متغير عادي في `[vars]` داخل `worker/wrangler.toml` (أو متغيرات Cloudflare) | `resend` أو `brevo`، واتركه فارغًا لتعطيل الإرسال |
| `EMAIL_FROM` | متغير عادي في `[vars]` | مرسل موثّق، مثل `SAL Gate <no-reply@your-domain>` |
| `EMAIL_API_KEY` | **سر فقط** عبر `wrangler secret` — لا يوضع في git | مفتاح API من المزوّد |

## 1) اختر مزوّدًا مجانيًا

### Resend (بلا بطاقة)
1. أنشئ حسابًا مجانيًا على `https://resend.com`.
2. من **Domains** أضف نطاقك واتبع سجلات DNS، أو استخدم مرسل الاختبار `onboarding@resend.dev` للتجربة.
3. من **API Keys** أنشئ مفتاح إرسال وانسخه.

### Brevo (بلا بطاقة)
1. أنشئ حسابًا مجانيًا على `https://www.brevo.com`.
2. من **Senders, Domains & Dedicated IPs** أضف بريد المرسل أو النطاق وأكّده.
3. من **SMTP & API → API Keys** أنشئ مفتاحًا وانسخه.

## 2) أضف الإعدادات وانشر

من مجلد `worker/`:

1. ضع `EMAIL_PROVIDER` و`EMAIL_FROM` في `[vars]` داخل `wrangler.toml` (مثال):

   ```toml
   [vars]
   ENVIRONMENT = "development"
   EMAIL_PROVIDER = "resend"
   EMAIL_FROM = "SAL Gate <no-reply@your-domain>"
   ```

2. انشر مرة واحدة: `npm run deploy`.
3. أضف المفتاح السري أثناء التشغيل:

   ```bash
   cd worker
   npx wrangler secret put EMAIL_API_KEY
   ```

   الصق المفتاح عند السؤال. Cloudflare ينشئ إصدارًا جديدًا بالمفتاح فورًا، ويبدأ الإرسال بدون أي تغيير في الكود. يمكنك أيضًا وضع الثلاثة كلها كـsecrets من لوحة Cloudflare إن فضّلت عدم تعديل `wrangler.toml`.

4. للتأكد: افتح `/forgot` — يجب أن تختفي رسالة «الإرسال غير مفعّل حاليًا». سجّل حسابًا جديدًا، افتح `/account` واضغط «إعادة إرسال رابط التحقق»، ثم جرّب `/forgot`.

## المحلي والاختبارات

- ضع في `worker/.dev.vars` (غير متتبَّع في git):

  ```
  EMAIL_PROVIDER=fake
  EMAIL_FROM=no-reply@sal-gate.local
  EMAIL_API_KEY=local-fake-key
  ```

- المزوّد `fake` يحفظ الرسائل في صندوق داخل ذاكرة الـWorker المحلي فقط. الاختبارات تقرأه من `GET /api/auth/dev-outbox?to=...` بترويسة `Authorization: Bearer <OWNER_TOKEN>`؛ هذا المسار غير متاح في الإنتاج لأن المزوّد هناك ليس `fake`.
- `npm test` يشغّل اختبارات `tests/email-accounts.test.mjs`: توكن صالح/منتهي/مستخدم، حد الطلبات، عدم كشف وجود البريد، تعيين كلمة المرور الجديدة، وإبطال الجلسة القديمة.

## ملاحظات أمان

- توكن التحقق والاستعادة عشوائي 32 بايت، ويُخزَّن في `email_tokens` كـSHA-256 فقط، مع `expires_at` (ساعة واحدة) و`used_at` (مرة واحدة) و`created_at` (migration `0016_email_verification_reset.sql`).
- `/api/auth/forgot` يرد بنفس الجسم والحالة للبريد الموجود وغير الموجود (لا كشف للحسابات)، مع حد 5 طلبات لكل IP+بريد كل 15 دقيقة (وحدود أعلى لكل IP ولكل بريد).
- تعيين كلمة المرور يبطل كل توكنات الاستعادة السابقة، ويجعل الجلسات القديمة غير صالحة عبر `user-cutoff` في KV (مع بقاء الصفحات العامة بلا قراءة D1 للجلسة).
- لا تضع أي مفتاح حقيقي في git أو في `.dev.vars` المتتبَّع؛ `.dev.vars` مستثنى أصلًا.
