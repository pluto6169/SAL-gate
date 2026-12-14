# Design notes — Living Library redesign rounds

## Round 2026-12-14 — "Printed museum catalogue" (chosen) vs "Night hall" (deferred)

Direction required moving from identical centred cards to a printed
catalogue: 12-column asymmetric grid (~1180px), start-aligned text in RTL,
1px hairline rules instead of boxes, sharp corners (≤2px), no soft shadows,
real type contrast (Amiri display 48–72px / IBM Plex Sans Arabic body
16–17px at 1.7 line-height / 11px letter-spaced gold labels), paper grain +
ink vignette + one gold hairline signature.

### Candidate A — كتالوج مطبوع (printed catalogue, light-led) — CHOSEN
- Mock: `docs/screenshots/mock-a-1440.png` (built from the live token palette).
- Vellum ground (light) / ink ground (dark) with the same hairline system;
  asymmetric hero (text 7 cols, coast plate 4 cols), a horizontal numbered
  stats strip separated by hairlines, and products as a numbered hall index
  (01–08, two columns, name + one-line description per row).
- Warraq shrinks to a marginal note beside the text ("وَرّاق — دليل المتحف").
- Concept page = catalogue entry: big Amiri name, definition as an unboxed
  lede paragraph, labelled hairline rows (labels / scope / status), relations
  as a small diagram + list, citation block at the foot.
- Why it won: strongest hierarchy and calmest long-form Arabic reading;
  works identically in both themes from the existing tokens; least risk of
  reading as another landing page; the index makes eight products feel like
  museum halls rather than eight identical boxes.

### Candidate B — قاعة ليلية (night hall, dark-led) — DEFERRED ALTERNATIVE
- Mock: `docs/screenshots/mock-b-1440.png`.
- Near-black hall, hairline gold frame around a centred-feeling hero panel,
  gold numerals, three-column hall cells separated by hairlines.
- Why deferred, not chosen: more atmospheric and distinctive, but the framed
  hero panel reintroduces the "box" problem this round exists to remove, and
  a permanently dark-first reading surface is heavier for long Arabic
  catalogue text. Keep as the alternative if a future round wants a
  night-only exhibition mode.
- Return-to conditions: revisit if the owner wants a single-theme night
  presentation, or as a seasonal/exhibition skin over the same layout grid
  (the hairline/index system from A carries over unchanged).

### Fixed constraints honoured in both candidates
Approved emblem unchanged; existing palette unchanged across themes
(relation/state colours identical per theme as before); Warraq voice
unchanged; all published content unchanged; no backend changes; no
publish/approve actions. Contrast (from `web/tokens.css`): dark text
15.9:1, muted 6.7:1, gold text 8.7:1; light text 15.9:1, muted 5.3:1,
gold text (`--accent-text`) 4.8:1.
