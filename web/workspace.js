"use strict";

const ERROR_TEXT = {
  invalid_credentials: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
  registration_conflict: "تعذّر إنشاء الحساب بهذه البيانات. حاول تسجيل الدخول أو استخدم بريدًا آخر.",
  too_many_attempts: "حاول مرة أخرى بعد قليل. تجاوزت عدد المحاولات الحد.",
  invalid_field: "بيانات غير صحيحة. تحقق من الحقول ثم أعد المحاولة.",
  concept_not_found: "لا يوجد مفهوم بهذا المعرّف.",
  collection_not_found: "لا توجد مجموعة بهذا الرقم.",
  csrf_failed: "انتهت صلاحية النموذج. أعد تحميل الصفحة وحاول مرة أخرى.",
  accounts_unavailable: "خدمة الحسابات غير متاحة مؤقتًا. حاول بعد قليل.",
  unauthorized: "سجّل الدخول أولًا."
};

function csrfToken() {
  const meta = document.querySelector('meta[name="sal-csrf"]');
  if (meta && meta.content) return meta.content;
  const input = document.querySelector('input[name="csrf_token"]');
  return input ? input.value : "";
}

function workspaceMessage(text, isError = false) {
  const nodes = document.querySelectorAll("#account-message, [data-workspace-message]");
  nodes.forEach((node) => {
    node.textContent = text;
    node.className = isError ? "message error" : "message";
  });
}

async function postJson(url, body) {
  const token = csrfToken();
  const headers = { "content-type": "application/json", accept: "application/json" };
  if (token) headers["x-csrf-token"] = token;
  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body)
  });
  const data = await response.json().catch(() => null);
  return { status: response.status, data };
}

function describeError(data) {
  const code = data?.error?.code;
  if (code && ERROR_TEXT[code]) return ERROR_TEXT[code];
  const field = data?.error?.details?.field;
  return `${field ? `الحقل ${field}: ` : ""}${data?.error?.message ?? "حدث خطأ غير متوقع."}`;
}

function bindAuthForm(id, url, successTarget) {
  const form = document.getElementById(id);
  if (!form) return;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    const { status, data } = await postJson(url, values);
    if (status >= 200 && status < 300) {
      workspaceMessage("تم بنجاح. جارٍ التوجيه…");
      location.href = successTarget;
    } else {
      workspaceMessage(describeError(data), true);
    }
  });
}

bindAuthForm("login-form", "/api/auth/login", "/account");
bindAuthForm("register-form", "/api/auth/register", "/account");

const profileForm = document.getElementById("profile-form");
if (profileForm) {
  profileForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(profileForm).entries());
    const { status, data } = await postJson("/api/account/profile", values);
    if (status === 200) {
      workspaceMessage("حُفظ الاسم المعروض. جارٍ التحديث…");
      location.reload();
    } else {
      workspaceMessage(describeError(data), true);
    }
  });
}

const deleteForm = document.getElementById("delete-account-form");
if (deleteForm) {
  deleteForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(deleteForm).entries());
    const { status, data } = await postJson("/api/account/delete", values);
    if (status === 200) {
      workspaceMessage("حُذف حسابك وبياناتك. وداعًا.");
      location.href = "/";
    } else {
      workspaceMessage(describeError(data), true);
    }
  });
}

const collectionForm = document.getElementById("collection-form");
if (collectionForm) {
  collectionForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(collectionForm).entries());
    const { status, data } = await postJson("/api/workspace/collections", values);
    if (status === 201) location.reload();
    else workspaceMessage(describeError(data), true);
  });
}

document.querySelectorAll(".inline-action").forEach((form) => {
  if (form.id === "profile-form" || form.id === "delete-account-form" || form.id === "collection-form") return;
  if (form.querySelector('input[name="csrf_token"]') === null) return;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const action = new URL(form.action, location.href);
    const isDelete = action.searchParams.get("_method") === "DELETE";
    const token = csrfToken();
    const response = await fetch(action.pathname + (isDelete ? "" : action.search), {
      method: isDelete ? "DELETE" : "POST",
      headers: { accept: "application/json", ...(token ? { "x-csrf-token": token } : {}) }
    });
    const data = await response.json().catch(() => null);
    if (response.status >= 200 && response.status < 300) location.reload();
    else workspaceMessage(describeError(data), true);
  });
});

document.querySelectorAll("[data-workspace-form]").forEach((form) => {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    const { status, data } = await postJson(form.action, values);
    if (status >= 200 && status < 300) {
      workspaceMessage(form.hasAttribute("data-tag-form")
        ? "أُضيف الوسم، وسيراجعه المالك قبل أن يظهر للعامة."
        : "تم الحفظ في مساحة عملك.");
      const button = form.querySelector('button[type="submit"]');
      if (button && form.action.endsWith("/favorites")) {
        button.textContent = document.documentElement.lang === "en" ? "Saved" : document.documentElement.lang === "fr" ? "Enregistré" : "في مفضلتي";
        button.disabled = true;
      }
      const textarea = form.querySelector("textarea");
      if (textarea) textarea.value = "";
    } else {
      workspaceMessage(describeError(data), true);
    }
  });
});

document.querySelectorAll("[data-collection-form]").forEach((form) => {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const select = form.querySelector("[data-collection-select]");
    const collectionId = select ? select.value : "";
    const concept = form.dataset.concept ?? "";
    if (!collectionId) return;
    const { status, data } = await postJson(`/api/workspace/collections/${collectionId}/items`, {
      concept_public_id: concept
    });
    if (status >= 200 && status < 300) workspaceMessage("أُضيف المفهوم إلى المجموعة.");
    else workspaceMessage(describeError(data), true);
  });
});
