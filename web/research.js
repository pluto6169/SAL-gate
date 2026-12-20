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
    } else if (action === "screening_decision") {
      var st = btn.getAttribute("data-status") || "";
      if (st === "not_relevant") return; // exclusion form handles that state
      post({ action: "screening_decision", key: btn.getAttribute("data-key"), status: st }, btn);
    }
  });

  // --- Evidence graph: click / keyboard selection with source + reason -----
  var graphEl = root.querySelector("[data-graph-json]");
  var graph = null;
  if (graphEl) { try { graph = JSON.parse(graphEl.textContent || ""); } catch (e) { graph = null; } }
  function selectGraph(kind, id) {
    if (!graph) return;
    var detail = root.querySelector("[data-graph-detail]");
    var nodes = graph.nodes || [];
    var edges = graph.edges || [];
    var nodeById = {};
    nodes.forEach(function (n) { nodeById[n.id] = n; });
    var activeNodes = {};
    var activeEdges = {};
    var item = null;
    if (kind === "node") {
      item = nodeById[id];
      if (!item) return;
      activeNodes[id] = true;
      edges.forEach(function (e) {
        if (e.from === id || e.to === id) { activeEdges[e.id] = true; activeNodes[e.from] = true; activeNodes[e.to] = true; }
      });
    } else {
      item = edges.filter(function (e) { return e.id === id; })[0];
      if (!item) return;
      activeEdges[item.id] = true; activeNodes[item.from] = true; activeNodes[item.to] = true;
    }
    var svgNodes = root.querySelectorAll("[data-graph-node]");
    for (var i = 0; i < svgNodes.length; i++) {
      var nid = svgNodes[i].getAttribute("data-graph-node");
      svgNodes[i].classList.toggle("is-active", !!activeNodes[nid]);
      svgNodes[i].classList.toggle("is-dim", !activeNodes[nid]);
    }
    var svgEdges = root.querySelectorAll("[data-graph-edge]");
    for (var j = 0; j < svgEdges.length; j++) {
      var eid = svgEdges[j].getAttribute("data-graph-edge");
      svgEdges[j].classList.toggle("is-active", !!activeEdges[eid]);
      svgEdges[j].classList.toggle("is-dim", !activeEdges[eid]);
    }
    var rows = root.querySelectorAll("[data-graph-edge-ref], [data-graph-node-ref]");
    for (var r = 0; r < rows.length; r++) {
      var el = rows[r];
      if (el.hasAttribute("data-graph-edge-ref")) el.classList.toggle("is-active", el.getAttribute("data-graph-edge-ref") === item.id && kind === "edge");
      else el.classList.toggle("is-active", el.getAttribute("data-graph-node-ref") === item.id && kind === "node");
    }
    if (!detail) return;
    detail.innerHTML = "";
    var body = document.createElement("div");
    body.className = "ws-graph-detail-body";
    var badge = document.createElement("span");
    badge.className = "badge";
    badge.textContent = kind === "node" ? item.layer_label : item.type_label;
    body.appendChild(badge);
    var h = document.createElement("h3");
    h.setAttribute("dir", "auto");
    h.textContent = kind === "node" ? item.label : (item.from_label + " → " + item.to_label);
    body.appendChild(h);
    if (kind === "node" && item.sublabel) {
      var sub = document.createElement("p");
      sub.className = "pv-hint";
      sub.setAttribute("dir", "auto");
      sub.textContent = item.sublabel;
      body.appendChild(sub);
    }
    var dl = document.createElement("dl");
    dl.className = "ws-dl";
    function addRow(label, val, dir) {
      if (!val) return;
      var dt = document.createElement("dt"); dt.textContent = label;
      var dd = document.createElement("dd"); if (dir) dd.setAttribute("dir", dir); dd.textContent = val;
      dl.appendChild(dt); dl.appendChild(dd);
    }
    if (kind === "edge") addRow(t3("العلاقة", "Edge", "Relation"), item.type_label, "auto");
    if (kind === "edge") {
      var dtFrom = document.createElement("dt"); dtFrom.textContent = t3("من", "From", "De");
      var ddFrom = document.createElement("dd");
      var btnFrom = document.createElement("button"); btnFrom.type = "button"; btnFrom.className = "ws-link-btn"; btnFrom.setAttribute("data-graph-node-ref", item.from); btnFrom.setAttribute("dir", "auto"); btnFrom.textContent = item.from_label; ddFrom.appendChild(btnFrom);
      var dtTo = document.createElement("dt"); dtTo.textContent = t3("إلى", "To", "Vers");
      var ddTo = document.createElement("dd");
      var btnTo = document.createElement("button"); btnTo.type = "button"; btnTo.className = "ws-link-btn"; btnTo.setAttribute("data-graph-node-ref", item.to); btnTo.setAttribute("dir", "auto"); btnTo.textContent = item.to_label; ddTo.appendChild(btnTo);
      dl.appendChild(dtFrom); dl.appendChild(ddFrom); dl.appendChild(dtTo); dl.appendChild(ddTo);
    }
    addRow(t3("المصدر", "Source", "Source"), item.source, "auto");
    addRow(t3("سبب الربط", "Linking reason", "Raison du lien"), item.evidence, "auto");
    body.appendChild(dl);
    if (item.href) {
      var a = document.createElement("a");
      a.className = "pv-btn-ghost";
      a.href = item.href;
      if (/^https?:/i.test(item.href)) { a.target = "_blank"; a.rel = "noopener noreferrer"; }
      a.textContent = t3("افتح العنصر", "Open item", "Ouvrir l’élément");
      body.appendChild(a);
    }
    detail.appendChild(body);
  }
  root.addEventListener("click", function (ev) {
    var t = ev.target;
    if (!t || !t.closest) return;
    var nodeEl = t.closest("[data-graph-node], [data-graph-node-ref]");
    if (nodeEl) {
      selectGraph("node", nodeEl.getAttribute("data-graph-node") || nodeEl.getAttribute("data-graph-node-ref"));
      return;
    }
    var edgeEl = t.closest("[data-graph-edge], [data-graph-edge-ref], [data-graph-edge-pick]");
    if (edgeEl) {
      selectGraph("edge", edgeEl.getAttribute("data-graph-edge") || edgeEl.getAttribute("data-graph-edge-ref") || edgeEl.getAttribute("data-graph-edge-pick"));
    }
  });
  root.addEventListener("keydown", function (ev) {
    if (ev.key !== "Enter" && ev.key !== " ") return;
    var t = ev.target;
    if (!t || !t.closest) return;
    var nodeEl = t.closest("[data-graph-node]");
    if (nodeEl) { ev.preventDefault(); selectGraph("node", nodeEl.getAttribute("data-graph-node")); }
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
    } else if (form.matches("[data-ws-exclude-form]")) {
      ev.preventDefault();
      var key = form.getAttribute("data-key") || "";
      var sel = form.querySelector("[data-ws-exclude-reason]");
      var noteInput = form.querySelector("[data-ws-exclude-note]");
      var reason = sel ? sel.value : "";
      var exNote = noteInput ? noteInput.value.trim() : "";
      if (!reason && !exNote) {
        setStatus(t3("سبب الاستبعاد مطلوب: اختر سببًا أو اكتب ملاحظة.", "An exclusion reason is required: pick one or write a note.", "Un motif d’exclusion est requis : choisissez-en un ou écrivez une note."));
        if (noteInput) noteInput.focus();
        return;
      }
      post({ action: "screening_decision", key: key, status: "not_relevant", reason: reason, note: exNote }, form.querySelector("button[type=submit]"));
    }
  });
})();
