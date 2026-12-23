// P1 components (issues #4–#7): TrustBadge, CitationPopover, search desk /
// Ctrl+K enhancements, and the restructured concept page. Unit tests cover the
// deterministic builders; live local API tests cover rendered pages and wiring.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  buildArabicSimplifiedCitation,
  buildPopoverCitations,
  buildResourcePopoverCitations
} from "../worker/src/lib/citation.ts";
import {
  conceptCitationPopoverHtml,
  deriveTrustState,
  resourceCitationPopoverHtml,
  trustBadgeHtml
} from "../worker/src/lib/components.ts";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const token = process.env.OWNER_TOKEN ?? "local-test-token";
const skip = process.env.SKIP_API_TESTS === "1";
const webDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "web");

const CONCEPT_URL = "https://sal-gate-api.mohammedtarek882.workers.dev/c/SAL-CON-000059";
const CITE_INPUT = {
  lang: "en",
  title: "Cataloguing",
  altTitle: "الفهرسة",
  id: "SAL-CON-000059",
  url: CONCEPT_URL,
  publishedAt: "2026-12-14T17:44:36.000Z",
  updatedAt: "2026-12-14T17:44:36.000Z",
  accessed: "2026-12-15"
};

test("p1 #5: popover citations include APA, MLA, BibTeX and Arabic simplified with label, code, access date and permalink", () => {
  for (const lang of ["ar", "en", "fr"]) {
    const styles = buildPopoverCitations({ ...CITE_INPUT, lang });
    assert.deepEqual(styles.map((s) => s.id), ["apa", "mla", "bibtex", "arabic"], `${lang} popover order`);
    for (const style of styles) {
      assert.ok(style.text.includes("SAL Gate"), `${lang}/${style.id} platform`);
      assert.ok(style.text.includes("Cataloguing [الفهرسة]"), `${lang}/${style.id} preferred + secondary label`);
      assert.ok(style.text.includes("SAL-CON-000059"), `${lang}/${style.id} code`);
      assert.ok(style.text.includes(CONCEPT_URL), `${lang}/${style.id} permalink`);
      if (style.id !== "bibtex") assert.ok(style.text.includes("2026"), `${lang}/${style.id} year`);
    }
  }
  const ar = buildArabicSimplifiedCitation({ ...CITE_INPUT, lang: "ar" });
  assert.ok(ar.includes("15 ديسمبر 2026"), "Arabic simplified carries the access date");
  assert.ok(ar.includes("تاريخ الاطلاع"), "Arabic simplified labels the access date");
  assert.ok(ar.includes("«Cataloguing [الفهرسة]»"), "Arabic simplified quotes the preferred label");

  const resource = buildResourcePopoverCitations({
    lang: "ar", kind: "book", title: "مدخل إلى الفهرسة", authors: ["أحمد علي"], year: "2020",
    venue: "دار النشر", url: "https://example.org/src", accessed: "2026-12-15"
  });
  assert.deepEqual(resource.styles.map((s) => s.id), ["apa", "mla", "bibtex", "arabic"], "resource popover order");
  const ara = resource.styles.find((s) => s.id === "arabic").text;
  assert.ok(ara.includes("أحمد علي") && ara.includes("2020") && ara.includes("مدخل إلى الفهرسة"), "resource Arabic text has author/year/title");
  assert.ok(ara.includes("تاريخ الاطلاع: 15 ديسمبر 2026"), "resource Arabic text has access date");
  assert.ok(ara.includes("https://example.org/src"), "resource Arabic text has link");
});

