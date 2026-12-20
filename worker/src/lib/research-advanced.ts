// Research workspace — advanced parts:
//   1. Literature screening (decision states, stages, exclusion reason, history)
//   2. Research Evidence Graph (real nodes/edges only, each with source + reason)
//   3. Research Methodology Advisor (methods, tools, limits, real references)
// Every value shown here is derived from the saved project, the published SAL
// Gate snapshot, or the real fetched literature records. No synthetic nodes,
// edges or references.

import { normalizeArabic } from "./arabic";
import { normalizeResearchText } from "./research";
import { labelIn, definitionIn, anyDefinition } from "./snapshot-read";
import type { Snapshot, SnapshotConcept } from "./snapshot";
import type { Language } from "./i18n";
import { PROVIDER_LABELS, type Work } from "./research-sources";

type Tr = (ar: string, en: string, fr: string) => string;
function tr(lang: Language, ar: string, en: string, fr: string): string { return lang === "en" ? en : lang === "fr" ? fr : ar; }

// ===========================================================================
// 1) Literature screening
// ===========================================================================
export const SCREENING_STATUSES = ["relevant", "not_relevant", "maybe_relevant", "duplicate", "full_text_needed"] as const;
export type ScreeningStatus = (typeof SCREENING_STATUSES)[number];
export type ScreeningStage = "title_abstract" | "full_text";
export interface ScreeningDecision { status: ScreeningStatus; stage: ScreeningStage; reason: string | null; note: string | null; at: string }
export interface ScreeningEntry { status: ScreeningStatus; stage: ScreeningStage; reason: string | null; note: string | null; at: string; history: ScreeningDecision[] }
export type ScreeningMap = Record<string, ScreeningEntry>;

export const SCREENING_REASONS = ["not_topical", "outside_scope", "wrong_method", "wrong_population", "no_full_text", "duplicate_version", "language", "other"] as const;

export function screeningStatusLabel(lang: Language, s: string): string {
  const map: Record<string, [string, string, string]> = {
    relevant: ["مرتبطة", "Relevant", "Pertinente"],
    not_relevant: ["غير مرتبطة", "Not Relevant", "Non pertinente"],
    maybe_relevant: ["ربما مرتبطة", "Maybe Relevant", "Peut-être pertinente"],
    duplicate: ["مكررة", "Duplicate", "Doublon"],
    full_text_needed: ["تحتاج النص الكامل", "Full Text Needed", "Texte intégral requis"],
    unscreened: ["لم تُفحص", "Unscreened", "Non examinée"]
  };
  const row = map[s];
  return row ? tr(lang, row[0], row[1], row[2]) : s;
}
export function screeningStageLabel(lang: Language, s: string): string {
  const map: Record<string, [string, string, string]> = {
    title_abstract: ["فحص العنوان/المستخلص", "Title/abstract screening", "Examen titre/résumé"],
    full_text: ["فحص النص الكامل", "Full-text screening", "Examen du texte intégral"]
  };
  const row = map[s];
  return row ? tr(lang, row[0], row[1], row[2]) : s;
}
export function screeningReasonLabel(lang: Language, code: string): string {
  const map: Record<string, [string, string, string]> = {
    not_topical: ["خارج الموضوع", "Off topic", "Hors sujet"],
    outside_scope: ["خارج نطاق الدراسة", "Outside study scope", "Hors du périmètre"],
    wrong_method: ["منهج غير مناسب", "Unsuitable method", "Méthode inadaptée"],
    wrong_population: ["عينة/بيئة غير مناسبة", "Unsuitable population/setting", "Population/contexte inadapté"],
    no_full_text: ["النص الكامل غير متاح", "Full text unavailable", "Texte intégral indisponible"],
    duplicate_version: ["نسخة مكررة", "Duplicate version", "Version en double"],
    language: ["لغة غير مشمولة", "Language not covered", "Langue non couverte"],
    other: ["سبب آخر", "Other reason", "Autre raison"]
  };
  const row = map[code];
  return row ? tr(lang, row[0], row[1], row[2]) : code;
}

export function emptyScreening(): ScreeningMap { return {}; }

// Normalize old saved projects (screening used to be a placeholder array).
export function normalizeScreening(raw: unknown): ScreeningMap {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw as ScreeningMap;
  return {};
}

export function screeningCounts(p: { literature: Work[]; screening: ScreeningMap }): Record<string, number> {
  const out: Record<string, number> = { all: p.literature.length, unscreened: 0 };
  for (const s of SCREENING_STATUSES) out[s] = 0;
  for (const w of p.literature) {
    const e = p.screening[w.key];
    if (!e) out.unscreened = (out.unscreened ?? 0) + 1;
    else if (SCREENING_STATUSES.includes(e.status)) out[e.status] = (out[e.status] ?? 0) + 1;
  }
  return out;
}

