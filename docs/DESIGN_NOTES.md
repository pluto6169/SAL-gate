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

## UX batch 2 — 2026-12-14 (Pluto palette, halls, shared tray, unified status copy, Warraq moderation, card distinction)
- Palette (literal, replaces previous tokens): dark bg #0B0A08, cards #15120E, border #2B251D, text #F0E8D8, muted #A89F8E, gold #C9A84C, sea #2E7D7B (maps/networks only), crimson #A82C2E (warning/reference only); light bg #F7F3E8, cards #FFFDF8, border #E2D9C5, text #1A1713. Applied via `web/tokens.css` to every page and the admin shell (shared `shell()` + `html.ts` document). Relation/state colours unchanged per theme.
- Hall accents (small marks only, never full-row backgrounds): each of the 8 products gets `hall` + `pv-hall-<key>`/`data-hall`; CSS colours only the 26px icon via `--hall`. Glossary/lingua/search = gold `--accent-text`; tree/atlas = sea `--sea-text`; library/tags = muted `--text-muted`; assistant = crimson-light `--accent-2-text`. All >=4.5:1 as text/graphic in both themes (see contrast below).
- Reading list + visitor trail merged into one shared tray: `#pv-reading` now lives inside `#trail-bar` (same visual bar, same expected place); on mobile it wraps in the same single drawer instead of a second floating element. `#trail-bar` shows when either trail items or reading items exist (`syncSharedBar`). Panel: Escape closes and returns focus to the toggle; opening moves focus to the first control; `:focus-visible` outline unchanged.
- Status copy unified in `worker/src/lib/i18n.ts` (AR/EN/FR): descriptive "approved" wording replaced with "published" everywhere it meant publication state, including account/tags/assistant/library/atlas/empties; single formula «محتوى منشور · مسودة آلية تحت المراجعة» / "Published content · machine draft under review" / «Contenu publié · brouillon automatique en relecture». No admin-panel or human-review mention remains in visitor copy. Bare status labels (`state_approved`, `definitionApproved`) kept as the technical DB status word.
- Warraq at 44px (was 56px); appears only in the once-per-session welcome note, the zero-results guidance, and the not-found path hint — never on ordinary content pages.
- Card distinction at a glance: documented concept = solid gold border + gold text badge (`.is-doc`); alternative label = dashed border + crimson-light text (`.is-alt`); assistant answer = double crimson border + crimson-light badge (`.is-assistant`) on the generated answer heading, with documented-passage badge on the cited chunks heading. Search results never mix assistant answers (existing rule kept).
New contrast (WCAG, computed 2026-12-14 against the literal Pluto values):
  Dark: text #F0E8D8/bg 16.25:1, /card 15.33:1; muted #A89F8E/bg 7.55:1, /card 7.13:1; gold #C9A84C/bg 8.66:1, /card 8.17:1; alt/assistant text #E8A0A0/bg 9.39:1, /card 8.86:1; sea #2E7D7B/bg 4.09:1, /card 3.85:1 (graphic-only, passes >=3:1; text uses --sea-text #4FA8A4 = 7.04/6.64:1); crimson #A82C2E/bg 2.89:1, /card 2.72:1 (graphic FAILS 3:1 on dark — kept only as fill/border decoration; all dark crimson text uses #E8A0A0); --on-accent #0B0A08 on gold 8.66:1; white on sea fill 4.84:1; white on crimson fill 6.85:1.
  Light: text #1A1713/bg 16.11:1, /card 17.57:1; Pluto muted #A89F8E = 2.36:1 on bg (FAILS text) -> adjusted --text-muted #6E6455 = 5.24:1 bg, 5.71:1 card, 4.79:1 surface-3; Pluto gold #C9A84C = 2.06:1 on bg (FAILS text/graphic) -> gold text/fill = --accent-text #7D611d = 5.26:1 bg, 5.74:1 card, 4.82:1 surface-3, white on fill 5.83:1; sea #2E7D7B = 4.37:1 bg, 4.76:1 card (below 4.5:1 on bg for text) -> --sea-text #1F5C5A = 6.92:1 bg, 7.55:1 card, white on #2E7D7B fill 4.84:1; crimson #A82C2E = 6.18:1 bg, 6.74:1 card (passes text), white on it 6.85:1.
  Relation/state (unchanged values, new grounds): dark on bg broader #B79CFF 8.68:1, narrower #6FE3EE 13.10:1, related #F5E6A8 15.80:1, exact #FF9AB8 9.96:1, close #D76A8C 5.96:1; light on #F7F3E8 8.13 / 6.17 / 6.98 / 6.40 / 9.16:1. Borders (#2B251D dark 1.31:1, #E2D9C5 light 1.27:1 vs bg) are decorative hairlines, not sole-carrier interactive elements.