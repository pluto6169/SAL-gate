/* «نوت» / Nut — user workspace layer model (no DOM, no network, no libraries).
   Separate from the approved SAL Gate catalogue: user items, relations, notes
   and the research draft live only in localStorage under one key. Pure
   functions make the layer ready for a server-backed store later. */
(function (global) {
  "use strict";

  var STORAGE_KEY = "sal-not-workspace-v1";
  var VERSION = 2;
  var ITEM_TYPES = ["concept", "idea", "question", "source", "note"];
  var REL_TYPES = ["related", "broader", "narrower", "part-of", "supports", "conflicts"];
  var REL_STATUSES = ["documented", "inference", "hypothesis", "proposed"];
  var CONCEPT_RE = /^SAL-CON-[0-9]{6}$/;
  var SOURCE_ID_RE = /^SAL-SRC-[0-9]{6}$/;
  var NOTE_MAX = 20000;
  var DRAFT_MAX = 50000;
  var CITE_TEXT_MAX = 3000;
  var GROUP_NAME_MAX = 80;
  var GROUP_MAX = 60;
  var GROUP_MAX_ITEMS = 120;

  function nowIso() { return new Date().toISOString(); }
  function text(value, max) {
    return typeof value === "string" ? value.trim().slice(0, max) : "";
  }
  // Long free text (notes, draft) keeps its whitespace and line breaks.
  function longText(value, max) {
    return typeof value === "string" ? value.slice(0, max) : "";
  }
  function pad6(n) {
    var s = String(n);
    while (s.length < 6) s = "0" + s;
    return s;
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function normRa(a) { a = a % 360; return a < 0 ? a + 360 : a; }

  function emptyWorkspace() {
    return {
      version: VERSION,
      project: { name: "", description: "" },
      items: [],
      relations: [],
      groups: [],
      updatedAt: "",
      draft: { name: "", text: "", citations: [] }
    };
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

  function citationLists(ws) {
    var lists = [];
    if (ws && Array.isArray(ws.items)) {
      for (var i = 0; i < ws.items.length; i++) {
        if (ws.items[i] && Array.isArray(ws.items[i].citations)) lists.push(ws.items[i].citations);
      }
    }
    if (ws && ws.draft && Array.isArray(ws.draft.citations)) lists.push(ws.draft.citations);
    return lists;
  }

  function nextCitationId(ws) {
    var max = 0;
    var lists = citationLists(ws);
    for (var l = 0; l < lists.length; l++) {
      for (var i = 0; i < lists[l].length; i++) {
        var id = lists[l][i] && lists[l][i].id;
        if (typeof id !== "string" || id.indexOf("CIT-") !== 0) continue;
        var n = parseInt(id.slice(4), 10);
        if (isFinite(n) && n > max) max = n;
      }
    }
    return "CIT-" + pad6(max + 1);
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

  function normalizeCitation(raw) {
    if (!raw || typeof raw !== "object") return null;
    var sourceId = String(raw.sourceId || "").trim().toUpperCase();
    if (!SOURCE_ID_RE.test(sourceId)) return null;
    var citedText = longText(raw.text, CITE_TEXT_MAX).trim();
    if (!citedText) return null;
    var citedLang = raw.lang === "en" || raw.lang === "fr" ? raw.lang : "ar";
    return {
      id: typeof raw.id === "string" && raw.id ? raw.id : "",
      sourceId: sourceId,
      title: text(raw.title, 300) || sourceId,
      author: text(raw.author, 240),
      year: raw.year == null ? "" : String(raw.year).slice(0, 12),
      publisher: text(raw.publisher, 240),
      url: text(raw.url, 500),
      text: citedText,
      lang: citedLang,
      insertedAt: typeof raw.insertedAt === "string" && raw.insertedAt ? raw.insertedAt : nowIso()
    };
  }

  // Accepts v1 and v2 payloads. v1 data is upgraded in place: items keep all
  // their fields and gain empty notes/citations; the workspace gains a draft.
  function normalize(raw) {
    var out = emptyWorkspace();
    if (!raw || typeof raw !== "object") return out;
    if (raw.project && typeof raw.project === "object") {
      out.project.name = text(raw.project.name, 120);
      out.project.description = text(raw.project.description, 500);
    }
    var seenItems = {};
    var seenCites = {};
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
        notes: longText(it.notes, NOTE_MAX),
        citations: [],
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
      var rawItemCites = Array.isArray(it.citations) ? it.citations : [];
      for (var c = 0; c < rawItemCites.length; c++) {
        var cite = normalizeCitation(rawItemCites[c]);
        if (!cite) continue;
        if (!cite.id || seenCites[cite.id]) cite.id = nextCitationId(out);
        seenCites[cite.id] = true;
        item.citations.push(cite);
      }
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
    // User constellations (groups): valid item ids only, at most GROUP_MAX groups.
    var seenGroups = {};
    var rawGroups = Array.isArray(raw.groups) ? raw.groups : [];
    for (var g = 0; g < rawGroups.length && out.groups.length < GROUP_MAX; g++) {
      var grp = rawGroups[g];
      if (!grp || typeof grp !== "object") continue;
      var gname = text(grp.name, GROUP_NAME_MAX);
      if (!gname) continue;
      var gid = typeof grp.id === "string" && grp.id ? grp.id : nextId(out.groups, "UGRP-");
      if (seenGroups[gid]) continue;
      var members = [], seenMembers = {};
      var rawMembers = Array.isArray(grp.itemIds) ? grp.itemIds : [];
      for (var m = 0; m < rawMembers.length && members.length < GROUP_MAX_ITEMS; m++) {
        var mid = String(rawMembers[m] || "");
        if (!itemIds[mid] || seenMembers[mid]) continue;
        seenMembers[mid] = true;
        members.push(mid);
      }
      out.groups.push({
        id: gid,
        name: gname,
        itemIds: members,
        createdAt: typeof grp.createdAt === "string" && grp.createdAt ? grp.createdAt : nowIso(),
        updatedAt: typeof grp.updatedAt === "string" && grp.updatedAt ? grp.updatedAt : nowIso()
      });
      seenGroups[gid] = true;
    }
    if (typeof raw.updatedAt === "string") out.updatedAt = raw.updatedAt.slice(0, 40);
    if (raw.draft && typeof raw.draft === "object") {
      out.draft.name = text(raw.draft.name, 160);
      out.draft.text = longText(raw.draft.text, DRAFT_MAX);
      var rawDraftCites = Array.isArray(raw.draft.citations) ? raw.draft.citations : [];
      for (var dc = 0; dc < rawDraftCites.length; dc++) {
        var dcite = normalizeCitation(rawDraftCites[dc]);
        if (!dcite) continue;
        if (!dcite.id || seenCites[dcite.id]) dcite.id = nextCitationId(out);
        seenCites[dcite.id] = true;
        out.draft.citations.push(dcite);
      }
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
    if (!Array.isArray(ws.groups)) ws.groups = [];
    if (!ws.draft || typeof ws.draft !== "object") ws.draft = { name: "", text: "", citations: [] };
    if (!Array.isArray(ws.draft.citations)) ws.draft.citations = [];
    for (var i = 0; i < ws.items.length; i++) {
      if (!Array.isArray(ws.items[i].citations)) ws.items[i].citations = [];
      if (typeof ws.items[i].notes !== "string") ws.items[i].notes = "";
    }
    for (var gi = 0; gi < ws.groups.length; gi++) {
      if (!Array.isArray(ws.groups[gi].itemIds)) ws.groups[gi].itemIds = [];
    }
    ws.updatedAt = nowIso();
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
      notes: "",
      citations: [],
      position: positionOf(input.position, ws.items.length),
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
    if (!Array.isArray(item.citations)) item.citations = [];
    if (typeof item.notes !== "string") item.notes = "";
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
    var removedFromGroups = 0;
    if (Array.isArray(ws.groups)) {
      for (var g = 0; g < ws.groups.length; g++) {
        var grp = ws.groups[g];
        if (!grp || !Array.isArray(grp.itemIds)) continue;
        var before = grp.itemIds.length;
        grp.itemIds = grp.itemIds.filter(function (x) { return x !== id; });
        removedFromGroups += before - grp.itemIds.length;
      }
    }
    return { item: item, removedRelations: removed, removedFromGroups: removedFromGroups };
  }

  // ---- user constellations (groups) ----
  function ensureGroups(ws) {
    if (!ws || typeof ws !== "object") throw new Error("invalid_workspace");
    if (!Array.isArray(ws.groups)) ws.groups = [];
    return ws.groups;
  }
  function findGroup(ws, id) {
    if (!ws || !Array.isArray(ws.groups)) return null;
    for (var i = 0; i < ws.groups.length; i++) if (ws.groups[i].id === id) return ws.groups[i];
    return null;
  }
  function addGroup(ws, name) {
    var groups = ensureGroups(ws);
    if (groups.length >= GROUP_MAX) throw new Error("group_limit");
    var clean = text(name, GROUP_NAME_MAX);
    if (!clean) throw new Error("group_name_required");
    for (var i = 0; i < groups.length; i++) {
      if (groups[i].name.toLowerCase() === clean.toLowerCase()) throw new Error("duplicate_group");
    }
    var grp = { id: nextId(groups, "UGRP-"), name: clean, itemIds: [], createdAt: nowIso(), updatedAt: nowIso() };
    groups.push(grp);
    return grp;
  }
  function renameGroup(ws, id, name) {
    var grp = findGroup(ws, id);
    if (!grp) throw new Error("group_not_found");
    var clean = text(name, GROUP_NAME_MAX);
    if (!clean) throw new Error("group_name_required");
    for (var i = 0; i < ws.groups.length; i++) {
      if (ws.groups[i].id !== id && ws.groups[i].name.toLowerCase() === clean.toLowerCase()) throw new Error("duplicate_group");
    }
    grp.name = clean;
    grp.updatedAt = nowIso();
    return grp;
  }
  function deleteGroup(ws, id) {
    var groups = ensureGroups(ws);
    for (var i = 0; i < groups.length; i++) {
      if (groups[i].id === id) { groups.splice(i, 1); return true; }
    }
    return false;
  }
  function addGroupItem(ws, groupId, itemId) {
    var grp = findGroup(ws, groupId);
    if (!grp) throw new Error("group_not_found");
    if (!findItem(ws, itemId)) throw new Error("item_not_found");
    if (!Array.isArray(grp.itemIds)) grp.itemIds = [];
    if (grp.itemIds.indexOf(itemId) >= 0) throw new Error("already_in_group");
    if (grp.itemIds.length >= GROUP_MAX_ITEMS) throw new Error("group_full");
    grp.itemIds.push(itemId);
    grp.updatedAt = nowIso();
    return grp;
  }
  function removeGroupItem(ws, groupId, itemId) {
    var grp = findGroup(ws, groupId);
    if (!grp || !Array.isArray(grp.itemIds)) return false;
    var before = grp.itemIds.length;
    grp.itemIds = grp.itemIds.filter(function (x) { return x !== itemId; });
    if (grp.itemIds.length !== before) { grp.updatedAt = nowIso(); return true; }
    return false;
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

  // ---- long notes + draft (v2) ----
  function setItemNotes(ws, id, notes) {
    var item = findItem(ws, id);
    if (!item) throw new Error("item_not_found");
    item.notes = longText(notes, NOTE_MAX);
    item.updatedAt = nowIso();
    return item;
  }

  function ensureDraft(ws) {
    if (!ws || typeof ws !== "object") throw new Error("invalid_workspace");
    if (!ws.draft || typeof ws.draft !== "object") ws.draft = { name: "", text: "", citations: [] };
    if (!Array.isArray(ws.draft.citations)) ws.draft.citations = [];
    return ws.draft;
  }

  function setDraft(ws, patch) {
    var draft = ensureDraft(ws);
    patch = patch || {};
    if (patch.name !== undefined) draft.name = longText(patch.name, 160).trim();
    if (patch.text !== undefined) draft.text = longText(patch.text, DRAFT_MAX);
    return draft;
  }

  function wordCount(value) {
    var s = String(value == null ? "" : value).trim();
    if (!s) return 0;
    return s.split(/\s+/).length;
  }

  // ---- citations: simple APA generator aligned with worker/src/lib/citation.ts ----
  function citationSourceFields(source) {
    source = source || {};
    var authors = [];
    if (Array.isArray(source.authors)) {
      for (var i = 0; i < source.authors.length; i++) {
        var a = text(source.authors[i], 240);
        if (a) authors.push(a);
      }
    } else {
      var one = text(source.author, 240);
      if (one) authors.push(one);
    }
    var rawDoi = String(source.doi || source.identifier || "").trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "");
    if (!/^10\.\d{4,9}\//.test(rawDoi)) rawDoi = "";
    var pageUrl = text(source.page_url || source.pageUrl, 500);
    var rawUrl = text(source.url, 500);
    var link = rawDoi ? "https" + "://" + "doi.org/" + rawDoi : (pageUrl || rawUrl);
    return {
      title: text(source.title, 500),
      authors: authors,
      year: source.year == null ? "" : String(source.year).trim().slice(0, 12),
      venue: text(source.publisher, 300),
      link: link
    };
  }

  var MISSING_PLACEHOLDER = {
    author: { ar: "[المؤلف غير متوفر]", en: "[Author not available]", fr: "[Auteur non disponible]" },
    year: { ar: "[السنة غير متوفرة]", en: "[Year not available]", fr: "[Année non disponible]" },
    venue: { ar: "[الدورية أو الناشر غير متوفر]", en: "[Journal or publisher not available]", fr: "[Revue ou éditeur non disponible]" },
    link: { ar: "[الرابط غير متوفر]", en: "[Link not available]", fr: "[Lien non disponible]" },
    title: { ar: "[العنوان غير متوفر]", en: "[Title not available]", fr: "[Titre non disponible]" }
  };

  /** Format an APA 7 reference for a published SAL Gate source in ar/en/fr.
      Matches the project resource citation generator: missing fields are
      reported in `missing` and shown as bracketed placeholders, never invented. */
  function formatSourceCitation(source, lang) {
    var citeLang = lang === "en" || lang === "fr" ? lang : "ar";
    var f = citationSourceFields(source);
    var missing = [];
    if (!f.authors.length) missing.push("author");
    if (!f.year) missing.push("year");
    if (!f.venue) missing.push("venue");
    if (!f.link) missing.push("link");
    if (!f.title) missing.push("title");
    var authorsText = f.authors.length ? f.authors.join(", ") : MISSING_PLACEHOLDER.author[citeLang];
    var yearText = f.year || MISSING_PLACEHOLDER.year[citeLang];
    var titleText = f.title || MISSING_PLACEHOLDER.title[citeLang];
    var venueText = f.venue || MISSING_PLACEHOLDER.venue[citeLang];
    var linkText = f.link || MISSING_PLACEHOLDER.link[citeLang];
    var apa = authorsText + " (" + yearText + "). " + titleText + ". " + venueText + ". " + linkText;
    return { ok: missing.length === 0, missing: missing, text: apa, lang: citeLang };
  }

  function citationFromInput(input) {
    input = input || {};
    var c = normalizeCitation({
      sourceId: input.sourceId,
      title: input.title,
      author: input.author,
      year: input.year,
      publisher: input.publisher,
      url: input.url,
      text: input.text,
      lang: input.lang
    });
    if (!c) throw new Error("invalid_citation");
    c.id = "";
    c.insertedAt = nowIso();
    return c;
  }

  function addItemCitation(ws, itemId, input) {
    var item = findItem(ws, itemId);
    if (!item) throw new Error("item_not_found");
    if (!Array.isArray(item.citations)) item.citations = [];
    var cite = citationFromInput(input);
    cite.id = nextCitationId(ws);
    item.citations.push(cite);
    item.updatedAt = nowIso();
    return cite;
  }

  function addDraftCitation(ws, input) {
    var draft = ensureDraft(ws);
    var cite = citationFromInput(input);
    cite.id = nextCitationId(ws);
    draft.citations.push(cite);
    return cite;
  }

  // ---- simple Markdown renderer: paragraphs, lists, bold, quote; HTML is escaped ----
  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&#39;";
    });
  }
  function renderInline(s) {
    return s
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/__([^_]+)__/g, "<strong>$1</strong>");
  }
  function renderMarkdown(md) {
    var src = String(md == null ? "" : md).replace(/\r\n?/g, "\n");
    if (!src.trim()) return "";
    var lines = src.split("\n");
    var out = [], para = [], list = null, quote = [];
    function flushPara() {
      if (!para.length) return;
      out.push("<p>" + para.map(renderInline).join("<br>") + "</p>");
      para = [];
    }
    function flushList() {
      if (!list) return;
      out.push("<" + list.tag + ">" + list.items.map(function (it) { return "<li>" + renderInline(it) + "</li>"; }).join("") + "</" + list.tag + ">");
      list = null;
    }
    function flushQuote() {
      if (!quote.length) return;
      out.push("<blockquote><p>" + quote.map(renderInline).join("<br>") + "</p></blockquote>");
      quote = [];
    }
    function flushAll() { flushPara(); flushList(); flushQuote(); }
    for (var i = 0; i < lines.length; i++) {
      var raw = lines[i];
      var line = escapeHtml(raw);
      var trimmed = raw.trim();
      if (!trimmed) { flushAll(); continue; }
      var qm = /^>\s?(.*)$/.exec(trimmed);
      if (qm) {
        flushPara(); flushList();
        quote.push(escapeHtml(qm[1]));
        continue;
      }
      var um = /^\s*[-*+]\s+(.*)$/.exec(raw);
      var om = /^\s*\d+[.)]\s+(.*)$/.exec(raw);
      if (um || om) {
        flushPara(); flushQuote();
        var tag = um ? "ul" : "ol";
        if (list && list.tag !== tag) flushList();
        if (!list) list = { tag: tag, items: [] };
        list.items.push(escapeHtml((um || om)[1]));
        continue;
      }
      flushList(); flushQuote();
      para.push(line);
    }
    flushAll();
    return out.join("");
  }

  global.SAL_NUT_WORKSPACE = {
    STORAGE_KEY: STORAGE_KEY,
    VERSION: VERSION,
    ITEM_TYPES: ITEM_TYPES,
    REL_TYPES: REL_TYPES,
    REL_STATUSES: REL_STATUSES,
    CONCEPT_RE: CONCEPT_RE,
    SOURCE_ID_RE: SOURCE_ID_RE,
    NOTE_MAX: NOTE_MAX,
    DRAFT_MAX: DRAFT_MAX,
    GROUP_NAME_MAX: GROUP_NAME_MAX,
    GROUP_MAX: GROUP_MAX,
    GROUP_MAX_ITEMS: GROUP_MAX_ITEMS,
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
    findGroup: findGroup,
    addGroup: addGroup,
    renameGroup: renameGroup,
    deleteGroup: deleteGroup,
    addGroupItem: addGroupItem,
    removeGroupItem: removeGroupItem,
    setProject: setProject,
    setItemNotes: setItemNotes,
    setDraft: setDraft,
    wordCount: wordCount,
    formatSourceCitation: formatSourceCitation,
    addItemCitation: addItemCitation,
    addDraftCitation: addDraftCitation,
    renderMarkdown: renderMarkdown,
    positionFor: positionFor
  };
})(typeof window !== "undefined" ? window : this);
