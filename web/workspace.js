"use strict";

const WORKSPACE_TEXT = {
  ar: {
    genericError: "حدث خطأ غير متوقع.",
    fieldPrefix: "الحقل {field}: ",
    invalid_credentials: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
    registration_conflict: "تعذّر إنشاء الحساب بهذه البيانات. حاول تسجيل الدخول أو استخدم بريدًا آخر.",
    too_many_attempts: "حاول مرة أخرى بعد قليل. تجاوزت عدد المحاولات الحد.",
    invalid_field: "بيانات غير صحيحة. تحقق من الحقول ثم أعد المحاولة.",
    concept_not_found: "لا يوجد مفهوم بهذا المعرّف.",
    collection_not_found: "لا توجد مجموعة بهذا الرقم.",
    csrf_failed: "انتهت صلاحية النموذج. أعد تحميل الصفحة وحاول مرة أخرى.",
    accounts_unavailable: "خدمة الحسابات غير متاحة مؤقتًا. حاول بعد قليل.",
    unauthorized: "سجّل الدخول أولًا.",
    forbidden_role: "هذه المساحة مخصصة لحسابات الزوار.",
    limit_reached: "بلغت الحد الأقصى المسموح. احذف بعض العناصر ثم أعد المحاولة.",
    successRedirect: "تم بنجاح. جارٍ التوجيه…",
    profileSaved: "حُفظ الاسم المعروض. جارٍ التحديث…",
    accountDeleted: "حُذف حسابك وبياناتك. وداعًا.",
    savedWorkspace: "تم الحفظ في مساحة عملك.",
    tagAdded: "أُضيف الوسم، وسيراجعه المالك قبل أن يظهر للعامة.",
    addedToCollection: "أُضيف المفهوم إلى المجموعة.",
    saved: "في مفضلتي",
    sessionExpired: "انتهت الجلسة. سجّل الدخول مرة أخرى.",
    workspaceUnavailable: "مساحة العمل غير متاحة مؤقتًا. حاول بعد قليل."
  },
  en: {
    genericError: "Something went wrong.",
    fieldPrefix: "Field {field}: ",
    invalid_credentials: "The email or password is incorrect.",
    registration_conflict: "An account could not be created with these details. Try signing in or use another email.",
    too_many_attempts: "Try again shortly. Too many attempts.",
    invalid_field: "Some fields are invalid. Check them and try again.",
    concept_not_found: "No concept exists with this code.",
    collection_not_found: "No collection exists with this number.",
    csrf_failed: "The form expired. Reload the page and try again.",
    accounts_unavailable: "Accounts are temporarily unavailable. Please try again shortly.",
    unauthorized: "Sign in first.",
    forbidden_role: "This workspace is for visitor accounts only.",
    limit_reached: "You reached the allowed limit. Remove some items and try again.",
    successRedirect: "Done. Redirecting…",
    profileSaved: "Display name saved. Refreshing…",
    accountDeleted: "Your account and data were deleted.",
    savedWorkspace: "Saved to your workspace.",
    tagAdded: "Tag added. The owner will review it before it appears publicly.",
    addedToCollection: "Concept added to the collection.",
    saved: "In my favorites",
    sessionExpired: "Your session ended. Sign in again.",
    workspaceUnavailable: "The workspace is temporarily unavailable. Please try again shortly."
  },
  fr: {
    genericError: "Une erreur est survenue.",
    fieldPrefix: "Champ {field} : ",
    invalid_credentials: "L’e-mail ou le mot de passe est incorrect.",
    registration_conflict: "Impossible de créer le compte avec ces données. Connectez-vous ou utilisez un autre e-mail.",
    too_many_attempts: "Réessayez dans un instant. Trop de tentatives.",
    invalid_field: "Certains champs sont invalides. Vérifiez-les et réessayez.",
    concept_not_found: "Aucun concept ne correspond à ce code.",
    collection_not_found: "Aucune collection ne correspond à ce numéro.",
    csrf_failed: "Le formulaire a expiré. Rechargez la page et réessayez.",
    accounts_unavailable: "Le service des comptes est temporairement indisponible. Réessayez dans un instant.",
    unauthorized: "Connectez-vous d’abord.",
    forbidden_role: "Cet espace est réservé aux comptes visiteurs.",
    limit_reached: "Vous avez atteint la limite autorisée. Supprimez quelques éléments et réessayez.",
    successRedirect: "Terminé. Redirection…",
    profileSaved: "Nom affiché enregistré. Actualisation…",
    accountDeleted: "Votre compte et vos données ont été supprimés.",
    savedWorkspace: "Enregistré dans votre espace de travail.",
    tagAdded: "Mot-clé ajouté. Le propriétaire le relira avant sa publication.",
    addedToCollection: "Concept ajouté à la collection.",
    saved: "Dans mes favoris",
    sessionExpired: "Votre session a expiré. Connectez-vous à nouveau.",
    workspaceUnavailable: "L’espace de travail est temporairement indisponible. Réessayez dans un instant."
  }
};

