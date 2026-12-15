import test from "node:test";
import assert from "node:assert/strict";
import { buildCitations, citationYear, formatAccessed } from "../worker/src/lib/citation.ts";

const URL = "https://sal-gate-api.mohammedtarek882.workers.dev/c/SAL-CON-000059";
const BASE = {
  title: "Cataloguing",
  altTitle: "الفهرسة",
  id: "SAL-CON-000059",
  url: URL,
  publishedAt: "2026-12-14T17:44:36.000Z",
  updatedAt: "2026-12-14T17:44:36.000Z",
  accessed: "2026-12-15",
};
const STYLE_ORDER = ["apa", "mla", "chicago", "harvard", "ieee", "bibtex"];
const ACCESSED = {
  ar: "15 ديسمبر 2026",
  en: "December 15, 2026",
  fr: "15 décembre 2026",
};
const ACCESSED_SHORT = {
  ar: "15 ديسمبر 2026",
  en: "Dec. 15, 2026",
  fr: "15 déc. 2026",
};

test("APA 7 English matches the documented shape", () => {
  const apa = buildCitations({ ...BASE, lang: "en" }).find((c) => c.id === "apa");
  assert.equal(
    apa.text,
    "SAL Gate. (2026). Cataloguing [الفهرسة] (SAL-CON-000059). Retrieved December 15, 2026, from https://sal-gate-api.mohammedtarek882.workers.dev/c/SAL-CON-000059"
  );
});

test("every language returns the six styles in order with platform, title, code, link, year and access date", () => {
  for (const lang of ["ar", "en", "fr"]) {
    const styles = buildCitations({ ...BASE, lang });
    assert.deepEqual(styles.map((c) => c.id), STYLE_ORDER, `${lang} style order`);
    assert.deepEqual(
      styles.map((c) => c.label),
      ["APA 7", "MLA 9", "Chicago (author-date)", "Harvard", "IEEE", "BibTeX"],
      `${lang} style labels`
    );
    for (const style of styles) {
      const label = `${lang}/${style.id}`;
      assert.ok(style.text.includes("SAL Gate"), `${label} names SAL Gate as the source`);
      assert.ok(style.text.includes("2026"), `${label} has the real year`);
      assert.ok(style.text.includes("SAL-CON-000059"), `${label} has the concept code`);
      assert.ok(style.text.includes(URL), `${label} has the permanent link`);
      const acc = style.id === "mla" || style.id === "ieee" ? ACCESSED_SHORT[lang] : ACCESSED[lang];
      assert.ok(style.text.includes(acc), `${label} has the access date in the page language`);
      if (style.id === "bibtex") {
        assert.ok(style.text.includes("title = {Cataloguing [الفهرسة]}"), `${label} title in page language with bracketed label`);
      } else {
        assert.ok(style.text.includes("Cataloguing [الفهرسة]"), `${label} title in page language with bracketed label`);
      }
    }
    // Style signatures.
    const byId = Object.fromEntries(styles.map((c) => [c.id, c.text]));
    assert.ok(byId.apa.startsWith("SAL Gate. (2026). "), `${lang} APA starts with platform and year`);
    assert.ok(byId.apa.includes("(SAL-CON-000059)."), `${lang} APA has parenthesised code`);
    assert.ok(byId.mla.startsWith("«") || byId.mla.startsWith('"'), `${lang} MLA opens with the quoted title`);
    assert.ok(byId.mla.includes(ACCESSED_SHORT[lang]), `${lang} MLA has the short access date`);
    assert.ok(byId.chicago.startsWith("SAL Gate. 2026. "), `${lang} Chicago author-date starts with platform and year`);
    assert.ok(byId.harvard.startsWith("SAL Gate (2026) "), `${lang} Harvard starts with platform and parenthesised year`);
    assert.ok(byId.ieee.startsWith("SAL Gate"), `${lang} IEEE starts with the platform`);
    assert.ok(byId.ieee.includes("IEEE") || /\[(Online|En ligne|عبر الإنترنت)\]/.test(byId.ieee), `${lang} IEEE marks the online medium`);
    assert.ok(byId.ieee.includes(ACCESSED_SHORT[lang]), `${lang} IEEE has the short access date`);
  }
});

