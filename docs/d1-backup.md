# النسخ الاحتياطي الأسبوعي لقاعدة D1

workflow: `.github/workflows/d1-backup.yml`
الجدول: كل يوم اثنين 03:17 UTC (`17 3 * * 1`) + تشغيل يدوي `workflow_dispatch`.

## ماذا يفعل

1. يتحقق من وجود السرين `CLOUDFLARE_API_TOKEN` و`CLOUDFLARE_ACCOUNT_ID` (لا أسرار في الكود).
2. يشغّل `worker/scripts/ci-preflight.mjs --d1`: يتحقق من صلاحية التوكن ومن صلاحية D1، ويطبع رسالة عربية واضحة لو الصلاحية ناقصة.
3. يثبّت اعتماديات `worker/` ثم ينفّذ:
   ```sh
   wrangler d1 export sal-gate --remote --skip-confirmation \
     --compatibility=sqlite3_cli_only --output=../backup/sal-gate-YYYY-MM-DD.sql
   ```
   (القاعدة `sal-gate` بمعرّف `9134d5f7-6af5-409e-9c84-577df08ad2ea` من `worker/wrangler.toml` — تصدير قراءة فقط، بلا أي كتابة في D1.)
   سبب `--compatibility=sqlite3_cli_only`: القاعدة تحتوي جدول FTS5 افتراضي (`search_index`)، وصيغة `d1` الافتراضية ترفض التصدير برسالة `cannot export databases with virtual tables (like FTS5)`. صيغة `sqlite3_cli_only` تشمل الجداول الافتراضية ومحتواها كاملة (بحسب wrangler help، هذه الصيغة لا تُستورد مباشرة إلى D1 بنفس الأمر).
4. يتحقق أن الملف ليس فارغًا ويفشل بصوت عالٍ (`::error::`) لو:
   - الحجم أقل من 10KB، أو
   - عدد الأسطر أقل من 100، أو
   - عدد الجداول (`CREATE TABLE`) أقل من 5، أو
   - لا توجد عبارة `INSERT INTO`.
5. يحسب `sha256` ويكتب ملخصًا (الحجم، الأسطر، الجداول، INSERT، SHA256) في صفحة ملخص التشغيل `GITHUB_STEP_SUMMARY`.
6. يرفع `backup/*.sql` و`backup/checksum.txt` كـartifact باسم `sal-gate-d1-backup-<run_number>` باحتفاظ **90 يومًا**.

## إعداد الأسرار (من GitHub)

في المستودع `pluto6169/SAL-gate`: **Settings → Secrets and variables → Actions → New repository secret**.

| السر | القيمة | الصلاحيات المطلوبة على Cloudflare |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | توكن API من Cloudflare Dashboard → My Profile → API Tokens | صلاحية على مستوى الحساب: **Account → D1 → Edit** لتصدير النسخة (صلاحية Read وحدها لا تكفي لنقطة `/export` — تُرجع `Authentication error`)، ومطلوب كذلك **Workers KV Storage → Edit** لـworkflow النشر الثابت. يمكن استخدام توكن واحد لكلا الـworkflows. |
| `CLOUDFLARE_ACCOUNT_ID` | `1fa56202db56543bb2bb986c9cdb9f4e` | — |

خطوات إضافة صلاحية D1 للتوكن الحالي:
1. Cloudflare Dashboard → My Profile → API Tokens → اختر التوكن → **Edit**.
2. Permissions → Add more → **Account** → **D1** → **Edit**.
3. (للفهرس الثابت) Permissions → Add more → **Account** → **Workers KV Storage** → **Edit**.
4. Save، ثم أعد تشغيل الـworkflow. لا تحتاج لتغيير السر في GitHub لأن نفس التوكن يُستخدم.

## التشغيل اليدوي

من GitHub: **Actions → Backup D1 (weekly) → Run workflow → main**.
أو عبر API:
```sh
curl -X POST -H "Authorization: Bearer <GH_TOKEN>" \
  -H "Accept: application/vnd.github+json" \
  https://api.github.com/repos/pluto6169/SAL-gate/actions/workflows/d1-backup.yml/dispatches \
  -d '{"ref":"main"}'
```

## تحميل النسخة

- **Actions → Backup D1 (weekly) → أحدث تشغيل → Artifacts → `sal-gate-d1-backup-<run_number>`**.
- من الـCLI: `gh run download <run_id> -R pluto6169/SAL-gate -n sal-gate-d1-backup-<run_number>`.
- تحقق من السلامة: `sha256sum -c checksum.txt` داخل مجلد التحميل.

## الاستعادة (يدويًا، بحذر)

> لا تُشغّل الاستعادة تلقائيًا. راجع الملف أولًا وقدّم نسخة احتياطية جديدة قبل أي كتابة.

```sh
# معاينة المحتوى
head -n 40 sal-gate-YYYY-MM-DD.sql
grep -c "CREATE TABLE" sal-gate-YYYY-MM-DD.sql
sha256sum -c checksum.txt
```

الملف بصيغة `sqlite3_cli_only` (لأن به جدول FTS5 افتراضي `search_index`)، ولا يُستورد مباشرة إلى D1 بـ`wrangler d1 execute` وفق توثيق wrangler. للاستعادة: افتح الملف في SQLite محليًا/أداة متوافقة، أو استعد الجداول العادية ثم أعد بناء `search_index` من `labels` و`statements` عبر الترحيلات/المشغلات (triggers) الموجودة في `worker/db/migrations/0001_core_schema.sql`. لا تُنفّذ استعادة على الإنتاج دون مراجعة يدوية ونسخة احتياطية جديدة أولًا.

## التحقق اليدوي محليًا

- `node worker/scripts/ci-preflight.mjs` (يتطلب توكن وصلاحية KV) أو `--d1` (يتطلب صلاحية D1).
- فحص `npm run typecheck` و`npm test` لا يتأثران بهذا الـworkflow.
