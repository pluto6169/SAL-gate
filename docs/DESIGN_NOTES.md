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

## UX batch 2026-12-14 (Pluto) — desk start, product icons, discovery path, reading list, curated refs
- Desk start state: suggested published concepts (real gates) + tappable example queries; "no results" only after a real query (>=2 chars) with suggestions from label prefixes.
- Messages: statusPublished/coreNote/reviewPending/museumPreparing reworded; no human-approval claim. Visitor-facing copy says published content / machine draft under review.
- Product icons: inline SVG, stroke 1.6, 26px, currentColor=accent-text, plus a "when to use it" line per product.
- Discovery path: greedy walk over approved published relations (prod) / draft+approved (preview), max 5 nodes, "step N of M", next/prev, mini-map. Note: live concept_tags=0, so shared-tag fallback is unavailable; broader-parent/relation walk is used and labelled as such.
- Reading list: sessionStorage key sal-reading-list only; never sent to the server; open/remove/clear; no export.
- Curated refs: source_kind badges (standard/dataset/publication/website/other) + "used by N concepts" -> /api/source-concepts (prod) or /api/preview/source-concepts (preview), distinct published concepts only.
New contrast (WCAG, computed 2026-12-14):
  Dark badge text: --accent-text #c9a84c on bg 8.66:1, surface 8.11:1, surface-2 7.66:1, surface-3 7.11:1.
  Dark dataset #6fe3ee: 13.10/12.27/11.59/10.75:1. Dark publication #f5e6a8: 15.80/14.80/13.98/12.97:1.
  Dark website #ff9ab8: 9.96/9.33/8.81/8.17:1. Dark on-accent on gold fill: 8.66:1.
  Light badge text: --accent-text #7d611d on bg #f7f4eb 5.30:1, surface #ffffff 5.83:1, surface-3 #efe9da 4.82:1.
  Light dataset #0b6470: 6.22/6.84/5.65:1. Light publication #6b4e00: 7.03/7.74/6.39:1.
  Light website #a3245a: 6.46/7.10/5.86:1. Light on-accent white on --accent-fill #7d611d: 5.83:1.
  All new text/badge uses >= 4.5:1 in both themes.
