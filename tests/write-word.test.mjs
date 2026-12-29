import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";
import { sanitizeDraftHtml } from "../worker/src/lib/write.ts";
import { buildDocx, normalizeExportImages } from "../worker/src/lib/write-export.ts";

const webDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "web");
const baseUrl = (process.env.BASE_URL ?? "http://127.0.0.1:8787").replace(/\/$/, "");
const skip = process.env.SKIP_API_TESTS === "1";
const LANGS = ["ar", "en", "fr"];

function loadPure(file, globalName) {
  const sandbox = { window: {}, URL, Intl, Math, Date };
  vm.runInNewContext(readFileSync(path.join(webDir, file), "utf8"), sandbox, { filename: file });
  return sandbox.window[globalName];
}

function readZipStore(buf) {
  const files = {};
  const names = [];
  let pos = 0;
  while (pos + 30 <= buf.length && buf.readUInt32LE(pos) === 0x04034b50) {
    const method = buf.readUInt16LE(pos + 8);
    const size = buf.readUInt32LE(pos + 18);
    const nameLen = buf.readUInt16LE(pos + 26);
    const extraLen = buf.readUInt16LE(pos + 28);
    assert.equal(method, 0, "docx entries use STORE compression");
    const name = buf.subarray(pos + 30, pos + 30 + nameLen).toString("utf8");
    const start = pos + 30 + nameLen + extraLen;
    files[name] = buf.subarray(start, start + size).toString("utf8");
    names.push(name);
    pos = start + size;
  }
  return { files, names };
}

function assertXmlWellFormed(xml, label) {
  const stack = [];
  const tokenRe = /<[^>]+>/g;
  let match;
  while ((match = tokenRe.exec(xml))) {
    const token = match[0];
    if (token.startsWith("<?") || token.startsWith("<!")) continue;
    const inner = token.slice(1, -1).trim();
    const closing = inner.startsWith("/");
    const selfClosing = inner.endsWith("/");
    const name = (closing ? inner.slice(1) : inner).split(/\s+/)[0];
    assert.ok(name, `${label}: empty XML tag`);
    if (closing) {
      const open = stack.pop();
      assert.equal(open, name, `${label}: mismatched closing tag </${name}> (open ${open})`);
    } else if (!selfClosing) {
      stack.push(name);
    }
  }
  assert.equal(stack.length, 0, `${label}: unclosed tags ${stack.join(",")}`);
}

