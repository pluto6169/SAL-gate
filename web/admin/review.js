"use strict";

// Review panel module. Loaded after admin.js; shares its api(), $, escaper
// and showMessage() helpers. Binds inside #panel-view. Everything talks to
// /api/admin/review/* which sits behind requireOwner on the server.

const REVIEW_FILTERS = [
  ["all", "كل المسودات"],
  ["unreviewed", "بلا مراجعة"],
  ["collision", "تصادم تسمية"],
  ["missing_relations", "علاقات ناقصة"],
  ["no_source", "بلا مصدر"],
  ["published", "منشور"]
];
const REVIEW_LANGS = ["ar", "en", "fr"];
const MATURITY_AR = {
  established: "مستقر",
  emerging: "ناشئ",
  contested: "متنازع عليه",
  unreviewed: "غير مُراجَع"
};

const reviewState = {
  filter: "all",
  q: "",
  offset: 0,
  limit: 30,
  counters: null,
  items: [],
  editor: null,
  lang: "ar",
  lastSaved: null,
  saveTimer: null
};

function reviewEscape(value) {
  return typeof escapeHtml === "function" ? escapeHtml(value) : String(value ?? "");
}

function flagBadges(flags) {
  const badges = [];
  if (flags.collision) badges.push(`<span class="state state-alert">تصادم تسمية</span>`);
  if (flags.no_source) badges.push(`<span class="state state-alert">بلا مصدر</span>`);
  if (flags.missing_relations) badges.push(`<span class="state">علاقات ناقصة</span>`);
  if (flags.unreviewed) badges.push(`<span class="state">بلا مراجعة</span>`);
  return badges.join(" ");
}

// ------------------------------------------------------------------ queue ---

function renderQueueFilters() {
  const counters = reviewState.counters ?? {};
  const counts = {
    all: counters.total ?? 0,
    unreviewed: counters.unreviewed ?? 0,
    collision: counters.collisions ?? 0,
    missing_relations: counters.missing_relations ?? 0,
    no_source: counters.no_source ?? 0,
    published: counters.published ?? 0
  };
  $("#queue-filters").innerHTML = REVIEW_FILTERS.map(([key, label]) => `
    <button type="button" class="filter-chip${reviewState.filter === key ? " is-on" : ""}"
      data-filter="${key}" aria-pressed="${reviewState.filter === key}">
      ${label} <span class="chip-count">${counts[key]}</span>
    </button>`).join("");
}

function renderQueue() {
  const list = $("#queue-list");
  if (!reviewState.items.length) {
    list.innerHTML = `<p class="muted">لا توجد مفاهيم مطابقة لهذا الفلتر.</p>`;
    $("#queue-more").hidden = true;
    return;
  }
  list.innerHTML = reviewState.items.map((item) => `
    <button type="button" class="queue-row" data-open="${reviewEscape(item.public_id)}">
      <span class="queue-main">
        <span class="queue-ar" lang="ar">${reviewEscape(item.labels.ar ?? item.page_title)}</span>
        <span class="queue-sub">
          <span lang="en">${reviewEscape(item.labels.en ?? "—")}</span>
          · <code>${reviewEscape(item.public_id)}</code>
          · ${reviewEscape(MATURITY_AR[item.maturity] ?? item.maturity)}
        </span>
      </span>
      <span class="queue-flags">${flagBadges(item.flags)}</span>
    </button>`).join("");
  $("#queue-more").hidden = reviewState.items.length < reviewState.limit;
}

async function loadQueuePage(reset) {
  if (reset) {
    reviewState.offset = 0;
    reviewState.items = [];
  }
  const params = new URLSearchParams({
    filter: reviewState.filter === "published" ? "all" : reviewState.filter,
    offset: String(reviewState.offset),
    limit: String(reviewState.limit)
  });
  if (reviewState.filter === "published") params.set("scope", "published");
  if (reviewState.q) params.set("q", reviewState.q);
  const response = await api(`/api/admin/review/queue?${params}`);
  if (response.status !== 200) {
    showMessage(arabicError(response.data), true);
    return;
  }
  reviewState.counters = response.data.counters;
  reviewState.items = reviewState.items.concat(response.data.items ?? []);
  reviewState.offset += (response.data.items ?? []).length;
  renderQueueFilters();
  renderQueue();
}

async function reloadQueue() {
  await loadQueuePage(true);
}

function hideReviewViewsExcept(view) {
  for (const id of ["#queue-view", "#collisions-view", "#editor-view", "#build-view", "#rag-view"]) {
    if (id !== view) $(id).hidden = true;
  }
  for (const id of ["#nav-queue", "#nav-collisions", "#nav-build", "#nav-rag"]) {
    if (("#nav-" + view.slice(1).split("-")[0]) !== id) $(id)?.removeAttribute("aria-current");
  }
}

