// Issue #8: glossary (/glossary) review + gate filters, compact/detailed view,
// mobile drawer/touch targets, bottom padding and WCAG AA audit in both themes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  GLOSSARY_GATE_EXT,
  GLOSSARY_GATE_KEYS,
  entryMatchesGlossaryFilters,
  gateKeysForIdentifiers,
  parseGlossaryFilters
} from "../worker/src/lib/glossary-filters.ts";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const skip = process.env.SKIP_API_TESTS === "1";
const here = path.dirname(fileURLToPath(import.meta.url));
const repoDir = path.resolve(here, "..");
const webDir = path.join(repoDir, "web");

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
  const get = (name) => {
    let v = raw[name];
    const seen = new Set();
    while (v && !/#[0-9a-fA-F]{6}/.test(v) && !seen.has(v)) {
      seen.add(v);
      const ref = /var\((--[\w-]+)\)/.exec(v);
      if (!ref) return null;
      v = raw[ref[1]];
    }
    return /#[0-9a-fA-F]{6}/.exec(v ?? "")?.[0] ?? null;
  };
  return { get, raw };
}

async function fetchPage(pathname, headers = {}) {
  const res = await fetch(`${baseUrl}${pathname}`, { headers: { accept: "text/html", ...headers } });
  return { status: res.status, html: await res.text() };
}

function decodeAttr(value) {
  return value.replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#39;/g, "'");
}

function accessibleNameOf(htmlTag) {
  const aria = /\baria-label="([^"]*)"/.exec(htmlTag)?.[1];
  if (aria && aria.trim()) return decodeAttr(aria).trim();
  const inner = htmlTag.replace(/^<[^>]+>/, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return inner;
}

// --- unit: pure filter helpers ------------------------------------------------

test("glossary #8: parse filters keeps only real values and defaults to detailed", () => {
  const ok = parseGlossaryFilters(new URLSearchParams("review=verified&gate=standards&view=compact"));
  assert.deepEqual(ok, { review: "verified", gate: "standards", view: "compact" });
  const bad = parseGlossaryFilters(new URLSearchParams("review=unknown&gate=other&view=wide"));
  assert.deepEqual(bad, { review: "", gate: "", view: "detailed" });
  assert.equal(parseGlossaryFilters(new URLSearchParams("")).view, "detailed");
});

test("glossary #8: review and gate matching use real entry fields", () => {
  const entries = [
    { trustState: "verified", gateKeys: ["cataloguing"] },
    { trustState: "needs_evidence", gateKeys: ["standards", "retrieval"] },
    { trustState: "unverified", gateKeys: [] },
    { trustState: "excluded", gateKeys: [] }
  ];
  assert.equal(entries.filter((e) => entryMatchesGlossaryFilters(e, { review: "verified", gate: "" })).length, 1);
  assert.equal(entries.filter((e) => entryMatchesGlossaryFilters(e, { review: "", gate: "retrieval" })).length, 1);
  assert.equal(entries.filter((e) => entryMatchesGlossaryFilters(e, { review: "needs_evidence", gate: "standards" })).length, 1);
  assert.equal(entries.filter((e) => entryMatchesGlossaryFilters(e, { review: "verified", gate: "standards" })).length, 0);
  assert.equal(entries.filter((e) => entryMatchesGlossaryFilters(e, { review: "excluded", gate: "" })).length, 1);
  // Missing trustState is treated as unverified (same default as the UI).
  assert.equal(entryMatchesGlossaryFilters({}, { review: "unverified", gate: "" }), true);

  assert.equal(gateKeysForIdentifiers([{ external_key: "lis:marc21" }]).includes("standards"), true);
  assert.deepEqual(gateKeysForIdentifiers([{ identifier: "lis:information-retrieval" }]), ["retrieval"]);
  assert.deepEqual(gateKeysForIdentifiers([]), []);
  assert.deepEqual(GLOSSARY_GATE_KEYS.sort(), ["cataloguing", "knowledge", "retrieval", "standards"]);
  assert.equal(GLOSSARY_GATE_EXT.cataloguing, "lis:cataloguing");
});

// --- live: filters, counter, compact/detailed, URL state ----------------------