test("write pages: real A4 page layout, page breaks, words, characters and localized page status", () => {
  const P = loadPure("write-pages.js", "SAL_WRITE_PAGES");
  assert.equal(P.PAGE_WIDTH_PX, 794, "A4 width at 96dpi");
  assert.equal(P.PAGE_HEIGHT_PX, 1123, "A4 height at 96dpi");
  assert.equal(P.MARGIN_PX, 96, "25.4mm margin");
  assert.equal(P.CONTENT_WIDTH_PX, 602);
  assert.equal(P.CONTENT_HEIGHT_PX, 931);
  assert.equal(P.DEFAULT_FONT_PX, 16, "12pt default");
  assert.ok(P.FONTS.includes("Arial") && P.FONTS.includes("Simplified Arabic") && P.FONTS.includes("Calibri") && P.FONTS.includes("Times New Roman"));
  assert.ok(P.SIZES.includes(10) && P.SIZES.includes(24));

  // Two 500px blocks overflow one 931px page; a tall block spans pages.
  let layout = P.layout([{ height: 500 }, { height: 500 }], P.CONTENT_HEIGHT_PX);
  assert.equal(layout.pages, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(layout.starts)), [1, 2]);
  layout = P.layout([{ height: 931 }, { height: 931 }, { height: 10 }], P.CONTENT_HEIGHT_PX);
  assert.equal(layout.pages, 3);
  layout = P.layout([{ height: 1600 }], P.CONTENT_HEIGHT_PX);
  assert.equal(layout.pages, 2, "a block taller than a page spans two pages");

  // Manual page break starts the next block on a new page and counts.
  layout = P.layout([{ height: 100 }, { break: true, height: 0 }, { height: 100 }], P.CONTENT_HEIGHT_PX);
  assert.equal(layout.pages, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(layout.starts)), [1, 1, 2]);
  layout = P.layout([{ height: 100 }, { break: true }, { height: 100 }, { break: true }], P.CONTENT_HEIGHT_PX);
  assert.equal(layout.pages, 3, "trailing page break counts as a new page");
  layout = P.layout([{ height: 1200 }], P.CONTENT_HEIGHT_PX);
  assert.equal(layout.pages, 2, "auto page break when content exceeds one page");

  // Cursor page inside blocks.
  layout = P.layout([{ height: 400 }, { height: 400 }, { height: 400 }, { height: 100 }], P.CONTENT_HEIGHT_PX);
  assert.equal(layout.pages, 2);
  assert.equal(P.pageAtOffset(layout, 0, 10, P.CONTENT_HEIGHT_PX), 1);
  assert.equal(P.pageAtOffset(layout, 3, 10, P.CONTENT_HEIGHT_PX), 2);
  layout = P.layout([{ height: 5000 }], P.CONTENT_HEIGHT_PX);
  assert.equal(P.pageAtOffset(layout, 0, 0, P.CONTENT_HEIGHT_PX), 1);
  assert.equal(P.pageAtOffset(layout, 0, 1000, P.CONTENT_HEIGHT_PX), 2);

  assert.equal(P.countChars("abc de\n"), 5, "characters exclude whitespace");
  assert.equal(P.countChars(""), 0);
  const summary = P.summarize({ words: 120, chars: 640, blocks: [{ height: 500 }, { height: 600 }], page: 2 });
  assert.deepEqual(JSON.parse(JSON.stringify(summary)), { words: 120, chars: 640, page: 2, pages: 2 });
  assert.equal(P.formatPageStatus(summary, { pageOf: "الصفحة {p} من {n}" }), "الصفحة 2 من 2");
  assert.equal(P.formatPageStatus({ page: 1, pages: 3 }, { pageOf: "Page {p} of {n}" }), "Page 1 of 3");
  assert.equal(P.formatPageStatus(summary, { pageOf: "Page {p} sur {n}" }), "Page 2 sur 2");
});

test("write images: validation, large-file error, compression target, alt and figure state", () => {
  const IM = loadPure("write-image.js", "SAL_WRITE_IMAGE");
  assert.equal(IM.validateImage({ type: "image/png", size: 1200 }).ok, true);
  assert.equal(IM.validateImage({ type: "image/jpeg", size: 1200 }).ok, true);
  assert.equal(IM.validateImage({ type: "image/webp", size: 1200 }).ok, true);
  assert.equal(IM.validateImage({ type: "image/gif", size: 1200 }).code, "type");
  assert.equal(IM.validateImage({ type: "image/png", size: 9 * 1024 * 1024 }).code, "too_large");
  assert.equal(IM.validateImage({ type: "", size: 0 }).code, "empty");
  assert.deepEqual(JSON.parse(JSON.stringify(IM.targetSize(2800, 1400))), { width: 1400, height: 700 }, "scales down to max 1400px");
  assert.deepEqual(JSON.parse(JSON.stringify(IM.targetSize(640, 480))), { width: 640, height: 480 });
  assert.equal(IM.imageStatus({ present: false }), "missing");
  assert.equal(IM.imageStatus({ present: true, type: "image/png", size: 100, alt: "Alt" }), "ok");
  assert.equal(IM.imageStatus({ present: true, type: "image/png", size: 100, alt: "" }), "needs_alt");
  assert.equal(IM.imageStatus({ present: true, type: "image/png", size: 9 * 1024 * 1024, alt: "x" }), "too_large");
  assert.equal(IM.imageStatus({ present: true, type: "image/png", size: 100, alt: "x", width: 2000, height: 10 }), "will_resize");
  assert.equal(IM.extensionFor("image/jpeg"), "jpg");
  assert.deepEqual(JSON.parse(JSON.stringify(IM.normalizeFigure({ id: "img-abcd1234", width: 500, unit: "px", align: "right", alt: " a  b ", caption: " c " }))), {
    id: "img-abcd1234", unit: "px", width: 500, align: "right", alt: "a b", caption: "c"
  });
  assert.equal(IM.normalizeFigure({ id: "bad" }), null);
  assert.equal(IM.normalizeFigure({ id: "img-abcd1234", width: 5, unit: "pct" }).width, 10, "minimum percent width");
});