const pageLang = ["ar", "en", "fr"].includes(document.documentElement.lang) ? document.documentElement.lang : "ar";
const TEXT = WORKSPACE_TEXT[pageLang] ?? WORKSPACE_TEXT.ar;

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

async function requestJson(url, body, method = "POST") {
  const token = csrfToken();
  const headers = { accept: "application/json" };
  if (token) headers["x-csrf-token"] = token;
  const init = { method, headers, credentials: "same-origin" };
  if (body !== undefined) {
    headers["content-type"] = "application/json";
    init.body = JSON.stringify(body);
  }
  const response = await fetch(url, init);
  const data = await response.json().catch(() => null);
  return { status: response.status, data };
}

function describeError(data) {
  const code = data?.error?.code;
  const field = data?.error?.details?.field;
  if (code && TEXT[code]) {
    const message = TEXT[code];
    return field ? `${TEXT.fieldPrefix.replace("{field}", field)}${message}` : message;
  }
  const fallback = data?.error?.message ?? TEXT.genericError;
  return `${field ? TEXT.fieldPrefix.replace("{field}", field) : ""}${fallback}`;
}

function safeNext(value, fallback = "/account") {
  if (!value) return fallback;
  const path = String(value).trim();
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\") || /[\u0000-\u001f]/.test(path)) return fallback;
  if (/^\/(?:api|admin|login|register|logout)(?:\/|$|\?)/.test(path)) return fallback;
  return path;
}

function bindAuthForm(id, url, successTarget) {
  const form = document.getElementById(id);
  if (!form) return;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    const { status, data } = await requestJson(url, values);
    if (status >= 200 && status < 300) {
      workspaceMessage(TEXT.successRedirect);
      const nextField = form.querySelector('input[name="next"]');
      location.href = nextField ? safeNext(nextField.value, successTarget) : successTarget;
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
    const { status, data } = await requestJson("/api/account/profile", values);
    if (status === 200) {
      workspaceMessage(TEXT.profileSaved);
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
    const { status, data } = await requestJson("/api/account/delete", values);
    if (status === 200) {
      workspaceMessage(TEXT.accountDeleted);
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
    const { status, data } = await requestJson("/api/workspace/collections", values);
    if (status === 201) location.reload();
    else workspaceMessage(describeError(data), true);
  });
}

document.querySelectorAll(".inline-action").forEach((form) => {
  if (form.id === "profile-form" || form.id === "delete-account-form" || form.id === "collection-form") return;
  if (form.hasAttribute("data-rename-form") || form.hasAttribute("data-collection-add-form")) return;
  if (form.querySelector('input[name="csrf_token"]') === null) return;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const action = new URL(form.action, location.href);
    const isDelete = action.searchParams.get("_method") === "DELETE" || action.searchParams.get("_method") === "PATCH";
    if (!isDelete) return;
    const token = csrfToken();
    const response = await fetch(action.pathname, {
      method: "DELETE",
      headers: { accept: "application/json", ...(token ? { "x-csrf-token": token } : {}) },
      credentials: "same-origin"
    });
    const data = await response.json().catch(() => null);
    if (response.status >= 200 && response.status < 300) location.reload();
    else workspaceMessage(describeError(data), true);
  });
});