test("glossary #8: review, gate and view filters are in the URL and keep the counter", { skip }, async () => {
  for (const lang of ["ar", "en", "fr"]) {
    const page = await fetchPage(`/glossary?lang=${lang}`);
    assert.equal(page.status, 200, `${lang} glossary`);
    // New filter controls exist with labels and real options.
    for (const id of ["glossary-review", "glossary-gate", "glossary-sort"]) {
      assert.match(page.html, new RegExp(`<label for="${id}">`), `${lang}: label for ${id}`);
      assert.match(page.html, new RegExp(`<select id="${id}" name=`), `${lang}: select ${id}`);
    }
    assert.match(page.html, /<select id="glossary-review" name="review">[\s\S]*value="verified"[\s\S]*value="needs_evidence"[\s\S]*value="unverified"[\s\S]*value="excluded"/, `${lang}: four trust states`);
    const gateSelect = /<select id="glossary-gate" name="gate">([\s\S]*?)<\/select>/.exec(page.html)?.[1] ?? "";
    assert.equal((gateSelect.match(/<option value="(?!")/g) ?? []).length, 4, `${lang}: four thematic gates`);
    // Counter still rendered as a live status.
    assert.match(page.html, /role="status"[^>]*data-glossary-count|data-glossary-count[^>]*>/, `${lang}: counter`);
  }

  // Compact/detailed toggle is server-rendered and shareable.
  const detailed = await fetchPage("/glossary?lang=ar");
  assert.match(detailed.html, /data-glossary-view="detailed"/, "default view detailed");
  assert.match(detailed.html, /data-glossary-view-link="compact"[^>]*>مضغوط|aria-current="true"[^>]*data-glossary-view-link="detailed"/, "toggle links present");
  assert.match(detailed.html, /class="glossary-toolbar"/, "toolbar wraps counter + toggle");

  const compact = await fetchPage("/glossary?lang=ar&view=compact");
  assert.equal(compact.status, 200);
  assert.match(compact.html, /data-glossary-view="compact"/, "compact state applied");
  assert.match(compact.html, /glossary-grid[^"]*is-compact/, "compact grid class applied");
  assert.match(compact.html, /data-glossary-view-link="compact"[^>]*aria-current="true"|aria-current="true"[^>]*data-glossary-view-link="compact"/, "compact link marked current");
  assert.match(compact.html, /<input type="hidden" name="view" value="compact"/, "filter form keeps compact state");
  // Pager and toggle links keep compact in the URL.
  const nextPage = /href="([^"]*page=2[^"]*)"/.exec(compact.html)?.[1];
  if (nextPage) assert.ok(decodeAttr(nextPage).includes("view=compact"), "pager link keeps view=compact");

  // Combined filters: review + compact + language stay in the toggle links.
  const combo = await fetchPage("/glossary?lang=ar&review=verified&view=compact");
  assert.equal(combo.status, 200);
  const compactHref = decodeAttr(/href="([^"]*)"[^>]*data-glossary-view-link="detailed"/.exec(combo.html)?.[1] ?? "");
  assert.ok(compactHref.includes("review=verified"), "view toggle keeps review filter");
  assert.ok(compactHref.includes("lang=ar"), "view toggle keeps language filter");
  assert.match(combo.html, /aria-current="true"[^>]*>موثّق|value="verified" selected/, "review option selected");
  assert.match(combo.html, /class="muted glossary-results-count"/, "counter still shown with filters");

  // Gate filter works through the live route (snapshot fallback when the
  // cached view has no gateKeys yet) and returns a clean 200.
  for (const gate of GLOSSARY_GATE_KEYS) {
    const g = await fetchPage(`/glossary?lang=ar&gate=${gate}`);
    assert.equal(g.status, 200, `gate ${gate}`);
    assert.match(g.html, new RegExp(`value="${gate}" selected`), `gate ${gate} selected`);
  }
  // Review filter partitions the same catalogue: verified + needs_evidence +
  // unverified + excluded = unfiltered total (real counts from the live route).
  const countOf = (html) => Number(/data-glossary-count[^>]*>(\d+)/.exec(html)?.[1] ?? -1);
  // Other suites publish concepts and rebuild the shared snapshot while this
  // test runs; retry the partition check until all four reads share a total.
  let totalCount = 0;
  let partitionOk = false;
  for (let attempt = 0; attempt < 8 && !partitionOk; attempt += 1) {
    const unfiltered = await fetchPage("/glossary?lang=ar");
    totalCount = countOf(unfiltered.html);
    if (!(totalCount >= 1)) { await new Promise((r) => setTimeout(r, 400)); continue; }
    let sum = 0;
    let inRange = true;
    for (const state of ["verified", "needs_evidence", "unverified", "excluded"]) {
      const page = await fetchPage(`/glossary?lang=ar&review=${state}`);
      assert.equal(page.status, 200, `review=${state}`);
      const n = countOf(page.html);
      if (!(n >= 0 && n <= totalCount)) inRange = false;
      sum += n;
      // Every rendered card in this view carries exactly that review state.
      for (const m of page.html.matchAll(/data-trust-state="([^"]+)"/g)) {
        assert.equal(m[1], state, `review=${state}: card trust state matches filter`);
      }
    }
    if (inRange && sum === totalCount) { partitionOk = true; break; }
    await new Promise((r) => setTimeout(r, 400));
  }
  assert.ok(totalCount >= 1, `unfiltered glossary has concepts (got ${totalCount})`);
  assert.ok(partitionOk, `review states partition the catalogue (stable total ${totalCount})`);

  // The four live thematic gates always answer cleanly through the route.
  for (const gate of GLOSSARY_GATE_KEYS) {
    const gateCheck = await fetchPage(`/glossary?lang=ar&gate=${gate}`);
    assert.equal(gateCheck.status, 200, `gate=${gate}`);
    const gateCount = countOf(gateCheck.html);
    assert.ok(gateCount >= 0 && gateCount <= totalCount, `gate=${gate} count within total (${gateCount}/${totalCount})`);
    if (gateCount === 0) assert.match(gateCheck.html, /data-glossary-empty/, "zero gate result shows the empty state");
  }

  // Unknown values are ignored, not echoed as selected.
  const ignored = await fetchPage("/glossary?lang=ar&review=bogus&gate=bogus");
  assert.equal(ignored.status, 200);
  assert.doesNotMatch(ignored.html, /value="bogus" selected/);
});

