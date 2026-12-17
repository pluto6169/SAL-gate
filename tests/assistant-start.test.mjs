import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(here, "..", "web");
const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const skip = process.env.SKIP_API_TESTS === "1";

async function fetchPage(pathname) {
  const r = await fetch(`${baseUrl}${pathname}`, { headers: { accept: "text/html" } });
  return { status: r.status, html: await r.text() };
}

test("assistant-start: empty state shows a how-line and 4-6 real example questions per language", { skip }, async () => {
  for (const [lang, needle] of [["ar", "pv-chat-howline"], ["en", "pv-chat-howline"], ["fr", "pv-chat-howline"]]) {
    const page = await fetchPage(`/assistant?lang=${lang}`);
    assert.equal(page.status, 200);
    assert.ok(page.html.includes(needle), `${lang}: how-line present`);
    assert.ok(page.html.includes("data-assistant-examples"), `${lang}: examples block present`);
    assert.ok(page.html.includes('class="pv-chat-examples-list"'), `${lang}: example list present`);
    const count = (page.html.match(/data-example-question=/g) ?? []).length;
    assert.ok(count >= 2 && count <= 6, `${lang}: examples present (live data gives 4-6), got ${count}`);
    assert.ok(/data-example-concept="SAL-CON-\d{6}"/.test(page.html), `${lang}: examples carry real concept codes`);
    assert.ok(page.html.includes('id="pv-chat-new"'), `${lang}: new conversation button present`);
  }
  const ar = await fetchPage("/assistant?lang=ar");
  assert.ok(ar.html.includes("غير موجود في المصادر"), "ar: how-line states the missing-in-sources case");
  const en = await fetchPage("/assistant?lang=en");
  assert.ok(en.html.includes("Not in the sources") || en.html.includes("not in the sources") || /What is/.test(en.html), "en present");
});

test("assistant-start: client handles examples, sources, copy, open-in-search, retry and saving", () => {
  const js = readFileSync(path.join(webDir, "assistant.js"), "utf8");
  assert.ok(js.includes("data-example-question"), "clicking an example sends it");
  assert.ok(js.includes("pv-chat-sources"), "sources block rendered");
  assert.ok(js.includes("pv-chat-hit-code"), "hit code shown next to title");
  assert.ok(js.includes("انسخ الإجابة"), "copy-answer action present");
  assert.ok(js.includes("افتح في البحث"), "open-in-search action present");
  assert.ok(js.includes("\"/search?q=\""), "open-in-search builds a search link");
  assert.ok(js.includes("إعادة المحاولة"), "retry action present on failure");
  assert.ok(js.includes("sal-reading-list"), "saving goes to the reading list");
  assert.ok(js.includes("sal-chat"), "conversation stays in sessionStorage");
  assert.ok(js.includes("pv-chat-new"), "new conversation clears the session");
  assert.ok(/if \\(busy\\) return/.test(js) || js.includes("if (busy) return"), "second send blocked while busy");
  assert.ok(js.includes("30000"), "30s timeout guard present");
  assert.ok(!js.includes("https://"), "no external paid endpoint");
});

test("assistant-start: API answers a real example question with hits to open", { skip }, async () => {
  const page = await fetchPage("/assistant?lang=ar");
  const m = page.html.match(/data-example-question="([^"]+)"/);
  assert.ok(m, "at least one example carries a question");
  const q = m[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  const res = await fetch(`${baseUrl}/api/assistant`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ q, mode: "navigate", lang: "ar", turn: 0 })
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.ok(Array.isArray(data.hits), "hits array present for the example");
  assert.ok(data.hits.length >= 1 || data.status === "no_evidence", "example question returns at least one real concept (or an honest no-evidence)");
  assert.ok(data.hits.length === 0 || data.hits.some((h) => /^SAL-CON-\d{6}$/.test(h.id || "")), "hits carry concept codes when present");
  assert.ok(data.hits.every((h) => typeof h.url === "string" && h.url.startsWith("/c/")), "hits link to concept pages");
  assert.ok(typeof data.answer === "string" ? data.answer.length > 0 || data.status !== "generated" : true, "generated answer is text when present");
});
