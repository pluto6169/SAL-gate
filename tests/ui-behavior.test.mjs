// Issue #9: UI behavior tests for the main pages, navigation, search,
// first load of the home page, TrustBadge / CitationPopover interactions and
// /glossary at 390x844 without horizontal overflow.
// DOM behavior runs in a dependency-free mini DOM (tests/fixtures/mini-dom.mjs);
// layout checks use a local headless Chromium when available (no CDN, no npm).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { MiniDocument, clickOn } from "./fixtures/mini-dom.mjs";
import { launchBrowser } from "./fixtures/chromium.mjs";
import { trustBadgeHtml, conceptCitationPopoverHtml } from "../worker/src/lib/components.ts";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const skip = process.env.SKIP_API_TESTS === "1";
const webDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "web");

async function fetchPage(pathname) {
  const res = await fetch(`${baseUrl}${pathname}`, { headers: { accept: "text/html" } });
  return { status: res.status, html: await res.text() };
}

function p1Script() {
  const js = readFileSync(path.join(webDir, "preview.js"), "utf8");
  const marker = "// --- P1: TrustBadge + CitationPopover";
  const at = js.indexOf(marker);
  assert.ok(at >= 0, "P1 script block exists in preview.js");
  return js.slice(at);
}

function mountP1(html, { clipboard } = {}) {
  const doc = new MiniDocument(html);
  const writes = [];
  const clipboardImpl = clipboard ?? { writeText: (text) => { writes.push(text); return Promise.resolve(); } };
  const timers = [];
  const context = {
    document: doc,
    window: { matchMedia: () => ({ matches: false }) },
    navigator: { clipboard: clipboardImpl },
    Promise,
    console,
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    clearTimeout: () => {}
  };
  vm.runInNewContext(p1Script(), context, { filename: "preview.js#P1" });
  return { doc, writes, clipboardImpl };
}

// --- #9: home first load -----------------------------------------------------

test("ui #9: home first load DOM has no empty-state copy, no {q} and an empty hidden zero block", { skip }, async () => {
  const home = await fetchPage("/");
  assert.equal(home.status, 200);
  const doc = new MiniDocument(home.html);
  const text = doc.body.textContent;
  assert.ok(!text.includes("{q}"), "no raw {q} template in the rendered DOM");
  assert.ok(!/لا نتائج مطابقة لهذا الاستعلام/.test(text), "no empty-result copy on first load");
  assert.ok(!/No matching results in the dictionary yet/.test(text), "no English empty-result copy on first load");
  assert.ok(!/لم يُنشر/.test(text), "no unpublished-content message on first load");
  const zero = doc.getElementById("pv-zero");
  const results = doc.getElementById("pv-results");
  assert.ok(zero, "zero block exists");
  assert.equal(zero.hidden, true, "zero block is hidden before a real submit");
  assert.equal(zero.textContent.trim(), "", "zero block carries no pre-filled copy");
  assert.ok(results, "results list exists");
  assert.equal(results.children.length, 0, "results list starts empty");
  // The four ready suggestions stay in the start block.
  assert.equal((home.html.match(/data-pv-(?:start\b|example=)/g) ?? []).length, 4, "four ready suggestions");
});

// --- #9: TrustBadge states + toggle ------------------------------------------