test("glossary #8: mobile drawer, compact rules, 44px targets and bottom padding are styled", () => {
  const css = readFileSync(path.join(webDir, "preview.css"), "utf8");
  assert.match(css, /\.glossary-view-toggle\s*\{/, "view toggle styled");
  assert.match(css, /\.glossary-view-toggle a\[aria-current="true"\]/, "active density uses accent fill");
  assert.match(css, /\.glossary-grid\.is-compact \.glossary-excerpt/, "compact hides excerpt");
  assert.match(css, /\.glossary-filters-form\.is-open\s*\{[^}]*flex-direction:\s*column/, "mobile drawer stacks filters");
  assert.match(css, /\.glossary-filters-head\s*\{[^}]*display:\s*none/, "drawer header hidden on desktop");
  assert.match(css, /\.glossary-view-toggle a\s*\{[^}]*min-height:\s*44px/, "view toggle 44px on mobile");
  assert.match(css, /\.glossary-filters-form select,\s*\.glossary-filters-form input\s*\{[^}]*min-height:\s*44px/, "filter fields 44px on mobile");
  assert.match(css, /\.letter-strip a,\s*\.letter-strip strong\s*\{[^}]*min-width:\s*44px[^}]*min-height:\s*44px/, "letter strip targets 44px");
  assert.match(css, /#main\s*\{[^}]*padding-bottom:\s*calc\(6rem \+ env\(safe-area-inset-bottom/, "bottom padding clears floating assistant");
  assert.match(css, /\.letter-strip\s*\{[^}]*overflow-x:\s*auto/, "letter strip scrolls horizontally");
  assert.match(css, /html, body\s*\{[^}]*overflow-x:\s*clip/, "page never scrolls sideways");
  assert.match(css, /\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/, "hidden blocks (zero-results box) never show") ;
  assert.match(css, /\.glossary-filters-form select:focus-visible/, "keyboard focus visible on filters");
  // Reduced motion remains respected and no CDN is introduced.
  assert.ok((css.match(/prefers-reduced-motion/g) ?? []).length >= 3, "reduced motion blocks present");
  for (const bad of ["cdn.", "unpkg", "jsdelivr", "googleapis"]) assert.ok(!css.toLowerCase().includes(bad), `no ${bad}`);
  const js = readFileSync(path.join(webDir, "preview.js"), "utf8");
  assert.match(js, /data-glossary-filter-close/, "drawer close is wired");
  assert.match(js, /e\.key === "Escape" && panel\.classList\.contains\("is-open"\)/, "Escape closes the drawer");
  assert.match(js, /setOpen\(false\)/, "drawer can close and return focus");
  assert.match(js, /glossary-drawer-open/, "drawer toggles the body class");
  assert.match(css, /body\.glossary-drawer-open \.pv-ask-fab\s*\{\s*display:\s*none;\s*\}/, "floating assistant hides while the drawer is open") ;
});

// --- live: accessibility of the glossary markup ------------------------------

test("glossary #8: every control has an accessible name, labels and focus order", { skip }, async () => {
  for (const lang of ["ar", "en", "fr"]) {
    const page = await fetchPage(`/glossary?lang=${lang}&view=compact`);
    assert.equal(page.status, 200);
    // Buttons: text or aria-label.
    for (const m of page.html.matchAll(/<button\b[^>]*>[\s\S]*?<\/button>/g)) {
      const tag = m[0];
      const name = accessibleNameOf(tag);
      assert.ok(name.length > 0 && name !== "×", `${lang}: button needs an accessible name (${tag.slice(0, 90)})`);
      if (/^<button[^>]*>\s*×\s*<\/button>/.test(tag)) assert.match(tag, /aria-label="[^"]+"/, `${lang}: × button has aria-label`);
    }
    // Links: text or aria-label (cards contain spans, that counts as text).
    for (const m of page.html.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/g)) {
      const tag = m[0];
      const name = accessibleNameOf(tag);
      assert.ok(name.length > 0, `${lang}: link needs an accessible name (${tag.slice(0, 100)})`);
    }
    // Form fields have a label for= or aria-label.
    const labelled = new Set([...page.html.matchAll(/<label\b[^>]*\bfor="([^"]+)"/g)].map((m) => m[1]));
    for (const m of page.html.matchAll(/<(select|input)\b[^>]*>/g)) {
      const tag = m[0];
      if (/type="hidden"/.test(tag)) continue;
      const id = /\bid="([^"]+)"/.exec(tag)?.[1];
      const hasAria = /\baria-label="[^"]+"/.test(tag);
      assert.ok(hasAria || (id && labelled.has(id)), `${lang}: field needs label: ${tag}`);
    }
    // Letter links get an explicit label (single character is ambiguous alone).
    assert.match(page.html, /aria-label="[^"]*(?:حرف|letter|lettre)/i, `${lang}: letter strip labelled`);
    // View toggle is a labelled nav with aria-current on the active link.
    assert.match(page.html, /<nav class="glossary-view-toggle" aria-label="[^"]+"[^>]*data-glossary-view-toggle>/, `${lang}: view toggle nav labelled`);
    assert.equal((page.html.match(/data-glossary-view-link="[^"]+"[^>]*aria-current="true"|aria-current="true"[^>]*data-glossary-view-link="[^"]+"/g) ?? []).length, 1, `${lang}: exactly one active view link`);
    // No raw i18n keys in the new controls.
    for (const raw of ["glossaryFilterReview", "glossaryFilterGate", "glossaryViewCompact", "glossaryViewDetailed"]) {
      assert.ok(!page.html.includes(`>${raw}<`), `${lang}: raw key ${raw} not shown`);
    }
    // Theme attribute + language attributes stay correct.
    assert.match(page.html, /<html lang="[a-z]{2}" dir="(?:rtl|ltr)" data-theme="dark">/);
  }
});

