# Real sky dataset (خلفية السماء الحقيقية)

The site background shows the real sky above Alexandria (31.2° N, 29.9° E) at
the visitor's current moment. All data is local: `web/sky-data.js` is committed
and served by the Worker as a static asset. The page makes **no external
requests** at runtime (no API, no CDN, no tiles).

## Files

- `web/sky-data.js` — generated, committed, ~84 KB uncompressed (< 150 KB
  budget). Holds 4,500 stars (HYG v3.8, magnitude ≤ 6.0), star names in
  ar/en/fr, 88 constellation stick figures with ar/en/fr names, and the IAU
  boundary polygons of the 12 zodiac constellations. Each packed star chunk is
  13 base64 characters: `ra*100` (3), `(dec+90)*100` (3), `(mag+2)*10` (2),
  B‑V bucket (1), star-name index (2), constellation index in `cons` (2). The
  constellation index is used by «نوت» (`docs/NUT.md`) to place each mapped
  concept on a real star of its real constellation.
- `web/sky.js` — the renderer (vanilla Canvas 2D, no libraries). It converts
  RA/Dec (J2000) to horizontal coordinates for Alexandria with the real
  sidereal time (GMST + longitude), so the sky rotates at the true diurnal
  rate. Stars are sized and brightened by magnitude, tinted by the B‑V colour
  index, faded near the horizon, and drawn on a ~100° vertical field of view
  facing south.
- `scripts/build-sky-data.mjs` — local generator. Downloads the open sources
  into `.sky-cache/` (git-ignored), then writes `web/sky-data.js`. It fails if
  the output reaches 150 KB.
- `web/motion.js` / `web/motion.css` — card halos, scroll reveal, press
  ripple and the identity ornaments (calmed down; the old knowledge-network
  canvas is gone, replaced by the real sky).

## Regenerate

```bash
node scripts/build-sky-data.mjs            # uses .sky-cache/ if present
node scripts/build-sky-data.mjs --refresh  # downloads the sources again
```

## Sources and licences

| Data | Source | Licence |
| --- | --- | --- |
| Star positions (RA/Dec J2000), magnitude, B‑V colour index | [HYG Database v3.8](https://github.com/astronexus/HYG-Database) by David Nash | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| Star proper names (Arabic, English, some French) | [d3-celestial](https://github.com/ofrohn/d3-celestial) `starnames.json` (from Stellarium) | BSD‑3‑Clause |
| Constellation stick figures, IAU boundaries, ar/en/fr names | [Stellarium](https://stellarium.org/) "modern" sky culture via d3-celestial | BSD‑3‑Clause (data derived from Stellarium, GPL‑2.0) |

The same attribution is repeated in the header comment of `web/sky-data.js`.
`web/sky-data.js` is a derived database and is distributed under CC BY-SA 4.0
to match the HYG source.

## Behaviour

- **Time**: uses `Date.now()` (the visitor's clock, UTC-based) and converts
  it to Alexandria's local sidereal time. The sky turns continuously at the
  real rate (~15.04°/hour).
- **Reduced motion**: one static frame at the current moment; no loop, no
  parallax, no twinkle.
- **Performance**: the tab stops drawing when hidden; small screens (≤ 760 px)
  get stars up to magnitude 5.1, DPR capped at 1.25 and ~30 fps.
- **Interactivity**: soft pointer/touch/gyro parallax, slight scroll response,
  drag on empty background to look around, hover a named star for its name,
  constellation and magnitude (current site language).
- **Atlas**: the interactive Atlas (`/atlas`) is not touched by these hooks.