test("write tables: create, edit cell, add/delete row and column, header, merge and alignment", () => {
  const T = loadPure("write-table.js", "SAL_WRITE_TABLE");
  let model = T.createTable(2, 3, true);
  assert.equal(model.rows.length, 2);
  assert.equal(model.rows[0].length, 3);
  assert.equal(model.header, true);
  assert.equal(T.cellCount(model), 6);
  model = T.setCell(model, 0, 1, { text: "خلية عربية", align: "center", dir: "rtl" });
  assert.equal(model.rows[0][1].text, "خلية عربية");
  assert.equal(model.rows[0][1].align, "center");
  assert.equal(model.rows[0][1].dir, "rtl");
  model = T.setCell(model, 1, 2, { text: "English cell", align: "left", dir: "ltr" });
  assert.equal(model.rows[1][2].dir, "ltr");
  model = T.addRow(model, 1);
  assert.equal(model.rows.length, 3);
  assert.equal(model.rows[1].length, 3);
  model = T.addCol(model, 1);
  assert.equal(model.rows[0].length, 4);
  model = T.deleteRow(model, 3);
  assert.equal(model.rows.length, 2, "row index is clamped to the last row");
  model = T.deleteCol(model, 3);
  assert.equal(model.rows[0].length, 3);
  model = T.mergeRight(model, 0, 0);
  assert.equal(model.rows[0][0].colspan, 2);
  assert.equal(model.rows[0].length, 2, "merged cell removes the next cell");
  assert.equal(T.cellCount(model), 5);
  model = T.toggleHeader(model);
  assert.equal(model.header, false);
  // Cannot remove the last row or column.
  let single = T.createTable(1, 1, false);
  assert.equal(T.deleteRow(single, 0).rows.length, 1);
  assert.equal(T.deleteCol(single, 0).rows[0].length, 1);
  assert.equal(T.addRow(T.createTable(30, 1, true), 0).rows.length, 30, "row cap");
});

test("write sanitizer: keeps formatted spans, page breaks, tables and image references without src/base64", () => {
  const html = '<p data-align="center" data-dir="rtl" data-line="1.5" data-before="12" data-after="6">'
    + '<span class="w-fmt" data-font="Calibri" data-size="18" data-color="#aa0000" data-bg="#ffff00" data-underline="1" data-strike="1" data-valign="sup">Styled</span>'
    + ' <u>u</u> <s>s</s> <sub>2</sub> <sup>3</sup></p>'
    + '<div class="write-page-break" data-page-break="1"></div>'
    + '<hr>'
    + '<figure class="write-figure" data-image-id="img-abcd1234" data-align="right" data-width-unit="px" data-width="320">'
    + '<img data-image-id="img-abcd1234" alt="Alt text" src="data:image/png;base64,AAAA" onerror="alert(1)"><figcaption>Caption</figcaption></figure>'
    + '<table class="write-table" data-border="1" data-header-bg="#d9e2f3" data-dir="rtl"><thead><tr><th data-align="center">H</th></tr></thead>'
    + '<tbody><tr><td colspan="2" data-dir="ltr" data-bg="#eeeeee">C</td></tr></tbody></table>'
    + '<script>alert(1)</script><img src="https://evil.example/x.png">';
  const clean = sanitizeDraftHtml(html);
  assert.ok(clean.includes('data-align="center" data-dir="rtl" data-line="1.5" data-before="12" data-after="6"'));
  assert.ok(clean.includes('class="w-fmt" data-font="Calibri" data-size="18" data-color="#aa0000" data-bg="#ffff00" data-underline="1" data-strike="1" data-valign="sup"'));
  assert.ok(clean.includes("<u>u</u>") && clean.includes("<s>s</s>") && clean.includes("<sub>2</sub>"));
  assert.ok(clean.includes('class="write-page-break" data-page-break="1"'));
  assert.ok(clean.includes("<hr>"));
  assert.ok(clean.includes('<figure class="write-figure" data-image-id="img-abcd1234" data-align="right" data-width-unit="px" data-width="320">'));
  assert.ok(clean.includes('<img data-image-id="img-abcd1234" alt="Alt text">'), "image source and base64 are stripped");
  assert.ok(!clean.includes("base64") && !clean.includes("data:image") && !clean.includes("src="), "no image bytes stored in draft");
  assert.ok(!clean.includes("onerror") && !clean.includes("alert(") && !clean.includes("evil.example"), "scripts and external images are stripped");
  assert.ok(clean.includes('<table class="write-table" data-border="1" data-header-bg="#d9e2f3" data-dir="rtl">'));
  assert.ok(clean.includes('<th data-align="center">H</th>') && clean.includes('<td colspan="2" data-dir="ltr" data-bg="#eeeeee">C</td>'));
  // Unsafe formatting values are dropped.
  const bad = sanitizeDraftHtml('<p data-align="javascript:x"><span class="w-fmt" data-font="Comic Sans" data-size="99" data-color="red" data-bg="url(x)">x</span></p>');
  assert.ok(!bad.includes("javascript:") && !bad.includes("Comic Sans") && !bad.includes('data-size="99"') && !bad.includes('data-color="red"') && !bad.includes("url("));
});

