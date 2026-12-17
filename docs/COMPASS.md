# Compass page (`/compass`)

`/compass` is a guided, step-by-step path over published SAL Gate data. It
takes a topic, a published concept code or a published tag, and builds five
ordered steps from the published snapshot only: definitions, approved
relations, cited sources, research questions and next suggestions. No paid AI,
no new API and no external calls are used.

## Entry points

- `/compass` — start page with ready topics from published tags and popular
  published concepts.
- `/compass?q=<topic>[&lang=ar|en|fr]` — topic path.
- `/compass?concept=SAL-CON-XXXXXX[&lang=…]` — path around one published
  concept (for example from a ready topic or the next-step suggestion).
- `/compass?tag=<tag text or normalized tag>[&lang=…]` — path for a published
  tag and its tagged concepts.

Compass is listed as a live product on the home page (`PRODUCTS` in
`worker/src/routes/preview.ts`), in the header/drawer navigation under the
Explore group (`NAV_GROUPS` in `worker/src/lib/shell.ts`), and on the legacy
portal page (`worker/src/lib/html.ts`). The old coming-soon card and its
`قريبًا` / `Soon` / `Bientôt` text were removed. `/research` stays reachable
from the Compass “Read more” step and from concept/tag pages; it is not listed
as a separate product hall.

## The five steps

1. **Start here (ابدأ من هنا):** the published concepts that match the topic
   in labels, tags or definitions (or the chosen concept / tagged concepts).
   Each item shows the real published definition (in the UI language, then
   Arabic/English/French), the `SAL-CON-…` code and a link to `/c/<code>`.
   A concept without a published definition gets an explicit “no published
   definition” line instead of invented text.
2. **Build the picture (كوّن الصورة):** direct related concepts from the
   approved relations stored in the snapshot, with the relation type label
   (broader / narrower / related / part of / …). Each item says which concept
   it came from and through which relation. If there are no relations, the
   step says so explicitly.
3. **Read more (اقرأ أكثر):** published sources from the SAL Gate library
   linked by evidence to the concepts in the path, with title, author/year/type,
   locator when present, a link to `/sources/<SAL-SRC-…>`, an external source
   link when available, and the citing concept(s). A **Research** button opens
   `/research` with the same topic/concept/tag and language in the URL.
4. **Try it yourself (جرّب بنفسك):** up to six research questions built from
   real relations and real tags. Relation questions use different relation
   types first (e.g. broader then related) before filling with further
   relations; tag questions use shared tags between the matched concepts or a
   single concept's tag. Deterministic fallbacks only fill gaps; no weak or
   invented relations are added.
5. **Next step (الخطوة التالية):** next concept path (first related concept),
   citation link to the primary concept page's `#pv-sec-cite`, the Atlas, and
   the primary concept's node in the Tree.

Every step and every item carries a **“Why is this here?” (لماذا هذا هنا؟)**
explanation naming the actual relation, tag, source or topic match that
produced it.

## Progress, start over and share link

- Each step has a **Mark step done / تمت الخطوة** button. Progress is saved
  only in the browser under `localStorage` key
  `sal-compass:v1:<path key>`; no account or sign-in is needed. The path key
  is built from the mode and normalized topic/concept/tag, so reopening the
  same path restores the completed steps.
- **Start over (ابدأ من جديد)** clears that key and resets the progress bar
  and step buttons.
- **Copy path link (نسخ رابط المسار)** copies the full state URL (topic,
  concept or tag plus explicit `lang`). Opening it reproduces the same path
  and language. Progress is local to the browser and is not encoded in the
  share URL.
- Unmatched topics show a clear message and suggest existing published tags
  and concepts. Unknown concept/tag values, short queries and missing
  definitions all have explicit states; no “coming soon” text is rendered.

## Data and code map

- `worker/src/routes/compass.ts` — page route, matching, five-step builder,
  questions, ready topics, empty states and share URL. Reads only the
  published snapshot via `snap(env)`; no D1 reads and no external fetches.
- `worker/src/index.ts` — `/compass` route (plus `/compass/`) and public
  cache TTL.
- `worker/src/routes/preview.ts` — `PRODUCTS` entry and hall key for Compass.
- `worker/src/lib/shell.ts` — `i-compass` sprite symbol, Explore nav item and
  `activeHref("/compass")`.
- `worker/src/lib/i18n.ts` — `navCompass`, `cardCompassTitle`,
  `cardCompassDesc` in ar/en/fr.
