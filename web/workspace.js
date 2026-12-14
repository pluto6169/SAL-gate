"use strict";

const ERROR_TEXT = {
  invalid_credentials: "الإيميل أو كلمة السر غير صحيحة.",
  email_taken: "هذا الإيميل مسجل بالفعل. سجّل الدخول بدلًا من ذلك.",
  too_many_attempts: "حاول مرة أخرى بعد قليل. عدد المحاولات تجاوز الحد.",
  invalid_field: "بيانات غير صحيحة. تحقق من الحقول ثم أعد المحاولة.",
  concept_not_found: "لا يوجد مفهوم بهذا المعرّف.",
  collection_not_found: "لا توجد مجموعة بهذا الرقم.",
  unauthorized: "سجّل الدخول أولًا."
};

function workspaceMessage(text, isError = false) {
  const nodes = document.querySelectorAll("#account-message, [data-workspace-message]");
  nodes.forEach((node) => {
    node.textContent = text;
    node.className = isError ? "message error" : "message";
  });
}

async function postJson(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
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

const deleteForm = document.getElementById("delete-account-form");
if (deleteForm) {
  deleteForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = new FormData(deleteForm).get("password");
    const { status, data } = await postJson("/api/account/delete", { password });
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

document.querySelectorAll("[data-workspace-form]").forEach((form) => {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    const { status, data } = await postJson(form.action, values);
    if (status >= 200 && status < 300) {
      workspaceMessage(form.hasAttribute("data-tag-form")
        ? "أُضيف الوسم وسيراجعها المالك قبل أن تظهر للعامة."
        : "تم الحفظ في مساحة عملك.");
      const button = form.querySelector("button[type=\"submit\"]");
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
