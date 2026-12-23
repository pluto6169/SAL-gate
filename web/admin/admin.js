"use strict";

const TOKEN_KEY = "sal-owner-token";
const THEME_KEY = "sal-theme";

const state = {
  token: sessionStorage.getItem(TOKEN_KEY) || "",
  agentId: null,
  relationTypes: [],
  licenses: []
};

const $ = (selector) => document.querySelector(selector);

const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);

const ERROR_TEXT = {
  unauthorized: "التوكن غير صحيح. لم تُفتح اللوحة.",
  admin_disabled: "المسارات الإدارية مغلقة لأن OWNER_TOKEN غير مضبوط على الخادم.",
  invalid_field: "بيانات غير صحيحة.",
  conflict: "هذا السجل موجود بالفعل.",
  invalid_transition: "لا يمكن تنفيذ هذا الانتقال في الحالة الحالية.",
  not_approved: "لا يمكن النشر قبل الاعتماد.",
  ai_draft_not_publishable: "مسودة آلية تحتاج مراجعًا مسجلًا قبل أن تُنشر.",
  already_published: "هذا السجل منشور بالفعل.",
  entity_not_found: "السجل غير موجود.",
  concept_not_found: "المفهوم غير موجود.",
  source_not_found: "المصدر غير موجود.",
  relation_not_found: "العلاقة غير موجودة.",
  statement_not_found: "العبارة غير موجودة.",
  payload_too_large: "الطلب أكبر من الحد المسموح.",
  internal_error: "حدث خطأ في الخادم."
};

function arabicError(data) {
  const error = data?.error;
  if (!error) return "حدث خطأ غير متوقع.";
  const field = error.details?.field ? `الحقل ${error.details.field}: ` : "";
  return `${field}${ERROR_TEXT[error.code] ?? error.message ?? "حدث خطأ."}`;
}

function showMessage(text, isError = false) {
  const node = $("#status");
  node.textContent = text;
  node.className = isError ? "message error" : "message";
}

function clearMessage() {
  $("#status").textContent = "";
  $("#status").className = "message";
}

async function api(path, { method = "GET", body } = {}) {
  const headers = { accept: "application/json" };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (state.token) headers.authorization = `Bearer ${state.token}`;
  const response = await fetch(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const raw = await response.text();
  let data = null;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = null;
  }
  if (response.status === 401) logout("انتهت الجلسة أو التوكن غير صحيح.");
  return { status: response.status, data };
}

function applyTheme(theme) {
  const next = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem(THEME_KEY, next); } catch (e) { /* private mode */ }
  const iconNode = $("#theme-icon");
  const use = iconNode ? iconNode.querySelector("use") : null;
  if (use) use.setAttribute("href", next === "dark" ? "#i-sun" : "#i-moon");
  else if (iconNode) iconNode.textContent = next === "dark" ? "\u2600" : "\u263E";
  const label = $("#theme-label");
  if (label) label.textContent = next === "dark" ? "داكن" : "فاتح";
}

function initializeTheme() {
  let saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch (e) { saved = null; }
  // Dark default for a new visitor; only a saved choice flips it.
  applyTheme(saved === "light" || saved === "dark" ? saved : (document.documentElement.dataset.theme === "light" ? "light" : "dark"));
}

$("#theme-toggle").addEventListener("click", () => {
  applyTheme(document.documentElement.dataset.theme === "light" ? "dark" : "light");
});

function showLogin(message = "") {
  $("#panel-view").hidden = true;
  $("#login-view").hidden = false;
  const node = $("#login-message");
  node.textContent = message;
  node.className = message ? "message error" : "message";
}

function showPanel() {
  $("#login-view").hidden = true;
  $("#panel-view").hidden = false;
}

function logout(message = "") {
  state.token = "";
  sessionStorage.removeItem(TOKEN_KEY);
  showLogin(message);
}

async function login(token) {
  state.token = token;
  const check = await api("/api/admin/concepts");
  if (check.status !== 200) {
    logout(arabicError(check.data));
    return;
  }
  sessionStorage.setItem(TOKEN_KEY, token);
  showPanel();
  await loadAll();
}