function showQueue() {
  hideReviewViewsExcept("#queue-view");
  $("#queue-view").hidden = false;
  $("#nav-queue").setAttribute("aria-current", "page");
  $("#queue-search")?.focus();
}

function showCollisions() {
  hideReviewViewsExcept("#collisions-view");
  $("#collisions-view").hidden = false;
  $("#nav-collisions").setAttribute("aria-current", "page");
  loadCollisions();
}

const BUILD_PRODUCT_AR = {
  snapshot: "اللقطة (القاموس والشجرة والأطلس)", search: "البحث", suggest: "اقتراحات البحث",
  static: "الصفحات الثابتة", sitemap: "خريطة الموقع", tags: "الوسوم"
};

function renderBuildStatus(data) {
  const build = data?.build ?? null;
  const box = $("#build-status");
  if (!box) return;
  if (!build) {
    box.innerHTML = `<p class="muted">لا يوجد بناء موحّد مسجّل بعد. احفظ أو انشر مفهومًا، أو اضغط إعادة البناء.</p>`;
  } else {
    const products = build.products ?? {};
    const rows = Object.keys(BUILD_PRODUCT_AR).map((key) => {
      const step = products[key];
      const name = BUILD_PRODUCT_AR[key];
      if (!step) return `<div class="queue-row"><span class="queue-main"><span class="queue-ar">${reviewEscape(name)}</span><span class="queue-sub">لم يُسجَّل بعد</span></span></div>`;
      return step.ok
        ? `<div class="queue-row"><span class="queue-main"><span class="queue-ar">${reviewEscape(name)} <span class="state">نجح</span></span><span class="queue-sub">آخر تحديث: ${reviewEscape(step.updated_at ?? "—")}</span></span></div>`
        : `<div class="queue-row"><span class="queue-main"><span class="queue-ar">${reviewEscape(name)} <span class="state state-alert">فشل</span></span><span class="queue-sub">السبب: ${reviewEscape(step.error ?? "—")}</span></span></div>`;
    }).join("");
    box.innerHTML = `<p class="muted">حالة آخر بناء: ${reviewEscape(build.status ?? "—")} · ${reviewEscape(build.built_at ?? "—")} · المشغّل: ${reviewEscape(build.trigger ?? "—")}</p>${rows}`;
  }
  const runsBox = $("#build-runs");
  const recent = data?.recent ?? [];
  if (runsBox) {
    runsBox.innerHTML = recent.length ? recent.map((run) => {
      const failed = Object.entries(run.products ?? {}).filter(([, v]) => v && !v.ok)
        .map(([k, v]) => `${BUILD_PRODUCT_AR[k] ?? k}: ${v.error ?? "فشل"}`).join("؛ ");
      return `<div class="queue-row"><span class="queue-main"><span class="queue-ar">${reviewEscape(run.status)} · ${reviewEscape(run.created_at ?? run.built_at ?? "—")}</span><span class="queue-sub">${reviewEscape(run.trigger)}${failed ? ` — ${reviewEscape(failed)}` : ""}</span></span></div>`;
    }).join("") : `<p class="muted">لا محاولات مسجّلة بعد.</p>`;
  }
}

async function loadBuildStatus() {
  const response = await api("/api/admin/review/build-status");
  if (response.status !== 200) { showMessage(arabicError(response.data), true); return; }
  renderBuildStatus(response.data);
}

function showBuild() {
  hideReviewViewsExcept("#build-view");
  $("#build-view").hidden = false;
  $("#nav-build").setAttribute("aria-current", "page");
  loadBuildStatus();
}

async function rebuildUnified() {
  const button = $("#build-rebuild");
  if (button) button.disabled = true;
  const response = await api("/api/admin/review/rebuild", { method: "POST" });
  if (button) button.disabled = false;
  if (response.status !== 200 && response.status !== 207) { showMessage(arabicError(response.data), true); return; }
  showMessage(response.data?.ok ? "اكتمل البناء الموحّد بنجاح." : "اكتمل البناء مع فشل جزئي — راجع الأسفل.");
  await loadBuildStatus();
}


function labelsForLang(editor, lang) {
  return (editor.labels ?? []).filter((label) => label.lang === lang);
}

function statementsForLang(editor, lang, type) {
  return (editor.statements ?? []).filter(
    (statement) => statement.lang === lang && statement.statement_type === type
  );
}

function setSaveState(text, isError) {
  const node = $("#editor-save-state");
  node.textContent = text;
  node.className = isError ? "save-state is-error" : "save-state";
}

