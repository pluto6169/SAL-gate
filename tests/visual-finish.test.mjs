import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const webDir = path.join(root, "web");
const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const skip = process.env.SKIP_API_TESTS === "1";

function lum(hex) {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const f = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function contrast(a, b) {
  const la = lum(a), lb = lum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
function tokensFor(theme) {
  const css = readFileSync(path.join(webDir, "tokens.css"), "utf8");
  const block = theme === "light"
    ? css.slice(css.indexOf('[data-theme="light"]'))
    : css.slice(css.indexOf(":root {"), css.indexOf('[data-theme="light"]'));
  const raw = {};
  for (const m of block.matchAll(/(--[\w-]+):\s*([^;]+);/g)) raw[m[1]] = m[2].trim();
  const get = (name, seen = new Set()) => {
    if (seen.has(name)) return null;
    seen.add(name);
    const v = raw[name];
    if (!v) return null;
    const hex = v.match(/#[0-9a-fA-F]{6}/);
    if (hex) return hex[0];
    const ref = v.match(/var\((--[\w-]+)\)/);
    return ref ? get(ref[1], seen) : null;
  };
  const getAll = (prefix) => Object.keys(raw).filter((k) => k.startsWith(prefix));
  return { get, getAll };
}

test("visual-finish: every text token passes AA (4.5:1) on its grounds in both themes", () => {
  for (const theme of ["dark", "light"]) {
    const { get, getAll } = tokensFor(theme);
    const grounds = ["--bg", "--surface", "--surface-2", "--surface-3"].map((n) => get(n)).filter(Boolean);
    assert.ok(grounds.length >= 3, `${theme}: grounds parsed`);
    const textTokens = [
      "--text", "--text-muted", "--text-faint", "--accent-text", "--sea-text",
      "--accent-2-text", "--link", "--link-visited", "--ok", "--danger",
      ...getAll("--rel-"), ...getAll("--state-"),
    ];
    for (const name of textTokens) {
      const fg = get(name);
      assert.ok(fg, `${theme}: ${name} resolves to a hex token`);
      for (const bg of grounds) {
        const ratio = contrast(fg, bg);
        assert.ok(ratio >= 4.5, `${theme}: ${name} ${fg} on ${bg} = ${ratio.toFixed(2)}:1 must be >= 4.5:1`);
      }
    }
    const onAccent = get("--on-accent"), accentFill = get("--accent-fill");
    if (onAccent && accentFill) {
      assert.ok(contrast(onAccent, accentFill) >= 4.5, `${theme}: on-accent on accent-fill passes`);
    }
    const onSea = get("--on-sea"), sea = get("--sea");
    if (onSea && sea) assert.ok(contrast(onSea, sea) >= 4.5, `${theme}: white on sea fill passes`);
    const onAccent2 = get("--on-accent-2"), accent2 = get("--accent-2");
    if (onAccent2 && accent2) assert.ok(contrast(onAccent2, accent2) >= 4.5, `${theme}: white on crimson fill passes`);
  }
});

test("visual-finish: decoration is calmed, rhythm is unified, touch targets are 44px on small screens", () => {
  const css = readFileSync(path.join(webDir, "preview.css"), "utf8");
  assert.ok(/\.pv-bg-i2, \.pv-bg-i4, \.pv-bg-i6 \{ display: none; \}/.test(css), "only three drifting motifs remain by default");
  assert.ok(css.includes("body::after { opacity: .028; }"), "paper grain calmed");
  assert.ok(/\.pv-bg-item \{ opacity: \.055; animation-duration: 78s; \}/.test(css), "motifs lighter and slower");
  assert.ok(css.includes(".pv-wrap h1 { font-size: clamp(2.25rem, 4.5vw, 3.25rem); }"), "one h1 size across pages");
  assert.ok(css.includes("max-width: 46rem"), "reading column capped");
  assert.ok(css.includes("min-height: 44px"), "44px touch targets on <=900px");
  assert.ok((css.match(/prefers-reduced-motion/g) ?? []).length >= 3, "reduced motion blocks present");
  assert.ok(css.includes(".pv-bg-item, .pv-map-edge"), "reduced motion stops drift");
  for (const forbidden of ["cdn.", "unpkg", "jsdelivr", "googleapis"]) {
    assert.ok(!css.toLowerCase().includes(forbidden), `no ${forbidden}`);
  }
});

test("visual-finish: before/after screenshots exist for every page type in both themes", () => {
  const shots = [
    "home", "glossary", "tree", "library", "lingua", "search", "assistant",
    "concept", "atlas", "source",
  ];
  for (const kind of shots) {
    const before = path.join(root, "docs/screenshots", `finish-${kind}-before-1440.png`);
    const after = path.join(root, "docs/screenshots", `finish-${kind}-after-1440.png`);
    assert.ok(existsSync(before), `before shot exists: finish-${kind}-before-1440.png`);
    assert.ok(existsSync(after), `after shot exists: finish-${kind}-after-1440.png`);
    assert.ok(existsSync(path.join(root, "docs/screenshots", `finish-${kind}-after-1440-light.png`)), `after light shot: ${kind}`);
    assert.ok(existsSync(path.join(root, "docs/screenshots", `finish-${kind}-after-mobile-390.png`)), `after mobile shot: ${kind}`);
  }
});

test("visual-finish: pages serve 200 in ar/en/fr with both themes wired", { skip }, async () => {
  for (const lang of ["ar", "en", "fr"]) {
    const r = await fetch(`${baseUrl}/?lang=${lang}`, { headers: { accept: "text/html" } });
    assert.equal(r.status, 200);
    const html = await r.text();
    assert.ok(html.includes("data-theme="), `${lang}: theme attribute present`);
    assert.ok(html.includes("/preview.css"), `${lang}: finish layer loaded`);
  }
  const light = await fetch(`${baseUrl}/?lang=ar`, { headers: { accept: "text/html", cookie: "sal-theme=light" } });
  assert.ok((await light.text()).includes('data-theme="light"'), "light theme honoured from cookie");
});