- `worker/src/lib/html.ts` — Compass card on the legacy portal page.
- `web/preview.js` — localStorage progress, start-over and share-copy hook.
- `web/preview.css` — Compass layout and responsive styles.
- `tests/compass.test.mjs` — route coverage; added to the explicit file list
  in `worker/scripts/run-tests.mjs`.
- `tests/products.test.mjs`, `tests/design.test.mjs`,
  `tests/nav-search-assistant.test.mjs` — updated to expect Compass as a live
  product/nav item and no coming-soon badge.

No snapshot schema change and no migration are needed.

## Tests

- `npm run typecheck` (from `worker/`) passes.
- `npm test` passes **162/162** (including the two Compass tests; later collision-decision tests bring the total to 162):
  - builds all five steps from real published concepts, definitions, approved
    relations, tags and cited sources; checks reasons, Research link state,
    share URL round-trip, concept and tag input modes, and the static
    localStorage/share hooks;
  - checks the start page, unmatched topic, short query, unknown concept and
    unknown tag states, including tag suggestions and no fake steps.

## Live verification (production)

Deployed Worker version: `62fa595e-68a9-4bcb-8674-e96490f509e9`.

Topic `تقنيات معالجة اللغة الطبيعية في المكتبات` (`lang=ar`, HTTP 200):

- **Start here:** 3 published concepts with real definitions —
  «تقنيات المكتبات» `SAL-CON-000297` (مجموعة الأنظمة والأدوات والمعايير
  التقنية المستخدمة في تشغيل المكتبات وإدارة مواردها وخدماتها الرقمية)،
  «معالجة اللغات الطبيعية» `SAL-CON-000281` (مجال يعالج اللغة البشرية
  حاسوبياً لفهم النصوص أو تحليلها أو توليدها أو تحويلها)، و«معالجة اللغة
  الضارة في البيانات الوصفية» `SAL-CON-000741».
- **Build the picture:** 8 direct relations, e.g. «اختبار إمكانية الوصول
  آليًا» `SAL-CON-000851` (أعم مع «تقنيات المكتبات»), «استخراج الجذر الصرفي»
  `SAL-CON-000285` (أعم مع «معالجة اللغات الطبيعية»), «البيانات الوصفية»
  `SAL-CON-000155` (أعم مع «تقنيات المكتبات»).
- **Read more:** 8 cited published sources, e.g. **DCMI Metadata Terms**
  (معيار), **SKOS Reference** (معيار), **IFLA Internet Manifesto 2024**
  (تقرير), **IIIF API Specifications** (معيار), each with a source page link
  and citing concepts.
- **Try it yourself:** 6 questions with reasons, e.g. «ما الذي يضيفه المفهوم
  الأعم «اختبار إمكانية الوصول آليًا» إلى فهم «تقنيات المكتبات»؟» (من علاقة
  «أعم»)، «كيف يتقاطع «تقنيات المكتبات» مع «البيانات الوصفية» في الأدبيات،
  وأين يختلفان؟» (من علاقة «ذات صلة»)، «كيف يمكن أن يوجّه وسم «Digital»
  دراسة «تقنيات المكتبات»؟» (من الوسم «Digital»)، و«ما الأسئلة المشتركة التي
  يفتحها وسم «field» بين «تقنيات المكتبات» و«معالجة اللغات الطبيعية»؟».
- **Next step:** open Compass path for «اختبار إمكانية الوصول آليًا»، citation
  link for «تقنيات المكتبات» (`/c/SAL-CON-000297#pv-sec-cite`)، Atlas and
  Tree node.
- **Share URL:** `/compass?q=…&lang=ar` is rendered in the page and reopens
  the same path.
- **Progress (browser check on production via CDP):** clicking the first
  “mark done” button produced `1 / 5` and `localStorage["sal-compass:v1:q:…"]
  = ["start"]`; reload restored `1 / 5` and the active step state; “start
  over” returned `0 / 5` and removed the key.

### Screenshots

- `docs/screenshots/compass-ar-1440.png` — 1440×4427 full page, Arabic topic
  path with the first step marked done (`1 / 5`).
- `docs/screenshots/compass-ar-390.png` — 390×6607 full page, Arabic mobile
  layout.

Captured from the live production page after deploy. CDP viewport checks:
at 390 CSS px `scrollWidth = clientWidth = 390`; at 1440 CSS px
`scrollWidth = clientWidth = 1425` (viewport minus scrollbar). No horizontal
overflow.