test("ui #9: TrustBadge opens and closes its popover by click, Escape and outside click; states are independent", () => {
  const badges = ["verified", "needs_evidence", "unverified", "excluded"]
    .map((state) => trustBadgeHtml("ar", { state, updatedAt: "2026-12-14T17:44:36.000Z", sourceCount: 3 }))
    .join("");
  const { doc } = mountP1(`<div id="host">${badges}</div>`);
  const triggers = doc.querySelectorAll("[data-pv-trust-trigger]");
  assert.equal(triggers.length, 4, "four trust badges rendered");
  assert.deepEqual(triggers.map((t) => t.closest(".pv-trust-badge-wrap").getAttribute("data-trust-state")), ["verified", "needs_evidence", "unverified", "excluded"]);
  const panelOf = (trigger) => doc.getElementById(trigger.getAttribute("aria-controls"));
  assert.equal(panelOf(triggers[0]).hidden, true, "popover starts hidden");

  clickOn(doc, triggers[0]);
  assert.equal(panelOf(triggers[0]).hidden, false, "click opens the verified popover");
  assert.equal(triggers[0].getAttribute("aria-expanded"), "true");

  clickOn(doc, triggers[1]);
  assert.equal(panelOf(triggers[1]).hidden, false, "opening the second state opens it");
  assert.equal(panelOf(triggers[0]).hidden, true, "opening another badge closes the first");
  assert.equal(triggers[0].getAttribute("aria-expanded"), "false");

  // Clicking the same trigger toggles it closed.
  clickOn(doc, triggers[1]);
  assert.equal(panelOf(triggers[1]).hidden, true, "second click closes the popover");
  assert.equal(triggers[1].getAttribute("aria-expanded"), "false");

  // Escape closes and returns focus to the trigger.
  clickOn(doc, triggers[2]);
  assert.equal(panelOf(triggers[2]).hidden, false);
  doc.dispatchKey("Escape");
  assert.equal(panelOf(triggers[2]).hidden, true, "Escape closes the popover");
  assert.equal(triggers[2].getAttribute("aria-expanded"), "false");
  assert.equal(doc.activeElement, triggers[2], "focus returns to the trigger");

  // Close button closes and returns focus.
  clickOn(doc, triggers[2]);
  const closeBtn = panelOf(triggers[2]).querySelector("[data-pv-pop-close]");
  assert.ok(closeBtn, "popover has a close button");
  assert.ok(closeBtn.getAttribute("aria-label"), "close button is named");
  clickOn(doc, closeBtn);
  assert.equal(panelOf(triggers[2]).hidden, true, "close button closes the popover");
  assert.equal(doc.activeElement, triggers[2], "close button returns focus");

  // Outside click closes an open popover.
  clickOn(doc, triggers[0]);
  assert.equal(panelOf(triggers[0]).hidden, false);
  clickOn(doc, doc.body);
  assert.equal(panelOf(triggers[0]).hidden, true, "outside click closes the popover");
});

// --- #9: CitationPopover copy ------------------------------------------------

test("ui #9: CitationPopover copies each style to the clipboard and shows the copied or failed toast", async () => {
  const html = `<div id="host">${conceptCitationPopoverHtml({
    lang: "ar", title: "الفهرسة", id: "SAL-CON-000059",
    url: "https://sal-gate-api.mohammedtarek882.workers.dev/c/SAL-CON-000059",
    publishedAt: "2026-12-14T17:44:36.000Z", updatedAt: "2026-12-14T17:44:36.000Z", accessed: "2026-12-15"
  })}</div>`;
  const { doc, writes, clipboardImpl } = mountP1(html);
  const openBtn = doc.querySelector("[data-pv-cite-open]");
  assert.ok(openBtn, "citation trigger exists");
  const panel = doc.getElementById(openBtn.getAttribute("aria-controls"));
  assert.ok(panel, "citation dialog exists");
  assert.equal(panel.hidden, true, "citation dialog starts hidden");

  clickOn(doc, openBtn);
  assert.equal(panel.hidden, false, "click opens the citation dialog");
  assert.equal(openBtn.getAttribute("aria-expanded"), "true");

  const rows = panel.querySelectorAll(".pv-cite-pop-row");
  assert.deepEqual(rows.map((r) => r.getAttribute("data-cite-style")), ["apa", "mla", "bibtex", "arabic"]);

  for (const row of rows) {
    const style = row.getAttribute("data-cite-style");
    const text = row.querySelector("[data-cite-text]").textContent;
    const copyBtn = row.querySelector("[data-pv-cite-copy]");
    assert.ok(text.length > 20, `${style}: citation text present`);
    assert.ok(copyBtn && copyBtn.getAttribute("data-pv-copied"), `${style}: copy button has localized toast copy`);
    const before = writes.length;
    clickOn(doc, copyBtn);
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(writes.length, before + 1, `${style}: clipboard.writeText called`);
    assert.equal(writes[writes.length - 1], text, `${style}: exact citation text copied`);
    const toast = doc.getElementById("pv-toast");
    assert.ok(toast, `${style}: toast created`);
    assert.equal(toast.textContent, copyBtn.getAttribute("data-pv-copied"), `${style}: copied toast shown`);
    assert.equal(toast.classList.contains("is-visible"), true, `${style}: toast visible`);
  }

  // Clipboard failure shows the manual-copy toast and does not throw.
  clipboardImpl.writeText = () => Promise.reject(new Error("denied"));
  const btn = rows[0].querySelector("[data-pv-cite-copy]");
  clickOn(doc, btn);
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  const toast = doc.getElementById("pv-toast");
  assert.equal(toast.textContent, btn.getAttribute("data-pv-failed"), "failure toast shown");

  // Escape closes the citation dialog and returns focus.
  doc.dispatchKey("Escape");
  assert.equal(panel.hidden, true, "Escape closes citation dialog");
  assert.equal(doc.activeElement, openBtn, "focus returns to citation trigger");
});