document.querySelectorAll("[data-rename-form]").forEach((form) => {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const id = form.dataset.collectionId;
    const input = form.querySelector('input[name="name"]');
    const name = input ? input.value.trim() : "";
    if (!id || !name) return;
    const { status, data } = await requestJson(`/api/workspace/collections/${encodeURIComponent(id)}`, { name }, "PATCH");
    if (status >= 200 && status < 300) location.reload();
    else workspaceMessage(describeError(data), true);
  });
});

document.querySelectorAll("[data-collection-add-form]").forEach((form) => {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const id = form.dataset.collectionId;
    const input = form.querySelector('input[name="concept_public_id"]');
    const publicId = input ? input.value.trim().toUpperCase() : "";
    if (!id || !publicId) return;
    const { status, data } = await requestJson(`/api/workspace/collections/${encodeURIComponent(id)}/items`, {
      concept_public_id: publicId
    });
    if (status >= 200 && status < 300) location.reload();
    else workspaceMessage(describeError(data), true);
  });
});

document.querySelectorAll("[data-workspace-form]").forEach((form) => {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    const { status, data } = await requestJson(form.action, values);
    if (status >= 200 && status < 300) {
      if (form.hasAttribute("data-tag-form")) workspaceMessage(TEXT.tagAdded);
      else workspaceMessage(TEXT.savedWorkspace);
      const button = form.querySelector('button[type="submit"]');
      if (button && form.action.endsWith("/favorites")) {
        button.textContent = button.dataset.savedLabel || TEXT.saved;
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
    if (!collectionId || !concept) return;
    const { status, data } = await requestJson(`/api/workspace/collections/${collectionId}/items`, {
      concept_public_id: concept
    });
    if (status >= 200 && status < 300) workspaceMessage(TEXT.addedToCollection);
    else workspaceMessage(describeError(data), true);
  });
});

// Public concept pages stay public and never read D1 during render. When a
// signed-in visitor opens one, this small fetch loads only that user's own
// favorite/collection state; a D1 outage leaves the page intact.
const conceptRoot = document.querySelector("[data-workspace-concept]");
const signedIn = Boolean(document.querySelector('meta[name="sal-csrf"]'));
if (conceptRoot && signedIn) {
  const conceptId = conceptRoot.getAttribute("data-workspace-concept") ?? "";
  if (conceptId) {
    fetch(`/api/workspace/concepts/${encodeURIComponent(conceptId)}`, {
      headers: { accept: "application/json" },
      credentials: "same-origin"
    })
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok || !data) {
          if (response.status === 401) workspaceMessage(TEXT.sessionExpired, true);
          else workspaceMessage(TEXT.workspaceUnavailable, true);
          return;
        }
        const favoriteButton = conceptRoot.querySelector("[data-save-button]");
        if (favoriteButton && data.favorited) {
          favoriteButton.textContent = favoriteButton.dataset.savedLabel || TEXT.saved;
          favoriteButton.disabled = true;
        }
        const select = conceptRoot.querySelector("[data-collection-select]");
        const submit = conceptRoot.querySelector("[data-collection-submit]");
        const emptyNote = conceptRoot.querySelector("[data-collection-empty]");
        if (select && Array.isArray(data.collections)) {
          const placeholder = select.options[0] ? select.options[0].textContent : "";
          select.innerHTML = "";
          if (placeholder) {
            const option = document.createElement("option");
            option.value = "";
            option.textContent = placeholder;
            select.appendChild(option);
          }
          data.collections.forEach((item) => {
            const option = document.createElement("option");
            option.value = String(item.id);
            option.textContent = `${item.name}${item.contains_concept ? " ✓" : ""}`;
            select.appendChild(option);
          });
          const hasCollections = data.collections.length > 0;
          select.disabled = !hasCollections;
          if (submit) submit.disabled = !hasCollections;
          if (emptyNote) emptyNote.hidden = hasCollections;
        }
      })
      .catch(() => workspaceMessage(TEXT.workspaceUnavailable, true));
  }
}
