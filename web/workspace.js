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
    workspaceUnavailable: "مساحة العمل غير متاحة مؤقتًا. حاول بعد قليل.",
    invalid_token: "الرابط غير صالح أو انتهت صلاحيته. اطلب رابطًا جديدًا.",
    too_many_requests: "طلبات كثيرة. حاول مرة أخرى بعد قليل.",
    forgotUnified: "إن كان هذا البريد مسجلًا لدينا فسيصلك رابط لتعيين كلمة مرور جديدة. تحقق من بريدك.",
    resetSuccess: "تم تعيين كلمة المرور. جارٍ تحويلك لتسجيل الدخول…",
    resetMismatch: "كلمتا المرور غير متطابقتين.",
    verificationSent: "إن كان الإرسال مفعّلًا، فسيصلك رابط التحقق خلال دقائق.",
    emailDisabledNotice: "إرسال البريد غير مفعّل حاليًا. ستعمل الصفحة، لكن لن تصل الرسائل حتى يضيف المشرف مفتاح مزوّد البريد.",
    emailDeliveryFailed: "تعذّر إرسال الرسالة الآن. حاول بعد قليل.",
    emailAlreadyVerified: "بريدك مؤكد بالفعل.",
    changeRequestSent: "أُرسل طلب التغيير بحالة pending للمراجعة، ولم يُنشر.",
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
    workspaceUnavailable: "The workspace is temporarily unavailable. Please try again shortly.",
    invalid_token: "The link is invalid or expired. Request a new one.",
    too_many_requests: "Too many requests. Try again shortly.",
    forgotUnified: "If this email belongs to an account, you will receive a link to choose a new password. Check your inbox.",
    resetSuccess: "Your password is saved. Taking you to sign in…",
    resetMismatch: "The passwords do not match.",
    verificationSent: "If delivery is enabled, a confirmation link will arrive within minutes.",
    emailDisabledNotice: "Email delivery is not enabled right now. Pages work, but messages will not arrive until the owner adds an email provider key.",
    emailDeliveryFailed: "The message could not be sent now. Try again shortly.",
    emailAlreadyVerified: "Your email is already confirmed.",
    changeRequestSent: "Your change request is pending review and was not published.",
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
    workspaceUnavailable: "L’espace de travail est temporairement indisponible. Réessayez dans un instant.",
    invalid_token: "Le lien est invalide ou expiré. Demandez-en un nouveau.",
    too_many_requests: "Trop de demandes. Réessayez dans un instant.",
    forgotUnified: "Si cet e-mail correspond à un compte, vous recevrez un lien pour choisir un nouveau mot de passe. Vérifiez votre boîte.",
    resetSuccess: "Votre mot de passe est enregistré. Redirection vers la connexion…",
    resetMismatch: "Les mots de passe ne correspondent pas.",
    verificationSent: "Si l’envoi est activé, un lien de confirmation arrivera dans quelques minutes.",
    emailDisabledNotice: "L’envoi d’e-mails n’est pas activé pour l’instant. Les pages fonctionnent, mais les messages n’arriveront pas avant l’ajout de la clé du fournisseur par l’administrateur.",
    emailDeliveryFailed: "Le message n’a pas pu être envoyé pour l’instant. Réessayez dans un instant.",
    emailAlreadyVerified: "Votre e-mail est déjà confirmé.",
    changeRequestSent: "Votre demande de correction est en attente de révision et n’a pas été publiée.",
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
  const nodes = document.querySelectorAll("#account-message, [data-workspace-message], [data-verify-email-message]");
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

const forgotForm = document.getElementById("forgot-form");
if (forgotForm) {
  forgotForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(forgotForm).entries());
    const { status, data } = await requestJson("/api/auth/forgot", values);
    if (status === 200) workspaceMessage(TEXT.forgotUnified);
    else if (status === 429) workspaceMessage(TEXT.too_many_requests, true);
    else workspaceMessage(describeError(data), true);
  });
}

const resetForm = document.getElementById("reset-form");
if (resetForm) {
  resetForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(resetForm).entries());
    if (values.password !== values.password_confirm) {
      workspaceMessage(TEXT.resetMismatch, true);
      return;
    }
    const { status, data } = await requestJson("/api/auth/reset", {
      token: values.token,
      password: values.password,
      csrf_token: values.csrf_token
    });
    if (status === 200) {
      workspaceMessage(TEXT.resetSuccess);
      location.href = "/login?reset=1";
    } else {
      workspaceMessage(describeError(data), true);
    }
  });
}

const verifyEmailForm = document.getElementById("verify-email-form");
if (verifyEmailForm) {
  verifyEmailForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const { status, data } = await requestJson("/api/account/verify-email/request", {});
    if (status === 200) {
      if (data?.already_verified) workspaceMessage(TEXT.emailAlreadyVerified);
      else if (data?.delivery === "disabled") workspaceMessage(TEXT.emailDisabledNotice, true);
      else if (data?.delivery === "failed") workspaceMessage(TEXT.emailDeliveryFailed, true);
      else workspaceMessage(TEXT.verificationSent);
    } else if (status === 429) workspaceMessage(TEXT.too_many_requests, true);
    else workspaceMessage(describeError(data), true);
  });
}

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

document.querySelectorAll("[data-change-request-form]").forEach((form) => {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    const { status, data } = await requestJson("/api/change-requests", {
      concept_public_id: values.concept_public_id,
      field: values.field,
      details: values.details
    });
    if (status >= 200 && status < 300) {
      workspaceMessage(TEXT.changeRequestSent);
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