function fillLangPanel() {
  const editor = reviewState.editor;
  const lang = reviewState.lang;
  const labels = labelsForLang(editor, lang);
  const preferred = labels.find((label) => label.label_type === "preferred");
  const alternatives = labels.filter((label) => label.label_type !== "preferred");
  const definition = statementsForLang(editor, lang, "definition")[0];
  const scopeNote = statementsForLang(editor, lang, "scope_note")[0];

  $("#f-preferred").value = preferred?.text ?? "";
  $("#f-preferred").dataset.labelId = preferred?.id ?? "";
  $("#f-alternatives").value = alternatives.map((label) => label.text).join("\n");
  $("#f-alternatives").dataset.labelIds = alternatives.map((label) => label.id).join(",");
  $("#f-definition").value = definition?.text ?? "";
  $("#f-definition").dataset.statementId = definition?.id ?? "";
  $("#f-scope-note").value = scopeNote?.text ?? "";
  $("#f-scope-note").dataset.statementId = scopeNote?.id ?? "";

  const statusOf = (rows) =>
    rows.length ? rows.map((row) => row.status).join("/") : "—";
  $("#f-row-status").textContent =
    `حالة التسميات: ${statusOf(labels)} · حالة العبارات: ` +
    statusOf(statementsForLang(editor, lang, "definition")) +
    (scopeNote ? ` · ملاحظة النطاق: ${scopeNote.status}` : "");
  $("#editor-lang-panel").setAttribute("aria-labelledby", `tab-${lang}`);
}

function selectLang(lang) {
  reviewState.lang = lang;
  for (const tab of document.querySelectorAll("#editor-lang-tabs [role='tab']")) {
    const active = tab.dataset.lang === lang;
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
  }
  fillLangPanel();
}

function currentEditorPayload() {
  const editor = reviewState.editor;
  const lang = reviewState.lang;
  const labels = [];
  const preferredText = $("#f-preferred").value.trim();
  const preferredId = Number($("#f-preferred").dataset.labelId || 0) || undefined;
  if (preferredText) {
    labels.push({ id: preferredId, lang, label_type: "preferred", text: preferredText });
  }
  const existingAltIds = ($("#f-alternatives").dataset.labelIds || "")
    .split(",")
    .filter(Boolean)
    .map(Number);
  $("#f-alternatives")
    .value.split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .forEach((text, index) => {
      labels.push({ id: existingAltIds[index], lang, label_type: "alternative", text });
    });

  const statements = [];
  const definitionText = $("#f-definition").value.trim();
  if (definitionText) {
    statements.push({
      id: Number($("#f-definition").dataset.statementId || 0) || undefined,
      lang,
      statement_type: "definition",
      text: definitionText
    });
  }
  const scopeText = $("#f-scope-note").value.trim();
  if (scopeText) {
    statements.push({
      id: Number($("#f-scope-note").dataset.statementId || 0) || undefined,
      lang,
      statement_type: "scope_note",
      text: scopeText
    });
  }

  const tags = $("#editor-tags").value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const match = part.match(/^(ar|en|fr):(.+)$/);
      return match ? { lang: match[1], text: match[2].trim() } : { lang, text: part };
    })
    .filter((tag) => tag.text);

  return {
    labels,
    statements,
    tags,
    page_title: $("#editor-page-title").value.trim() || undefined,
    scope: $("#editor-scope").value.trim() || undefined
  };
}

async function saveEditor(manual) {
  if (!reviewState.editor) return;
  const payload = currentEditorPayload();
  setSaveState(manual ? "يُحفظ الآن…" : "يُحفظ…");
  const publicId = reviewState.editor.concept.public_id;
  const response = await api(`/api/admin/review/concept/${publicId}`, {
    method: "PATCH",
    body: payload
  });
  if (response.status !== 200) {
    setSaveState("تعذّر الحفظ", true);
    showMessage(arabicError(response.data), true);
    return;
  }
  reviewState.lastSaved = {
    lang: reviewState.lang,
    preferred: $("#f-preferred").value,
    alternatives: $("#f-alternatives").value,
    definition: $("#f-definition").value,
    scopeNote: $("#f-scope-note").value
  };
  // Adopt ids returned for newly created rows so the next autosave edits
  // the same rows instead of duplicating them.
  const savedLabels = response.data.labels ?? [];
  const savedStatements = response.data.statements ?? [];
  const preferredSaved = savedLabels.find((l) => l.label_type === "preferred" && l.lang === reviewState.lang);
  if (preferredSaved?.id) $("#f-preferred").dataset.labelId = String(preferredSaved.id);
  const defSaved = savedStatements.find((s) => s.statement_type === "definition" && s.lang === reviewState.lang);
  if (defSaved?.id) $("#f-definition").dataset.statementId = String(defSaved.id);
  const scopeSaved = savedStatements.find((s) => s.statement_type === "scope_note" && s.lang === reviewState.lang);
  if (scopeSaved?.id) $("#f-scope-note").dataset.statementId = String(scopeSaved.id);
  $("#editor-tags").value = "";
  const time = new Date(response.data.saved_at ?? Date.now()).toLocaleTimeString("ar-EG", {
    hour: "2-digit",
    minute: "2-digit"
  });
  setSaveState(`اتحفظ ✓ ${time}`);
}

