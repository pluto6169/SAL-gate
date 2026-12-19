# «نوت» — سماء المعرفة (Nut, the knowledge sky)

Page: `/nut` (`worker/src/routes/nut.ts`, `web/nut.js`, `web/nut.css`).
Data: `web/nut-data.js` (generated, committed, lazy-loaded only on `/nut`).
Generator: `scripts/build-nut-data.mjs`. Server summary: `worker/src/lib/nut-meta.ts` (generated).

## What the visitor sees

- Title «نوت» and the small line «سماء المعرفة» (en/fr: Nut — Sky of Knowledge / Ciel du savoir).
- An interactive sky map of **published** SAL Gate concepts:
  - every mapped big concept is a **real constellation** of `web/sky-data.js`;
  - every mapped sub-concept is a **real star** inside that constellation (real RA/Dec, real magnitude, real B‑V colour);
  - the lines are **approved SAL Gate relations** (`broader`, `narrower`, `related`, `use`, `used_for`);
  - a star's size and brightness show the concept's approved relation count;
  - clicking a star opens `/c/SAL-CON-…`; clicking a constellation ring selects it and opens its detail panel (real constellation name, all its concepts as links, internal relation count, external relation count, real IAU stick figure drawn faintly) with a prominent link to the big concept page.
- Every concept and constellation links by its **published identifier** `SAL-CON-…`, never by a name. Display names come from SAL Gate labels in the site language (ar/en/fr). The real IAU star and constellation names are a second layer, in Arabic, English and French, shown in the tooltip, the detail panel and the search.
- In-page search (names in 3 languages, identifiers, real star names), a colour/size legend, and a progress counter: **846 / 850** published concepts are on the map (99.5%).
- A clear note above the map says the mapping is an interpretive learning device, not a scientific classification; astronomical names are real (IAU) but linking them to concepts is an editorial judgement.
- No external libraries, no paid API, no runtime external requests. RTL/LTR, three languages, mobile 390 px, keyboard (`Tab` to the map, `←`/`→` cycle constellations, `Enter` opens the selected concept page, `Esc` returns to the whole sky), `prefers-reduced-motion` (no animation at all on this page).

## Distribution strategy (from real SAL Gate data)

Input: the published snapshot (KV `catalogue`, fetched by the generator) — 850 published concepts, 2,316 approved relations. Hierarchy: approved `broader`/`narrower` relations (one root, `SAL-CON-000002` «علم المكتبات والمعلومات»). Real sky: `web/sky-data.js` — 4,500 real stars (HYG v3.8) across 88 real constellations with ar/en/fr names.

1. **Root**: the single concept with no broader parent is the whole sky and is not drawn.
2. **Big concept → constellation**: a non-root concept becomes a constellation when it has **at least 4 direct broader children or at least 15 descendants** in the broader hierarchy. This gives **62** constellations. It keeps real branches together: e.g. «استرجاع المعلومات» (47 concepts), «الرؤية الحاسوبية» (43), «الحفظ الرقمي» (40), «تقنيات المكتبات» (38), «الفهرسة» (26).
3. **Sub-concept → star**: every other non-root concept climbs to its **nearest big ancestor** (when a concept has two broader parents, the one with the larger subtree wins; the graph has 2 multi-parent concepts). It becomes one star of that constellation. Concepts with no big ancestor are **left outside** rather than forced: 3 concepts (the job roles «أخصائي معلومات», «أمين مكتبة», «أخصائي أرشيف»).
4. **Concept constellation → real constellation**: big concepts are sorted by number of mapped stars (largest first), and real constellations are sorted by the number of real stars in `sky-data.js` (largest first — Cen 151, Tau 132, Pup 129, …). They are paired one-to-one in that order, so every constellation has enough real stars for its concepts. The **62** largest real constellations are used out of 88; the **26** smallest (6–21 stars) are not needed. This pairing is deterministic and documented, but it is a **symbolic teaching device**, not a claim that e.g. information retrieval "is" Centaurus.
5. **Importance → brightness**: inside a constellation, concepts are sorted by importance = approved relation count (all relation types, both directions), then descendants, then id; the real stars of that constellation are sorted by real magnitude (brightest first). The most important concept gets the brightest real star.
6. **Lines = relations**: a line is drawn only when an approved SAL Gate relation has both endpoints in the same constellation (either two stars, or a star and its big concept). Cross-constellation relations are counted per constellation ("outside relations") but are not drawn across the sky to avoid noise.

### Current distribution (snapshot built 2026-12-17, published 850 concepts, 2,316 approved relations)

