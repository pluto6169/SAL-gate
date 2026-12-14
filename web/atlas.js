"use strict";

(function () {
  const svg = document.querySelector("[data-atlas-svg]");
  if (!svg) return;

  const panel = document.getElementById("atlas-panel");
  const panelBody = panel?.querySelector(".atlas-panel-body");
  const closeButton = panel?.querySelector(".atlas-panel-close");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function safeParse(value) {
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[character]);
  }

  function closePanel() {
    if (!panel) return;
    panel.hidden = true;
  }

  function openPanel(html) {
    if (!panel || !panelBody) return;
    panelBody.innerHTML = html;
    panel.hidden = false;
    panelBody.querySelector("a")?.focus({ preventScroll: true });
  }

  const STATE_AR = {
    draft: "مسودة",
    in_review: "قيد المراجعة",
    approved: "معتمد",
    published: "منشور",
    rejected: "مرفوض",
    archived: "مؤرشف"
  };

  function showNode(node) {
    const definition = node.definition
      ? `<p class="atlas-panel-definition" lang="${escapeHtml(node.definition_lang)}" dir="${
          node.definition_lang === "ar" ? "rtl" : "ltr"
        }">${escapeHtml(node.definition)}</p>`
      : `<p class="muted">لا يوجد تعريف منشور بهذه اللغة بعد.</p>`;
    const expand = node.expand_url
      ? `<a href="${escapeHtml(node.expand_url)}">توسيع — جلب جيران هذه العقدة</a>`
      : node.depth > 0
        ? `<span class="muted">هذه العقدة موسّعة.</span>`
        : "";
    openPanel(`
      <h2 class="atlas-panel-title" lang="${escapeHtml(node.title_lang)}" dir="${
        node.title_lang === "ar" ? "rtl" : "ltr"
      }">${escapeHtml(node.title)}</h2>
      <p class="muted"><span class="badge">${escapeHtml(node.public_id)}</span> · ${escapeHtml(
        STATE_AR[node.state] ?? node.state
      )} · ${node.degree} علاقة</p>
      ${definition}
      <p class="atlas-panel-links">
        <a href="${escapeHtml(node.url)}">افتح صفحة المفهوم</a>
        <a href="/atlas?focus=${encodeURIComponent(node.public_id)}">اجعله محورًا للأطلس</a>
        ${expand}
      </p>`);
  }

  function showEdge(edge) {
    openPanel(`
      <h2 class="atlas-panel-title">علاقة: ${escapeHtml(edge.label)}</h2>
      <p class="muted"><code>${escapeHtml(edge.type)}</code></p>
      <p>من <a href="/c/${encodeURIComponent(edge.from)}">${escapeHtml(
        edge.from_title
      )}</a> إلى <a href="/c/${encodeURIComponent(edge.to)}">${escapeHtml(edge.to_title)}</a></p>
      <p class="muted">الاتجاه من المصدر إلى الهدف كما هو مسجل في البيانات.</p>`);
  }

  svg.querySelectorAll("[data-node]").forEach((element) => {
    element.addEventListener("click", (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey) return;
      const node = safeParse(element.getAttribute("data-node"));
      if (!node) return;
      event.preventDefault();
      showNode(node);
    });
  });

  svg.querySelectorAll("[data-edge]").forEach((element) => {
    const activate = () => {
      const edge = safeParse(element.getAttribute("data-edge"));
      if (edge) showEdge(edge);
    };
    element.addEventListener("click", activate);
    element.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        activate();
      }
    });
  });


  // Nodes light in sequence once (skipped under reduced motion).
  if (!reducedMotion) {
    var atlasNodes = svg.querySelectorAll('[data-node]');
    svg.classList.add('pv-lit-in');
    var litIdx = 0;
    var litTimerAtlas = setInterval(function () {
      atlasNodes.forEach(function (el, i) { el.classList.toggle('pv-lit', i <= litIdx); });
      litIdx += 1;
      if (litIdx >= atlasNodes.length) { clearInterval(litTimerAtlas); svg.classList.remove('pv-lit-in'); }
    }, 220);
  }
  closeButton?.addEventListener("click", closePanel);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closePanel();
  });

  // Touch / pinch pan-zoom handled by pointer drag + wheel below; keyboard users tab to nodes/edges and to the expand link in the panel.
  const initial = (svg.getAttribute("viewBox") ?? "0 0 980 660").split(/\s+/).map(Number);
  let box = { x: initial[0], y: initial[1], w: initial[2], h: initial[3] };
  const base = { ...box };

  function apply() {
    svg.setAttribute("viewBox", `${box.x} ${box.y} ${box.w} ${box.h}`);
    svg.classList.toggle("is-zoomed", box.w !== base.w);
    if (reducedMotion) svg.style.transition = "none";
  }

  function zoom(factor, originX, originY) {
    const nextW = Math.min(base.w * 3, Math.max(base.w / 4, box.w * factor));
    const ratio = nextW / box.w;
    const px = originX ?? box.x + box.w / 2;
    const py = originY ?? box.y + box.h / 2;
    box = {
      x: px - (px - box.x) * ratio,
      y: py - (py - box.y) * ratio,
      w: nextW,
      h: box.h * ratio
    };
    apply();
  }

  document.querySelectorAll("[data-atlas-zoom]").forEach((button) => {
    button.addEventListener("click", () => {
      const action = button.getAttribute("data-atlas-zoom");
      if (action === "in") zoom(0.85);
      else if (action === "out") zoom(1.18);
      else {
        box = { ...base };
        apply();
      }
    });
  });

  svg.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      const rect = svg.getBoundingClientRect();
      const x = box.x + ((event.clientX - rect.left) / rect.width) * box.w;
      const y = box.y + ((event.clientY - rect.top) / rect.height) * box.h;
      zoom(event.deltaY > 0 ? 1.12 : 0.9, x, y);
    },
    { passive: false }
  );

  const pointers = new Map();
  let drag = null;
  let pinch = null;

  function pinchState() {
    const points = [...pointers.values()];
    if (points.length !== 2) return null;
    const rect = svg.getBoundingClientRect();
    const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) || 1;
    const midX = box.x + (((points[0].x + points[1].x) / 2 - rect.left) / rect.width) * box.w;
    const midY = box.y + (((points[0].y + points[1].y) / 2 - rect.top) / rect.height) * box.h;
    return { distance, midX, midY, width: box.w };
  }

  svg.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) {
      if (event.target.closest("[data-node], [data-edge]")) return;
      drag = { startX: event.clientX, startY: event.clientY, box: { ...box } };
      svg.setPointerCapture(event.pointerId);
      svg.classList.add("is-dragging");
    } else if (pointers.size === 2) {
      drag = null;
      pinch = pinchState();
      svg.classList.add("is-dragging");
    }
  });

  svg.addEventListener("pointermove", (event) => {
    if (!pointers.has(event.pointerId)) return;
    const previous = pointers.get(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinch && pointers.size === 2) {
      const current = pinchState();
      if (current) {
        const ratio = pinch.distance / current.distance;
        zoom(ratio, current.midX, current.midY);
      }
      return;
    }
    if (!drag || !previous) return;
    const rect = svg.getBoundingClientRect();
    box.x = drag.box.x - ((event.clientX - drag.startX) / rect.width) * drag.box.w;
    box.y = drag.box.y - ((event.clientY - drag.startY) / rect.height) * drag.box.h;
    apply();
  });

  const endPointer = (event) => {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 0) {
      drag = null;
      svg.classList.remove("is-dragging");
    }
  };
  svg.addEventListener("pointerup", endPointer);
  svg.addEventListener("pointercancel", endPointer);
})();