function scheduleSave() {
  setSaveState("تعديلات غير محفوظة…");
  window.clearTimeout(reviewState.saveTimer);
  reviewState.saveTimer = window.setTimeout(() => saveEditor(false), 800);
}

function renderEvidence() {
  const editor = reviewState.editor;
  const container = $("#editor-evidence");
  const blocks = [];
  for (const statement of editor.statements ?? []) {
    for (const evidence of statement.evidence ?? []) {
      const warn = evidence.needs_locator
        ? ` <span class="state state-alert">دليل سياقي — يحتاج موضعًا دقيقًا</span>`
        : "";
      blocks.push(`
        <article class="record">
          <div class="record-head">
            <span>${reviewEscape(evidence.source_title)}
              <code>${reviewEscape(evidence.source_public_id)}</code></span>
            <span class="state">${reviewEscape(evidence.evidence_role)}</span>
          </div>
          <div class="sub">على عبارة #${statement.id} (${reviewEscape(statement.statement_type)} · ${reviewEscape(statement.lang)})
            · ${reviewEscape(evidence.evidence_type)}
            ${evidence.locator ? `· موضع: ${reviewEscape(evidence.locator)}` : ""}${warn}</div>
          <div class="actions">
            <button type="button" data-remove-evidence="${evidence.id}">إزالة</button>
          </div>
        </article>`);
    }
  }
  container.innerHTML = blocks.length ? blocks.join("") : `<p class="muted">لا أدلة مرتبطة بعد.</p>`;

  $("#evidence-statement").innerHTML = (editor.statements ?? [])
    .map((s) => `<option value="${s.id}">#${s.id} · ${reviewEscape(s.statement_type)} · ${reviewEscape(s.lang)} · ${reviewEscape(String(s.text).slice(0, 40))}</option>`)
    .join("");
  $("#evidence-source").innerHTML = (editor.sources ?? [])
    .map((s) => `<option value="${s.id}">${reviewEscape(s.title)} (${reviewEscape(s.public_id)})</option>`)
    .join("");
}

function renderEditorRelations() {
  const editor = reviewState.editor;
  const container = $("#editor-relations");
  const rows = editor.relations ?? [];
  container.innerHTML = rows.length
    ? rows.map((relation) => `
      <div class="sub record-head">
        <span><code>${reviewEscape(relation.from_public_id)}</code> ← ${reviewEscape(relation.relation_type)} → <code>${reviewEscape(relation.to_public_id)}</code></span>
        <span class="state">${reviewEscape(relation.status)}</span>
      </div>`).join("")
    : `<p class="muted">لا علاقات بعد.</p>`;
  const tags = editor.tags ?? [];
  $("#editor-tags-current").textContent = tags.length
    ? `الوسوم الحالية: ${tags.map((t) => `${t.text} (${t.lang}/${t.status})`).join("، ")}`
    : "لا وسوم حالية.";
}

async function loadSuggestions() {
  const publicId = reviewState.editor.concept.public_id;
  const container = $("#editor-suggestions");
  container.innerHTML = `<p class="muted">جارٍ حساب الاقتراحات…</p>`;
  const response = await api(`/api/admin/review/concept/${publicId}/suggestions`);
  if (response.status !== 200) {
    container.innerHTML = `<p class="muted">تعذّر تحميل الاقتراحات.</p>`;
    return;
  }
  const suggestions = response.data.suggestions ?? [];
  container.innerHTML = suggestions.length
    ? suggestions.map((s) => `
      <article class="record">
        <div class="record-head">
          <span>${reviewEscape(s.to_title)} <code>${reviewEscape(s.to_public_id)}</code></span>
          <span class="state">${reviewEscape(s.relation_type)}</span>
        </div>
        <div class="sub">${reviewEscape(s.reason_ar)}</div>
        <div class="actions">
          <button type="button" data-link-to="${reviewEscape(s.to_public_id)}" data-link-type="${reviewEscape(s.relation_type)}">اربط</button>
          <button type="button" data-dismiss-to="${reviewEscape(s.to_public_id)}" data-dismiss-type="${reviewEscape(s.relation_type)}">تجاهل</button>
        </div>
      </article>`).join("")
    : `<p class="muted">لا اقتراحات جديدة لهذا المفهوم.</p>`;
}