test("write docx: tables, image drawing + media + rels, fonts/colors/shading/alignment/spacing, page break, footer page numbers and A4 section", () => {
  const pngBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lZ0R0QAAAABJRU5ErkJggg==";
  const images = normalizeExportImages([
    { id: "img-abcd1234", mime: "image/png", data: pngBase64, width: 100, height: 50 },
    { id: "img-bad", mime: "image/svg+xml", data: pngBase64, width: 100, height: 50 },
    { id: "img-bad2", mime: "image/png", data: "not-base64!!", width: 100, height: 50 }
  ]);
  assert.equal(images.length, 1, "only valid raster images are accepted");
  assert.equal(images[0].id, "img-abcd1234");
  assert.ok(images[0].data instanceof Uint8Array && images[0].data.length > 10);

  const html = '<p data-align="center" data-dir="ltr" data-line="2" data-before="12" data-after="6">'
    + '<span class="w-fmt" data-font="Calibri" data-size="18" data-color="#aa0000" data-bg="#ffff00" data-underline="1" data-strike="1" data-valign="sup">Styled</span>'
    + ' <u>Under</u> <s>Strike</s> <sub>2</sub> <sup>3</sup></p>'
    + '<p data-align="justify">Justified paragraph</p>'
    + '<p data-dir="rtl" data-align="right">فقرة عربية</p>'
    + '<div class="write-page-break" data-page-break="1"></div>'
    + '<p>After page break</p><hr>'
    + '<figure class="write-figure" data-image-id="img-abcd1234" data-align="center" data-width-unit="px" data-width="300">'
    + '<img data-image-id="img-abcd1234" alt="Alt text"><figcaption>Caption text</figcaption></figure>'
    + '<figure class="write-figure" data-image-id="img-missing1" data-align="left" data-width-unit="pct" data-width="80">'
    + '<img data-image-id="img-missing1" alt="Missing alt"><figcaption>Missing caption</figcaption></figure>'
    + '<table class="write-table" data-border="1" data-header-bg="#d9e2f3" data-dir="rtl"><thead><tr>'
    + '<th data-align="center">العنوان</th><th>العمود الثاني</th></tr></thead><tbody>'
    + '<tr><td colspan="2" data-align="left" data-dir="ltr" data-bg="#eeeeee">خلية مدمجة Cell</td></tr></tbody></table>';
  const draft = { title: "اختبار وورد", docLang: "ar", citationStyle: "apa", html, sources: [] };
  const built = buildDocx(draft, false, new Date("2026-12-29T00:00:00Z"), images);
  const buf = Buffer.from(built.bytes);
  assert.equal(buf.subarray(0, 4).toString("hex"), "504b0304", "valid zip");
  const { files, names } = readZipStore(buf);
  for (const name of ["[Content_Types].xml", "word/document.xml", "word/footer1.xml", "word/_rels/document.xml.rels"]) {
    assert.ok(files[name], `docx has ${name}`);
    assertXmlWellFormed(files[name], name);
  }
  assert.ok(names.includes("word/media/image1.png"), "image is inside word/media");
  assert.ok(files["word/document.xml"].includes("<w:tbl>"), "real Word table");
  const doc = files["word/document.xml"];
  const rels = files["word/_rels/document.xml.rels"];
  const types = files["[Content_Types].xml"];
  const footer = files["word/footer1.xml"];

  // Table: borders, header shading, colspan, cell alignment/direction.
  assert.ok(doc.includes("<w:tblBorders>") && doc.includes('<w:insideH w:val="single"'));
  assert.ok(doc.includes('<w:tblHeader/>'));
  assert.ok(doc.includes('w:fill="D9E2F3"'), "header row shading");
  assert.ok(doc.includes('<w:gridSpan w:val="2"/>'), "merged cell exporter");
  assert.ok(doc.includes('w:fill="EEEEEE"'), "cell background");
  assert.ok(doc.includes('<w:jc w:val="center"/>') && doc.includes('<w:jc w:val="left"/>'));
  assert.ok(doc.includes("<w:bidiVisual/>"), "RTL table");

  // Image drawing, media relationship, alt text, caption, missing-image line.
  assert.ok(doc.includes("<w:drawing>") && doc.includes("<wp:inline") && doc.includes("<pic:pic>"));
  assert.ok(doc.includes('descr="Alt text"') && doc.includes("Caption text"));
  assert.match(doc, /<a:blip r:embed="rId\d+"\/>/);
  assert.match(rels, /Type="http:\/\/schemas\.openxmlformats\.org\/officeDocument\/2006\/relationships\/image" Target="media\/image1\.png"/);
  assert.ok(types.includes('<Default Extension="png" ContentType="image/png"/>'));
  assert.ok(doc.includes("الصورة غير متاحة وقت التصدير: Missing alt"), "missing image becomes a clear line");
  assert.ok(doc.includes("Missing caption"));

  // Character formatting.
  assert.ok(doc.includes('<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:eastAsia="Calibri"/>'), "font family");
  assert.ok(doc.includes('<w:sz w:val="36"/>'), "18pt font size");
  assert.ok(doc.includes('<w:color w:val="AA0000"/>'), "text color");
  assert.ok(doc.includes('<w:shd w:val="clear" w:color="auto" w:fill="FFFF00"/>'), "shading");
  assert.ok(doc.includes('<w:u w:val="single"/>') && doc.includes("<w:strike/>"));
  assert.ok(doc.includes('<w:vertAlign w:val="superscript"/>') && doc.includes('<w:vertAlign w:val="subscript"/>'));

  // Paragraph alignment, width, spacing, direction.
  assert.ok(doc.includes('<w:jc w:val="center"/>'));
  assert.ok(doc.includes('<w:jc w:val="both"/>'), "justify");
  assert.ok(doc.includes('<w:spacing w:before="180" w:after="90" w:line="480" w:lineRule="auto"/>'), "spacing before/after/line");
  assert.ok(doc.includes("<w:bidi/>"), "RTL paragraph");
  assert.ok(doc.includes('<w:pBdr><w:bottom'), "horizontal rule");

  // Page break, footer page numbers, A4 section.
  assert.ok(doc.includes('<w:br w:type="page"/>'), "manual page break");
  assert.ok(doc.includes('<w:footerReference w:type="default" r:id="rIdFooter"/>'), "footer reference");
  assert.ok(doc.includes('<w:pgSz w:w="11906" w:h="16838"/>') && doc.includes('<w:pgMar w:top="1440"'), "A4 size and margins");
  assert.ok(rels.includes('Id="rIdFooter"') && rels.includes('Target="footer1.xml"'), "footer relationship");
  assert.ok(types.includes('/word/footer1.xml') && types.includes("footer+xml"), "footer content type");
  assert.ok(footer.includes(" PAGE ") && footer.includes("w:fldChar"), "footer PAGE field");
});