// --- #9: main pages, navigation and search -----------------------------------

test("ui #9: main pages keep navigation landmarks and search form in ar/en/fr", { skip }, async () => {
  const pages = ["/", "/glossary", "/search", "/tree", "/atlas", "/sources", "/lingua", "/tags", "/assistant"];
  for (const pagePath of pages) {
    for (const lang of ["ar", "en", "fr"]) {
      const sep = pagePath.includes("?") ? "&" : "?";
      const page = await fetchPage(`${pagePath}${sep}lang=${lang}`);
      assert.equal(page.status, 200, `${pagePath} ${lang}`);
      const doc = new MiniDocument(page.html);
      assert.equal(doc.querySelectorAll("main#main").length, 1, `${pagePath} ${lang}: one main landmark`);
      assert.equal(doc.querySelectorAll("h1").length, 1, `${pagePath} ${lang}: one h1`);
      assert.ok(doc.querySelector("a.sg-skip"), `${pagePath} ${lang}: skip link`);
      assert.ok(doc.getElementById("nav-menu-button"), `${pagePath} ${lang}: mobile menu button`);
      assert.ok(doc.getElementById("mobile-drawer"), `${pagePath} ${lang}: mobile drawer`);
      assert.ok(doc.getElementById("palette-open"), `${pagePath} ${lang}: Ctrl+K search button`);
      const headerNav = doc.querySelector(".sg-nav");
      const drawerNav = doc.querySelector(".sg-drawer-nav");
      assert.ok(headerNav && drawerNav, `${pagePath} ${lang}: header and drawer nav`);
      const headerHrefs = [...new Set(headerNav.querySelectorAll("a").map((a) => a.getAttribute("href")))];
      const drawerHrefs = [...new Set(drawerNav.querySelectorAll("a").map((a) => a.getAttribute("href")))];
      for (const href of ["/search", "/glossary", "/tree", "/atlas", "/sources", "/lingua", "/tags", "/assistant"]) {
        assert.ok(headerHrefs.includes(href), `${pagePath} ${lang}: header nav links ${href}`);
        assert.ok(drawerHrefs.includes(href), `${pagePath} ${lang}: drawer nav links ${href}`);
      }
      // Current section is marked once in header and once in drawer (not doubled).
      for (const nav of [headerNav, drawerNav]) {
        const current = nav.querySelectorAll('[aria-current="page"]').length;
        assert.ok(current <= 1, `${pagePath} ${lang}: aria-current at most once per nav`);
      }
      // Menu / theme / language buttons are named.
      for (const id of ["nav-menu-button", "theme-toggle", "palette-open"]) {
        const el = doc.getElementById(id);
        assert.ok(el.getAttribute("aria-label")?.trim(), `${pagePath} ${lang}: ${id} has aria-label`);
      }
    }
  }
});