async function openEditor(publicId) {
  const response = await api(`/api/admin/review/concept/${encodeURIComponent(publicId)}`);
  if (response.status !== 200) {
    showMessage(arabicError(response.data), true);
    return;
  }
  reviewState.editor = response.data;
  const concept = response.data.concept;
  hideReviewViewsExcept("#editor-view");
  $("#editor-view").hidden = false;
  $("#nav-queue").setAttribute("aria-current", "page");
  $("#nav-build")?.removeAttribute("aria-current");
  $("#editor-public-id").textContent = concept.public_id;
  const editorial = response.data.editorial;
  $("#editor-meta").textContent =
    `${concept.lifecycle_state} · النضج: ${MATURITY_AR[editorial?.terminological_status] ?? editorial?.terminological_status ?? "غير مُراجَع"}` +
    (editorial?.source_review_note ? ` · ملاحظة مراجعة: ${editorial.source_review_note}` : "");
  $("#editor-page-title").value = concept.page_title ?? "";
  $("#editor-scope").value = concept.scope ?? "";
  $("#editor-publish-confirm").hidden = true;
  const isPublished = concept.lifecycle_state === "published";
  const allRows = [...(response.data.labels ?? []), ...(response.data.statements ?? [])];
  const anyApproved = allRows.some((row) => row.status === "approved");
  const hasApprovable = allRows.some(
    (row) => row.status !== "approved" && row.status !== "deprecated" && row.status !== "archived"
  );
  const hasUnpublishedApproved = allRows.some(
    (row) => row.status === "approved" && !row.published_at
  );
  $("#editor-approve").disabled = !hasApprovable;
  $("#editor-publish").disabled = isPublished ? !hasUnpublishedApproved : !anyApproved;
  $("#editor-return").disabled = isPublished;
  $("#editor-return-reason").disabled = isPublished;
  selectLang("ar");
  renderEvidence();
  renderEditorRelations();
  await loadSuggestions();
  setSaveState("محفوظ");
  $("#editor-back").focus();
}

async function refreshEditor() {
  if (reviewState.editor) await openEditor(reviewState.editor.concept.public_id);
}

// -------------------------------------------------------------- collisions ---

async function loadCollisions() {
  const container = $("#collisions-list");
  container.innerHTML = `<p class="muted">جارٍ التحميل…</p>`;
  const response = await api(`/api/admin/review/collisions`);
  if (response.status !== 200) {
    container.innerHTML = `<p class="muted">تعذّر تحميل التصادمات.</p>`;
    return;
  }
  const items = response.data.items ?? [];
  container.innerHTML = items.length
    ? items.map((item) => `
      <article class="record">
        <div class="record-head">
          <span lang="${reviewEscape(item.lang)}">«${reviewEscape(item.text)}»</span>
          <span class="state state-alert">${item.concepts.length} مفاهيم</span>
        </div>
        ${item.concepts.map((c) => `
          <div class="sub"><code>${reviewEscape(c.public_id)}</code> · ${reviewEscape(c.ar_title ?? c.page_title)}
            <span lang="en">${reviewEscape(c.en_title ?? "")}</span> · ${reviewEscape(c.lifecycle_state)}
            ${c.external_key ? `· ${reviewEscape(c.external_key)}` : ""} · النطاق: ${reviewEscape(c.scope)}</div>`).join("")}
        ${item.decision ? `<div class="sub">القرار المسجل: ${reviewEscape(item.decision.decision)}${item.decision.note ? ` — ${reviewEscape(item.decision.note)}` : ""}</div>` : ""}
        <label class="field"><span>ملاحظة النطاق (مطلوبة للإبقاء المنفصل)</span>
          <input data-collision-note="${reviewEscape(item.lang)}|${reviewEscape(encodeURIComponent(item.text_normalized))}" maxlength="500"></label>
        <div class="actions">
          <button type="button" data-collision-decision="merge" data-collision-lang="${reviewEscape(item.lang)}" data-collision-norm="${reviewEscape(encodeURIComponent(item.text_normalized))}">توحيد (طلب دمج)</button>
          <button type="button" data-collision-decision="keep_separate" data-collision-lang="${reviewEscape(item.lang)}" data-collision-norm="${reviewEscape(encodeURIComponent(item.text_normalized))}">إبقاء منفصل مع ملاحظة النطاق</button>
        </div>
      </article>`).join("")
    : `<p class="muted">لا تصادمات تسمية حاليًا.</p>`;
}

async function decideCollision(button) {
  const lang = button.dataset.collisionLang;
  const normalized = decodeURIComponent(button.dataset.collisionNorm ?? "");
  const noteNode = document.querySelector(
    `[data-collision-note="${CSS.escape(lang)}|${CSS.escape(encodeURIComponent(normalized))}"]`
  );
  const note = noteNode?.value.trim() ?? "";
  const response = await api(`/api/admin/review/collisions/decide/${lang}/${encodeURIComponent(normalized)}`, {
    method: "POST",
    body: { decision: button.dataset.collisionDecision, note: note || undefined }
  });
  if (response.status !== 200) {
    showMessage(arabicError(response.data), true);
    return;
  }
  showMessage(
    response.data.decision === "keep_separate"
      ? "سُجّل القرار: إبقاء منفصل مع ملاحظة النطاق."
      : "سُجّل طلب التوحيد. الدمج الفعلي يحتاج قرارًا منفصلًا ولن يحدث تلقائيًا."
  );
  await loadCollisions();
}

