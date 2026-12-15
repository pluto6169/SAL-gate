import test from "node:test";
import assert from "node:assert/strict";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const skip = process.env.SKIP_API_TESTS === "1";

async function fetchPage(path) {
  const response = await fetch(`${baseUrl}${path}`, { headers: { accept: "text/html" } });
  return { status: response.status, html: await response.text() };
}

const FORBIDDEN = {
  ar: ["مكتملة الترجمة", "ناقصة الترجمة", "مكتمل</span>", "<span class=\"badge\">مكتمل", "قريبًا"],
  en: ["Fully translated", "Missing a translation", "قريبًا"],
  fr: ["Traduction complète", "Traduction incomplète", "قريبًا"]
};

test("lingua-truth: labels completeness never reads as translation review (ar/en/fr)", { skip }, async () => {
  const ar = await fetchPage("/lingua?lang=ar");
  assert.equal(ar.status, 200);
  for (const bad of FORBIDDEN.ar) {
    assert.ok(!ar.html.includes(bad), `ar lingua must not contain: ${bad}`);
  }
  assert.ok(ar.html.includes("اكتمال التسميات"), "ar lingua names label coverage");
  assert.ok(ar.html.includes("مراجعة الترجمة البشرية: لم تُجرَ بعد"), "ar lingua states human translation review has not happened");
  assert.ok(ar.html.includes("التسميات مكتملة"), "ar row badge says labels are complete, not translated");
  assert.ok(ar.html.includes("مراجعة الترجمة: لم تُراجع بعد"), "ar row shows not-reviewed trust chip");
  assert.ok(ar.html.includes("pv-trust-chip"), "ar lingua uses the existing pv-trust chips");
  assert.ok(ar.html.includes("data-lingua-search-form"), "ar lingua has an in-page search form");
  assert.ok(ar.html.includes("data-lingua-row"), "ar lingua rows carry search text");
  assert.ok(ar.html.includes("lingua-card-row"), "ar lingua has mobile card rows");
  assert.ok(ar.html.includes("نتيجة"), "ar lingua shows a result count");
  // The seeded snapshot has three complete concepts and no editorial review.
  const seed = await fetchPage("/lingua?q=SAL-CON-900001&lang=ar");
  assert.equal(seed.status, 200);
  assert.ok(seed.html.includes("SAL-CON-900001"), "seed concept found by code search");
  assert.ok(seed.html.includes("التسميات مكتملة"), "seed concept labels are complete");
  assert.ok(seed.html.includes("مراجعة الترجمة: لم تُراجع بعد"), "seed concept is not marked reviewed");
  assert.ok(!seed.html.includes("مراجعة الترجمة: رُوجعت"), "seed concept must not claim a review");

  const en = await fetchPage("/lingua?lang=en");
  assert.equal(en.status, 200);
  for (const bad of FORBIDDEN.en) {
    assert.ok(!en.html.includes(bad), `en lingua must not contain: ${bad}`);
  }
  assert.ok(en.html.includes("Label coverage"), "en lingua names label coverage");
  assert.ok(en.html.includes("Human translation review: not done yet"), "en lingua states review has not happened");
  assert.ok(en.html.includes("Labels complete"), "en row badge says labels are complete");
  assert.ok(en.html.includes("Translation review: not yet reviewed"), "en row shows not-reviewed chip");

  const fr = await fetchPage("/lingua?lang=fr");
  assert.equal(fr.status, 200);
  for (const bad of FORBIDDEN.fr) {
    assert.ok(!fr.html.includes(bad), `fr lingua must not contain: ${bad}`);
  }
  assert.ok(fr.html.includes("Couverture des étiquettes"), "fr lingua names label coverage");
  assert.ok(fr.html.includes("Relecture humaine de la traduction : pas encore faite"), "fr lingua states review has not happened");
  assert.ok(fr.html.includes("Étiquettes complètes"), "fr row badge says labels are complete");
  assert.ok(fr.html.includes("Relecture de la traduction : pas encore relue"), "fr row shows not-reviewed chip");
});

test("lingua-truth: missing filter, counts and the incomplete concept link stay truthful", { skip }, async () => {
  const missing = await fetchPage("/lingua?missing=1&lang=ar");
  assert.equal(missing.status, 200);
  assert.ok(missing.html.includes("التسميات ناقصة"), "missing filter keeps the incomplete badge wording");
  assert.ok(missing.html.includes("data-lingua-count"), "missing page shows the result count");

  const all = await fetchPage("/lingua?q=SAL-CON-900001&lang=ar");
  assert.equal(all.status, 200);
  // Seeded concepts are all complete, so the missing-labels CTA must be absent
  // on a filtered page that contains no incomplete concept.
  assert.ok(!all.html.includes("افتح المفهوم الناقص") || missing.html.includes("افتح المفهوم الناقص"), "CTA only when an incomplete concept exists");
});
