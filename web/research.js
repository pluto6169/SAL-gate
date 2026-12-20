/* Research workspace client: sends research-memory decisions and edits to
   POST /api/research/project, then reloads the server-rendered page so the
   saved project stays the single source of truth. No external libraries. */
(function () {
  var root = document.querySelector("[data-research-workspace]");
  if (!root) return;
  var projectId = root.getAttribute("data-project") || "";
  var csrf = root.getAttribute("data-csrf") || "";
  var lang = (root.getAttribute("data-lang") || document.documentElement.lang || "ar").toLowerCase();
  function t3(ar, en, fr) { return lang === "en" ? en : lang === "fr" ? fr : ar; }
  var busy = false;
  var statusEl = null;
  function setStatus(text) {
    if (!statusEl) {
      statusEl = document.createElement("p");
      statusEl.className = "ws-status";
      statusEl.setAttribute("role", "status");
      statusEl.setAttribute("aria-live", "polite");
      root.insertBefore(statusEl, root.firstChild);
    }
    statusEl.textContent = text || "";
  }
  function post(payload, btn) {
    if (busy) return;
    busy = true;
    if (btn) btn.disabled = true;
    setStatus(t3("جارٍ الحفظ…", "Saving…", "Enregistrement…"));
    fetch("/api/research/project", {
      method: "POST",
      headers: { "content-type": "application/json", "x-csrf-token": csrf },
      body: JSON.stringify(Object.assign({ project_id: projectId, csrf_token: csrf }, payload))
    }).then(function (r) { return r.json(); }).then(function (data) {
      if (data && data.ok) {
        setStatus(t3("تم الحفظ.", "Saved.", "Enregistré."));
        location.reload();
      } else {
        busy = false;
        if (btn) btn.disabled = false;
        setStatus(t3("تعذّر الحفظ. أعد المحاولة.", "Could not save. Try again.", "Échec de l'enregistrement."));
      }
    }).catch(function () {
      busy = false;
      if (btn) btn.disabled = false;
      setStatus(t3("تعذّر الحفظ. أعد المحاولة.", "Could not save. Try again.", "Échec de l'enregistrement."));
    });
  }

  root.addEventListener("click", function (ev) {
    var btn = ev.target && ev.target.closest ? ev.target.closest("[data-ws-action]") : null;
    if (!btn || btn.tagName === "BUTTON" && btn.type === "submit") return;
    var action = btn.getAttribute("data-ws-action");
    if (action === "term_decision") {
      var pressed = btn.getAttribute("aria-pressed") === "true";
      post({ action: "term_decision", id: btn.getAttribute("data-id"), approved: pressed ? null : btn.getAttribute("data-approved") === "true" }, btn);
    } else if (action === "study_decision") {
      var isOn = btn.getAttribute("aria-pressed") === "true";
      post({ action: "study_decision", key: btn.getAttribute("data-key"), decision: isOn ? null : btn.getAttribute("data-decision") }, btn);
    }
  });

  root.addEventListener("submit", function (ev) {
    var form = ev.target;
    if (!form || !form.matches) return;
    if (form.matches("[data-ws-title-form]")) {
      ev.preventDefault();
      var input = form.querySelector("[data-ws-title-input]");
      var title = input ? input.value.trim() : "";
      if (!title) return;
      post({ action: "update_title", title: title }, form.querySelector("button"));
    } else if (form.matches("[data-ws-plan-form]")) {
      ev.preventDefault();
      var step = form.querySelector("[data-ws-plan-input]");
      var text = step ? step.value.trim() : "";
      if (!text) return;
      post({ action: "update_plan_item", id: form.getAttribute("data-id"), text: text }, form.querySelector("button"));
    } else if (form.matches("[data-ws-note-form]")) {
      ev.preventDefault();
      var note = form.querySelector("#ws-note-input");
      var value = note ? note.value.trim() : "";
      if (!value) return;
      post({ action: "add_note", text: value }, form.querySelector("button"));
    }
  });
})();