// ------------------------------------------------------------------ RAG index ---

const RAG_STATUS_AR = {
  idle: "لم تبدأ بعد",
  running: "جارية",
  paused: "متوقفة عند دفعة فاشلة",
  complete: "مكتملة",
  failed: "فشلت"
};
let ragBusy = false;

function ragRow(label, value) {
  return `<div class="queue-row"><span class="queue-main"><span class="queue-ar">${reviewEscape(label)}</span><span class="queue-sub">${reviewEscape(value)}</span></span></div>`;
}

function renderRagReport(data) {
  const box = $("#rag-status");
  if (!box) return;
  const status = String(data?.status ?? "idle");
  const lastError = data?.last_error ? `${data.last_error}${data.last_error_at ? " · " + data.last_error_at : ""}` : "—";
  box.innerHTML = [
    ragRow("الحالة", RAG_STATUS_AR[status] ?? status),
    ragRow("النمط", data?.mode === "force" ? "إعادة فهرسة كاملة (force)" : "تحديث الناقص والمتغير فقط"),
    ragRow("إجمالي المقاطع المؤهلة", String(data?.eligible_total ?? 0)),
    ragRow("مقاطع جاهزة في الفهرس", String(data?.indexed_valid ?? 0)),
    ragRow("مقاطع فاضلة (تحتاج تضمينًا)", String(data?.pending ?? 0)),
    ragRow("مقاطع موقوفة لانتظار الحقوق", String(data?.blocked ?? 0)),
    ragRow("عُملت في هذه الجولة", String(data?.indexed_total ?? 0)),
    ragRow("عُولجت في هذه الجولة", String(data?.processed_total ?? 0)),
    ragRow("مقاطع قديمة أُزيلت من الفهرس", String(data?.removed_total ?? 0)),
    ragRow("دفعات/مقاطع فاشلة", String(data?.failed_total ?? 0)),
    ragRow("آخر خطأ", lastError),
    ragRow("موضع التوقف (cursor)", data?.cursor || "—"),
    ragRow("بدأت / انتهت", `${data?.started_at || "—"} / ${data?.finished_at || "—"}`),
    ragRow("إعدادات الدفعات", `${data?.batch_size ?? "—"} نصًا لكل نداء تضمين · ${data?.chunks_per_call ?? "—"} مقطعًا لكل نداء`)
  ].join("");
  const failBox = $("#rag-failures");
  if (failBox) {
    const failures = Array.isArray(data?.failures) ? data.failures : [];
    failBox.innerHTML = failures.length
      ? failures.map((f) => `<div class="queue-row"><span class="queue-main"><span class="queue-ar">${reviewEscape(f.chunk_kind)} #${reviewEscape(f.source_id)} <span class="state state-alert">محاولات: ${reviewEscape(f.attempts)}</span></span><span class="queue-sub">${reviewEscape(f.error)} · ${reviewEscape(f.updated_at || "—")}</span></span></div>`).join("")
      : `<p class="muted">لا دفعات فاشلة مسجلة.</p>`;
  }
}

function setRagButtons(disabled) {
  for (const id of ["#rag-run", "#rag-full", "#rag-refresh"]) {
    const button = $(id);
    if (button) button.disabled = disabled;
  }
}

async function loadRagStatus() {
  if (ragBusy) return;
  const response = await api("/api/admin/rag/reindex");
  if (response.status !== 200) {
    showMessage(arabicError(response.data), true);
    return;
  }
  renderRagReport(response.data);
}

function showRag() {
  hideReviewViewsExcept("#rag-view");
  $("#rag-view").hidden = false;
  $("#nav-rag")?.setAttribute("aria-current", "page");
  loadRagStatus();
}

