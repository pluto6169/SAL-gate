"use strict";
// Simplified atlas: list/map view switch (list first on mobile) and instant
// search filtering over the rendered list + SVG nodes. No pan/zoom, no graph
// library, no CDN. Without this script both the list and the map are visible.
(function () {
  var root = document.querySelector("[data-atlas]");
  if (!root) return;

  // --- list / map views (progressive enhancement) ---
  var tabs = Array.prototype.slice.call(root.querySelectorAll("[data-atlas-view]"));
  var mobile = window.matchMedia("(max-width: 720px)");

  function setView(view) {
    root.classList.toggle("atlas-view-list", view === "list");
    root.classList.toggle("atlas-view-map", view === "map");
    tabs.forEach(function (tab) {
      tab.setAttribute("aria-pressed", String(tab.getAttribute("data-atlas-view") === view));
    });
  }

  tabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
      setView(tab.getAttribute("data-atlas-view"));
    });
  });

  // Start with the list on mobile, the map on wider screens.
  root.classList.add("atlas-enhanced");
  setView(mobile.matches ? "list" : "map");
  if (mobile.addEventListener) {
    mobile.addEventListener("change", function () {
      if (!root.getAttribute("data-view-manual")) setView(mobile.matches ? "list" : "map");
    });
  }
  tabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
      root.setAttribute("data-view-manual", "1");
    });
  });

  // --- instant search: filter list + dim/highlight map nodes ---
  var input = root.querySelector("[data-atlas-search]");
  var countEl = root.querySelector("[data-atlas-count]");
  var clearEl = root.querySelector("[data-atlas-clear]");
  var zeroEl = root.querySelector("[data-atlas-zero]");
  var svg = root.querySelector("[data-atlas-svg]");
  var nodeEls = svg ? Array.prototype.slice.call(svg.querySelectorAll("[data-node-id]")) : [];
  var itemEls = Array.prototype.slice.call(root.querySelectorAll("[data-node-item]"));
  var groupEls = Array.prototype.slice.call(root.querySelectorAll("[data-atlas-group]"));
  var countTpl = root.getAttribute("data-count-tpl") || "{n}";
  var summaryTpl = root.getAttribute("data-summary-tpl") || "{shown} / {total}";
  var zeroText = root.getAttribute("data-zero-text") || "";
  var total = root.getAttribute("data-total") || "0";
  var shown = root.getAttribute("data-shown") || "0";
  var groups = root.getAttribute("data-groups") || "0";

  function norm(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/[\u064B-\u0652\u0640]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .replace(/\s+/g, " ")
      .trim();
  }

  function applyFilter() {
    var q = norm(input ? input.value : "");
    var hits = 0;
    nodeEls.forEach(function (el) {
      var isFocus = el.getAttribute("data-node-focus") === "1";
      if (!q) {
        el.classList.remove("is-hit", "is-dim");
        return;
      }
      var match = norm(el.getAttribute("data-search")).indexOf(q) >= 0;
      el.classList.toggle("is-hit", match);
      if (isFocus) {
        el.classList.remove("is-dim");
        return;
      }
      el.classList.toggle("is-dim", !match);
      if (match) hits += 1;
    });
    itemEls.forEach(function (el) {
      var match = !q || norm(el.getAttribute("data-search")).indexOf(q) >= 0;
      if (match) el.removeAttribute("hidden");
      else el.setAttribute("hidden", "");
      el.classList.toggle("is-hit", Boolean(q && match));
    });
    groupEls.forEach(function (group) {
      var hide = Boolean(q) && !group.querySelector("[data-node-item]:not([hidden])");
      if (hide) group.setAttribute("hidden", "");
      else group.removeAttribute("hidden");
    });
    if (countEl) {
      if (q) countEl.textContent = countTpl.replace("{n}", String(hits));
      else {
        countEl.textContent = summaryTpl
          .replace("{shown}", String(shown))
          .replace("{total}", String(total))
          .replace("{groups}", String(groups));
      }
    }
    if (zeroEl) zeroEl.hidden = !(q && hits === 0);
    if (clearEl) clearEl.hidden = !q;
  }

  if (input) {
    input.addEventListener("input", applyFilter);
    input.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && input.value) {
        event.preventDefault();
        input.value = "";
        applyFilter();
      } else if (event.key === "ArrowDown") {
        var first = itemEls.filter(function (el) { return !el.hasAttribute("hidden"); })[0];
        var link = first ? first.querySelector("a") : null;
        if (link) {
          event.preventDefault();
          link.focus();
        }
      }
    });
    applyFilter();
  }
  if (clearEl) {
    clearEl.addEventListener("click", function (event) {
      if (!input) return;
      event.preventDefault();
      input.value = "";
      applyFilter();
      input.focus();
    });
  }
  // "/" jumps to the search field, like the rest of the site.
  document.addEventListener("keydown", function (event) {
    if (event.key !== "/" || !input) return;
    var tag = (event.target && event.target.tagName) || "";
    if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
    event.preventDefault();
    input.focus();
  });
})();