test("write docx: missing-image wording in English and French", () => {
  const base = buildDocx({ title: "x", docLang: "en", citationStyle: "apa", sources: [], html: '<figure class="write-figure" data-image-id="img-missing1" data-align="center" data-width-unit="pct" data-width="100"><img data-image-id="img-missing1" alt="Photo"><figcaption></figcaption></figure>' }, false);
  const en = readZipStore(Buffer.from(base.bytes)).files["word/document.xml"];
  assert.ok(en.includes("Image not available at export: Photo"));
  assert.ok(!en.includes("<w:drawing>"), "missing image does not create a broken drawing");
  const fr = buildDocx({ title: "x", docLang: "fr", citationStyle: "apa", sources: [], html: '<figure class="write-figure" data-image-id="img-missing1" data-align="center" data-width-unit="pct" data-width="100"><img data-image-id="img-missing1" alt="Photo"><figcaption></figcaption></figure>' }, false);
  const frDoc = readZipStore(Buffer.from(fr.bytes)).files["word/document.xml"];
  assert.ok(frDoc.includes("Image indisponible lors de l’export: Photo"));
});

test("write nav and editor page: /write link in header and drawer in three languages, Word-like controls present", { skip }, async () => {
  const expected = {
    ar: { label: "اكتب", href: "/write", pageOf: "الصفحة {p} من {n}", print: "طباعة", image: "صورة", table: "جدول" },
    en: { label: "Write", href: "/en/write", pageOf: "Page {p} of {n}", print: "Print", image: "Image", table: "Table" },
    fr: { label: "Écrire", href: "/fr/write", pageOf: "Page {p} sur {n}", print: "Imprimer", image: "Image", table: "Tableau" }
  };
  for (const lang of LANGS) {
    const home = await fetch(`${baseUrl}/?lang=${lang}`, { headers: { accept: "text/html" } });
    assert.equal(home.status, 200);
    const homeHtml = await home.text();
    const nav = /<nav class="sg-nav"[\s\S]*?<\/nav>/.exec(homeHtml)?.[0] ?? "";
    const drawer = /<nav class="sg-drawer-nav"[\s\S]*?<\/nav>/.exec(homeHtml)?.[0] ?? "";
    const exp = expected[lang];
    assert.match(nav, new RegExp(`data-nav-group="write"[\\s\\S]*?href="${exp.href}"[\\s\\S]*?>${exp.label}<`), `${lang} desktop write link`);
    assert.match(drawer, new RegExp(`href="${exp.href}"[\\s\\S]*?>[\\s\\S]*?${exp.label}<`), `${lang} mobile drawer write link`);

    const page = await fetch(`${baseUrl}${exp.href}`, { headers: { accept: "text/html" } });
    assert.equal(page.status, 200, `${exp.href} status`);
    const html = await page.text();
    for (const file of ["write-pages.js", "write-image.js", "write-table.js"]) {
      assert.ok(html.includes(`src="/${file}"`), `${exp.href} loads ${file}`);
    }
    for (const id of ["write-charcount", "write-pagecount", "write-font", "write-size", "write-color", "write-bg", "write-line", "write-before", "write-after", "write-image-input", "write-image-panel", "write-image-width", "write-image-unit", "write-image-caption", "write-image-alt", "write-table-panel", "write-table-rows", "write-table-cols", "write-table-insert", "write-table-tools", "write-find-panel", "write-find", "write-replace", "write-replace-all"]) {
      assert.ok(html.includes(`id="${id}"`), `${exp.href} has ${id}`);
    }
    const cfgMatch = /<script type="application\/json" id="write-config">([\s\S]*?)<\/script>/.exec(html);
    const cfg = JSON.parse(cfgMatch[1]);
    assert.ok(cfg.strings.pageOf.includes("{p}") && cfg.strings.pageOf.includes("{n}"), `${lang} page template`);
    assert.equal(cfg.strings.pageOf, exp.pageOf);
    assert.equal(cfg.strings.printButton, exp.print);
    assert.equal(cfg.strings.insertImage, exp.image);
    assert.equal(cfg.strings.insertTable, exp.table);
    for (const key of ["formatFont", "formatSize", "formatColor", "formatBg", "underline", "strike", "sup", "sub", "alignLeft", "alignCenter", "alignRight", "alignJustify", "dirRtl", "dirLtr", "lineSpacing", "spaceBefore", "spaceAfter", "listRestart", "insertImage", "insertTable", "horizontalRule", "pageBreak", "findReplace", "printButton", "selectAll", "duplicate", "copy", "paste", "clearFormat", "imageType", "imageTooLarge", "imageCaption", "imageAlt", "tableAddRow", "tableAddCol", "tableDeleteRow", "tableDeleteCol", "tableMerge", "tableHeaderColor", "findLabel", "replaceLabel", "replaceAll"]) {
      assert.ok(typeof cfg.strings[key] === "string" && cfg.strings[key].length > 0, `${exp.href} string ${key}`);
    }
    assert.ok(!/<script[^>]+src="https?:/i.test(html), `${exp.href} has no external script`);
    assert.ok(!/https:\/\/cdn/i.test(html), `${exp.href} has no CDN`);
  }
});