async function runRagLoop(firstBody) {
  if (ragBusy) return;
  ragBusy = true;
  setRagButtons(true);
  let body = firstBody;
  try {
    for (let i = 0; i < 600; i += 1) {
      let response = await api("/api/admin/rag/reindex", { method: "POST", body });
      let retries = 0;
      while (response.status >= 500 && retries < 5) {
        retries += 1;
        showMessage("تعثّر الخادم مؤقتًا، نعيد المحاولة من نفس الموضع…");
        await new Promise((resolve) => setTimeout(resolve, 2000 * retries));
        response = await api("/api/admin/rag/reindex", { method: "POST", body });
      }
      if (response.status !== 200) {
        showMessage(arabicError(response.data), true);
        break;
      }
      const data = response.data;
      renderRagReport(data);
      body = {};
      if (data.status === "complete") {
        showMessage("اكتملت إعادة الفهرسة: لا توجد مقاطع فاضلة أو فاشلة.");
        break;
      }
      if (data.status === "paused" || data.status === "failed") {
        showMessage(data.last_error ? `توقفت الفهرسة وتُستكمل من نفس الموضع: ${data.last_error}` : "توقفت الفهرسة وتُستكمل من نفس الموضع.", true);
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 120));
    }
  } catch {
    showMessage("تعذّر الاتصال بالخادم أثناء الفهرسة؛ اضغط متابعة لإكمالها من نفس الموضع.", true);
  } finally {
    ragBusy = false;
    setRagButtons(false);
  }
}

// ------------------------------------------------------------------ wiring ---

