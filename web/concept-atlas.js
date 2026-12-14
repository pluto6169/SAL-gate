"use strict";
/* Concept-page atlas preview: neighbours only (max 40 nodes), relation colours
   from the --rel-* CSS tokens so both themes keep working. No CDN. */
(function () {
  const mount = document.getElementById("atlas-preview-cy");
  if (!mount) return;
  if (typeof window.cytoscape !== "function") return;

  let data = null;
  try { data = JSON.parse(mount.getAttribute("data-preview") || "{}"); } catch (e) { data = null; }
  if (!data || !Array.isArray(data.nodes) || !data.nodes.length) return;

  function tokenVar(name) {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || "#9e9585";
  }
  function relColor(type) {
    const map = {
      broader: "--rel-broader", narrower: "--rel-narrower", related: "--rel-related",
      exact_match: "--rel-exact-match", close_match: "--rel-close-match",
      part_of: "--rel-part-of", used_in: "--rel-used-in", supports: "--rel-supports",
      precedes: "--rel-precedes", translation_of: "--rel-translation-of"
    };
    return tokenVar(map[type] || "--rel-default");
  }

  function build() {
    const nodes = data.nodes.slice(0, 40).map((n) => ({
      data: {
        id: n.id,
        label: String(n.label || n.id).slice(0, 28),
        isFocus: n.focus ? 1 : 0,
        color: n.focus ? tokenVar("--accent") : relColor(n.type),
        bg: n.focus ? tokenVar("--accent") : tokenVar("--surface-2")
      }
    }));
    const ids = new Set(nodes.map((n) => n.data.id));
    const edges = (data.edges || [])
      .filter((e) => ids.has(e.source) && ids.has(e.target))
      .slice(0, 60)
      .map((e) => ({
        data: { id: e.id, source: e.source, target: e.target, color: relColor(e.type) }
      }));

    if (mount._cy) { try { mount._cy.destroy(); } catch (e) {} }
    const cy = window.cytoscape({
      container: mount,
      elements: nodes.concat(edges),
      style: [
        { selector: "node", style: {
          label: "data(label)", "font-size": 9, color: tokenVar("--text"),
          "background-color": "data(bg)", "border-width": 2, "border-color": "data(color)",
          width: 26, height: 26, "text-wrap": "ellipsis", "text-max-width": 64,
          "text-valign": "bottom", "text-margin-y": 3
        } },
        { selector: "node[isFocus = 1]", style: { width: 38, height: 38, "font-size": 10 } },
        { selector: "edge", style: {
          width: 2, "line-color": "data(color)", "target-arrow-color": "data(color)",
          "target-arrow-shape": "triangle", "curve-style": "bezier"
        } }
      ],
      layout: nodes.length > 1 ? { name: "cose", animate: false, fit: true, padding: 12 } : { name: "preset", fit: true, padding: 12 },
      userZoomingEnabled: true,
      userPanningEnabled: true,
      boxSelectionEnabled: false,
      autoungrabify: true
    });
    mount._cy = cy;
    cy.on("tap", "node", (evt) => {
      const id = evt.target.id();
      if (id) location.href = "/c/" + encodeURIComponent(id);
    });
    // Re-resolve token colours when the theme flips.
    if (!mount._obs) {
      mount._obs = new MutationObserver(() => { try { build(); } catch (e) {} });
      mount._obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    }
  }

  // Cytoscape needs a sized container; it is styled in CSS (height set there).
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", build);
  } else {
    build();
  }
})();