async function loadReviewers() {
  const container = $("#reviewers-list");
  if (!container) return;
  const response = await api("/api/admin/reviewers");
  if (response.status !== 200) {
    container.innerHTML = `<p class="muted">${escapeHtml(arabicError(response.data))}</p>`;
    return;
  }
  const items = response.data.items ?? [];
  if (!items.length) {
    container.innerHTML = `<p class="muted">لا يوجد مراجعون معيّنون بعد.</p>`;
    return;
  }
  container.innerHTML = items.map((it) => `
    <article class="record">
      <div class="record-head"><strong>${escapeHtml(it.display_name || it.email)}</strong> <span class="muted" dir="ltr">${escapeHtml(it.email)}</span> ${it.revoked_at ? `<span class="badge">ملغى</span>` : `<span class="badge">نشط</span>`}</div>
      <div class="sub">وكيل شخصي: <code>${escapeHtml(it.agent_public_id || it.agent_id)}</code> · مُنح: ${escapeHtml(it.granted_at || "—")}${it.revoked_at ? ` · أُلغي: ${escapeHtml(it.revoked_at)}` : ""}</div>
      ${it.revoked_at ? "" : `<div class="actions"><button class="button-quiet" type="button" data-reviewer-revoke="${it.user_id}">إلغاء التعيين</button></div>`}
    </article>`).join("");
}

async function loadAll() {
  const [concepts, relations, licenses, sources, types, pendingTags] = await Promise.all([
    api("/api/admin/concepts"),
    api("/api/admin/relations"),
    api("/api/admin/licenses"),
    api("/api/admin/sources"),
    api("/api/admin/relation-types"),
    api("/api/admin/tags")
  ]);
  loadReviewers();

  if (concepts.status !== 200) {
    showMessage(arabicError(concepts.data), true);
    return;
  }

  state.relationTypes = types.status === 200 ? types.data.items : [];
  state.licenses = licenses.status === 200 ? licenses.data.items : [];

  renderConcepts(concepts.data.items ?? []);
  renderPendingTags(pendingTags.status === 200 ? pendingTags.data.items ?? [] : []);
  renderRelations(relations.status === 200 ? relations.data.items ?? [] : []);
  renderSources(sources.status === 200 ? sources.data.items ?? [] : []);
  renderLicenseOptions();
  renderRelationTypes();
  renderCustomTypes();
}

function renderPendingTags(items) {
  const container = $("#pending-tags-list");
  if (!container) return;
  if (!items.length) {
    container.innerHTML = `<p class="muted">لا توجد وسوم معلّقة حاليًا.</p>`;
    return;
  }
  container.innerHTML = items
    .map((tag) => `
      <article class="record">
        <div class="record-head">
          <span lang="${escapeHtml(tag.lang)}">${escapeHtml(tag.text)}</span>
          ${stateBadge(tag.status)}
        </div>
        <div class="sub">#${tag.id} · ${escapeHtml(tag.lang)} · يُستخدم ${tag.reuse_count} مرة
          ${(tag.concepts ?? []).map((concept) => `<div>على المفهوم: <a href="/c/${escapeHtml(concept.public_id)}">${escapeHtml(concept.page_title)}</a> <code>${escapeHtml(concept.public_id)}</code></div>`).join("")}
        </div>
        <div class="actions">
          <button type="button" data-tag-id="${tag.id}" data-tag-action="approve">موافقة</button>
          <button type="button" data-tag-id="${tag.id}" data-tag-action="reject">رفض</button>
        </div>
      </article>`)
    .join("");
}

function renderCustomTypes() {
  const container = $("#custom-types-list");
  if (!container) return;
  const baseCodes = new Set(["broader","narrower","related","exact_match","close_match","part_of","used_in","supports","precedes","translation_of"]);
  const list = state.relationTypes.filter((type) => !baseCodes.has(type.code));
  container.innerHTML = list.length
    ? list.map((type) => `
      <div class="sub">
        <span><code>${escapeHtml(type.code)}</code> — ${escapeHtml(type.label)}</span>
        <form class="inline-form" data-custom-type-form="${escapeHtml(type.code)}">
          <label class="field"><span>لون hex</span><input name="color" type="color" value="${escapeHtml(type.color && /^#[0-9a-fA-F]{6}$/.test(type.color) ? type.color : "#8a7bd8")}"></label>
          <button class="button-quiet" type="submit">حفظ اللون</button>
        </form>
      </div>`).join("")
    : `<p class="muted">لا توجد أنواع مخصصة بعد. أضف نوعًا مخصصًا عبر نموذج العلاقة أعلاه.</p>`;
}

function renderRelationTypes() {
  $("#relation-type").innerHTML = state.relationTypes
    .map((type) => `<option value="${escapeHtml(type.code)}">${escapeHtml(type.label)} (${escapeHtml(type.code)})</option>`)
    .join("");
}