// Apply one screening decision. Returns an error code or null.
export function applyScreeningDecision(
  p: { literature: Work[]; screening: ScreeningMap },
  value: Record<string, unknown>,
  recordEdit?: (what: string, from: string, to: string) => void
): string | null {
  const key = typeof value.key === "string" ? value.key : "";
  const work = p.literature.find((w) => w.key === key);
  if (!key || !work) return "unknown_study";
  const status = typeof value.status === "string" ? value.status.trim().toLowerCase() : "";
  if (!(SCREENING_STATUSES as readonly string[]).includes(status)) return "invalid_screening_status";
  const reasonRaw = typeof value.reason === "string" ? value.reason.replace(/\s+/g, " ").trim().slice(0, 200) : "";
  const noteRaw = typeof value.note === "string" ? value.note.replace(/\s+/g, " ").trim().slice(0, 500) : "";
  if (status === "not_relevant" && !reasonRaw && !noteRaw) return "exclusion_reason_required";
  const prev = p.screening[key];
  // Stage rule: after "Full Text Needed", Relevant / Not Relevant are full-text
  // decisions; every other change is a title/abstract screening decision.
  const stage: ScreeningStage = prev && prev.status === "full_text_needed" && (status === "relevant" || status === "not_relevant")
    ? "full_text" : "title_abstract";
  const decision: ScreeningDecision = {
    status: status as ScreeningStatus,
    stage,
    reason: reasonRaw || null,
    note: noteRaw || null,
    at: new Date().toISOString()
  };
  p.screening[key] = {
    ...decision,
    history: [...(prev?.history ?? []), decision].slice(-30)
  };
  if (recordEdit) {
    recordEdit("screening", prev ? `${prev.status} (${prev.stage})` : "unscreened", `${decision.status} (${decision.stage})`);
  }
  return null;
}

// ===========================================================================
// 2) Research Evidence Graph
// ===========================================================================
export type GraphLayer = "topic" | "concept" | "subject" | "article" | "author" | "institution" | "reference";
export const GRAPH_LAYERS: GraphLayer[] = ["topic", "concept", "subject", "article", "author", "institution", "reference"];

export interface GraphNode {
  id: string;
  layer: GraphLayer;
  label: string;
  sublabel?: string;
  href?: string;
  source: string;
  evidence: string;
}
export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  type: string;
  label: string;
  source: string;
  evidence: string;
}
export interface EvidenceGraph {
  built_at: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  stats: Record<GraphLayer, number>;
  notes: { ar: string; en: string; fr: string }[];
}

export function graphLayerLabel(lang: Language, layer: string): string {
  const map: Record<string, [string, string, string]> = {
    topic: ["الموضوع", "Topic", "Sujet"],
    concept: ["المفاهيم", "Concepts", "Concepts"],
    subject: ["الموضوعات", "Subjects", "Sujets"],
    article: ["الدراسات", "Articles", "Articles"],
    author: ["المؤلفون", "Authors", "Auteurs"],
    institution: ["المؤسسات", "Institutions", "Institutions"],
    reference: ["المراجع", "References", "Références"]
  };
  const row = map[layer];
  return row ? tr(lang, row[0], row[1], row[2]) : layer;
}
export function graphEdgeLabel(lang: Language, type: string): string {
  const map: Record<string, [string, string, string]> = {
    has_concept: ["مفهوم في الموضوع", "concept of the topic", "concept du sujet"],
    includes_study: ["دراسة في مجموعة الأدبيات", "study in the literature collection", "étude de la collection"],
    concept_in_title: ["يذكر المفهوم في العنوان/الجهة", "mentions the concept in title/venue", "mentionne le concept (titre/source)"],
    authored_by: ["مؤلف", "author", "auteur"],
    affiliated_with: ["جهة مانحة/ناشر", "institution", "institution"],
    supported_by_source: ["مرتكز ببليوغرافي للمفهوم", "concept bibliographic anchor", "ancrage bibliographique du concept"],
    broader: ["أعم", "broader", "plus large"],
    narrower: ["أخص", "narrower", "plus étroit"],
    related: ["ذات صلة", "related", "lié"],
    exact_match: ["تطابق تام", "exact match", "correspondance exacte"],
    close_match: ["تطابق قريب", "close match", "correspondance proche"],
    part_of: ["جزء من", "part of", "fait partie de"],
    used_in: ["مستخدم في", "used in", "utilisé dans"],
    supports: ["يدعم", "supports", "soutient"],
    precedes: ["يسبق", "precedes", "précède"],
    translation_of: ["ترجمة لـ", "translation of", "traduction de"],
    use: ["يستخدم", "uses", "utilise"],
    used_for: ["مستخدم لـ", "used for", "utilisé pour"]
  };
  const row = map[type.toLowerCase()];
  return row ? tr(lang, row[0], row[1], row[2]) : type;
}