test("ui #9: search form is labelled, keeps the query, and API results match the page", { skip }, async () => {
  const query = "فهرسة";
  for (const lang of ["ar", "en", "fr"]) {
    const page = await fetchPage(`/search?q=${encodeURIComponent(query)}&lang=${lang}`);
    assert.equal(page.status, 200, `${lang} search`);
    const doc = new MiniDocument(page.html);
    const input = doc.querySelector("[data-search-input]");
    assert.ok(input, `${lang}: search input present`);
    assert.equal(input.getAttribute("value"), query, `${lang}: query kept in the field`);
    assert.equal(input.getAttribute("name"), "q");
    const inputId = input.getAttribute("id");
    assert.ok(doc.querySelector(`label[for="${inputId}"]`) || input.getAttribute("aria-label")?.trim(), `${lang}: search input labelled`);
    assert.ok(!page.html.includes("{q}"), `${lang}: no raw {q}`);
    assert.ok(doc.querySelector(".search-results-count, .pv-result-card, .search-start, .empty-box"), `${lang}: results counter, cards, start block or empty state rendered`);
    assert.ok(doc.querySelector(".search-results-count"), `${lang}: results counter rendered`);
  }
  // Empty query shows the form, not an error.
  const empty = await fetchPage("/search?lang=ar");
  assert.equal(empty.status, 200, "empty search renders");
  assert.ok(!empty.html.includes("{q}"), "empty search has no {q}");

  const api = await fetch(`${baseUrl}/api/search?q=${encodeURIComponent("Cataloguing")}`);
  assert.equal(api.status, 200);
  const data = await api.json();
  assert.ok(Array.isArray(data.items), "search API returns items array");
  assert.ok(Array.isArray(data.sources), "search API returns sources array");
  assert.ok(Array.isArray(data.tags), "search API returns tags array");
  const page = await fetchPage(`/search?q=${encodeURIComponent("Cataloguing")}&lang=en`);
  assert.equal(page.status, 200);
  if (data.items.length > 0) assert.ok(page.html.includes(data.items[0].public_id), "first API item is linked on the page");
});

// --- #9: /glossary at 390x844 without overflow-x -----------------------------

const MEASURE = `(() => {
  const box = (el) => { const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; };
  const many = (sel, limit = 8) => [...document.querySelectorAll(sel)].slice(0, limit).map(box);
  const main = document.getElementById('main');
  const toggle = document.querySelector('[data-glossary-filter-toggle]');
  return {
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth,
    bodyScrollW: document.body.scrollWidth,
    innerW: window.innerWidth,
    lang: document.documentElement.lang,
    dir: document.documentElement.dir,
    mainPadBottom: main ? parseFloat(getComputedStyle(main).paddingBottom) : 0,
    toggle: toggle ? box(toggle) : null,
    viewLinks: many('.glossary-view-toggle a'),
    letterLinks: many('.letter-strip a, .letter-strip strong'),
    pager: many('.pager a, .pager strong'),
    cards: document.querySelectorAll('[data-glossary-card]').length,
    compact: !!document.querySelector('.glossary-grid.is-compact')
  };
})()`;

const MEASURE_DRAWER = `(() => {
  const box = (el) => { const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; };
  const panel = document.getElementById('glossary-filters');
  const toggle = document.querySelector('[data-glossary-filter-toggle]');
  return {
    open: !!panel && panel.classList.contains('is-open'),
    expanded: toggle ? toggle.getAttribute('aria-expanded') : null,
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth,
    controls: [...panel.querySelectorAll('select, button, a')].map(box),
    focusInside: !!panel && panel.contains(document.activeElement)
  };
})()`;