function renderLicenseOptions() {
  $("#license-select").innerHTML =
    `<option value="">بدون ترخيص</option>` +
    state.licenses
      .map((license) => `<option value="${license.id}">${escapeHtml(license.code)} — ${escapeHtml(license.name)}</option>`)
      .join("");
}

function stateBadge(status) {
  return `<span class="state state-${escapeHtml(status)}">${escapeHtml(status)}</span>`;
}

function actionButtons(kind, id, status, published) {
  const buttons = [];
  if (["draft", "pending", "rejected"].includes(status)) {
    buttons.push(`<button type="button" data-kind="${kind}" data-id="${id}" data-action="submit">تقديم للمراجعة</button>`);
  }
  if (status === "in_review") {
    buttons.push(`<button type="button" data-kind="${kind}" data-id="${id}" data-action="approve">اعتماد</button>`);
  }
  if (status === "approved" && !published) {
    buttons.push(`<button type="button" data-kind="${kind}" data-id="${id}" data-action="publish">نشر</button>`);
  }
  return buttons.join("");
}

function renderConcepts(items) {
  const list = $("#concepts-list");
  if (!items.length) {
    list.innerHTML = `<p class="muted">لا توجد مفاهيم بعد.</p>`;
    return;
  }

  list.innerHTML = items
    .map((concept) => {
      const labels = (concept.labels ?? [])
        .map((label) => `
          <div class="sub">
            تسمية #${label.id} · ${escapeHtml(label.lang)} · ${escapeHtml(label.label_type)}
            · ${escapeHtml(label.text)} ${stateBadge(label.status)}
            <div class="actions">${actionButtons("labels", label.id, label.status, label.published_at)}</div>
          </div>`)
        .join("");

      const statements = (concept.statements ?? [])
        .map((statement) => `
          <div class="sub">
            عبارة #${statement.id} · ${escapeHtml(statement.statement_type)}
            · ${escapeHtml(statement.authorship_type)} ${stateBadge(statement.status)}
            <div class="actions">${actionButtons("statements", statement.id, statement.status, statement.published_at)}</div>
          </div>`)
        .join("");

      const publishConcept =
        concept.lifecycle_state === "published"
          ? ""
          : `<div class="actions"><button type="button" data-kind="concepts" data-id="${concept.id}" data-action="publish">نشر المفهوم</button></div>`;

      return `
        <article class="record">
          <div class="record-head">
            <h3>${escapeHtml(concept.page_title)}</h3>
            <span><code>${escapeHtml(concept.public_id)}</code> ${stateBadge(concept.lifecycle_state)}</span>
          </div>
          <div class="sub">الصنف: ${escapeHtml(concept.class)} · النطاق: ${escapeHtml(concept.scope)}</div>
          ${labels}
          ${statements}
          ${publishConcept}
        </article>`;
    })
    .join("");
}

function renderRelations(items) {
  const list = $("#relations-list");
  if (!items.length) {
    list.innerHTML = `<p class="muted">لا توجد علاقات بعد.</p>`;
    return;
  }
  list.innerHTML = items
    .map((relation) => `
      <article class="record">
        <div class="record-head">
          <span><code>${escapeHtml(relation.from_public_id)}</code> ← ${escapeHtml(relation.relation_type)} → <code>${escapeHtml(relation.to_public_id)}</code></span>
          ${stateBadge(relation.status)}
        </div>
        <div class="sub">${escapeHtml(relation.from_title)} → ${escapeHtml(relation.to_title)}</div>
        <div class="actions">
          ${relation.status !== "approved" ? `<button type="button" data-kind="relations" data-id="${relation.id}" data-action="approve-relation">اعتماد</button>` : ""}
          ${relation.status !== "archived" ? `<button type="button" data-kind="relations" data-id="${relation.id}" data-action="archive-relation">حذف ناعم</button>` : ""}
        </div>
      </article>`)
    .join("");
}

function renderSources(items) {
  const list = $("#sources-list");
  if (!items.length) {
    list.innerHTML = `<p class="muted">لا توجد مصادر بعد.</p>`;
    return;
  }
  list.innerHTML = items
    .map((source) => `
      <article class="record">
        <div class="record-head">
          <span>${escapeHtml(source.title)}</span>
          <span><code>${escapeHtml(source.public_id)}</code></span>
        </div>
        <div class="sub">#${source.id} · ${escapeHtml(source.source_type)} · ${escapeHtml(source.year ?? "بدون سنة")}
          ${source.author ? " · " + escapeHtml(source.author) : ""}
          ${source.license ? " · " + escapeHtml(source.license) : ""}</div>
      </article>`)
    .join("");
}