| Measure | Count |
| --- | --- |
| Published concepts | 850 |
| Mapped concepts | **846 (99.5%)** |
| Constellations (big concepts) | 62 |
| Stars (sub-concepts) | 784 |
| Real constellations used | 62 of 88 |
| Real stars available | 4,500 |
| Approved relations inside constellations (lines) | 1,604 |
| Approved relations published in total | 2,316 |
| Concepts outside the map | 4 (the root + 3 job roles) |

The generator fails if a constellation would need more stars than its real constellation has, so the table cannot silently break. Full per-constellation numbers are in `web/nut-data.js` (`meta` and each `cons[i]`) and in `worker/src/lib/nut-meta.ts`.

## Data file and lazy loading

- `web/nut-data.js` (~168 KB, ~45 KB gzip) holds `window.SAL_NUT = { v, meta, cons: [{ id, n:[ar,en,fr], abbr, cn:[ar,en,fr], ra, dec, imp, desc, stars:[{ id, n, sky, mag, imp, desc, out }], edges:[[a,b,type]], external, capacity }], unmapped }`.
  - `sky` is the ordinal of the real star in `SAL_SKY.stars` (decoded from `web/sky-data.js`, which the shell already loads); `mag` is its real magnitude; `abbr`/`cn` are its real constellation and names; `sky` stars are always inside that real constellation (checked by tests).
- `nut-data.js` is **not** in the shell and not referenced as a `<script>` in the page HTML: `web/nut.js` injects it after the page loads, only on `/nut`. The page summary, progress counter, legend, search box and the full constellation list (with real `/c/SAL-CON-…` links) are server-rendered from `nut-meta.ts`, so the overview stays light and usable without JavaScript.
- Constellation details (stars, relations, real stick figure) are rendered from the loaded data only when a constellation is opened.

## Regenerate

```bash
node scripts/build-nut-data.mjs                 # fetch published snapshot via wrangler KV (cached in .nut-cache/)
node scripts/build-nut-data.mjs --refresh       # fetch again
node scripts/build-nut-data.mjs --snapshot x.json
```

Writes `web/nut-data.js` and `worker/src/lib/nut-meta.ts`. Requires `web/sky-data.js` to be built first with the 13-character star chunk (constellation index), see `docs/SKY_DATA.md`.

## Tests

`tests/nut.test.mjs` (run by `npm test`):
- sky truth: 88 real constellations, 4,500 real stars, every star has a constellation index;
- distribution: mapped + unmapped = published, mapped = constellations + stars, ≥ 95% coverage, each real constellation used once;
- mapping truth: every id matches `SAL-CON-…`, no id appears twice, every label exists in ar/en/fr, real constellation names equal the IAU layer, every star exists in `sky-data.js` inside the stated real constellation with the stated magnitude, importance order matches real brightness order, edges use real approved relation types and valid endpoints;
- languages/page: `/nut` in ar/en/fr has the right title, subtitle, dir, disclaimer, progress, legend, search, nav active state, no eager `nut-data.js` script, one real concept link per constellation with `?lang=` preserved, real IAU constellation name shown, no placeholder words, no external scripts;
- client assets: local, lazy, reduced-motion rule, no external calls, size budget.

## Gaps / limits (honest)

- The concept-to-constellation pairing is symbolic and deterministic by size, not thematic; it is labelled as interpretive on the page. A thematic pairing would be subjective and could create misleading claims.
- 4 concepts are outside the map (the root and 3 job roles without a big branch). They are listed on the page with links to their real pages.
- 690 approved relations connect concepts of different constellations (plus 22 that touch the root or the 3 unmapped concepts); the cross-constellation relations are counted per constellation but not drawn as lines across the map.
- Not every real star of the 4,500 is used: only the 784 stars that carry a concept are drawn, so every drawn star is a real concept (no decorative stars masquerading as concepts). The 62 constellations not chosen (26 smallest real constellations) do not appear on the map.
- One big concept, «علم المكتبات» (`SAL-CON-000003`), has no direct stars: both of its branches are themselves constellations, so all its mapped descendants belong to those constellations. It stays on the map as a constellation node (ring + label, real constellation Pictor, its concept page and its 4 external relations) and is drawn without stars or lines.
- Labels: the overview labels the 26 largest concept constellations; all 62 are labelled on hover, in the constellation list and in the detail view.
- Real star names exist for the brightest stars only (the IAU/Stellarium name layer has 336 named stars); unnamed real stars show their real constellation name and magnitude instead of a proper name.