test("p1 #4: trust badge derives four truthful states (verified needs all gates) and includes icon + text + keyboard/RTL popover data", () => {
  // Human review alone is NOT verified: exact evidence, complete source and allowed rights must also pass.
  assert.equal(deriveTrustState([{ authorship_type: "original", reviewed_at: "2026-01-01", reviewer_agent_type: "person" }]), "needs_evidence");
  assert.equal(deriveTrustState([{ authorship_type: "original", reviewed_at: "2026-01-01", reviewer_agent_type: "person" }], { allGates: true }), "verified");
  assert.equal(deriveTrustState([{ authorship_type: "ai_draft", reviewed_at: null, reviewer_agent_type: null }]), "unverified");
  assert.equal(deriveTrustState([{ authorship_type: "original", reviewed_at: null, reviewer_agent_type: null }]), "unverified");
  assert.equal(deriveTrustState([{ authorship_type: "ai_draft" }, { authorship_type: "original" }]), "unverified");
  assert.equal(deriveTrustState([], { excluded: true }), "excluded");

  for (const lang of ["ar", "en", "fr"]) {
    for (const state of ["verified", "needs_evidence", "unverified", "excluded"]) {
      const html = trustBadgeHtml(lang, { state, updatedAt: "2026-12-14T17:44:36.000Z", sourceCount: 3 });
      assert.ok(html.includes(`is-${state}`), `${lang}/${state} state class`);
      assert.ok(html.includes("<svg class=\"pv-trust-icon\""), `${lang}/${state} has an icon`);
      assert.ok(html.includes("pv-trust-label"), `${lang}/${state} has visible text (not colour alone)`);
      assert.ok(html.includes("data-pv-trust-trigger") && html.includes('aria-haspopup="dialog"') && html.includes('aria-expanded="false"'), `${lang}/${state} keyboard trigger`);
      assert.ok(html.includes("aria-controls=\"pv-trust-pop-"), `${lang}/${state} controls its popover`);
      assert.ok(html.includes("2026-12-14"), `${lang}/${state} shows last update date`);
      assert.ok(html.includes("3"), `${lang}/${state} shows linked source count`);
      assert.ok(html.includes("pv-pop") && html.includes("role=\"dialog\""), `${lang}/${state} popover present`);
    }
  }
  const ar = trustBadgeHtml("ar", { state: "needs_evidence", sourceCount: 0 });
  assert.ok(ar.includes("قيد المراجعة") && ar.includes("آخر تحديث") && ar.includes("المصادر المرتبطة"), "Arabic trust copy");
});

test("p1 #5: CitationPopover markup has four styles, copy buttons and dialog semantics", () => {
  const html = conceptCitationPopoverHtml({ ...CITE_INPUT, lang: "ar" });
  assert.ok(html.includes("data-pv-cite-open") && html.includes('aria-haspopup="dialog"'), "citation trigger");
  assert.ok(html.includes("role=\"dialog\""), "citation popover dialog");
  for (const style of ["apa", "mla", "bibtex", "arabic"]) {
    assert.ok(html.includes(`data-cite-style="${style}"`), `citation style ${style}`);
  }
  assert.ok(html.includes("data-pv-cite-copy") && html.includes("data-pv-copied=\"تم نسخ الاستشهاد. راجع الصيغة والبيانات قبل الإدراج النهائي.\""), "copy button with Arabic copied text");
  assert.ok(html.includes("SAL-CON-000059") && html.includes(CONCEPT_URL), "citation content has code and permalink");

  const sourceHtml = resourceCitationPopoverHtml({
    lang: "fr", title: "Source test", author: "Auteur", publisher: "Éditeur", year: 2020,
    sourceType: "book", url: "https://sal-gate-api.mohammedtarek882.workers.dev/sources/SAL-SRC-000001"
  });
  assert.ok(sourceHtml.includes("data-pv-cite-open") && sourceHtml.includes("data-cite-style=\"arabic\""), "source citation popover");
  assert.ok(sourceHtml.includes("Source test") && sourceHtml.includes("Auteur"), "source citation has source metadata");
});