function agentIdOrWarn() {
  if (state.agentId) return state.agentId;
  showMessage("أنشئ مفهومًا أولًا لتسجيل المسؤول، ثم أعد المحاولة.", true);
  return null;
}

async function handleAction(kind, id, action) {
  clearMessage();

  if (action === "approve-relation") {
    const response = await api(`/api/admin/relations/${id}`, {
      method: "PATCH",
      body: { status: "approved" }
    });
    if (response.status !== 200) showMessage(arabicError(response.data), true);
    else showMessage("اعتُمدت العلاقة.");
    await loadAll();
    return;
  }

  if (action === "archive-relation") {
    const response = await api(`/api/admin/relations/${id}`, { method: "DELETE" });
    if (response.status !== 200) showMessage(arabicError(response.data), true);
    else showMessage("حُذفت العلاقة حذفًا ناعمًا.");
    await loadAll();
    return;
  }

  if (action === "approve") {
    const reviewer = agentIdOrWarn();
    if (!reviewer) return;
    const response = await api(`/api/admin/${kind}/${id}/approve`, {
      method: "POST",
      body: { reviewer_agent_id: reviewer }
    });
    if (response.status !== 200) showMessage(arabicError(response.data), true);
    else showMessage("اعتُمد السجل.");
    await loadAll();
    return;
  }

  if (action === "publish" && kind === "concepts") {
    const response = await api(`/api/admin/concepts/${id}/publish`, { method: "POST" });
    if (response.status !== 200) showMessage(arabicError(response.data), true);
    else showMessage("نُشر المفهوم.");
    await loadAll();
    return;
  }

  const response = await api(`/api/admin/${kind}/${id}/${action}`, { method: "POST" });
  if (response.status !== 200) {
    showMessage(arabicError(response.data), true);
  } else {
    showMessage("تم تنفيذ العملية.");
  }
  await loadAll();
}

$("#login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const token = $("#token-input").value.trim();
  if (!token) return;
  await login(token);
});

$("#logout-button").addEventListener("click", () => logout("خرجت من اللوحة."));

$("#concept-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  clearMessage();
  const form = event.target;

  const agent = await api("/api/admin/agents", {
    method: "POST",
    body: { display_name: form.agent_name.value.trim(), agent_type: "person" }
  });
  if (agent.status !== 201) {
    showMessage(arabicError(agent.data), true);
    return;
  }
  state.agentId = agent.data.id;

  const concept = await api("/api/admin/concepts", {
    method: "POST",
    body: {
      canonical_slug: `concept-${Date.now().toString(36)}`,
      page_title: form.page_title.value.trim(),
      scope: form.scope.value.trim() || "general",
      concept_class: "field"
    }
  });
  if (concept.status !== 201) {
    showMessage(arabicError(concept.data), true);
    return;
  }

  const label = await api(`/api/admin/concepts/${concept.data.id}/labels`, {
    method: "POST",
    body: { lang: "ar", label_type: "preferred", text: form.label_text.value.trim() }
  });
  if (label.status !== 201) {
    showMessage(arabicError(label.data), true);
    return;
  }

  const statement = await api(`/api/admin/concepts/${concept.data.id}/statements`, {
    method: "POST",
    body: {
      lang: "ar",
      statement_type: "definition",
      authorship_type: "original",
      text: form.definition.value.trim(),
      responsible_agent_id: state.agentId
    }
  });
  if (statement.status !== 201) {
    showMessage(arabicError(statement.data), true);
    return;
  }

  form.reset();
  showMessage(`أُنشئ المفهوم ${concept.data.public_id}. عبارة #${statement.data.id}.`);
  await loadAll();
});

$("#relation-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  clearMessage();
  const form = event.target;
  const customCode = form.custom_code.value.trim();
  const customLabel = form.custom_label.value.trim();

  if (customCode && !customLabel) {
    showMessage("اكتب اسم النوع المخصص.", true);
    return;
  }

  const body = {
    from_public_id: form.from_public_id.value.trim().toUpperCase(),
    to_public_id: form.to_public_id.value.trim().toUpperCase(),
    relation_type: customCode || form.relation_type.value,
    status: "draft"
  };
  if (customLabel) body.relation_label = customLabel;
  if (customCode && form.custom_color && form.custom_color.value) body.relation_color = form.custom_color.value.trim().toLowerCase();

  const response = await api("/api/admin/relations", { method: "POST", body });
  if (response.status !== 201) {
    showMessage(arabicError(response.data), true);
    return;
  }
  form.custom_code.value = "";
  form.custom_label.value = "";
  if (form.custom_color) form.custom_color.value = "#8a7bd8";
  showMessage("أُضيفت العلاقة.");
  await loadAll();
});