test("localized APA and BibTeX wording for Arabic and French", () => {
  const ar = Object.fromEntries(buildCitations({ ...BASE, lang: "ar" }).map((c) => [c.id, c.text]));
  const fr = Object.fromEntries(buildCitations({ ...BASE, lang: "fr" }).map((c) => [c.id, c.text]));
  assert.equal(
    ar.apa,
    "SAL Gate. (2026). Cataloguing [الفهرسة] (SAL-CON-000059). استُرجع في 15 ديسمبر 2026، من https://sal-gate-api.mohammedtarek882.workers.dev/c/SAL-CON-000059"
  );
  assert.equal(
    fr.apa,
    "SAL Gate. (2026). Cataloguing [الفهرسة] (SAL-CON-000059). Consulté le 15 décembre 2026, à l’adresse https://sal-gate-api.mohammedtarek882.workers.dev/c/SAL-CON-000059"
  );
  assert.equal(
    ar.bibtex,
    [
      "@misc{salgate_SAL-CON-000059,",
      "  author = {{SAL Gate}},",
      "  title = {Cataloguing [الفهرسة]},",
      "  year = {2026},",
      "  howpublished = {\\url{https://sal-gate-api.mohammedtarek882.workers.dev/c/SAL-CON-000059}},",
      "  note = {تاريخ الاطلاع: 15 ديسمبر 2026}",
      "}",
    ].join("\n")
  );
  assert.ok(ar.bibtex.includes("note = {تاريخ الاطلاع: 15 ديسمبر 2026}"));
  assert.ok(fr.bibtex.includes("note = {Consulté le 15 décembre 2026}"));
  assert.ok(ar.mla.includes("اطُّلع عليه في 15 ديسمبر 2026"));
  assert.ok(fr.mla.includes("Consulté le 15 déc. 2026"));
  assert.ok(ar.ieee.includes("تاريخ الاطلاع: 15 ديسمبر 2026"));
  assert.ok(ar.ieee.startsWith("SAL Gate، "));
  assert.ok(fr.ieee.includes("Consulté le 15 déc. 2026"));
});

test("BibTeX has the @misc entry with the required fields", () => {
  for (const lang of ["ar", "en", "fr"]) {
    const bibtex = buildCitations({ ...BASE, lang }).find((c) => c.id === "bibtex").text;
    assert.match(bibtex, /^@misc\{salgate_SAL-CON-000059,\n/);
    assert.ok(bibtex.includes("  author = {{SAL Gate}},"));
    assert.ok(bibtex.includes("  year = {2026},"));
    assert.ok(bibtex.includes("  howpublished = {\\url{https://sal-gate-api.mohammedtarek882.workers.dev/c/SAL-CON-000059}},"));
    assert.match(bibtex, /  note = \{[^}]+\}\n\}$/);
  }
});

test("missing dates use the language's no-date marker, never a fabricated year", () => {
  const expected = { ar: "د.ت.", en: "n.d.", fr: "s. d." };
  for (const lang of ["ar", "en", "fr"]) {
    const styles = buildCitations({ ...BASE, lang, publishedAt: null, updatedAt: null });
    const apa = styles.find((c) => c.id === "apa").text;
    const bibtex = styles.find((c) => c.id === "bibtex").text;
    assert.ok(apa.includes(`(${expected[lang]}).`), `${lang} APA uses its no-date marker`);
    assert.ok(apa.includes("(SAL-CON-000059)."), `${lang} APA still carries the code`);
    assert.ok(apa.includes(URL), `${lang} APA still carries the link`);
    assert.ok(apa.includes(ACCESSED[lang]), `${lang} APA still carries the access date`);
    assert.ok(bibtex.includes(`year = {${expected[lang]}},`), `${lang} BibTeX year uses the no-date marker`);
    assert.equal(citationYear(null, null), null);
  }
});

test("year comes from publication_date first, then updated_at", () => {
  assert.equal(citationYear("2024-05-02", "2026-12-14T17:44:36.000Z"), "2024");
  assert.equal(citationYear(null, "2026-12-14T17:44:36.000Z"), "2026");
  assert.equal(citationYear("", "2025-01-01"), "2025");
  assert.equal(citationYear("not-a-date", null), null);
  const fallback = buildCitations({ ...BASE, lang: "en", publishedAt: null, updatedAt: "2025-03-09T10:00:00.000Z" });
  assert.ok(fallback.find((c) => c.id === "apa").text.includes("(2025)."));
});

test("bracketed secondary label is omitted when it repeats the page title or is empty", () => {
  const same = buildCitations({ ...BASE, lang: "en", title: "Cataloguing", altTitle: "Cataloguing" });
  assert.ok(same.find((c) => c.id === "apa").text.includes("(2026). Cataloguing (SAL-CON-000059)."));
  assert.ok(!same.find((c) => c.id === "apa").text.includes("[Cataloguing]"));
  const none = buildCitations({ ...BASE, lang: "ar", title: "الفهرسة", altTitle: "" });
  assert.ok(!none.find((c) => c.id === "apa").text.includes("["));
  assert.ok(none.find((c) => c.id === "apa").text.includes("(2026). الفهرسة (SAL-CON-000059)."));
});

test("access date formats day, month and year in each language", () => {
  assert.equal(formatAccessed("2026-12-15", "en"), "December 15, 2026");
  assert.equal(formatAccessed("2026-12-15", "en", true), "Dec. 15, 2026");
  assert.equal(formatAccessed("2026-12-15", "fr"), "15 décembre 2026");
  assert.equal(formatAccessed("2026-12-15", "fr", true), "15 déc. 2026");
  assert.equal(formatAccessed("2026-12-15", "ar"), "15 ديسمبر 2026");
  assert.equal(formatAccessed("2026-01-05", "ar"), "5 يناير 2026");
});