test("p1 #4–#7: preview.js, app-b.js and CSS wire popovers, search type filters, reasons, recents and concept layers", () => {
  const js = readFileSync(path.join(webDir, "preview.js"), "utf8");
  for (const needle of [
    "data-pv-trust-trigger", "data-pv-cite-open", "data-pv-cite-copy", "data-pv-pop-close",
    "Escape", "pv-toast", "sal-recent-queries", "data-pv-type", "pv-match-reason",
    "data-match-reason", "reasonText", "pv-recent-clear"
  ]) assert.ok(js.includes(needle), `preview.js wires ${needle}`);
  assert.match(js, /addEventListener\("click", function \(e\) \{[\s\S]*?closeAll\(\)/, "outside click closes popovers");

  const appB = readFileSync(path.join(webDir, "app-b.js"), "utf8");
  for (const needle of [
    "data-palette-type", "paletteType", "reasonLabel", "palette-reason", "sal-recent-queries",
    "renderPaletteRecent", "data.sources", "data.tags"
  ]) assert.ok(appB.includes(needle), `app-b.js wires ${needle}`);

  const css = readFileSync(path.join(webDir, "preview.css"), "utf8");
  for (const needle of [
    ".pv-trust-badge", ".pv-trust-badge.is-needs_evidence", ".pv-trust-badge.is-unverified", ".pv-pop", ".pv-pop[hidden]",
    ".pv-cite-pop-row", ".pv-toast.is-visible", ".pv-match-reason", ".pv-recent-label",
    ".pv-lang-comp", ".pv-lang-chip.is-complete", ".pv-layer-relations", ".pv-layer-sources",
    "@media (max-width: 640px)"
  ]) assert.ok(css.includes(needle), `preview.css styles ${needle}`);
  assert.match(css, /\[dir="rtl"\] \.pv-toast/, "RTL toast positioning");
});

async function call(pathname, { method = "GET", body } = {}) {
  const headers = { accept: "application/json", authorization: `Bearer ${token}` };
  if (body !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(`${baseUrl}${pathname}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const raw = await res.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = null; }
  return { status: res.status, data };
}
async function fetchPage(pathname) {
  const res = await fetch(`${baseUrl}${pathname}`, { headers: { accept: "text/html" } });
  return { status: res.status, html: await res.text() };
}
async function publishItem(kind, id, reviewerId) {
  assert.equal((await call(`/api/admin/${kind}/${id}/submit`, { method: "POST" })).status, 200, `${kind} submit`);
  assert.equal((await call(`/api/admin/${kind}/${id}/approve`, { method: "POST", body: { reviewer_agent_id: reviewerId } })).status, 200, `${kind} approve`);
  assert.equal((await call(`/api/admin/${kind}/${id}/publish`, { method: "POST" })).status, 200, `${kind} publish`);
}
async function until(fn, tries = 90) {
  for (let i = 0; i < tries; i += 1) {
    const value = await fn();
    if (value) return value;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return null;
}

test("p1 #4–#7: live pages carry trust badges, citation popovers, search sources/tags/reasons and restructured concept page", { skip }, async () => {
  const s = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`.slice(-8).toLowerCase();
  const agent = await call("/api/admin/agents", { method: "POST", body: { display_name: `P1 Reviewer ${s}`, agent_type: "person" } });
  assert.equal(agent.status, 201, JSON.stringify(agent.data));
  const agentId = agent.data.id;

  async function makeConcept(slug, ar, en, scopeKey) {
    const c = await call("/api/admin/concepts", {
      method: "POST",
      body: { canonical_slug: `p1-${slug}-${s}`, page_title: ar, scope: scopeKey, concept_class: "process" }
    });
    assert.equal(c.status, 201, JSON.stringify(c.data));
    const id = c.data.id;
    const pub = c.data.public_id;
    const stmts = [];
    for (const [lang, text] of [["ar", `تعريف ${ar}.`], ["en", `Definition of ${en}.`]]) {
      const label = await call(`/api/admin/concepts/${id}/labels`, { method: "POST", body: { lang, label_type: "preferred", text: lang === "ar" ? ar : en } });
      assert.equal(label.status, 201, "label create");
      await publishItem("labels", label.data.id, agentId);
      const st = await call(`/api/admin/concepts/${id}/statements`, {
        method: "POST",
        body: { lang, statement_type: "definition", authorship_type: "original", text, responsible_agent_id: agentId }
      });
      assert.equal(st.status, 201, "statement create");
      await publishItem("statements", st.data.id, agentId);
      stmts.push({ id: st.data.id, lang });
    }
    assert.equal((await call(`/api/admin/concepts/${id}/publish`, { method: "POST" })).status, 200, "concept publish");
    return { id, publicId: pub, ar, en, stmts };
  }

  const alpha = await makeConcept("alpha", `مفهوم P1 ${s}`, `P1 concept ${s}`, `p1scope-${s}`);
  const beta = await makeConcept("beta", `مفهوم P1 بيتا ${s}`, `P1 beta ${s}`, `p1scope-${s}`);
  const rel = await call("/api/admin/relations", {
    method: "POST",
    body: { from_public_id: beta.publicId, to_public_id: alpha.publicId, relation_type: "related", status: "approved" }
  });
  assert.equal(rel.status, 201, JSON.stringify(rel.data));

  const source = await call("/api/admin/sources", {
    method: "POST",
    body: { title: `مصدر P1 ${s}`, year: 2020, source_type: "book", author_agent_id: agentId, access_note: "Citation only" }
  });
  assert.equal(source.status, 201, JSON.stringify(source.data));
  const evidence = await call(`/api/admin/statements/${alpha.stmts[0].id}/evidence`, {
    method: "POST",
    body: { source_id: source.data.id, locator: "p. 12", evidence_type: "paraphrase", evidence_role: "supporting_evidence" }
  });
  assert.equal(evidence.status, 201, JSON.stringify(evidence.data));

  // #4 + #5 home latest cards: tools are siblings of the card anchor, not nested inside it.
  const home = await fetchPage("/");
  assert.equal(home.status, 200);
  assert.ok(home.html.includes("pv-card-tools"), "home cards carry tool row");
  assert.ok(home.html.includes("data-pv-trust-trigger"), "home cards carry TrustBadge");
  assert.ok(home.html.includes("data-pv-cite-open"), "home cards carry CitationPopover");
  assert.ok(home.html.includes('data-cite-style="arabic"'), "home card citation has Arabic simplified");
  const latestAnchors = [...home.html.matchAll(/<a class="pv-latest-card"[\s\S]*?<\/a>/g)].map((m) => m[0]);
  assert.ok(latestAnchors.length > 0, "home has latest cards");
  for (const anchor of latestAnchors) assert.ok(!anchor.includes("<button"), "no button nested inside card anchor");

  // #6 /api/search returns concept match reason plus source and tag result groups.
  const searchData = await until(async () => {
    const res = await call(`/api/search?q=${encodeURIComponent(s)}`);
    if (res.status !== 200) return null;
    const d = res.data;
    return d && Array.isArray(d.sources) && d.sources.length > 0 && Array.isArray(d.tags) && d.tags.length > 0 ? d : null;
  });
  assert.ok(searchData, "search returns sources and tags arrays for the query");
  assert.ok(Array.isArray(searchData.items) && searchData.items.some((it) => it.public_id === alpha.publicId), "search finds the new concept");
  const hit = searchData.items.find((it) => it.public_id === alpha.publicId);
  assert.ok(typeof hit.reason === "string" && hit.reason.length > 0, "concept item has a match reason");
  assert.ok(searchData.sources.some((src) => src.public_id === source.data.public_id && src.href === `/sources/${source.data.public_id}`), "source result shape");
  assert.ok(searchData.tags.every((tg) => tg.kind === "tag" && typeof tg.href === "string" && tg.href.startsWith("/tags/")), "tag result shape");
  const codeSearch = await call(`/api/search?q=${encodeURIComponent(alpha.publicId)}`);
  assert.equal(codeSearch.status, 200);
  assert.ok(codeSearch.data.items.some((it) => it.public_id === alpha.publicId && it.reason === "code"), "code search reports reason=code");

  // #4 + #5 glossary cards with trust badge + citation popover.
  const glossary = await until(async () => {
    const page = await fetchPage(`/glossary?q=${encodeURIComponent(s)}`);
    return page.status === 200 && page.html.includes(alpha.publicId) && page.html.includes("data-pv-cite-open") ? page : null;
  });
  assert.ok(glossary, "glossary card renders with citation popover");
  assert.ok(glossary.html.includes("pv-card-tools") && glossary.html.includes("data-pv-trust-trigger"), "glossary card carries trust badge");
  assert.ok(glossary.html.includes(`data-pv-save`) === false, "glossary cards do not duplicate save action");

  // #7 concept page: unified header, TrustBadge, language completeness, layers, path nav, citation popover.
  const conceptPage = await until(async () => {
    const page = await fetchPage(`/c/${alpha.publicId}`);
    return page.status === 200 && page.html.includes("data-pv-layer=\"sources\"") && page.html.includes("data-pv-layer=\"relations\"") ? page : null;
  });
  assert.ok(conceptPage, "concept page rebuilt with relations and sources");
  const html = conceptPage.html;
  assert.ok(html.includes("data-concept-header"), "unified concept header");
  assert.ok(html.includes(`id="pv-concept-title"`), "title kept");
  assert.ok(html.includes(alpha.publicId) && html.includes(alpha.ar) && html.includes(alpha.en), "header has code and preferred labels");
  assert.ok(html.includes("pv-trust-badge is-") && html.includes("data-pv-trust-trigger"), "concept header uses TrustBadge");
  assert.ok(html.includes("pv-trust-icon") && html.includes("pv-trust-label"), "TrustBadge icon + text");
  assert.ok(html.includes("آخر تحديث") && html.includes("المصادر المرتبطة"), "TrustBadge popover has update date and source count");
  assert.ok(html.includes("data-pv-lang-complete") && html.includes('data-complete="2"'), "language completeness indicator reports 2/3");
  assert.ok((html.match(/pv-lang-chip is-complete/g) ?? []).length === 2, "two complete language chips");
  assert.ok((html.match(/pv-lang-chip is-missing/g) ?? []).length === 1, "one missing language chip");
  assert.ok(html.includes('data-pv-layer="core"') && html.includes('data-pv-layer="relations"') && html.includes('data-pv-layer="sources"'), "definition/relations/sources layers");
  assert.ok(html.includes("pv-path-top") && html.includes("العودة إلى المسار"), "path navigation with back-to-path");
  assert.ok(html.includes("pv-action-bar") && html.includes("data-pv-save") && html.includes("data-pv-copy-link"), "header actions kept");
  assert.ok(html.includes('data-pv-cite-open') && html.includes('data-cite-style="arabic"'), "concept header citation popover");
  for (const style of ["apa", "mla", "bibtex", "arabic"]) assert.ok(html.includes(`data-cite-style="${style}"`), `concept popover style ${style}`);
  assert.ok(html.includes("data-pv-cite") && html.includes("pv-cite-widget"), "full citation section kept");
  assert.ok(html.includes(alpha.publicId) && html.includes("تاريخ الاطلاع"), "citation content keeps code and access date");
  assert.ok(html.includes(`/sources/${source.data.public_id}`), "cited source links to source page");

  // #5 library + source page citation popovers.
  const library = await until(async () => {
    const page = await fetchPage(`/sources?q=${encodeURIComponent(s)}`);
    return page.status === 200 && page.html.includes(source.data.public_id) && page.html.includes("data-pv-cite-open") ? page : null;
  });
  assert.ok(library, "library source card renders citation popover");
  assert.ok(library.html.includes('data-cite-style="arabic"'), "library popover has Arabic simplified");

  const sourcePage = await until(async () => {
    const page = await fetchPage(`/sources/${source.data.public_id}`);
    return page.status === 200 && page.html.includes("data-pv-cite-open") ? page : null;
  });
  assert.ok(sourcePage, "source page renders");
  assert.ok(sourcePage.html.includes(`مصدر P1 ${s}`), "source title shown");
  assert.ok(sourcePage.html.includes("data-cite-style=\"arabic\"") && sourcePage.html.includes("data-pv-cite-copy"), "source page citation popover + copy");
  assert.ok(sourcePage.html.includes(`/sources/${source.data.public_id}`), "source citation permalink");
});