test("ui #9: /glossary at 390x844 has no horizontal overflow, 44px targets and a working drawer", { skip }, async () => {
  const browser = await launchBrowser();
  if (!browser) {
    // Deterministic fallback when no Chromium is installed (documented in
    // docs/testing.md): guard the CSS that prevents overflow and shrinks targets.
    const css = readFileSync(path.join(webDir, "preview.css"), "utf8");
    assert.match(css, /html, body\s*\{[^}]*overflow-x:\s*clip/);
    assert.match(css, /#main\s*\{[^}]*padding-bottom:\s*calc\(6rem/);
    assert.match(css, /\.glossary-filters-form\.is-open\s*\{[^}]*overflow-x:\s*clip/);
    assert.match(css, /\.glossary-grid > li, \.glossary-card\s*\{[^}]*max-width:\s*100%/);
    return;
  }
  try {
    for (const lang of ["ar", "en", "fr"]) {
      const tab = await browser.open(`${baseUrl}/glossary?lang=${lang}&view=compact`, { width: 390, height: 844 });
      const m = await tab.evaluate(MEASURE);
      const label = `glossary ${lang} 390x844`;
      assert.equal(m.lang, lang, `${label}: lang`);
      assert.equal(m.dir, lang === "ar" ? "rtl" : "ltr", `${label}: dir`);
      assert.ok(m.scrollW <= m.clientW, `${label}: no page overflow-x (scrollWidth ${m.scrollW} > clientWidth ${m.clientW})`);
      assert.ok(m.bodyScrollW <= m.clientW + 1, `${label}: body width within viewport`);
      assert.ok(m.cards > 0, `${label}: cards rendered`);
      assert.equal(m.compact, true, `${label}: compact view applied`);
      assert.ok(m.mainPadBottom >= 80, `${label}: main bottom padding clears the floating assistant (${m.mainPadBottom}px)`);
      assert.ok(m.toggle && m.toggle.h >= 44, `${label}: filter toggle >= 44px`);
      for (const link of m.viewLinks) assert.ok(link.h >= 44 && link.w >= 44, `${label}: view toggle target ${link.w}x${link.h}`);
      for (const link of m.letterLinks) assert.ok(link.h >= 44 && link.w >= 44, `${label}: letter target ${link.w}x${link.h}`);
      for (const link of m.pager) assert.ok(link.h >= 44 && link.w >= 44, `${label}: pager target ${link.w}x${link.h}`);

      // Open the filter drawer: still no overflow, all controls 44px, focus moves in.
      await tab.evaluate(`document.querySelector('[data-glossary-filter-toggle]').click(); new Promise((r) => setTimeout(r, 120)).then(() => true)`);
      const d = await tab.evaluate(MEASURE_DRAWER);
      assert.equal(d.open, true, `${label}: drawer opens`);
      assert.equal(d.expanded, "true", `${label}: aria-expanded updates`);
      assert.ok(d.scrollW <= d.clientW, `${label}: drawer keeps no overflow-x (${d.scrollW} > ${d.clientW})`);
      assert.ok(d.controls.length >= 10, `${label}: drawer shows all filters`);
      for (const c of d.controls) assert.ok(c.h >= 44, `${label}: drawer control height ${c.h}px < 44px`);
      assert.equal(d.focusInside, true, `${label}: focus moves to the first filter`);
      // Escape closes the drawer and collapses aria-expanded.
      await tab.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); true`);
      const closed = await tab.evaluate(`({ open: document.getElementById('glossary-filters').classList.contains('is-open'), expanded: document.querySelector('[data-glossary-filter-toggle]').getAttribute('aria-expanded') })`);
      assert.equal(closed.open, false, `${label}: Escape closes the drawer`);
      assert.equal(closed.expanded, "false", `${label}: aria-expanded resets on close`);
    }
    // Desktop 1440 stays comfortable and detailed view is the default.
    const desktop = await browser.open(`${baseUrl}/glossary?lang=ar`, { width: 1440, height: 950, mobile: false });
    const dm = await desktop.evaluate(MEASURE);
    assert.ok(dm.scrollW <= dm.clientW, "desktop glossary has no horizontal overflow");
    assert.equal(dm.compact, false, "desktop default is detailed");
  } finally {
    await browser.close();
  }
});