function initReview() {
  const panel = $("#panel-view");
  if (!panel) return;

  $("#nav-queue").addEventListener("click", showQueue);
  $("#nav-collisions").addEventListener("click", showCollisions);
  $("#nav-build")?.addEventListener("click", showBuild);
  $("#build-rebuild")?.addEventListener("click", rebuildUnified);
  $("#nav-rag")?.addEventListener("click", showRag);
  $("#rag-run")?.addEventListener("click", () => runRagLoop({}));
  $("#rag-full")?.addEventListener("click", () => runRagLoop({ action: "start", force: true }));
  $("#rag-refresh")?.addEventListener("click", loadRagStatus);
  $("#editor-back").addEventListener("click", async () => {
    await saveEditor(true).catch(() => {});
    showQueue();
    reloadQueue();
  });

  $("#queue-filters").addEventListener("click", (event) => {
    const chip = event.target.closest("[data-filter]");
    if (!chip) return;
    reviewState.filter = chip.dataset.filter;
    reloadQueue();
  });

  let searchTimer = null;
  $("#queue-search").addEventListener("input", (event) => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      reviewState.q = event.target.value.trim();
      reloadQueue();
    }, 350);
  });

  $("#queue-more").addEventListener("click", () => loadQueuePage(false));

  $("#queue-list").addEventListener("click", (event) => {
    const row = event.target.closest("[data-open]");
    if (row) openEditor(row.dataset.open);
  });

  $("#editor-lang-tabs").addEventListener("click", (event) => {
    const tab = event.target.closest("[role='tab']");
    if (tab) selectLang(tab.dataset.lang);
  });
  $("#editor-lang-tabs").addEventListener("keydown", (event) => {
    const tabs = [...document.querySelectorAll("#editor-lang-tabs [role='tab']")];
    const index = tabs.indexOf(document.activeElement);
    if (index < 0) return;
    let next = null;
    if (event.key === "ArrowLeft") next = tabs[(index + 1) % tabs.length];
    if (event.key === "ArrowRight") next = tabs[(index - 1 + tabs.length) % tabs.length];
    if (next) {
      event.preventDefault();
      selectLang(next.dataset.lang);
      next.focus();
    }
  });

  for (const selector of ["#f-preferred", "#f-alternatives", "#f-definition", "#f-scope-note", "#editor-page-title", "#editor-scope"]) {
    $(selector).addEventListener("input", scheduleSave);
  }

  document.addEventListener("keydown", (event) => {
    if ($("#editor-view").hidden) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      saveEditor(true);
    }
    if (event.key === "Escape" && !event.target.closest("input, textarea, select")) {
      showQueue();
      reloadQueue();
    }
  });

  $("#editor-undo").addEventListener("click", () => {
    const saved = reviewState.lastSaved;
    if (!saved) return;
    $("#f-preferred").value = saved.preferred ?? "";
    $("#f-alternatives").value = saved.alternatives ?? "";
    $("#f-definition").value = saved.definition ?? "";
    $("#f-scope-note").value = saved.scopeNote ?? "";
    scheduleSave();
  });

  $("#evidence-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const publicId = reviewState.editor.concept.public_id;
    const response = await api(`/api/admin/review/concept/${publicId}/evidence`, {
      method: "POST",
      body: {
        statement_id: Number($("#evidence-statement").value),
        source_id: Number($("#evidence-source").value),
        evidence_role: $("#evidence-role").value,
        locator: $("#evidence-locator").value.trim()
      }
    });
    if (response.status !== 201) {
      showMessage(arabicError(response.data), true);
      return;
    }
    showMessage(
      response.data.needs_locator
        ? "رُبط المصدر كدليل سياقي — ما زال يحتاج موضعًا دقيقًا."
        : "رُبط المصدر بالعبارة."
    );
    $("#evidence-locator").value = "";
    await refreshEditor();
  });

  $("#editor-suggestions").addEventListener("click", async (event) => {
    const publicId = reviewState.editor.concept.public_id;
    const link = event.target.closest("[data-link-to]");
    const dismiss = event.target.closest("[data-dismiss-to]");
    if (link) {
      const response = await api(`/api/admin/review/relations/suggestion`, {
        method: "POST",
        body: { from_public_id: publicId, to_public_id: link.dataset.linkTo, relation_type: link.dataset.linkType }
      });
      showMessage(response.status === 201 ? "أُضيفت العلاقة كمسودة." : arabicError(response.data), response.status !== 201);
      await loadSuggestions();
      await refreshEditorRelationsOnly();
      return;
    }
    if (dismiss) {
      await api(`/api/admin/review/suggestions/dismiss`, {
        method: "POST",
        body: { from_public_id: publicId, to_public_id: dismiss.dataset.dismissTo, relation_type: dismiss.dataset.dismissType }
      });
      await loadSuggestions();
    }
  });

  async function refreshEditorRelationsOnly() {
    const editor = reviewState.editor;
    const response = await api(`/api/admin/review/concept/${editor.concept.public_id}`);
    if (response.status === 200) {
      reviewState.editor = response.data;
      renderEditorRelations();
      renderEvidence();
    }
  }
  window.__reviewRefreshRelations = refreshEditorRelationsOnly;

  $("#editor-evidence").addEventListener("click", async (event) => {
    const button = event.target.closest("[data-remove-evidence]");
    if (!button) return;
    const response = await api(`/api/admin/review/evidence/${button.dataset.removeEvidence}`, { method: "DELETE" });
    showMessage(response.status === 200 ? "أُزيل الدليل." : arabicError(response.data), response.status !== 200);
    await refreshEditor();
  });

  $("#editor-approve").addEventListener("click", async () => {
    await saveEditor(true);
    const publicId = reviewState.editor.concept.public_id;
    const response = await api(`/api/admin/review/concept/${publicId}/approve`, { method: "POST", body: {} });
    if (response.status !== 200) {
      showMessage(arabicError(response.data), true);
      return;
    }
    showMessage(`اعتُمد المفهوم (${(response.data.approved ?? []).length} سجلًا). النشر ما زال يدويًا وبخطوة منفصلة.`);
    await refreshEditor();
    reloadQueue();
  });

  $("#editor-return").addEventListener("click", async () => {
    const reason = $("#editor-return-reason").value.trim();
    if (!reason) {
      showMessage("اكتب سبب الإرجاع أولًا.", true);
      $("#editor-return-reason").focus();
      return;
    }
    const publicId = reviewState.editor.concept.public_id;
    const response = await api(`/api/admin/review/concept/${publicId}/return`, {
      method: "POST",
      body: { reason }
    });
    if (response.status !== 200) {
      showMessage(arabicError(response.data), true);
      return;
    }
    showMessage("رُجّع المفهوم للتعديل بالسبب المسجل.");
    $("#editor-return-reason").value = "";
    await refreshEditor();
    reloadQueue();
  });

  $("#editor-publish").addEventListener("click", () => {
    $("#editor-publish-confirm").hidden = false;
    $("#editor-publish-yes").focus();
  });
  $("#editor-publish-no").addEventListener("click", () => {
    $("#editor-publish-confirm").hidden = true;
    $("#editor-publish").focus();
  });
  $("#editor-publish-yes").addEventListener("click", async () => {
    const publicId = reviewState.editor.concept.public_id;
    const response = await api(`/api/admin/review/concept/${publicId}/publish`, {
      method: "POST",
      body: { confirm: true, public_id: publicId }
    });
    if (response.status !== 200) {
      showMessage(arabicError(response.data), true);
      return;
    }
    showMessage(
      `نُشر المفهوم. سُجّل ${response.data.labels_published} تسمية و${response.data.statements_published} عبارة` +
        (response.data.ai_draft_statements_published
          ? `، منها ${response.data.ai_draft_statements_published} عبارة مسودة آلية منشورة بعلامة واضحة.`
          : ".")
    );
    $("#editor-publish-confirm").hidden = true;
    await refreshEditor();
    reloadQueue();
  });

  $("#collisions-list").addEventListener("click", (event) => {
    const button = event.target.closest("[data-collision-decision]");
    if (button) decideCollision(button);
  });

  showQueue();
  reloadQueue();
}

document.addEventListener("DOMContentLoaded", () => {
  // admin.js keeps showPanel() local and boots itself. Watch #panel-view
  // becoming visible, then initialise exactly once.
  let started = false;
  const maybeStart = () => {
    if (started || $("#panel-view").hidden) return;
    started = true;
    initReview();
  };
  const observer = new MutationObserver(maybeStart);
  observer.observe($("#panel-view"), { attributes: true, attributeFilter: ["hidden"] });
  maybeStart();
});
