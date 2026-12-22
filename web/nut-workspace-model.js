/* «نوت» / Nut — user workspace layer model (no DOM, no network, no libraries).
   Separate from the approved SAL Gate catalogue: user items and relations live
   only in localStorage under one key. Pure functions make the layer ready for
   a server-backed store later without changing the data shape. */
(function (global) {
  "use strict";

  var STORAGE_KEY = "sal-not-workspace-v1";
  var VERSION = 1;
  var ITEM_TYPES = ["concept", "idea", "question", "source", "note"];
  var REL_TYPES = ["related", "broader", "narrower", "part-of", "supports", "conflicts"];
  var REL_STATUSES = ["documented", "inference", "hypothesis", "proposed"];
  var CONCEPT_RE = /^SAL-CON-[0-9]{6}$/;

  function nowIso() { return new Date().toISOString(); }
  function text(value, max) {
    return typeof value === "string" ? value.trim().slice(0, max) : "";
  }
  function pad6(n) {
    var s = String(n);
    while (s.length < 6) s = "0" + s;
    return s;
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function normRa(a) { a = a % 360; return a < 0 ? a + 360 : a; }

  function emptyWorkspace() {
    return { version: VERSION, project: { name: "", description: "" }, items: [], relations: [] };
  }

  function nextId(list, prefix) {
    var max = 0;
    for (var i = 0; i < list.length; i++) {
      var id = list[i] && list[i].id;
      if (typeof id !== "string" || id.indexOf(prefix) !== 0) continue;
      var n = parseInt(id.slice(prefix.length), 10);
      if (isFinite(n) && n > max) max = n;
    }
    return prefix + pad6(max + 1);
  }

  // New items appear around the middle of the sky (RA 180, Dec 0) on a golden
  // spiral so they never sit on top of each other.
  function positionFor(index) {
    var n = Math.max(0, index | 0);
    var angle = n * 2.399963229728653;
    var r = 5 + 3.6 * Math.sqrt(n);
    var ra = normRa(180 + Math.cos(angle) * r * 1.35);
    var dec = clamp(-Math.sin(angle) * r, -70, 70);
    return { ra: Math.round(ra * 100) / 100, dec: Math.round(dec * 100) / 100 };
  }

  function positionOf(value, index) {
    if (value && typeof value === "object" && isFinite(value.ra) && isFinite(value.dec)) {
      return {
        ra: Math.round(normRa(Number(value.ra)) * 100) / 100,
        dec: Math.round(clamp(Number(value.dec), -90, 90) * 100) / 100
      };
    }
    return positionFor(index);
  }

  function normalize(raw) {
    var out = emptyWorkspace();
    if (!raw || typeof raw !== "object") return out;
    if (raw.project && typeof raw.project === "object") {
      out.project.name = text(raw.project.name, 120);
      out.project.description = text(raw.project.description, 500);
    }
    var seenItems = {};
    var list = Array.isArray(raw.items) ? raw.items : [];
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      if (!it || typeof it !== "object") continue;
      var type = String(it.type || "");
      if (ITEM_TYPES.indexOf(type) < 0) continue;
      var title = text(it.title, 160);
      if (!title) continue;
      var id = typeof it.id === "string" && it.id ? it.id : nextId(out.items, "USR-");
      if (seenItems[id]) id = nextId(out.items, "USR-");
      var item = {
        id: id,
        type: type,
        title: title,
        description: text(it.description, 1000),
        position: positionOf(it.position, out.items.length),
        createdAt: typeof it.createdAt === "string" && it.createdAt ? it.createdAt : nowIso(),
        updatedAt: typeof it.updatedAt === "string" && it.updatedAt ? it.updatedAt : nowIso()
      };
      if (type === "concept") {
        var code = String(it.conceptId || "").trim().toUpperCase();
        if (!CONCEPT_RE.test(code)) continue;
        item.conceptId = code;
      }
      out.items.push(item);
      seenItems[id] = true;
    }
    var seenRels = {};
    var rels = Array.isArray(raw.relations) ? raw.relations : [];
    var itemIds = seenItems;
    for (var r = 0; r < rels.length; r++) {
      var rel = rels[r];
      if (!rel || typeof rel !== "object") continue;
      var from = String(rel.from || "");
      var to = String(rel.to || "");
      if (from === to || !itemIds[from] || !itemIds[to]) continue;
      var relType = String(rel.type || "");
      var status = String(rel.status || "");
      if (REL_TYPES.indexOf(relType) < 0) continue;
      if (REL_STATUSES.indexOf(status) < 0) continue;
      var rid = typeof rel.id === "string" && rel.id ? rel.id : nextId(out.relations, "UREL-");
      if (seenRels[rid]) rid = nextId(out.relations, "UREL-");
      out.relations.push({
        id: rid,
        from: from,
        to: to,
        type: relType,
        status: status,
        createdAt: typeof rel.createdAt === "string" && rel.createdAt ? rel.createdAt : nowIso(),
        updatedAt: typeof rel.updatedAt === "string" && rel.updatedAt ? rel.updatedAt : nowIso()
      });
      seenRels[rid] = true;
    }
    out.version = VERSION;
    return out;
  }

  function load(storage) {
    if (!storage || typeof storage.getItem !== "function") return emptyWorkspace();
    try {
      var raw = storage.getItem(STORAGE_KEY);
      if (!raw) return emptyWorkspace();
      return normalize(JSON.parse(raw));
    } catch (e) {
      return emptyWorkspace();
    }
  }

  function save(storage, ws) {
    if (!storage || typeof storage.setItem !== "function") throw new Error("storage_unavailable");
    if (!ws || typeof ws !== "object") throw new Error("invalid_workspace");
    ws.version = VERSION;
    if (!ws.project || typeof ws.project !== "object") ws.project = { name: "", description: "" };
    if (!Array.isArray(ws.items)) ws.items = [];
    if (!Array.isArray(ws.relations)) ws.relations = [];
    storage.setItem(STORAGE_KEY, JSON.stringify(ws));
    return ws;
  }

  function findItem(ws, id) {
    if (!ws || !Array.isArray(ws.items)) return null;
    for (var i = 0; i < ws.items.length; i++) if (ws.items[i].id === id) return ws.items[i];
    return null;
  }

  function addItem(ws, input) {
    if (!ws || typeof ws !== "object" || !Array.isArray(ws.items) || !Array.isArray(ws.relations)) throw new Error("invalid_workspace");
    input = input || {};
    var type = String(input.type || "");
    if (ITEM_TYPES.indexOf(type) < 0) throw new Error("invalid_type");
    var title = text(input.title, 160);
    if (!title) throw new Error("title_required");
    var item = {
      id: nextId(ws.items, "USR-"),
      type: type,
      title: title,
      description: text(input.description, 1000),
      position: positionFor(ws.items.length),
      createdAt: nowIso(),
      updatedAt: nowIso()
    };
    if (type === "concept") {
      var code = String(input.conceptId || "").trim().toUpperCase();
      if (!CONCEPT_RE.test(code)) throw new Error("invalid_concept");
      item.conceptId = code;
    }
    ws.items.push(item);
    return item;
  }

  function updateItem(ws, id, patch) {
    var item = findItem(ws, id);
    if (!item) throw new Error("item_not_found");
    patch = patch || {};
    var type = patch.type !== undefined ? String(patch.type) : item.type;
    if (ITEM_TYPES.indexOf(type) < 0) throw new Error("invalid_type");
    var title = patch.title !== undefined ? text(patch.title, 160) : item.title;
    if (!title) throw new Error("title_required");
    var description = patch.description !== undefined ? text(patch.description, 1000) : item.description;
    if (type === "concept") {
      var code = String(patch.conceptId !== undefined ? patch.conceptId : (item.conceptId || "")).trim().toUpperCase();
      if (!CONCEPT_RE.test(code)) throw new Error("invalid_concept");
      item.conceptId = code;
    } else {
      delete item.conceptId;
    }
    item.type = type;
    item.title = title;
    item.description = description;
    item.updatedAt = nowIso();
    return item;
  }

  // Deleting an item always removes every relation attached to it.
  function deleteItem(ws, id) {
    if (!ws || !Array.isArray(ws.items) || !Array.isArray(ws.relations)) throw new Error("invalid_workspace");
    var idx = -1;
    for (var i = 0; i < ws.items.length; i++) if (ws.items[i].id === id) { idx = i; break; }
    if (idx < 0) throw new Error("item_not_found");
    var item = ws.items.splice(idx, 1)[0];
    var kept = [], removed = 0;
    for (var r = 0; r < ws.relations.length; r++) {
      var rel = ws.relations[r];
      if (rel.from === id || rel.to === id) removed++;
      else kept.push(rel);
    }
    ws.relations = kept;
    return { item: item, removedRelations: removed };
  }

  function addRelation(ws, input) {
    if (!ws || typeof ws !== "object" || !Array.isArray(ws.items) || !Array.isArray(ws.relations)) throw new Error("invalid_workspace");
    input = input || {};
    var from = String(input.from || "");
    var to = String(input.to || "");
    if (!findItem(ws, from) || !findItem(ws, to)) throw new Error("item_not_found");
    if (from === to) throw new Error("same_item");
    var type = String(input.type || "");
    if (REL_TYPES.indexOf(type) < 0) throw new Error("invalid_relation_type");
    var status = String(input.status || "proposed");
    if (REL_STATUSES.indexOf(status) < 0) throw new Error("invalid_status");
    for (var i = 0; i < ws.relations.length; i++) {
      var ex = ws.relations[i];
      if (ex.from === from && ex.to === to && ex.type === type) throw new Error("duplicate_relation");
    }
    var rel = {
      id: nextId(ws.relations, "UREL-"),
      from: from,
      to: to,
      type: type,
      status: status,
      createdAt: nowIso(),
      updatedAt: nowIso()
    };
    ws.relations.push(rel);
    return rel;
  }

  function deleteRelation(ws, id) {
    if (!ws || !Array.isArray(ws.relations)) return false;
    for (var i = 0; i < ws.relations.length; i++) {
      if (ws.relations[i].id === id) {
        ws.relations.splice(i, 1);
        return true;
      }
    }
    return false;
  }

  function setProject(ws, name, description) {
    if (!ws || typeof ws !== "object") throw new Error("invalid_workspace");
    if (!ws.project || typeof ws.project !== "object") ws.project = { name: "", description: "" };
    ws.project.name = text(name, 120);
    ws.project.description = text(description, 500);
    return ws.project;
  }

  global.SAL_NUT_WORKSPACE = {
    STORAGE_KEY: STORAGE_KEY,
    VERSION: VERSION,
    ITEM_TYPES: ITEM_TYPES,
    REL_TYPES: REL_TYPES,
    REL_STATUSES: REL_STATUSES,
    CONCEPT_RE: CONCEPT_RE,
    emptyWorkspace: emptyWorkspace,
    normalize: normalize,
    load: load,
    save: save,
    findItem: findItem,
    addItem: addItem,
    updateItem: updateItem,
    deleteItem: deleteItem,
    addRelation: addRelation,
    deleteRelation: deleteRelation,
    setProject: setProject,
    positionFor: positionFor
  };
})(typeof window !== "undefined" ? window : this);