$("#license-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  clearMessage();
  const form = event.target;
  const response = await api("/api/admin/licenses", {
    method: "POST",
    body: { code: form.code.value.trim(), name: form.name.value.trim() }
  });
  if (response.status !== 201) {
    showMessage(arabicError(response.data), true);
    return;
  }
  form.reset();
  showMessage("أُضيف الترخيص.");
  await loadAll();
});

$("#source-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  clearMessage();
  const form = event.target;

  const body = {
    title: form.title.value.trim(),
    source_type: form.source_type.value,
    year: form.year.value ? Number(form.year.value) : undefined
  };
  if (form.license_id.value) body.license_id = Number(form.license_id.value);

  const source = await api("/api/admin/sources", { method: "POST", body });
  if (source.status !== 201) {
    showMessage(arabicError(source.data), true);
    return;
  }

  const statementId = form.statement_id.value.trim();
  if (statementId) {
    const evidence = await api(`/api/admin/statements/${statementId}/evidence`, {
      method: "POST",
      body: {
        source_id: source.data.id,
        locator: form.locator.value.trim(),
        evidence_type: "paraphrase",
        evidence_role: "supporting_evidence"
      }
    });
    if (evidence.status !== 201) {
      showMessage(
        `أُنشئ المصدر ${source.data.public_id} لكن ربط العبارة فشل: ${arabicError(evidence.data)}`,
        true
      );
      await loadAll();
      return;
    }
  }

  form.reset();
  showMessage(`أُضيف المصدر ${source.data.public_id}.`);
  await loadAll();
});

$("#custom-types-list").addEventListener("submit", async (event) => {
  const form = event.target.closest("form[data-custom-type-form]");
  if (!form) return;
  event.preventDefault();
  clearMessage();
  const code = form.dataset.customTypeForm;
  const response = await api(`/api/admin/relation-types/${encodeURIComponent(code)}`, {
    method: "PATCH",
    body: { color: form.color.value.trim().toLowerCase() }
  });
  if (response.status !== 200) showMessage(arabicError(response.data), true);
  else showMessage(`حُفظ لون النوع ${code}.`);
  await loadAll();
});

$("#reviewer-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  clearMessage();
  const form = event.currentTarget;
  const response = await api("/api/admin/reviewers", {
    method: "POST",
    body: { email: form.email.value.trim().toLowerCase() }
  });
  if (response.status !== 201) showMessage(arabicError(response.data), true);
  else showMessage(`عُيّن ${response.data.email} مراجعًا بوكيل ${response.data.agent_id}.`);
  if (response.status === 201) form.reset();
  await loadReviewers();
});

$("#panel-view").addEventListener("click", async (event) => {
  const revokeButton = event.target.closest("button[data-reviewer-revoke]");
  if (revokeButton) {
    clearMessage();
    const response = await api("/api/admin/reviewers/" + revokeButton.dataset.reviewerRevoke, { method: "DELETE" });
    if (response.status !== 200) showMessage(arabicError(response.data), true);
    else showMessage("أُلغي تعيين المراجع.");
    await loadReviewers();
    return;
  }
  const tagButton = event.target.closest("button[data-tag-action]");
  if (tagButton) {
    clearMessage();
    const reviewer = agentIdOrWarn();
    if (!reviewer) return;
    const response = await api("/api/admin/tags/" + tagButton.dataset.tagId + "/" + tagButton.dataset.tagAction, {
      method: "POST",
      body: { reviewer_agent_id: reviewer }
    });
    if (response.status !== 200) showMessage(arabicError(response.data), true);
    else showMessage(tagButton.dataset.tagAction === "approve" ? "اعتُمد الوسم وسيظهر للعامة الآن." : "رُفض الوسم.");
    await loadAll();
    return;
  }
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  handleAction(button.dataset.kind, Number(button.dataset.id), button.dataset.action);
});

async function boot() {
  initializeTheme();
  if (state.token) {
    const check = await api("/api/admin/concepts");
    if (check.status === 200) {
      showPanel();
      await loadAll();
      return;
    }
    state.token = "";
    sessionStorage.removeItem(TOKEN_KEY);
    showLogin(arabicError(check.data));
    return;
  }
  showLogin();
}

boot();