function stableHash(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}
function normKey(text: string): string {
  return normalizeArabic(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim();
}
function conceptName(c: SnapshotConcept, lang: Language): string {
  return (lang === "en" ? labelIn(c, "en") : lang === "fr" ? labelIn(c, "fr") : labelIn(c, "ar")) || labelIn(c, "ar") || labelIn(c, "en") || c.page_title || c.public_id;
}

export interface GraphProjectInput {
  chosen_topic: string;
  topic: string;
  concepts: Array<{ id: string; url: string; ar: string; en: string; fr: string; labels: Array<{ lang: string; text: string }> }>;
  literature: Work[];
  searches: Array<{ provider: string; query: string; result_count: number; executed_at: string }>;
}

export function buildEvidenceGraph(project: GraphProjectInput, snapshot: Snapshot | null, lang: Language): EvidenceGraph {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const nodeIds = new Set<string>();
  const edgeIds = new Set<string>();
  const addNode = (n: GraphNode) => { if (nodeIds.has(n.id)) return; nodeIds.add(n.id); nodes.push(n); };
  const addEdge = (e: Omit<GraphEdge, "id">) => {
    const id = `${e.from}->${e.to}:${e.type}`;
    if (edgeIds.has(id) || !nodeIds.has(e.from) || !nodeIds.has(e.to)) return;
    edgeIds.add(id); edges.push({ ...e, id });
  };
  const snapByPublic = new Map<string, SnapshotConcept>();
  for (const c of snapshot?.concepts ?? []) snapByPublic.set(c.public_id, c);

  const topicText = project.chosen_topic || project.topic || "";
  const topicId = "topic:project";
  addNode({
    id: topicId, layer: "topic", label: topicText || "—",
    href: "/research", source: tr(lang, "ملف البحث — الموضوع المعتمد", "Research file — adopted topic", "Dossier de recherche — sujet retenu"),
    evidence: tr(lang, `الموضوع المعتمد في مشروع البحث: «${topicText}».`, `Adopted topic of the research project: "${topicText}".`, `Sujet retenu du projet : « ${topicText} ».`)
  });

  const conceptIdByPub = new Map<string, string>();
  for (const c of project.concepts) {
    const id = `concept:${c.id}`;
    conceptIdByPub.set(c.id, id);
    const name = (lang === "en" ? c.en : lang === "fr" ? c.fr : c.ar) || c.ar || c.en || c.id;
    const snapC = snapByPublic.get(c.id);
    const matched = (snapC?.labels ?? []).map((l) => l.text ?? "").filter((t) => t.length >= 3 && normKey(topicText).includes(normKey(t)));
    addNode({
      id, layer: "concept", label: name, sublabel: c.id, href: c.url,
      source: tr(lang, "قاموس SAL Gate — اللقطة المنشورة", "SAL Gate glossary — published snapshot", "Glossaire SAL Gate — instantané publié"),
      evidence: tr(lang, `المفهوم من قاموس SAL Gate، المعرّف ${c.id}، والرابط ${c.url}.`, `Concept from the SAL Gate glossary, ID ${c.id}, link ${c.url}.`, `Concept du glossaire SAL Gate, identifiant ${c.id}, lien ${c.url}.`)
    });
    addEdge({
      from: topicId, to: id, type: "has_concept", label: graphEdgeLabel(lang, "has_concept"),
      source: tr(lang, "لقطة SAL Gate المنشورة + موضوع المشروع", "Published SAL Gate snapshot + project topic", "Instantané SAL Gate + sujet du projet"),
      evidence: matched.length
        ? tr(lang, `تسمية المفهوم «${matched[0]}» وردت في موضوع البحث وطابقتها لقطة SAL Gate (${c.id}).`, `Concept label "${matched[0]}" occurs in the research topic and matched the SAL Gate snapshot (${c.id}).`, `Le libellé « ${matched[0]} » figure dans le sujet et correspond à l'instantané SAL Gate (${c.id}).`)
        : tr(lang, `المفهوم مستخرج لموضوع البحث من لقطة SAL Gate (${c.id}).`, `Concept extracted for the research topic from the SAL Gate snapshot (${c.id}).`, `Concept extrait pour le sujet depuis l'instantané SAL Gate (${c.id}).`)
    });
  }

  // Subjects + references from the published snapshot (relations and evidence of project concepts only).
  for (const c of project.concepts) {
    const snapC = snapByPublic.get(c.id);
    if (!snapC) continue;
    const fromId = conceptIdByPub.get(c.id)!;
    for (const rel of snapC.relations ?? []) {
      const other = snapByPublic.get(rel.other_id);
      if (!other) continue;
      if (project.concepts.some((x) => x.id === other.public_id)) continue;
      const subId = `subject:${other.public_id}`;
      const otherName = conceptName(other, lang);
      const relLabel = graphEdgeLabel(lang, rel.type);
      addNode({
        id: subId, layer: "subject", label: otherName, sublabel: other.public_id, href: other.canonical_url || `/c/${other.public_id}`,
        source: tr(lang, "قاموس SAL Gate — علاقة منشورة", "SAL Gate glossary — published relation", "Glossaire SAL Gate — relation publiée"),
        evidence: tr(lang, `مفهوم منشور في SAL Gate (${other.public_id}) ترتبط به علاقة «${relLabel}» مع ${c.id}.`, `Published SAL Gate concept (${other.public_id}) linked by a "${relLabel}" relation to ${c.id}.`, `Concept publié SAL Gate (${other.public_id}) lié par une relation « ${relLabel} » à ${c.id}.`)
      });
      const evidence = tr(lang, `علاقة منشورة في SAL Gate: ${c.id} —${relLabel}— ${other.public_id} («${otherName}»).`, `Published relation in SAL Gate: ${c.id} —${relLabel}— ${other.public_id} ("${otherName}").`, `Relation publiée dans SAL Gate : ${c.id} —${relLabel}— ${other.public_id} (« ${otherName} »).`);
      if (rel.direction === "incoming") {
        addEdge({ from: subId, to: fromId, type: rel.type, label: relLabel, source: tr(lang, "لقطة SAL Gate — علاقة منشورة", "SAL Gate snapshot — published relation", "Instantané SAL Gate — relation publiée"), evidence });
      } else {
        addEdge({ from: fromId, to: subId, type: rel.type, label: relLabel, source: tr(lang, "لقطة SAL Gate — علاقة منشورة", "SAL Gate snapshot — published relation", "Instantané SAL Gate — relation publiée"), evidence });
      }
    }
    for (const ev of snapC.evidence ?? []) {
      for (const src of ev.sources ?? []) {
        if (!src || !src.title) continue;
        const refId = `reference:${src.source_id || stableHash(src.title)}`;
        const yearPart = src.year ? ` (${src.year})` : "";
        addNode({
          id: refId, layer: "reference", label: src.title, sublabel: `${src.source_id}${yearPart}`,
          href: src.url ?? undefined,
          source: tr(lang, "لقطة SAL Gate — مصادر المفهوم", "SAL Gate snapshot — concept sources", "Instantané SAL Gate — sources du concept"),
          evidence: tr(lang, `مرتكز ببليوغرافي/سياقي مسجّل للمفهوم ${c.id} في لقطة SAL Gate: ${src.source_id} · ${src.title}${yearPart}${src.url ? ` · ${src.url}` : ""}.`, `Bibliographic/context anchor recorded for concept ${c.id} in the SAL Gate snapshot: ${src.source_id} · ${src.title}${yearPart}${src.url ? ` · ${src.url}` : ""}.`, `Ancrage bibliographique enregistré pour le concept ${c.id} dans l'instantané SAL Gate : ${src.source_id} · ${src.title}${yearPart}${src.url ? ` · ${src.url}` : ""}.`)
        });
        addEdge({
          from: fromId, to: refId, type: "supported_by_source", label: graphEdgeLabel(lang, "supported_by_source"),
          source: tr(lang, "لقطة SAL Gate — مصادر المفهوم", "SAL Gate snapshot — concept sources", "Instantané SAL Gate — sources du concept"),
          evidence: tr(lang, `المصدر ${src.source_id} («${src.title}») مرتبط بالمفهوم ${c.id} في أدلة اللقطة المنشورة؛ مرتكز ببليوغرافي/سياقي لا دليل حرفي على التعريف.`, `Source ${src.source_id} ("${src.title}") is linked to concept ${c.id} in the published snapshot evidence; a bibliographic/context anchor, not literal proof of the definition.`, `La source ${src.source_id} (« ${src.title} ») est liée au concept ${c.id} dans les preuves de l'instantané ; ancrage bibliographique, pas preuve littérale.`)
        });
      }
    }
  }

  // Articles, authors and institutions from the real fetched literature.
  const authorIds = new Map<string, string>();
  const institutionIds = new Map<string, string>();
  const searchByProvider = new Map<string, string>();
  for (const s of project.searches) if (s.provider !== "all" && !searchByProvider.has(s.provider)) searchByProvider.set(s.provider, s.query);
  for (const w of project.literature) {
    const artId = `article:${w.key}`;
    const srcLabel = PROVIDER_LABELS[w.source] ?? w.source_label ?? w.source;
    const idNote = w.doi ? ` · DOI ${w.doi}` : w.handle ? ` · Handle ${w.handle}` : "";
    addNode({
      id: artId, layer: "article", label: w.title.slice(0, 120), sublabel: `${w.year ?? "—"} · ${srcLabel}`,
      href: w.record_url, source: `${srcLabel} — ${w.record_url}`,
      evidence: tr(lang, `سجل حقيقي أعاده ${srcLabel} (${w.type}${idNote}). رابط السجل: ${w.record_url}`, `Real record returned by ${srcLabel} (${w.type}${idNote}). Record link: ${w.record_url}`, `Notice réelle renvoyée par ${srcLabel} (${w.type}${idNote}). Lien : ${w.record_url}`)
    });
    const query = searchByProvider.get(w.source);
    addEdge({
      from: topicId, to: artId, type: "includes_study", label: graphEdgeLabel(lang, "includes_study"),
      source: `${srcLabel}${query ? ` — ${tr(lang, "استعلام", "query", "requête")}: ${query}` : ""}`,
      evidence: tr(lang, `ضمن مجموعة أدبيات المشروع؛ أعاده ${srcLabel}${query ? ` لاستعلام المشروع «${query}»` : ""}. المصدر: ${w.record_url}`, `Part of the project literature collection; returned by ${srcLabel}${query ? ` for the project query "${query}"` : ""}. Source: ${w.record_url}`, `Fait partie de la collection du projet ; renvoyé par ${srcLabel}${query ? ` pour la requête « ${query} »` : ""}. Source : ${w.record_url}`)
    });
    // Concept mentions: only when a concept label actually occurs in title/venue.
    const hay = normKey(`${w.title} ${w.venue ?? ""}`);
    for (const c of project.concepts) {
      const label = (c.labels ?? []).map((l) => normKey(l.text ?? "")).find((l) => l.length >= 4 && hay.includes(l));
      const cid = conceptIdByPub.get(c.id);
      if (!label || !cid) continue;
      addEdge({
        from: cid, to: artId, type: "concept_in_title", label: graphEdgeLabel(lang, "concept_in_title"),
        source: `${srcLabel} — ${w.record_url}`,
        evidence: tr(lang, `عنوان السجل أو جهته يذكر «${label}» المطابقة لتسمية المفهوم ${c.id} في SAL Gate. السجل: ${w.record_url}`, `Record title or venue mentions "${label}" matching SAL Gate concept ${c.id}. Record: ${w.record_url}`, `Le titre ou la source mentionne « ${label} » correspondant au concept SAL Gate ${c.id}. Notice : ${w.record_url}`)
      });
    }
    // Authors: real author names of this record.
    for (const author of w.authors.slice(0, 6)) {
      const k = normKey(author);
      if (!k) continue;
      let aid = authorIds.get(k);
      if (!aid) {
        aid = `author:${stableHash(k)}`;
        authorIds.set(k, aid);
        addNode({
          id: aid, layer: "author", label: author, source: `${srcLabel} — ${w.record_url}`,
          evidence: tr(lang, `اسم المؤلف «${author}» مذكور في سجل ${srcLabel}: ${w.title.slice(0, 100)} (${w.record_url}).`, `Author name "${author}" listed in the ${srcLabel} record: ${w.title.slice(0, 100)} (${w.record_url}).`, `Nom d'auteur « ${author} » dans la notice ${srcLabel} : ${w.title.slice(0, 100)} (${w.record_url}).`)
        });
      }
      addEdge({
        from: artId, to: aid, type: "authored_by", label: graphEdgeLabel(lang, "authored_by"),
        source: `${srcLabel} — ${w.record_url}`,
        evidence: tr(lang, `المؤلف «${author}» مذكور في سجل ${srcLabel} (${w.record_url}).`, `Author "${author}" listed in the ${srcLabel} record (${w.record_url}).`, `Auteur « ${author} » dans la notice ${srcLabel} (${w.record_url}).`)
      });
    }
    // Institutions: awarding/publishing institution of theses (venue field of thesis records).
    if (w.type === "thesis" && w.venue) {
      const k = normKey(w.venue);
      if (k) {
        let iid = institutionIds.get(k);
        if (!iid) {
          iid = `institution:${stableHash(k)}`;
          institutionIds.set(k, iid);
          addNode({
            id: iid, layer: "institution", label: w.venue, source: `${srcLabel} — ${w.record_url}`,
            evidence: tr(lang, `الجهة «${w.venue}» مذكورة كجهة مانحة/ناشر في سجل أطروحة من ${srcLabel} (${w.record_url}).`, `Institution "${w.venue}" listed as awarding institution/publisher in a thesis record from ${srcLabel} (${w.record_url}).`, `Institution « ${w.venue} » indiquée dans une notice de thèse de ${srcLabel} (${w.record_url}).`)
          });
        }
        addEdge({
          from: artId, to: iid, type: "affiliated_with", label: graphEdgeLabel(lang, "affiliated_with"),
          source: `${srcLabel} — ${w.record_url}`,
          evidence: tr(lang, `الجهة «${w.venue}» من سجل الأطروحة «${w.title.slice(0, 90)}» (${w.record_url}).`, `Institution "${w.venue}" from thesis record "${w.title.slice(0, 90)}" (${w.record_url}).`, `Institution « ${w.venue} » de la notice de thèse « ${w.title.slice(0, 90)} » (${w.record_url}).`)
        });
      }
    }
  }

  const stats = {} as Record<GraphLayer, number>;
  for (const l of GRAPH_LAYERS) stats[l] = nodes.filter((n) => n.layer === l).length;
  const notes: EvidenceGraph["notes"] = [
    { ar: "كل عقدة وعلاقة هنا مبنية على بيانات المشروع أو لقطة SAL Gate المنشورة، مع ذكر المصدر وسبب الربط.", en: "Every node and edge here is built from project data or the published SAL Gate snapshot, with its source and linking reason.", fr: "Chaque nœud et relation provient des données du projet ou de l'instantané SAL Gate, avec sa source et sa raison." },
    { ar: "قوائم مراجع الدراسات لا تعيدها المصادر الحالية؛ لذلك عقد المراجع هنا هي المرتكزات الببليوغرافية المسجلة للمفاهيم في لقطة SAL Gate فقط.", en: "The current sources do not return study reference lists; reference nodes here are only the bibliographic anchors recorded for concepts in the published SAL Gate snapshot.", fr: "Les sources actuelles ne renvoient pas les bibliographies des études ; les nœuds de référence sont uniquement les ancrages enregistrés pour les concepts dans l'instantané SAL Gate." }
  ];
  return { built_at: new Date().toISOString(), nodes, edges, stats, notes };
}

// ===========================================================================
// 3) Research Methodology Advisor
// ===========================================================================
export interface MethodologyMethod { name: string; description: string; tools: string[]; limits: string[] }
export interface MethodologyReference {
  key: string; title: string; authors: string[]; year: string | null;
  source: string; source_label: string; record_url: string; doi: string | null; why: string;
}
export interface MethodologyGlossaryAnchor { id: string; title: string; url: string; definition: string }
export interface MethodologyAdvice {
  at: string;
  question: string;
  topic: string;
  lang: Language;
  methods: MethodologyMethod[];
  references: MethodologyReference[];
  glossary: MethodologyGlossaryAnchor[];
  sufficiency: "sufficient" | "partial" | "none";
  sufficiency_note: string;
}

const METHODOLOGY_INTENT_RE = /(منهج|منهجيه|منهجية|طريقه البحث|طريقة البحث|طرق البحث|أدوات جمع|ادوات جمع|أداة جمع|جمع البيانات|كيف أجمع|كيف اجمع|كيف أختار المنهج|المنهج المناسب|methodolog|research method|methods? for|data collection|how to collect|quelle m[eé]thode|m[eé]thodolog|outils de collect)/i;

export function isMethodologyQuestion(text: string): boolean {
  return METHODOLOGY_INTENT_RE.test(normalizeArabic(text));
}

export function methodologyPrompt(lang: Language): string {
  return tr(lang, "اقترح لي المنهجية المناسبة لموضوعي وأدوات جمع البيانات وحدود كل منهج", "Suggest suitable methodologies for my topic, data-collection tools and limits", "Proposez des méthodologies adaptées à mon sujet, les outils de collecte et leurs limites");
}

const METHOD_REF_RE = /(منهجيّة|منهجية|منهج\b|methodolog|research method|إطار مقترح|proposed framework|استبيان|استبانة|questionnaire|تحليل المحتوى|content analysis|دلفي|دلفي|delphi|شبه تجريبي|شبه تجريبي|quasi[- ]experiment|تجريبي|experiment|مقياس|scale\b|نموذج تقييم|evaluation model|معايير تقييم|evaluation criteria|مراجعة منهجية|systematic review|مراجعة الأدبيات|literature review|مسح|survey|مقابلة|interview)/i;

export function buildMethodologyAdvice(project: {
  chosen_topic: string; topic: string; answers: string[];
  concepts: Array<{ id: string; url: string; ar: string; en: string; fr: string; labels: Array<{ lang: string; text: string }> }>;
  literature: Work[];
}, snapshot: Snapshot | null, question: string, lang: Language): MethodologyAdvice {
  const topic = project.chosen_topic || project.topic || "";
  const conceptText = project.concepts.map((c) => `${c.ar} ${c.en} ${c.fr}`).join(" ");
  const all = `${topic} ${conceptText} ${project.answers.join(" ")}`;
  const tech = /ذكاء|نماذج لغوية|نموذج لغوي|llm|artifici|intelligence|language model|modèles? de langue|IA\b/i.test(all);
  const catalog = /مكتب|فهرسة|بيانات وصفية|مارك|marc|metadata|catalog|biblioth|métadonnées/i.test(all);
  const evaluation = /تقييم|جودة|قياس|evalu|quality|assess|évaluation/i.test(all);
  const librarySetting = /مكتبة|مكتبات|جامعة|جامعات|library|libraries|university|bibliothèque/i.test(all);

  const methods: MethodologyMethod[] = [];
  if (tech) {
    methods.push({
      name: tr(lang, "المنهج شبه التجريبي المقارن", "Comparative quasi-experimental method", "Méthode quasi-expérimentale comparative"),
      description: tr(lang, "توليد المخرجات (مثل البيانات الوصفية) بالنموذج ثم مقارنتها بمعيار مرجعي أو بمخرجات المفهرسين البشريين تحت شروط ثابتة.", "Generate outputs (e.g. metadata) with the model, then compare them with a reference standard or with human cataloguers under fixed conditions.", "Générer les sorties avec le modèle, puis les comparer à une norme de référence ou à des catalogueurs humains dans des conditions fixes."),
      tools: [
        tr(lang, "قائمة تحقق لمطابقة الحقول مع المعيار (مثل MARC21)", "Checklist mapping fields to the standard (e.g. MARC21)", "Grille de correspondance des champs avec la norme (ex. MARC21)"),
        tr(lang, "عينة مرجعية من السجلات + مصفوفة تقييم (اكتمال، صحة، اتساق)", "Reference sample of records + evaluation matrix (completeness, accuracy, consistency)", "Échantillon de référence + matrice d'évaluation (complétude, exactitude, cohérence)"),
        tr(lang, "اختبارات إحصائية للمقارنة بين المجموعتين", "Statistical tests comparing the two groups", "Tests statistiques comparant les deux groupes")
      ],
      limits: [
        tr(lang, "حجم العينة المحدود قد يضعف قابلية التعميم", "A small sample limits generalisation", "Un petit échantillon limite la généralisation"),
        tr(lang, "تغيّر النماذج بسرعة قد يجعل النتائج مرتبطة بإصدار معيّن", "Fast model changes tie results to one version", "L'évolution rapide des modèles lie les résultats à une version"),
        tr(lang, "لا يعزل السبب كاملًا: أثر الصياغة والمدخلات يبقى قائمًا", "It does not fully isolate causes: prompt and input effects remain", "Il n'isole pas toutes les causes : les effets des consignes demeurent")
      ]
    });
  }
  if (catalog || !methods.length) {
    methods.push({
      name: tr(lang, "تحليل المحتوى / تحليل الوثائق", "Content / document analysis", "Analyse de contenu / documentaire"),
      description: tr(lang, "تحليل السجلات أو الوثائق أو المخرجات وفق فئات محددة مسبقًا وقياس جودتها أو خصائصها.", "Analyse records, documents or outputs against predefined categories and measure their quality or properties.", "Analyser notices, documents ou sorties selon des catégories prédéfinies et mesurer leur qualité."),
      tools: [
        tr(lang, "استمارة تحليل محتوى مبنية على المعيار أو الأدبيات", "Content-analysis form built from the standard or literature", "Grille d'analyse construite à partir de la norme ou de la littérature"),
        tr(lang, "اتفاق المقيمين (مثل كابا) لضبط ثبات التحليل", "Inter-rater agreement (e.g. Kappa) to control reliability", "Accord inter-évaluateurs (ex. Kappa) pour la fiabilité"),
        tr(lang, "جداول تبادلية ومؤشرات وصفية", "Cross-tabulations and descriptive indicators", "Tableaux croisés et indicateurs descriptifs")
      ],
      limits: [
        tr(lang, "يعتمد على حكم الباحث في تصنيف الفئات", "Depends on the researcher's judgement in coding", "Dépend du jugement du chercheur lors du codage"),
        tr(lang, "يصف الواقع ولا يفسر أسبابه وحده", "Describes the state but does not explain causes alone", "Décrit l'état mais n'explique pas seul les causes"),
        tr(lang, "جودة النتائج رهينة بجودة السجلات المدروسة", "Result quality depends on the quality of the records studied", "La qualité des résultats dépend des notices étudiées")
      ]
    });
  }
  if (librarySetting || !methods.length) {
    methods.push({
      name: tr(lang, "المسح الوصفي (استبيان/مقابلة)", "Descriptive survey (questionnaire/interview)", "Enquête descriptive (questionnaire/entretien)"),
      description: tr(lang, "قياس الممارسات والآراء والاحتياجات لدى المفهرسين أو المستفيدين في البيئة المدروسة.", "Measure practices, opinions and needs of cataloguers or users in the studied setting.", "Mesurer pratiques, opinions et besoins des catalogueurs ou usagers."),
      tools: [
        tr(lang, "استبيان إلكتروني بمقياس ليكرت", "Online questionnaire with a Likert scale", "Questionnaire en ligne avec échelle de Likert"),
        tr(lang, "مقابلات نصف مقننة مع عينة قصدية", "Semi-structured interviews with a purposive sample", "Entretiens semi-directifs avec un échantillon raisonné"),
        tr(lang, "عينة عشوائية أو طبقية حسب نوع المكتبة", "Random or stratified sample by library type", "Échantillon aléatoire ou stratifié par type de bibliothèque")
      ],
      limits: [
        tr(lang, "تحيّز الاستجابة والاسترجاع الذاتي", "Response and self-report bias", "Biais de réponse et d'auto-déclaration"),
        tr(lang, "عدد العاملين المحدود في المكتبات قد يقيّد العينة", "Small library staff numbers can limit the sample", "Le faible effectif des bibliothèques peut limiter l'échantillon"),
        tr(lang, "لا يثبت علاقة سببية", "It does not establish causality", "N'établit pas de causalité")
      ]
    });
  }
  if (librarySetting) {
    methods.push({
      name: tr(lang, "دراسة الحالة", "Case study", "Étude de cas"),
      description: tr(lang, "فحص معمّق لسياق مؤسسي واحد أو عدد محدود من المكتبات يجمع بين أدوات كمية ونوعية.", "In-depth examination of one institutional setting or a few libraries, mixing quantitative and qualitative tools.", "Examen approfondi d'un contexte ou de quelques bibliothèques, mêlant outils quantitatifs et qualitatifs."),
      tools: [
        tr(lang, "مقابلات معمّقة مع المفهرسين والمسؤولين", "In-depth interviews with cataloguers and managers", "Entretiens approfondis avec catalogueurs et responsables"),
        tr(lang, "ملاحظة مباشرة لعملية الفهرسة", "Direct observation of the cataloguing process", "Observation directe du catalogage"),
        tr(lang, "تحليل وثائق وسجلات المكتبة", "Analysis of library documents and records", "Analyse des documents et notices de la bibliothèque")
      ],
      limits: [
        tr(lang, "قابلية التعميم على مكتبات أخرى محدودة", "Limited generalisation to other libraries", "Généralisation limitée à d'autres bibliothèques"),
        tr(lang, "يستهلك وقتًا وجهدًا كبيرين", "Time- and effort-intensive", "Chronophage et exigeant"),
        tr(lang, "يتأثر بعلاقة الباحث بالميدان", "Influenced by the researcher's relation to the field", "Influencé par la relation du chercheur au terrain")
      ]
    });
  }

  const references: MethodologyReference[] = [];
  for (const w of project.literature) {
    const hay = `${w.title} ${w.abstract ?? ""}`;
    const m = METHOD_REF_RE.exec(hay);
    if (!m) continue;
    references.push({
      key: w.key, title: w.title, authors: w.authors, year: w.year,
      source: w.source, source_label: PROVIDER_LABELS[w.source] ?? w.source_label ?? w.source,
      record_url: w.record_url, doi: w.doi,
      why: tr(lang, `سجل حقيقي من مجموعة أدبيات المشروع؛ عنوانه أو مستخلصه يذكر مؤشرًا منهجيًا («${m[1]}»).`, `Real record from the project literature collection; its title or abstract mentions a methodological indicator ("${m[1]}").`, `Notice réelle de la collection du projet ; titre ou résumé contient un indicateur méthodologique (« ${m[1]} »).`)
    });
    if (references.length >= 8) break;
  }

  const glossary: MethodologyGlossaryAnchor[] = [];
  const snapByPublic = new Map<string, SnapshotConcept>();
  for (const c of snapshot?.concepts ?? []) snapByPublic.set(c.public_id, c);
  for (const c of project.concepts) {
    const sc = snapByPublic.get(c.id);
    const def = sc ? (anyDefinition(sc) || definitionIn(sc, lang)) : "";
    if (!sc || !def) continue;
    glossary.push({ id: c.id, title: (lang === "en" ? c.en : lang === "fr" ? c.fr : c.ar) || c.en || c.ar || c.id, url: c.url, definition: def.slice(0, 300) });
  }

  const sufficiency: MethodologyAdvice["sufficiency"] = references.length >= 3 ? "sufficient" : references.length >= 1 ? "partial" : "none";
  const sufficiency_note = sufficiency === "sufficient"
    ? tr(lang, `توجد ${references.length} دراسة حقيقية في مجموعة أدبيات مشروعك يمكن الاستناد إليها منهجيًا (من ${new Set(references.map((r) => r.source)).size} مصدر).`, `${references.length} real studies in your project collection can support methodology choices (from ${new Set(references.map((r) => r.source)).size} sources).`, `${references.length} études réelles de votre collection peuvent appuyer les choix méthodologiques (de ${new Set(references.map((r) => r.source)).size} sources).`)
    : sufficiency === "partial"
      ? tr(lang, `المراجع المنهجية المتاحة في مجموعة أدبيات مشروعك قليلة (${references.length} فقط). لا أضيف مراجع من خارج ما رجع فعلًا من المصادر.`, `Methodology references in your project collection are few (only ${references.length}). I do not add references beyond what the sources actually returned.`, `Les références méthodologiques de votre collection sont peu nombreuses (${references.length}). Je n'ajoute rien hors des sources réelles.`)
      : tr(lang, "لا توجد في مجموعة أدبيات مشروعك الحالية مراجع منهجية كافية لهذا الموضوع. لا أختلق مراجع؛ وسّع استعلامات الأدبيات (مثل: methodology, evaluation framework, survey) ثم أعد السؤال.", "There are not enough methodology references in your current project literature for this topic. I do not invent references; widen the literature queries (e.g. methodology, evaluation framework, survey) and ask again.", "Il n'y a pas assez de références méthodologiques dans votre collection actuelle. Je n'invente pas de références ; élargissez les requêtes (methodology, evaluation framework, survey) puis redemandez.");

  return {
    at: new Date().toISOString(), question: question.slice(0, 500), topic, lang,
    methods, references, glossary, sufficiency, sufficiency_note
  };
}

export function formatMethodologyReply(a: MethodologyAdvice): string {
  const lang = a.lang;
  const lines: string[] = [];
  lines.push(tr(lang, `المنهجية المقترحة لموضوع «${a.topic}» (إرشاد منهجي، وليس مرجعًا مؤلفًا):`, `Suggested methodology for "${a.topic}" (method guidance, not fabricated references):`, `Méthodologie suggérée pour « ${a.topic} » (orientation, sans références inventées) :`));
  for (const m of a.methods) {
    lines.push("", `■ ${m.name} — ${m.description}`);
    lines.push(`  ${tr(lang, "أدوات جمع البيانات", "Data-collection tools", "Outils de collecte")}: ${m.tools.join("؛ ")}`);
    lines.push(`  ${tr(lang, "الحدود", "Limits", "Limites")}: ${m.limits.join("؛ ")}`);
  }
  lines.push("", tr(lang, `المراجع المنهجية من مجموعة أدبيات مشروعك (${a.references.length}):`, `Methodology references from your project collection (${a.references.length}):`, `Références méthodologiques de votre collection (${a.references.length}) :`), a.sufficiency_note);
  for (const r of a.references) {
    lines.push(`• ${r.title}${r.year ? ` (${r.year})` : ""} — ${r.source_label}${r.doi ? ` · DOI ${r.doi}` : ""}`);
  }
  if (a.glossary.length) {
    lines.push("", tr(lang, "مفاهيم SAL Gate بتعريفات منشورة مرتبطة بالموضوع:", "SAL Gate concepts with published definitions linked to the topic:", "Concepts SAL Gate avec définitions publiées :"));
    for (const g of a.glossary) lines.push(`• ${g.title} (${g.id})`);
  }
  lines.push("", tr(lang, "حُفظت هذه الإرشادات في المشروع (قسم المنهجية) ويمكن الرجوع إليها من ملف البحث.", "This guidance is saved in the project (methodology section) and can be reopened from the research file.", "Ces conseils sont enregistrés dans le projet (section méthodologie)."));
  return lines.join("\n");
}