// --- contrast audit (WCAG AA, both themes) -----------------------------------

test("glossary #8: WCAG AA contrast passes for every glossary role in both themes", () => {
  for (const theme of ["dark", "light"]) {
    const { get } = tokensFor(theme);
    const grounds = ["--bg", "--surface", "--surface-2", "--surface-3"].map((n) => get(n)).filter(Boolean);
    assert.ok(grounds.length >= 3, `${theme}: grounds parsed`);
    for (const role of [
      "--text", "--text-muted", "--text-faint", "--accent-text", "--sea-text",
      "--link", "--link-visited", "--state-published", "--state-draft", "--accent-2-text"
    ]) {
      const fg = get(role);
      assert.ok(fg, `${theme}: ${role} resolves`);
      for (const bg of grounds) {
        const ratio = contrast(fg, bg);
        assert.ok(ratio >= 4.5, `${theme}: ${role} ${fg} on ${bg} = ${ratio.toFixed(2)}:1 (< 4.5:1)`);
      }
    }
    assert.ok(contrast(get("--on-accent"), get("--accent-fill")) >= 4.5, `${theme}: active view chip contrast`);
    assert.ok(contrast(get("--focus"), get("--bg")) >= 4.5, `${theme}: focus ring contrast`);
  }
  const auditPath = path.join(repoDir, "docs", "A11Y_GLOSSARY_AUDIT.md");
  assert.ok(existsSync(auditPath), "documented contrast audit exists");
  const audit = readFileSync(auditPath, "utf8");
  for (const theme of ["Dark", "Light"]) {
    assert.ok(audit.toLowerCase().includes(theme.toLowerCase()), `audit covers ${theme} theme`);
  }
  assert.match(audit, /4\.5:1|4,5:1/, "audit states the AA threshold");
});
