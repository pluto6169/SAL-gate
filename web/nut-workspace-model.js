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
  var MATRIX_MAX = 80;
  var MATRIX_FIELD_MAX = { source: 300, topic: 400, method: 300, findings: 800, gap: 800, note: 500 };
  var MATRIX_FIELDS = ["source", "topic", "method", "findings", "gap", "note"];
  var EXPORT_FORMAT = "sal-not-workspace";
  function tr(lang, ar, en, fr) { return lang === "en" ? en : lang === "fr" ? fr : ar; }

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

  function emptyResearch() {
    return { title: "", question: "", intro: "", sections: [], ideas: [], conclusion: "" };
  }

  function emptyWorkspace() {
    return {
      version: VERSION,
      project: { name: "", description: "" },
      items: [],
      relations: [],
      groups: [],
      updatedAt: "",
      draft: { name: "", text: "", citations: [] },
      research: emptyResearch(),
      matrix: []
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
    // Structured research draft (v2 extension, additive): title, research
    // question, introduction, sections, ideas, conclusion. Sources stay in
    // draft.citations (APA text from formatSourceCitation).
    out.research = emptyResearch();
    if (raw.research && typeof raw.research === "object") {
      var rs = raw.research;
      out.research.title = text(rs.title, 160);
      out.research.question = longText(rs.question, 2000);
      out.research.intro = longText(rs.intro, 20000);
      out.research.conclusion = longText(rs.conclusion, 20000);
      var seenSections = {};
      var rawSections = Array.isArray(rs.sections) ? rs.sections : [];
      for (var si = 0; si < rawSections.length && out.research.sections.length < 40; si++) {
        var sec = rawSections[si];
        if (!sec || typeof sec !== "object") continue;
        var heading = text(sec.heading, 160);
        if (!heading) continue;
        var sid = typeof sec.id === "string" && sec.id ? sec.id : nextId(out.research.sections, "SEC-");
        if (seenSections[sid]) sid = nextId(out.research.sections, "SEC-");
        seenSections[sid] = true;
        out.research.sections.push({ id: sid, heading: heading, body: longText(sec.body, 20000) });
      }
      var seenIdeas = {};
      var rawIdeas = Array.isArray(rs.ideas) ? rs.ideas : [];
      for (var ii = 0; ii < rawIdeas.length && out.research.ideas.length < 200; ii++) {
        var ide = rawIdeas[ii];
        if (!ide || typeof ide !== "object") continue;
        var itext = text(ide.text, 1000);
        if (!itext) continue;
        var iid = typeof ide.id === "string" && ide.id ? ide.id : nextId(out.research.ideas, "IDEA-");
        if (seenIdeas[iid]) iid = nextId(out.research.ideas, "IDEA-");
        seenIdeas[iid] = true;
        var rk = ide.refKind === "concept" || ide.refKind === "item" || ide.refKind === "source" ? ide.refKind : "";
        out.research.ideas.push({ id: iid, text: itext, refKind: rk, refId: rk ? text(ide.refId, 40) : "" });
      }
    }
    if (!out.research.title && out.draft.name) out.research.title = out.draft.name;
    // Literature matrix rows (piece 4, additive): plain text columns.
    out.matrix = [];
    var seenMatrix = {};
    var rawMatrix = Array.isArray(raw.matrix) ? raw.matrix : [];
    for (var mi = 0; mi < rawMatrix.length && out.matrix.length < MATRIX_MAX; mi++) {
      var mrow = rawMatrix[mi];
      if (!mrow || typeof mrow !== "object") continue;
      var mrowOut = { id: "" };
      var mAny = false;
      for (var mf = 0; mf < MATRIX_FIELDS.length; mf++) {
        var fname = MATRIX_FIELDS[mf];
        mrowOut[fname] = text(mrow[fname], MATRIX_FIELD_MAX[fname]);
        if (mrowOut[fname]) mAny = true;
      }
      if (!mAny) continue;
      var mId = typeof mrow.id === "string" && mrow.id ? mrow.id : nextId(out.matrix, "MAT-");
      if (seenMatrix[mId]) mId = nextId(out.matrix, "MAT-");
      seenMatrix[mId] = true;
      out.matrix.push({
        id: mId,
        source: mrowOut.source,
        topic: mrowOut.topic,
        method: mrowOut.method,
        findings: mrowOut.findings,
        gap: mrowOut.gap,
        note: mrowOut.note,
        createdAt: typeof mrow.createdAt === "string" && mrow.createdAt ? mrow.createdAt : nowIso(),
        updatedAt: typeof mrow.updatedAt === "string" && mrow.updatedAt ? mrow.updatedAt : nowIso()
      });
    }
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
    if (!ws.research || typeof ws.research !== "object") ws.research = emptyResearch();
    if (!Array.isArray(ws.research.sections)) ws.research.sections = [];
    if (!Array.isArray(ws.research.ideas)) ws.research.ideas = [];
    if (!ws.draft || typeof ws.draft !== "object") ws.draft = { name: "", text: "", citations: [] };
    if (!Array.isArray(ws.draft.citations)) ws.draft.citations = [];
    if (!Array.isArray(ws.matrix)) ws.matrix = [];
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

  // ---- structured research draft helpers ----
  function ensureResearch(ws) {
    if (!ws || typeof ws !== "object") throw new Error("invalid_workspace");
    if (!ws.research || typeof ws.research !== "object") ws.research = emptyResearch();
    if (!Array.isArray(ws.research.sections)) ws.research.sections = [];
    if (!Array.isArray(ws.research.ideas)) ws.research.ideas = [];
    return ws.research;
  }
  function setResearch(ws, patch) {
    var rs = ensureResearch(ws);
    patch = patch || {};
    if (patch.title !== undefined) rs.title = text(patch.title, 160);
    if (patch.question !== undefined) rs.question = longText(patch.question, 2000);
    if (patch.intro !== undefined) rs.intro = longText(patch.intro, 20000);
    if (patch.conclusion !== undefined) rs.conclusion = longText(patch.conclusion, 20000);
    return rs;
  }
  function addResearchSection(ws, heading, body) {
    var rs = ensureResearch(ws);
    var clean = text(heading, 160);
    if (!clean) throw new Error("section_heading_required");
    if (rs.sections.length >= 40) throw new Error("section_limit");
    var sec = { id: nextId(rs.sections, "SEC-"), heading: clean, body: longText(body, 20000) };
    rs.sections.push(sec);
    return sec;
  }
  function findSection(ws, id) {
    var rs = ensureResearch(ws);
    for (var i = 0; i < rs.sections.length; i++) if (rs.sections[i].id === id) return rs.sections[i];
    return null;
  }
  function updateResearchSection(ws, id, patch) {
    var sec = findSection(ws, id);
    if (!sec) throw new Error("section_not_found");
    patch = patch || {};
    if (patch.heading !== undefined) {
      var clean = text(patch.heading, 160);
      if (!clean) throw new Error("section_heading_required");
      sec.heading = clean;
    }
    if (patch.body !== undefined) sec.body = longText(patch.body, 20000);
    return sec;
  }
  function deleteResearchSection(ws, id) {
    var rs = ensureResearch(ws);
    for (var i = 0; i < rs.sections.length; i++) {
      if (rs.sections[i].id === id) { rs.sections.splice(i, 1); return true; }
    }
    return false;
  }
  function addResearchIdea(ws, textValue, ref) {
    var rs = ensureResearch(ws);
    var clean = text(textValue, 1000);
    if (!clean) throw new Error("idea_text_required");
    if (rs.ideas.length >= 200) throw new Error("idea_limit");
    ref = ref || {};
    var rk = ref.refKind === "concept" || ref.refKind === "item" || ref.refKind === "source" ? ref.refKind : "";
    var idea = { id: nextId(rs.ideas, "IDEA-"), text: clean, refKind: rk, refId: rk ? text(ref.refId, 40) : "" };
    rs.ideas.push(idea);
    return idea;
  }
  function deleteResearchIdea(ws, id) {
    var rs = ensureResearch(ws);
    for (var i = 0; i < rs.ideas.length; i++) {
      if (rs.ideas[i].id === id) { rs.ideas.splice(i, 1); return true; }
    }
    return false;
  }
  // The draft section that fits an item type when no explicit target is chosen.
  function draftTargetForType(type) {
    if (type === "question") return "question";
    if (type === "source") return "sources";
    if (type === "note") return "intro";
    return "ideas";
  }
  function appendLine(current, line) {
    var c = String(current == null ? "" : current).replace(/\s+$/, "");
    if (!c) return line;
    return c + "\n" + line;
  }
  function resolveDraftTarget(ws, target, fallback) {
    target = String(target || "auto");
    if (target === "auto" || target === "") target = fallback || "ideas";
    if (target.indexOf("section:") === 0) {
      var sid = target.slice(8);
      return findSection(ws, sid) ? target : "auto:" + fallback;
    }
    if (["question", "intro", "ideas", "conclusion", "sources"].indexOf(target) >= 0) return target;
    return fallback || "ideas";
  }
  function appendToSection(ws, sectionId, line) {
    var sec = findSection(ws, sectionId);
    if (!sec) return false;
    sec.body = appendLine(sec.body, line);
    return true;
  }
  // Adds a workspace item (star, note, question, source...) to the draft in
  // the target that fits its type, or into a chosen section/field.
  function addItemToDraft(ws, item, target) {
    var rs = ensureResearch(ws);
    if (!item || typeof item !== "object") throw new Error("item_not_found");
    var auto = draftTargetForType(item.type);
    var t = resolveDraftTarget(ws, target, auto);
    if (t.indexOf("auto:") === 0) t = auto;
    if (t.indexOf("section:") === 0) {
      var label = item.title;
      if (item.type === "concept" && item.conceptId) label += " (" + item.conceptId + ")";
      else if (item.type === "question") label = "سؤال: " + label;
      var extra = item.type === "note" ? (item.notes || "") : (item.description || "");
      appendToSection(ws, t.slice(8), "• " + label + (extra && item.type !== "note" ? " — " + text(extra, 300) : ""));
      return { target: t };
    }
    if (item.type === "source") {
      var firstCite = Array.isArray(item.citations) && item.citations[0] ? item.citations[0] : null;
      if (firstCite) {
        var dup = null;
        for (var ci = 0; ci < ws.draft.citations.length; ci++) if (ws.draft.citations[ci].sourceId === firstCite.sourceId) dup = ws.draft.citations[ci];
        if (!dup) addDraftCitation(ws, firstCite);
      } else {
        ws.draft.text = appendLine(ws.draft.text, "• مصدر: " + item.title);
      }
      return { target: "sources" };
    }
    if (item.type === "question" && t === "question") {
      rs.question = appendLine(rs.question, "• " + item.title);
      return { target: "question" };
    }
    if (item.type === "note" && t === "intro") {
      rs.intro = appendLine(rs.intro, (item.notes || item.description || item.title));
      return { target: "intro" };
    }
    if (t === "conclusion") {
      rs.conclusion = appendLine(rs.conclusion, "• " + item.title + (item.description ? " — " + item.description : ""));
      return { target: "conclusion" };
    }
    if ((t === "question") && item.type !== "question") {
      rs.question = appendLine(rs.question, "• " + item.title);
      return { target: "question" };
    }
    if (t === "intro") {
      rs.intro = appendLine(rs.intro, (item.notes || item.description || item.title));
      return { target: "intro" };
    }
    var ideaText = item.title + (item.description ? " — " + item.description : "");
    if (item.type === "concept" && item.conceptId) ideaText += " (" + item.conceptId + ")";
    var refKind = item.type === "concept" && item.conceptId ? "concept" : "item";
    var refId = refKind === "concept" ? item.conceptId : item.id;
    addResearchIdea(ws, ideaText, { refKind: refKind, refId: refId });
    return { target: "ideas" };
  }
  // Adds a published concept (a star from the sky or a term) to the draft.
  function addConceptToDraft(ws, conceptId, label, target) {
    var rs = ensureResearch(ws);
    var code = String(conceptId || "").trim().toUpperCase();
    if (!CONCEPT_RE.test(code)) throw new Error("invalid_concept");
    var clean = text(label, 300);
    if (!clean) throw new Error("title_required");
    var auto = "ideas";
    var t = resolveDraftTarget(ws, target, auto);
    if (t.indexOf("section:") === 0) {
      appendToSection(ws, t.slice(8), "• " + clean + " (" + code + ")");
      return { target: t };
    }
    if (t === "question") { rs.question = appendLine(rs.question, "• " + clean + " (" + code + ")"); return { target: "question" }; }
    if (t === "intro") { rs.intro = appendLine(rs.intro, "• " + clean + " (" + code + ")"); return { target: "intro" }; }
    if (t === "conclusion") { rs.conclusion = appendLine(rs.conclusion, "• " + clean + " (" + code + ")"); return { target: "conclusion" }; }
    addResearchIdea(ws, clean + " (" + code + ")", { refKind: "concept", refId: code });
    return { target: "ideas" };
  }
  function removeDraftCitation(ws, id) {
    if (!ws || !ws.draft || !Array.isArray(ws.draft.citations)) return false;
    for (var i = 0; i < ws.draft.citations.length; i++) {
      if (ws.draft.citations[i].id === id) { ws.draft.citations.splice(i, 1); return true; }
    }
    return false;
  }
  // Adds a published library source to the draft as an APA citation. Reuses
  // formatSourceCitation (honest placeholders, never invents author/year).
  function addSourceToDraft(ws, source, lang, target) {
    var draftObj = ensureDraft(ws);
    if (!source || typeof source !== "object") throw new Error("item_not_found");
    var formatted = formatSourceCitation(source, lang);
    var sourceId = String(source.public_id || "").trim().toUpperCase();
    if (!SOURCE_ID_RE.test(sourceId)) throw new Error("invalid_citation");
    var existing = null;
    for (var i = 0; i < draftObj.citations.length; i++) if (draftObj.citations[i].sourceId === sourceId) { existing = draftObj.citations[i]; break; }
    var cite = existing;
    if (!cite) {
      var due = formatted.text;
      cite = addDraftCitation(ws, {
        sourceId: sourceId,
        title: source.title || sourceId,
        author: source.author || "",
        year: source.year == null ? "" : String(source.year),
        publisher: source.publisher || "",
        url: source.page_url || source.url || "",
        text: due,
        lang: lang
      });
    }
    var rs = ensureResearch(ws);
    var t = resolveDraftTarget(ws, target, "sources");
    if (t.indexOf("section:") === 0) appendToSection(ws, t.slice(8), formatted.text);
    return { citation: cite, formatted: formatted, target: t.indexOf("section:") === 0 ? t : "sources", duplicate: Boolean(existing) };
  }
  // Total word count across every draft field (title, question, intro,
  // sections, ideas, conclusion and the legacy free text).
  function draftWordCount(ws) {
    if (!ws) return 0;
    var rs = ws.research || emptyResearch();
    var parts = [rs.title, rs.question, rs.intro, rs.conclusion, ws.draft && ws.draft.text];
    var secs = Array.isArray(rs.sections) ? rs.sections : [];
    for (var i = 0; i < secs.length; i++) { parts.push(secs[i].heading); parts.push(secs[i].body); }
    var ideas = Array.isArray(rs.ideas) ? rs.ideas : [];
    for (var j = 0; j < ideas.length; j++) parts.push(ideas[j].text);
    var total = 0;
    for (var k = 0; k < parts.length; k++) total += wordCount(parts[k]);
    return total;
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

  // ---- literature matrix (piece 4): rows saved with the workspace ----
  function ensureMatrix(ws) {
    if (!ws || typeof ws !== "object") throw new Error("invalid_workspace");
    if (!Array.isArray(ws.matrix)) ws.matrix = [];
    return ws.matrix;
  }
  function findMatrixRow(ws, id) {
    if (!ws || !Array.isArray(ws.matrix)) return null;
    for (var i = 0; i < ws.matrix.length; i++) if (ws.matrix[i].id === id) return ws.matrix[i];
    return null;
  }
  function matrixInput(input) {
    input = input || {};
    var out = {};
    for (var i = 0; i < MATRIX_FIELDS.length; i++) {
      var f = MATRIX_FIELDS[i];
      out[f] = text(input[f], MATRIX_FIELD_MAX[f]);
    }
    return out;
  }
  function addMatrixRow(ws, input) {
    var rows = ensureMatrix(ws);
    if (rows.length >= MATRIX_MAX) throw new Error("matrix_limit");
    var clean = matrixInput(input);
    var any = false;
    for (var i = 0; i < MATRIX_FIELDS.length; i++) if (clean[MATRIX_FIELDS[i]]) any = true;
    if (!any) throw new Error("matrix_row_empty");
    var row = { id: nextId(rows, "MAT-") };
    for (var j = 0; j < MATRIX_FIELDS.length; j++) row[MATRIX_FIELDS[j]] = clean[MATRIX_FIELDS[j]];
    row.createdAt = nowIso();
    row.updatedAt = nowIso();
    rows.push(row);
    return row;
  }
  function updateMatrixRow(ws, id, patch) {
    var row = findMatrixRow(ws, id);
    if (!row) throw new Error("matrix_row_not_found");
    patch = patch || {};
    for (var i = 0; i < MATRIX_FIELDS.length; i++) {
      var f = MATRIX_FIELDS[i];
      if (patch[f] !== undefined) row[f] = text(patch[f], MATRIX_FIELD_MAX[f]);
    }
    row.updatedAt = nowIso();
    return row;
  }
  function deleteMatrixRow(ws, id) {
    if (!ws || !Array.isArray(ws.matrix)) return false;
    for (var i = 0; i < ws.matrix.length; i++) {
      if (ws.matrix[i].id === id) { ws.matrix.splice(i, 1); return true; }
    }
    return false;
  }
  // Source label for a matrix row: only real fields, never invented values.
  function matrixSourceLabel(source) {
    source = source || {};
    var title = text(source.title || source.public_id, 240);
    var author = text(source.author, 120);
    var year = source.year == null ? "" : String(source.year).slice(0, 12);
    var meta = author && year ? author + " (" + year + ")" : (author || (year ? "(" + year + ")" : ""));
    if (title && meta) return title + " — " + meta;
    return title || meta || text(source.public_id, 40);
  }
  function addMatrixRowFromSource(ws, source) {
    return addMatrixRow(ws, { source: matrixSourceLabel(source) });
  }

  // ---- research question builder (piece 4): simple trilingual templates ----
  function buildResearchQuestion(input, lang) {
    var l = lang === "en" || lang === "fr" ? lang : "ar";
    input = input || {};
    var topic = text(input.topic, 240);
    if (!topic) throw new Error("topic_required");
    var place = text(input.place, 160);
    var angle = text(input.angle, 200);
    var time = text(input.time, 120);
    if (l === "en") {
      var tailE = (place ? " in " + place : "") + (time ? " during " + time : "");
      if (angle) return "How does " + angle + " affect " + topic + tailE + "?";
      return "What are the main questions raised by " + topic + tailE + "?";
    }
    if (l === "fr") {
      var tailF = (place ? " dans " + place : "") + (time ? " durant " + time : "");
      if (angle) return "Quel est l’effet de " + angle + " sur " + topic + tailF + " ?";
      return "Quelles sont les principales questions que pose " + topic + tailF + " ?";
    }
    var tailA = (place ? " في " + place : "") + (time ? " خلال " + time : "");
    if (angle) return "كيف يؤثر " + angle + " في " + topic + tailA + "؟";
    return "ما أبرز الأسئلة التي يطرحها " + topic + tailA + "؟";
  }

  // ---- mind map (piece 4): groups + relations from the same sky data ----
  var EXPORT_REL_LABELS = {
    related: ["مرتبط بـ", "Related to", "Lié à"],
    broader: ["أعم", "Broader", "Plus large"],
    narrower: ["أضيق", "Narrower", "Plus étroit"],
    "part-of": ["جزء من", "Part of", "Fait partie de"],
    supports: ["يدعم", "Supports", "Soutient"],
    conflicts: ["يتعارض مع", "Conflicts with", "En conflit avec"]
  };
  function exportRelLabel(type, lang) {
    var r = EXPORT_REL_LABELS[String(type || "")];
    return r ? tr(lang, r[0], r[1], r[2]) : String(type || "");
  }
  function mindMap(ws) {
    var items = ws && Array.isArray(ws.items) ? ws.items : [];
    var relations = ws && Array.isArray(ws.relations) ? ws.relations : [];
    var groups = ws && Array.isArray(ws.groups) ? ws.groups : [];
    var byId = {}, assigned = {};
    for (var i = 0; i < items.length; i++) byId[items[i].id] = items[i];
    var outGroups = [];
    for (var g = 0; g < groups.length; g++) {
      var grp = groups[g];
      var members = [];
      var ids = Array.isArray(grp.itemIds) ? grp.itemIds : [];
      for (var m = 0; m < ids.length; m++) {
        var it = byId[ids[m]];
        if (!it || assigned[it.id]) continue;
        assigned[it.id] = true;
        members.push({ id: it.id, title: it.title, type: it.type });
      }
      outGroups.push({ id: grp.id, name: grp.name, items: members });
    }
    var ungrouped = [];
    for (var u = 0; u < items.length; u++) {
      if (assigned[items[u].id]) continue;
      ungrouped.push({ id: items[u].id, title: items[u].title, type: items[u].type });
    }
    var outRels = [];
    for (var r = 0; r < relations.length; r++) {
      var rel = relations[r];
      var a = byId[rel.from], b = byId[rel.to];
      if (!a || !b) continue;
      outRels.push({ id: rel.id, from: a.id, to: b.id, fromTitle: a.title, toTitle: b.title, type: rel.type, status: rel.status });
    }
    return { project: (ws && ws.project && ws.project.name) || "", groups: outGroups, ungrouped: ungrouped, relations: outRels };
  }
  function mindMapSummary(ws, lang) {
    var l = lang === "en" || lang === "fr" ? lang : "ar";
    var map = mindMap(ws);
    var lines = [];
    var sep = l === "ar" ? "، " : ", ";
    if (!map.groups.length && !map.ungrouped.length) return tr(l, "لا عناصر في السماء بعد.", "No sky items yet.", "Aucun élément dans le ciel pour l’instant.");
    for (var g = 0; g < map.groups.length; g++) {
      var grp = map.groups[g];
      var names = [];
      for (var i = 0; i < grp.items.length; i++) names.push(grp.items[i].title);
      lines.push("- " + tr(l, "كوكبة «" + grp.name + "»: ", "Constellation “" + grp.name + "”: ", "Constellation « " + grp.name + " » : ") + (names.length ? names.join(sep) : tr(l, "(فارغة)", "(empty)", "(vide)")));
    }
    if (map.ungrouped.length) {
      var un = [];
      for (var u = 0; u < map.ungrouped.length; u++) un.push(map.ungrouped[u].title);
      lines.push("- " + tr(l, "بدون كوكبة: ", "Ungrouped: ", "Sans constellation : ") + un.join(sep));
    }
    for (var r = 0; r < map.relations.length; r++) {
      var rel = map.relations[r];
      lines.push("- " + rel.fromTitle + " ← " + exportRelLabel(rel.type, l) + " → " + rel.toTitle);
    }
    return lines.join("\n");
  }
  function escapeXml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&#39;";
    });
  }
  function truncateText(s, max) {
    s = String(s == null ? "" : s);
    return s.length > max ? s.slice(0, Math.max(1, max - 1)) + "…" : s;
  }
  // Simple SVG mind map: root, one column per constellation, item boxes,
  // relation curves between boxes. Pure SVG/HTML, no libraries.
  function mindMapSvg(ws, lang) {
    var l = lang === "en" || lang === "fr" ? lang : "ar";
    var map = mindMap(ws);
    var cols = [];
    for (var g = 0; g < map.groups.length; g++) cols.push({ name: map.groups[g].name, items: map.groups[g].items });
    if (map.ungrouped.length) cols.push({ name: tr(l, "بدون كوكبة", "Ungrouped", "Sans constellation"), items: map.ungrouped });
    if (!cols.length) cols.push({ name: tr(l, "السماء", "Sky", "Ciel"), items: [] });
    var colW = 190, boxW = 166, boxH = 36, boxGap = 8, headH = 40, topPad = 76;
    var maxRows = 1;
    for (var c = 0; c < cols.length; c++) if (cols[c].items.length > maxRows) maxRows = cols[c].items.length;
    var width = Math.max(380, 24 + cols.length * colW);
    var height = Math.max(180, topPad + headH + maxRows * (boxH + boxGap) + 24);
    var rootLabel = map.project || tr(l, "نوت", "Nut", "Nut");
    var out = '<svg xmlns="' + "http" + ":" + "//www.w3.org/2000/svg" + '" viewBox="0 0 ' + width + ' ' + height + '" width="' + width + '" height="' + height + '" preserveAspectRatio="xMidYMin meet" role="img" dir="' + (l === "ar" ? "rtl" : "ltr") + '" aria-label="' + escapeXml(tr(l, "خريطة ذهنية لنجوم السماء وعلاقاتها", "Mind map of sky stars and relations", "Carte mentale des étoiles et relations")) + '">';
    out += '<style>.mm-bg{fill:var(--surface,#15120e)}.mm-box{fill:var(--surface-2,#1f1a14);stroke:var(--border,#2b251d)}.mm-head{fill:var(--accent,#c9a84c)}.mm-text{fill:var(--text,#f0e8d8);font:14px sans-serif}.mm-title{fill:var(--text,#f0e8d8);font:700 17px sans-serif}.mm-rel{fill:none;stroke:var(--text-muted,#a89f8e);stroke-width:1.8}.mm-arrow{fill:var(--text-muted,#a89f8e)}</style>';
    out += '<rect class="mm-bg" x="0" y="0" width="' + width + '" height="' + height + '" rx="12"/>';
    var rootCx = width / 2;
    out += '<rect x="' + (rootCx - 100) + '" y="18" width="200" height="36" rx="18" class="mm-head" opacity="0.9"/>';
    out += '<text x="' + rootCx + '" y="42" text-anchor="middle" class="mm-title" style="fill:#14110c">' + escapeXml(truncateText(rootLabel, 24)) + '</text>';
    var positions = {};
    for (var ci = 0; ci < cols.length; ci++) {
      var cx = 24 + ci * colW;
      var midX = cx + boxW / 2;
      out += '<line x1="' + rootCx + '" y1="54" x2="' + midX + '" y2="' + (topPad - 8) + '" class="mm-rel"/>';
      out += '<text x="' + cx + '" y="' + (topPad + 14) + '" class="mm-title" style="font-size:14px">' + escapeXml(truncateText(cols[ci].name, 22)) + '</text>';
      for (var i = 0; i < cols[ci].items.length; i++) {
        var it = cols[ci].items[i];
        var by = topPad + headH + i * (boxH + boxGap);
        positions[it.id] = { x: cx, y: by, cx: cx + boxW / 2, cy: by + boxH / 2 };
        out += '<g class="mm-item" data-item-id="' + escapeXml(it.id) + '"><rect x="' + cx + '" y="' + by + '" width="' + boxW + '" height="' + boxH + '" rx="8" class="mm-box"/>' +
          '<text x="' + (cx + 8) + '" y="' + (by + 23) + '" class="mm-text">' + escapeXml(truncateText(it.title, 20)) + '</text></g>';
      }
    }
    for (var r = 0; r < map.relations.length; r++) {
      var rel = map.relations[r];
      var pa = positions[rel.from], pb = positions[rel.to];
      if (!pa || !pb) continue;
      var ax = pa.cx, ay = pa.cy, bx = pb.cx, by2 = pb.cy;
      var my = (ay + by2) / 2;
      out += '<path class="mm-rel" data-rel-id="' + escapeXml(rel.id) + '" d="M' + ax + ' ' + ay + ' C' + ax + ' ' + my + ', ' + bx + ' ' + my + ', ' + bx + ' ' + by2 + '"><title>' + escapeXml(pa.x !== undefined ? rel.fromTitle + " ← " + exportRelLabel(rel.type, l) + " → " + rel.toTitle : "") + '</title></path>';
    }
    out += '</svg>';
    return out;
  }

  // ---- export / import (piece 4): all in the browser, workspace data only ----
  function exportJson(ws) {
    var clean = normalize(ws);
    return JSON.stringify({ format: EXPORT_FORMAT, version: VERSION, exportedAt: nowIso(), workspace: clean }, null, 2);
  }
  function importJson(input) {
    var obj = input;
    if (typeof input === "string") {
      try { obj = JSON.parse(input); } catch (e) { throw new Error("invalid_import"); }
    }
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw new Error("invalid_import");
    if (obj.format !== undefined && obj.format !== EXPORT_FORMAT) throw new Error("invalid_import");
    var raw = obj.format === EXPORT_FORMAT ? obj.workspace : obj;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("invalid_import");
    if (!Array.isArray(raw.items) || !Array.isArray(raw.relations)) throw new Error("invalid_import");
    return normalize(raw);
  }
  function mdCell(value) {
    var s = String(value == null ? "" : value).replace(/\r?\n/g, " ").replace(/\|/g, "\\|").trim();
    return s || "—";
  }
  function bulletLines(body) {
    var lines = String(body == null ? "" : body).replace(/\r\n?/g, "\n").split("\n");
    var out = [];
    for (var i = 0; i < lines.length; i++) {
      var s = lines[i].trim();
      if (!s) continue;
      s = s.replace(/^[•*+-]\s*/, "").replace(/^\d+[.)]\s*/, "");
      out.push("- " + s);
    }
    return out;
  }
  function exportMarkdown(ws, lang) {
    var l = lang === "en" || lang === "fr" ? lang : "ar";
    var rs = ws && ws.research ? ws.research : emptyResearch();
    var cites = ws && ws.draft && Array.isArray(ws.draft.citations) ? ws.draft.citations : [];
    var rows = ws && Array.isArray(ws.matrix) ? ws.matrix : [];
    var out = [];
    out.push("# " + (text(rs.title, 160) || (ws && ws.draft && ws.draft.name) || tr(l, "مسودة بحث", "Research draft", "Brouillon de recherche")));
    out.push("");
    out.push("## " + tr(l, "السؤال البحثي", "Research question", "Question de recherche"));
    out.push("");
    out.push(text(rs.question, 2000) || "—");
    out.push("");
    out.push("## " + tr(l, "المقدمة", "Introduction", "Introduction"));
    out.push("");
    out.push(String(rs.intro || "").trim() || "—");
    out.push("");
    out.push("## " + tr(l, "المحاور", "Sections", "Sections"));
    out.push("");
    var secs = Array.isArray(rs.sections) ? rs.sections : [];
    if (!secs.length) out.push("—");
    for (var s = 0; s < secs.length; s++) {
      out.push("### " + secs[s].heading);
      out.push("");
      var bl = bulletLines(secs[s].body);
      if (bl.length) out.push(bl.join("\n"));
      else out.push("—");
      out.push("");
    }
    out.push("## " + tr(l, "الأفكار", "Ideas", "Idées"));
    out.push("");
    var ideas = Array.isArray(rs.ideas) ? rs.ideas : [];
    if (!ideas.length) out.push("—");
    for (var i = 0; i < ideas.length; i++) out.push("- " + ideas[i].text);
    out.push("");
    out.push("## " + tr(l, "الخلاصة", "Conclusion", "Conclusion"));
    out.push("");
    out.push(String(rs.conclusion || "").trim() || "—");
    out.push("");
    out.push("## " + tr(l, "المصادر (APA)", "Sources (APA)", "Sources (APA)"));
    out.push("");
    if (!cites.length) out.push("—");
    for (var c = 0; c < cites.length; c++) {
      var cite = cites[c];
      var apa = formatSourceCitation({ title: cite.title, author: cite.author, year: cite.year, publisher: cite.publisher, url: cite.url }, l).text;
      out.push("- " + apa);
    }
    out.push("");
    out.push("## " + tr(l, "مصفوفة الأدبيات", "Literature matrix", "Matrice de littérature"));
    out.push("");
    if (!rows.length) {
      out.push("—");
    } else {
      out.push("| " + tr(l, "المصدر", "Source", "Source") + " | " + tr(l, "السؤال/الموضوع", "Question/topic", "Question/sujet") + " | " + tr(l, "المنهج", "Method", "Méthode") + " | " + tr(l, "النتائج", "Findings", "Résultats") + " | " + tr(l, "الفجوة", "Gap", "Lacune") + " | " + tr(l, "ملاحظة", "Note", "Note") + " |");
      out.push("| --- | --- | --- | --- | --- | --- |");
      for (var r = 0; r < rows.length; r++) {
        out.push("| " + mdCell(rows[r].source) + " | " + mdCell(rows[r].topic) + " | " + mdCell(rows[r].method) + " | " + mdCell(rows[r].findings) + " | " + mdCell(rows[r].gap) + " | " + mdCell(rows[r].note) + " |");
      }
    }
    out.push("");
    out.push("## " + tr(l, "الخريطة الذهنية", "Mind map", "Carte mentale"));
    out.push("");
    out.push(mindMapSummary(ws, l));
    out.push("");
    return out.join("\n");
  }

  // Minimal PNG encoder for the no-canvas fallback: dark sky, relation lines,
  // one dot per sky item. Uses stored zlib blocks (no libraries).
  function skyPngFallback(ws, width, height) {
    width = Math.max(16, Math.min(1280, width | 0 || 480));
    height = Math.max(16, Math.min(1280, height | 0 || 270));
    var px = new Uint8Array(width * height * 3);
    for (var i = 0; i < px.length; i += 3) { px[i] = 11; px[i + 1] = 10; px[i + 2] = 8; }
    function put(x, y, r, g, b) {
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      var o = (y * width + x) * 3;
      px[o] = r; px[o + 1] = g; px[o + 2] = b;
    }
    function line(x0, y0, x1, y1, r, g, b) {
      x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
      var dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
      var sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx - dy;
      var guard = 0;
      while (guard++ < 4000) {
        put(x0, y0, r, g, b);
        if (x0 === x1 && y0 === y1) break;
        var e2 = err * 2;
        if (e2 > -dy) { err -= dy; x0 += sx; }
        if (e2 < dx) { err += dx; y0 += sy; }
      }
    }
    function dot(cx, cy, rad, r, g, b) {
      for (var yy = -rad; yy <= rad; yy++) {
        for (var xx = -rad; xx <= rad; xx++) {
          if (xx * xx + yy * yy <= rad * rad) put(cx + xx, cy + yy, r, g, b);
        }
      }
    }
    var items = ws && Array.isArray(ws.items) ? ws.items : [];
    var pos = {};
    for (var k = 0; k < items.length; k++) {
      var it = items[k];
      var p = it && it.position ? it.position : {};
      var ra = isFinite(p.ra) ? normRa(Number(p.ra)) : 180;
      var dec = isFinite(p.dec) ? clamp(Number(p.dec), -90, 90) : 0;
      pos[it.id] = { x: ra / 360 * (width - 1), y: (90 - dec) / 180 * (height - 1) };
    }
    var rels = ws && Array.isArray(ws.relations) ? ws.relations : [];
    for (var r = 0; r < rels.length; r++) {
      var a = pos[rels[r].from], b = pos[rels[r].to];
      if (!a || !b) continue;
      line(a.x, a.y, b.x, b.y, 168, 159, 142);
    }
    for (var q = 0; q < items.length; q++) {
      var item = items[q], pp = pos[item.id];
      if (!pp) continue;
      var col = [201, 168, 76];
      if (item.type === "idea") col = [232, 160, 160];
      else if (item.type === "question") col = [111, 227, 238];
      else if (item.type === "source") col = [183, 156, 255];
      else if (item.type === "note") col = [240, 232, 216];
      dot(Math.round(pp.x), Math.round(pp.y), 3, col[0], col[1], col[2]);
    }
    var rowLen = width * 3 + 1;
    var raw = new Uint8Array(rowLen * height);
    for (var y = 0; y < height; y++) {
      raw[y * rowLen] = 0;
      raw.set(px.subarray(y * width * 3, (y + 1) * width * 3), y * rowLen + 1);
    }
    var z = [0x78, 0x01];
    var off = 0;
    while (off < raw.length) {
      var len = Math.min(65535, raw.length - off);
      var last = off + len >= raw.length;
      z.push(last ? 1 : 0, len & 255, (len >>> 8) & 255, (~len) & 255, ((~len) >>> 8) & 255);
      for (var zz = 0; zz < len; zz++) z.push(raw[off + zz]);
      off += len;
    }
    var ad = adler32(raw);
    z.push((ad >>> 24) & 255, (ad >>> 16) & 255, (ad >>> 8) & 255, ad & 255);
    var sig = [137, 80, 78, 71, 13, 10, 26, 10];
    var ihdr = [0, 0, 0, width, 0, 0, 0, height, 8, 2, 0, 0, 0];
    var parts = [sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", z), pngChunk("IEND", [])];
    var total = 0;
    for (var t = 0; t < parts.length; t++) total += parts[t].length;
    var out = new Uint8Array(total);
    var at = 0;
    for (var s2 = 0; s2 < parts.length; s2++) { out.set(parts[s2], at); at += parts[s2].length; }
    return out;
  }
  var CRC_TABLE = null;
  function crc32(bytes) {
    if (!CRC_TABLE) {
      CRC_TABLE = [];
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        CRC_TABLE[n] = c >>> 0;
      }
    }
    var crc = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }
  function adler32(bytes) {
    var a = 1, b = 0;
    for (var i = 0; i < bytes.length; i++) { a = (a + bytes[i]) % 65521; b = (b + a) % 65521; }
    return ((b << 16) | a) >>> 0;
  }
  function be32(n) { return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]; }
  function pngChunk(type, data) {
    var body = [];
    for (var i = 0; i < type.length; i++) body.push(type.charCodeAt(i));
    for (var j = 0; j < data.length; j++) body.push(data[j] & 255);
    var crc = crc32(new Uint8Array(body));
    return be32(data.length).concat(body, be32(crc));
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
    ensureResearch: ensureResearch,
    setResearch: setResearch,
    addResearchSection: addResearchSection,
    updateResearchSection: updateResearchSection,
    deleteResearchSection: deleteResearchSection,
    addResearchIdea: addResearchIdea,
    deleteResearchIdea: deleteResearchIdea,
    draftTargetForType: draftTargetForType,
    addItemToDraft: addItemToDraft,
    addConceptToDraft: addConceptToDraft,
    addSourceToDraft: addSourceToDraft,
    removeDraftCitation: removeDraftCitation,
    draftWordCount: draftWordCount,
    formatSourceCitation: formatSourceCitation,
    addItemCitation: addItemCitation,
    addDraftCitation: addDraftCitation,
    renderMarkdown: renderMarkdown,
    positionFor: positionFor,
    MATRIX_MAX: MATRIX_MAX,
    MATRIX_FIELDS: MATRIX_FIELDS,
    EXPORT_FORMAT: EXPORT_FORMAT,
    addMatrixRow: addMatrixRow,
    updateMatrixRow: updateMatrixRow,
    deleteMatrixRow: deleteMatrixRow,
    findMatrixRow: findMatrixRow,
    addMatrixRowFromSource: addMatrixRowFromSource,
    matrixSourceLabel: matrixSourceLabel,
    buildResearchQuestion: buildResearchQuestion,
    mindMap: mindMap,
    mindMapSummary: mindMapSummary,
    mindMapSvg: mindMapSvg,
    exportJson: exportJson,
    importJson: importJson,
    exportMarkdown: exportMarkdown,
    skyPngFallback: skyPngFallback
  };
})(typeof window !== "undefined" ? window : this);
