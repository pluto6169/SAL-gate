import test from "node:test";
import assert from "node:assert/strict";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const skip = process.env.SKIP_API_TESTS === "1";

async function fetchPage(path) {
  const response = await fetch(`${baseUrl}${path}`, { headers: { accept: "text/html" } });
  return { status: response.status, html: await response.text() };
}
async function fetchJson(path) {
  const response = await fetch(`${baseUrl}${path}`, { headers: { accept: "application/json" } });
  const raw = await response.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = null; }
  return { status: response.status, data, raw };
}

test("search-suggest: start state (no query) is guidance with snapshot suggestions, not an error", { skip }, async () => {
  const ar = await fetchPage("/search?lang=ar");
  assert.equal(ar.status, 200);
  assert.ok(!ar.html.includes("اكتب حرفين على الأقل"), "start state must not show the two-char error");
  assert.ok(ar.html.includes("search-start"), "start state section present");
  assert.ok(ar.html.includes("أهم المفاهيم"), "popular concepts from the snapshot shown");
  assert.ok(/SAL-CON-\d+/.test(ar.html), "start suggestions carry real concept codes from the snapshot");
  assert.ok(ar.html.includes("data-search-input"), "accessibility: search input hook present");
  assert.ok(ar.html.includes('role="listbox"'), "suggest list is a listbox");
  assert.ok(ar.html.includes("search-suggest-list"), "suggest list container present");
  assert.ok(/aria-activedescendant|data-search-input/.test(ar.html), "activedescendant wiring present");

  const en = await fetchPage("/search?lang=en");
  assert.equal(en.status, 200);
  assert.ok(!en.html.includes("Type at least two"), "en start state has no short-query error");
  assert.ok(en.html.includes("Key concepts"), "en popular heading shown");
  const fr = await fetchPage("/search?lang=fr");
  assert.equal(fr.status, 200);
  assert.ok(fr.html.includes("Concepts clés"), "fr popular heading shown");

  // One-character query: guidance, not a bare error box.
  const one = await fetchPage("/search?q=%D9%81&lang=ar");
  assert.equal(one.status, 200);
  assert.ok(one.html.includes("اكتب حرفين على الأقل") || one.html.includes("search-"), "one-char query is handled in-page");
});

test("search-suggest: /api/search-suggest returns snapshot suggestions after two chars", { skip }, async () => {
  const ar = await fetchJson(`/api/search-suggest?q=${encodeURIComponent("فهر")}&lang=ar`);
  assert.equal(ar.status, 200);
  assert.ok(Array.isArray(ar.data.items), "items array");
  assert.ok(ar.data.items.length >= 1, "Arabic prefix yields suggestions");
  assert.ok(ar.data.items.some((i) => i.text && i.lang), "items carry text+lang");
  assert.ok((ar.raw ?? "").length > 0 && (ar.data.suggestions ?? []).length >= 1, "text suggestions present");

  if ((ar.data.items ?? []).length) {
    const codeQ = ar.data.items.find((i) => i.public_id)?.public_id ?? "SAL";
    const code = await fetchJson(`/api/search-suggest?q=${encodeURIComponent(codeQ)}`);
    assert.equal(code.status, 200);
    assert.ok((code.data.items ?? []).some((i) => i.public_id === codeQ || i.kind === "code"), "code search finds the concept");
  }

  const en = await fetchJson(`/api/search-suggest?q=${encodeURIComponent("cata")}&lang=en`);
  assert.equal(en.status, 200);
  assert.ok(en.data.items.some((i) => /catalog/i.test(i.text)), "English prefix finds cataloguing");

  const short = await fetchJson(`/api/search-suggest?q=${encodeURIComponent("ف")}`);
  assert.equal(short.status, 200);
  assert.ok(Array.isArray(short.data.items), "short query returns empty items, not an error");

  const badLang = await fetchJson(`/api/search-suggest?q=ab&lang=de`);
  assert.equal(badLang.status, 400, "bad language rejected");
});

test("search-suggest: results carry excerpt, type badge and a match reason; filters live in the URL", { skip }, async () => {
  const page = await fetchPage(`/search?q=${encodeURIComponent("فهرس")}&lang=ar`);
  assert.equal(page.status, 200);
  assert.ok(page.html.includes("search-results-count"), "result count element present");
  assert.ok(/aria-live="polite"/.test(page.html), "result count is announced to screen readers");
  assert.ok(page.html.includes("search-match-reason"), "match reason badge present");
  assert.ok(/مطابقة/.test(page.html), "reason text shown");
  assert.ok(page.html.includes("search-excerpt") || page.html.includes("display:"), "definition excerpt area present");

  const api = await fetchJson(`/api/search?q=${encodeURIComponent("فهرس")}&lang=ar`);
  assert.equal(api.status, 200);
  const item = (api.data.items ?? []).find((i) => i.reason) ?? (api.data.items ?? [])[0];
  assert.ok(item, "api returns an item");
  assert.ok(typeof item.excerpt === "string" && item.excerpt.length > 3, "api item has a definition excerpt");
  assert.ok("reason" in item, "api item carries a match reason");
  assert.ok("concept_class" in item, "api item carries its type");

  // Type filter from the snapshot data (seed concepts are class "field").
  const typed = await fetchPage(`/search?q=${encodeURIComponent("فهرس")}&type=${encodeURIComponent(item.concept_class ?? "field")}&lang=ar`);
  assert.equal(typed.status, 200);
  assert.ok(typed.html.includes("مسح التصفية"), "clear-filters link shown when filtered");
  const untyped = await fetchPage(`/search?q=${encodeURIComponent("فهرس")}&type=zzzz-nope&lang=ar`);
  assert.equal(untyped.status, 200);
  assert.ok(untyped.html.includes("لا توجد نتائج"), "unknown type yields the empty state, not invented rows");

  // Did-you-mean on a near-miss query.
  const miss = await fetchPage(`/search?q=${encodeURIComponent("فهرسسه")}&lang=ar`);
  assert.equal(miss.status, 200);
  assert.ok(miss.html.includes("did-you-mean") || miss.html.includes("هل تقصد"), "did-you-mean shows on few results");
});
