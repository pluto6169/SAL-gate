// /research workspace inside Hypatia: project page, project home, and the
// JSON APIs used by Hypatia's research mode (/api/research/chat) and the
// workspace memory controls (/api/research/project). Renders the six
// requested outputs, research memory, search reproducibility and — at the
// very bottom in a separate section — external search links for sources
// without a machine API. Accounts: existing session only (currentUser); no
// changes to the accounts system.

import { escapeHtml as esc, document } from "../lib/html";
import { languageCookieHeader, siteLanguage, siteTheme, type Language, type Theme } from "../lib/i18n";
import { currentUser, verifyCsrf } from "../lib/accounts";
import { apiError, json, readJson } from "../lib/responses";
import { snap } from "../lib/snapshot-read";
import type { Env } from "../types";
import type { SessionUser } from "../lib/accounts";
import {
  applyProjectAction,
  buildBrief,
  buildPlan,
  buildProfile,
  buildQueries,
  cleanTopicText,
  conceptMap,
  createProject,
  externalSearchLinks,
  getProject,
  glossaryMatch,
  listProjects,
  recordEdit,
  researchChat,
  saveProject,
  type ResearchConcept,
  type ResearchProject
} from "../lib/research-workspace";
import { analyzeTopicTerms, templateTerms } from "../lib/research-topic";
import { approachLabel, formatLabel } from "../lib/prompts/research-ideation";
import { EXTERNAL_SOURCES, PROVIDER_LABELS, type Work as WorkType } from "../lib/research-sources";
import {
  GRAPH_LAYERS,
  SCREENING_REASONS,
  SCREENING_STATUSES,
  buildEvidenceGraph,
  buildMethodologyAdvice,
  graphEdgeLabel,
  graphLayerLabel,
  methodologyPrompt,
  screeningCounts,
  screeningReasonLabel,
  screeningStageLabel,
  screeningStatusLabel,
  type EvidenceGraph,
  type GraphEdge,
  type GraphNode,
  type ScreeningEntry
} from "../lib/research-advanced";

function tr(lang: Language, ar: string, en: string, fr: string): string {
  return lang === "en" ? en : lang === "fr" ? fr : ar;
}

const PER_PAGE = 10;

function langLabel(lang: Language, code: string): string {
  const map: Record<string, [string, string, string]> = {
    ar: ["العربية", "Arabic", "Arabe"],
    en: ["الإنجليزية", "English", "Anglais"],
    fr: ["الفرنسية", "French", "Français"],
    other: ["لغات أخرى", "Other languages", "Autres langues"]
  };
  const row = map[code];
  return row ? tr(lang, row[0], row[1], row[2]) : code;
}
function typeLabel(lang: Language, t: string): string {
  const map: Record<string, [string, string, string]> = {
    article: ["مقال", "Article", "Article"],
    book: ["كتاب", "Book", "Livre"],
    thesis: ["أطروحة/رسالة", "Thesis", "Thèse"],
    other: ["مصدر آخر", "Other", "Autre"]
  };
  const row = map[t];
  return row ? tr(lang, row[0], row[1], row[2]) : t;
}
function accessLabel(lang: Language, a: string): string {
  if (a === "open") return tr(lang, "وصول مفتوح", "Open access", "Accès ouvert");
  if (a === "metadata_only") return tr(lang, "بيانات وصفية فقط", "Metadata only", "Métadonnées seulement");
  return tr(lang, "غير محدد", "Unknown", "Inconnu");
}
function relationLabel(lang: Language, type: string): string {
  const map: Record<string, [string, string, string]> = {
    broader: ["أعم", "Broader", "Plus large"], narrower: ["أخص", "Narrower", "Plus étroit"],
    related: ["ذات صلة", "Related", "Lié"], exact_match: ["تطابق تام", "Exact match", "Correspondance exacte"],
    close_match: ["تطابق قريب", "Close match", "Correspondance proche"], part_of: ["جزء من", "Part of", "Fait partie de"],
    used_in: ["مستخدم في", "Used in", "Utilisé dans"], supports: ["يدعم", "Supports", "Soutient"],
    precedes: ["يسبق", "Precedes", "Précède"], translation_of: ["ترجمة لـ", "Translation of", "Traduction de"],
    use: ["يستخدم", "Uses", "Utilise"], used_for: ["مستخدم لـ", "Used for", "Utilisé pour"]
  };
  const row = map[type.toLowerCase()];
  return row ? tr(lang, row[0], row[1], row[2]) : type;
}
function createdAt(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16).replace("T", " ");
  return `${d.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

// --- APIs ------------------------------------------------------------------
export async function researchChatApi(request: Request, env: Env, _url: URL, ctx?: ExecutionContext): Promise<Response> {
  if (request.method !== "POST") return apiError(405, "method_not_allowed", "Use POST.");
  const found = await currentUser(request, env);
  if (!found) {
    return json({ ok: false, status: "auth_required", error: "auth_required", message: "سجّل الدخول أولًا لاستخدام البحث العلمي." }, 401);
  }
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const v = body.value as { q?: unknown; lang?: unknown; project_id?: unknown };
  const lang: Language = v.lang === "en" || v.lang === "fr" ? v.lang : "ar";
  const q = typeof v.q === "string" ? v.q : "";
  const projectId = typeof v.project_id === "string" && v.project_id.trim() ? v.project_id.trim() : null;
  const waitUntil = ctx && typeof ctx.waitUntil === "function" ? (p: Promise<unknown>) => ctx.waitUntil(p) : undefined;
  const out = await researchChat(env, found.user, { q, lang, project_id: projectId }, waitUntil);
  return json(out, out.ok ? 200 : out.status === "forbidden" ? 403 : 400);
}

export async function researchProjectApi(request: Request, env: Env, url: URL): Promise<Response> {
  const found = await currentUser(request, env);
  if (!found) return apiError(401, "unauthorized", "سجّل الدخول أولًا.");
  if (request.method === "GET" || request.method === "HEAD") {
    const id = (url.searchParams.get("project") ?? url.searchParams.get("id") ?? "").trim();
    const project = id ? await getProject(env, id) : null;
    if (!project || String(project.user_id) !== String(found.user.id)) return apiError(404, "not_found", "Project not found.");
    return json({ ok: true, project });
  }
  if (request.method !== "POST") return apiError(405, "method_not_allowed", "Use GET or POST.");
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const v = body.value as Record<string, unknown>;
  if (!(await verifyCsrf(request, env, typeof v.csrf_token === "string" ? v.csrf_token : null))) {
    return apiError(403, "csrf_failed", "Invalid CSRF token.");
  }
  const id = typeof v.project_id === "string" ? v.project_id.trim() : "";
  const project = id ? await getProject(env, id) : null;
  if (!project || String(project.user_id) !== String(found.user.id)) return apiError(404, "not_found", "Project not found.");
  const action = typeof v.action === "string" ? v.action : "";
  const err = applyProjectAction(project, action, v);
  if (err) return apiError(400, err, "Action failed.");
  await saveProject(env, project);
  return json({ ok: true, project });
}

// --- Rendering helpers -----------------------------------------------------
function pageHeadStyles(): string {
  return `<link rel="stylesheet" href="/research-workspace.css">`;
}

function shellResponse(html: string, lang: Language, request: Request, url: URL, status = 200, setLang = false): Response {
  const headers: Record<string, string> = { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store", vary: "Cookie" };
  if (setLang) headers["set-cookie"] = languageCookieHeader(lang);
  const res = new Response(html, { status, headers });
  return request.method === "HEAD" ? new Response(null, res) : res;
}

function signInPrompt(lang: Language, theme: Theme, request: Request, env: Env, url: URL, user: SessionUser | null, status = 401): Response {
  const next = `/research${url.search}`;
  const loginHref = `/login?next=${encodeURIComponent(next)}${lang === "ar" ? "" : `&lang=${lang}`}`;
  const body = `<div class="pv-wrap pv-research-ws">
    <p class="pv-back-line"><a class="pv-back" href="/research${lang === "ar" ? "" : "?lang=" + lang}">← ${esc(tr(lang, "البحث العلمي", "Research", "Recherche scientifique"))}</a></p>
    <section class="pv-research-section" data-ws-section="auth-required">
      <h1>${esc(tr(lang, "البحث العلمي في هيباتيا", "Research inside Hypatia", "La recherche dans Hypatie"))}</h1>
      <p class="pv-hint">${esc(tr(lang, "ملفات البحث وذاكرة البحث تحتاج حسابًا في SAL Gate. سجّل الدخول ثم ابدأ من هيباتيا في وضع «البحث العلمي».", "Research files and research memory need a SAL Gate account. Sign in, then start from Hypatia in Research mode.", "Les dossiers et la mémoire de recherche nécessitent un compte SAL Gate. Connectez-vous, puis démarrez depuis Hypatie en mode Recherche."))}</p>
      <p><a class="pv-btn" href="${esc(loginHref)}">${esc(tr(lang, "تسجيل الدخول", "Sign in", "Se connecter"))}</a></p>
    </section>
  </div>`;
  const html = document({
    title: `${tr(lang, "البحث العلمي", "Research", "Recherche scientifique")} — SAL Gate`,
    description: tr(lang, "البحث العلمي داخل هيباتيا في SAL Gate.", "Research inside Hypatia at SAL Gate.", "La recherche dans Hypatie sur SAL Gate."),
    canonical: `${url.origin}/research`, robots: "noindex, follow", ogType: "website", body, lang, theme,
    extraHead: pageHeadStyles(), user, currentPath: "/research"
  });
  return shellResponse(html, lang, request, url, status);
}

function conceptRow(lang: Language, c: ResearchConcept, editable: boolean): string {
  const url = `${c.url}${lang === "ar" ? "" : `?lang=${lang}`}`;
  const state = c.approved === true ? "adopted" : c.approved === false ? "removed" : "undecided";
  const labels = `<span class="ws-term-lang" lang="ar" dir="rtl">${esc(c.ar || "—")}</span>
        <span class="ws-term-lang" lang="en" dir="ltr">${esc(c.en || "—")}</span>
        <span class="ws-term-lang" lang="fr" dir="ltr">${esc(c.fr || "—")}</span>`;
  const actions = editable
    ? `<div class="ws-term-actions">
          <button type="button" class="pv-btn-ghost${state === "adopted" ? " is-on" : ""}" data-ws-action="term_decision" data-id="${esc(c.id)}" data-approved="true" aria-pressed="${state === "adopted"}">${esc(tr(lang, "اعتماد المصطلح", "Adopt term", "Adopter le terme"))}</button>
          <button type="button" class="pv-btn-ghost${state === "removed" ? " is-on" : ""}" data-ws-action="term_decision" data-id="${esc(c.id)}" data-approved="false" aria-pressed="${state === "removed"}">${esc(tr(lang, "استبعاد", "Remove", "Retirer"))}</button>
        </div>`
    : "";
  return `<li class="ws-term is-${state}" data-ws-concept="${esc(c.id)}" data-state="${state}">
      <div class="ws-term-head"><a href="${esc(url)}" class="ws-term-name">${esc(c.ar || c.en || c.id)}</a> <span class="badge pv-research-id" dir="ltr">${esc(c.id)}</span></div>
      <div class="ws-term-langs">${labels}</div>
      ${actions}
    </li>`;
}

function profileSection(lang: Language, p: ResearchProject): string {
  const prof = p.profile;
  const title = p.title_override || prof.title;
  return `<section class="pv-research-section" id="ws-profile" data-ws-section="profile">
      <div class="pv-research-section-head"><h2>${esc(tr(lang, "الملف البحثي — Research Profile", "Research Profile", "Profil de recherche"))}</h2></div>
      <dl class="ws-dl">
        <dt>${esc(tr(lang, "الموضوع المعتمد", "Adopted topic", "Sujet retenu"))}</dt><dd>${esc(p.chosen_topic || p.topic)}</dd>
        <dt>${esc(tr(lang, "عنوان البحث المقترح", "Proposed research title", "Titre de recherche proposé"))}</dt>
        <dd>
          <span class="ws-title-view" data-ws-title>${esc(title)}</span>
          <form class="ws-inline-form" data-ws-title-form>
            <label class="pv-sr" for="ws-title-input">${esc(tr(lang, "تعديل العنوان", "Edit title", "Modifier le titre"))}</label>
            <input id="ws-title-input" type="text" maxlength="240" value="${esc(title)}" data-ws-title-input>
            <button type="submit" class="pv-btn-ghost" data-ws-action="update_title">${esc(tr(lang, "حفظ العنوان", "Save title", "Enregistrer le titre"))}</button>
          </form>
        </dd>
        <dt>${esc(tr(lang, "ربط قاموس SAL Gate (عند التطابق فقط)", "SAL Gate glossary links (real matches only)", "Liens glossaire SAL Gate (correspondances réelles)"))}</dt>
        <dd>${p.concepts.length ? `<span>${esc(p.concepts.map((c) => (lang === "en" ? c.en : lang === "fr" ? c.fr : c.ar) || c.en || c.ar).join("، "))}</span>` : `<span class="pv-hint" data-ws-glossary-missing>${esc(tr(lang, "المفاهيم غير موجودة في قاموس SAL Gate؛ البحث يكمل بمصطلحات الموضوع العربية والإنجليزية.", "These concepts are not in the SAL Gate glossary; search continues with the topic's Arabic and English terms.", "Ces concepts ne figurent pas dans le glossaire SAL Gate ; la recherche continue avec les termes arabes et anglais du sujet."))}</span>`}${p.glossary_not_found && p.glossary_not_found.length ? `<p class="pv-hint" data-ws-glossary-notfound>${esc(tr(lang, "غير موجود في القاموس", "Not in the glossary", "Absent du glossaire"))}: ${esc(p.glossary_not_found.join(lang === "ar" ? "، " : ", "))}</p>` : ""}</dd>
        <dt>${esc(tr(lang, "أساليب البحث المقترحة", "Suggested research directions", "Axes de recherche suggérés"))}</dt>
        <dd>${p.directions && p.directions.length ? `<ol class="ws-list" data-ws-directions>${p.directions.map((d) => `<li data-ws-direction="${esc(d.approach)}" data-format="${esc(d.format)}"><strong>${esc(approachLabel(lang, d.approach))} · ${esc(formatLabel(lang, d.format))}</strong>: ${esc(d.title)} <span class="pv-hint" lang="en" dir="ltr">${esc(d.title_en)}</span></li>`).join("")}</ol>` : `<span class="pv-hint">—</span>`}</dd>
        <dt>${esc(tr(lang, "استراتيجية البحث", "Search strategy", "Stratégie de recherche"))}</dt>
        <dd>${esc(tr(lang, `${p.queries.length} استعلامًا جاهزًا على قواعد البيانات الموثّقة، مع إزالة التكرار وعرض العربي أولًا.`, `${p.queries.length} ready queries on verified databases, with deduplication and Arabic first.`, `${p.queries.length} requêtes prêtes sur bases vérifiées, avec dédoublonnage et arabe d'abord.`))}</dd>
      </dl>
      <h3>${esc(tr(lang, "النطاق البحثي", "Research scope", "Périmètre de recherche"))}</h3>
      <dl class="ws-dl">
        <dt>${esc(tr(lang, "الموضوع", "Subject", "Sujet"))}</dt><dd>${esc(prof.scope.subject)}</dd>
        <dt>${esc(tr(lang, "التقنية", "Technology", "Technologie"))}</dt><dd>${esc(prof.scope.technology)}</dd>
        <dt>${esc(tr(lang, "المعيار", "Standard", "Norme"))}</dt><dd>${esc(prof.scope.standard)}</dd>
        <dt>${esc(tr(lang, "البيئة", "Setting", "Contexte"))}</dt><dd>${esc(prof.scope.setting)}</dd>
        <dt>${esc(tr(lang, "الجغرافيا والزمن", "Geography and time", "Géographie et période"))}</dt><dd>${esc(prof.scope.geography_time)}</dd>
      </dl>
      <h3>${esc(tr(lang, "خطة اكتشاف الأدبيات", "Literature discovery plan", "Plan de découverte de la littérature"))}</h3>
      <ol class="ws-list">${prof.discovery_plan.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
      <h3>${esc(tr(lang, "المخرجات", "Outputs", "Livrables"))}</h3>
      <ul class="ws-list">${prof.outputs.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
    </section>`;
}

function briefSection(lang: Language, p: ResearchProject): string {
  const b = p.brief;
  return `<section class="pv-research-section" id="ws-brief" data-ws-section="brief">
      <div class="pv-research-section-head"><h2>${esc(tr(lang, "الموجز البحثي — Research Brief", "Research Brief", "Note de synthèse"))}</h2></div>
      <h3>${esc(tr(lang, "تعريف الفكرة", "Idea", "Idée"))}</h3><p>${esc(b.idea)}</p>
      <h3>${esc(tr(lang, "المشكلة", "Problem", "Problème"))}</h3><p>${esc(b.problem)}</p>
      <h3>${esc(tr(lang, "الأسئلة", "Questions", "Questions"))}</h3><ol class="ws-list">${b.questions.map((q) => `<li>${esc(q)}</li>`).join("")}</ol>
      <h3>${esc(tr(lang, "الأهداف", "Objectives", "Objectifs"))}</h3><ol class="ws-list">${b.objectives.map((q) => `<li>${esc(q)}</li>`).join("")}</ol>
    </section>`;
}

function conceptMapSection(lang: Language, p: ResearchProject, edges: Array<{ from: string; to: string; type: string; from_title: string; to_title: string }>): string {
  const edgeHtml = edges.length
    ? `<ul class="ws-edges">${edges.map((e) => `<li data-ws-edge="${esc(e.from)}|${esc(e.to)}"><a href="/c/${esc(e.from)}${lang === "ar" ? "" : `?lang=${lang}`}">${esc(e.from_title)}</a> <span class="ws-edge-type">— ${esc(relationLabel(lang, e.type))} →</span> <a href="/c/${esc(e.to)}${lang === "ar" ? "" : `?lang=${lang}`}">${esc(e.to_title)}</a></li>`).join("")}</ul>`
    : `<p class="pv-hint">${esc(tr(lang, "لا توجد علاقات منشورة بين هذه المفاهيم في SAL Gate بعد.", "No published relations between these concepts in SAL Gate yet.", "Aucune relation publiée entre ces concepts dans SAL Gate pour le moment."))}</p>`;
  return `<section class="pv-research-section" id="ws-concept-map" data-ws-section="concept-map">
      <div class="pv-research-section-head"><h2>${esc(tr(lang, "خريطة المفاهيم — Concept Map", "Concept Map", "Carte conceptuelle"))}</h2></div>
      ${p.concepts.length ? `<ul class="ws-concepts-map">${p.concepts.map((c) => `<li data-ws-map-concept="${esc(c.id)}"><a href="${esc(c.url)}${lang === "ar" ? "" : `?lang=${lang}`}">${esc(c.ar || c.en || c.id)}</a> <span class="ws-term-lang" lang="en" dir="ltr">${esc(c.en)}</span> <span class="ws-term-lang" lang="fr" dir="ltr">${esc(c.fr)}</span> <span class="badge pv-research-id" dir="ltr">${esc(c.id)}</span></li>`).join("")}</ul>` : `<p class="pv-hint" data-ws-glossary-missing>${esc(tr(lang, "المفاهيم غير موجودة في قاموس SAL Gate؛ البحث يكمل بمصطلحات الموضوع العربية والإنجليزية.", "These concepts are not in the SAL Gate glossary; search continues with the topic's Arabic and English terms.", "Ces concepts ne figurent pas dans le glossaire SAL Gate ; la recherche continue avec les termes arabes et anglais du sujet."))}</p>`}
      <h3>${esc(tr(lang, "العلاقات من SAL Gate", "Relations from SAL Gate", "Relations de SAL Gate"))}</h3>
      ${edgeHtml}
    </section>`;
}

function screeningUi(lang: Language, w: WorkType, screen: ScreeningEntry | null): string {
  const cur = screen?.status ?? "";
  const fromFullText = cur === "full_text_needed";
  const quick: Array<[string, string, string, string]> = [
    ["relevant", "مرتبطة", "Relevant", "Pertinente"],
    ["maybe_relevant", "ربما مرتبطة", "Maybe Relevant", "Peut-être pertinente"],
    ["duplicate", "مكررة", "Duplicate", "Doublon"],
    ["full_text_needed", "تحتاج النص الكامل", "Full Text Needed", "Texte intégral requis"]
  ];
  const statusNote = screen
    ? `<p class="ws-screen-current" data-ws-screen-current="${esc(cur)}"><strong>${esc(screeningStatusLabel(lang, screen.status))}</strong> · ${esc(screeningStageLabel(lang, screen.stage))} · <time dir="ltr">${esc(createdAt(screen.at))}</time>${screen.reason ? ` · ${esc(tr(lang, "السبب", "Reason", "Raison"))}: ${esc(screeningReasonLabel(lang, screen.reason))}` : ""}${screen.note ? ` · ${esc(tr(lang, "ملاحظة", "Note", "Note"))}: ${esc(screen.note)}` : ""}${screen.history.length > 1 ? ` · ${esc(tr(lang, `${screen.history.length} قرارات مسجلة`, `${screen.history.length} recorded decisions`, `${screen.history.length} décisions enregistrées`))}` : ""}</p>`
    : "";
  const quickButtons = quick.map(([code, ar, en, fr]) => `<button type="button" class="pv-btn-ghost ws-screen-btn${cur === code ? " is-on" : ""}" data-ws-action="screening_decision" data-key="${esc(w.key)}" data-status="${code}" aria-pressed="${cur === code}">${esc(tr(lang, ar, en, fr))}</button>`).join("");
  const relLabel = cur === "full_text_needed"
    ? tr(lang, "مرتبطة (فحص النص الكامل)", "Relevant (full-text stage)", "Pertinente (texte intégral)")
    : tr(lang, "مرتبطة", "Relevant", "Pertinente");
  const notRelLabel = tr(lang, "غير مرتبطة", "Not Relevant", "Non pertinente");
  const reasonOptions = SCREENING_REASONS.map((code) => `<option value="${code}">${esc(screeningReasonLabel(lang, code))}</option>`).join("");
  return `<div class="ws-screen" data-ws-screen="${esc(w.key)}">
        ${statusNote}
        <div class="ws-screen-row" role="group" aria-label="${esc(tr(lang, "حالة فرز الدراسة", "Study screening status", "Statut de tri de l’étude"))}">
          <button type="button" class="pv-btn-ghost ws-screen-btn${cur === "relevant" ? " is-on" : ""}" data-ws-action="screening_decision" data-key="${esc(w.key)}" data-status="relevant" aria-pressed="${cur === "relevant"}">${esc(relLabel)}</button>
          ${quickButtons}
        </div>
        <details class="ws-exclude"${cur === "not_relevant" ? " open" : ""}>
          <summary class="pv-btn-ghost${cur === "not_relevant" ? " is-on" : ""}">${esc(notRelLabel)}</summary>
          <form class="ws-exclude-form" data-ws-exclude-form data-key="${esc(w.key)}">
            <p class="pv-hint">${esc(fromFullText
              ? tr(lang, "القرار الآن في مرحلة فحص النص الكامل. اختر سبب الاستبعاد (من القائمة أو اكتبه في الملاحظة).", "This decision is now in the full-text stage. Pick an exclusion reason (from the list or write it in the note).", "Cette décision est au stade du texte intégral. Choisissez un motif d’exclusion (liste ou note).")
              : tr(lang, "سبب الاستبعاد مطلوب: اختر من القائمة أو اكتبه في الملاحظة.", "An exclusion reason is required: pick from the list or write it in the note.", "Un motif d’exclusion est requis : choisissez dans la liste ou écrivez-le dans la note."))}</p>
            <label class="pv-sr" for="ws-reason-${esc(w.key)}">${esc(tr(lang, "سبب الاستبعاد", "Exclusion reason", "Motif d’exclusion"))}</label>
            <select id="ws-reason-${esc(w.key)}" data-ws-exclude-reason>${reasonOptions}</select>
            <label class="pv-sr" for="ws-exnote-${esc(w.key)}">${esc(tr(lang, "ملاحظة الاستبعاد", "Exclusion note", "Note d’exclusion"))}</label>
            <input id="ws-exnote-${esc(w.key)}" type="text" maxlength="500" data-ws-exclude-note placeholder="${esc(tr(lang, "ملاحظة أو سبب حر…", "Note or free-text reason…", "Note ou motif libre…"))}">
            <button type="submit" class="pv-btn-ghost" data-ws-action="screening_decision" data-status="not_relevant" data-key="${esc(w.key)}">${esc(tr(lang, "تسجيل الاستبعاد", "Record exclusion", "Enregistrer l’exclusion"))}</button>
          </form>
        </details>
      </div>`;
}

function workItemHtml(lang: Language, w: WorkType, screen: ScreeningEntry | null): string {
  const authors = w.authors.length ? w.authors.join("، ") : tr(lang, "مؤلف غير مذكور", "author not listed", "auteur non indiqué");
  const ids: string[] = [];
  if (w.doi) ids.push(`DOI: <a href="https://doi.org/${esc(w.doi)}" dir="ltr" rel="noopener noreferrer" target="_blank">${esc(w.doi)}</a>`);
  if (w.handle) ids.push(`Handle: <span dir="ltr">${esc(w.handle)}</span>`);
  const src = PROVIDER_LABELS[w.source] ?? w.source_label ?? w.source;
  const abstract = w.abstract ? `<details class="ws-abstract"><summary>${esc(tr(lang, "عرض المستخلص", "Show abstract", "Afficher le résumé"))}</summary><p dir="auto">${esc(w.abstract)}</p></details>` : "";
  const decision = screen ? (screen.status === "relevant" ? "selected" : screen.status === "not_relevant" ? "rejected" : screen.status) : null;
  const sel = decision === "selected";
  const rej = decision === "rejected";
  return `<li class="pv-research-item ws-work is-${esc(w.language)}" data-ws-item data-key="${esc(w.key)}" data-lang="${esc(w.language)}" data-source="${esc(w.source)}" data-decision="${esc(decision ?? "")}" data-screen="${esc(screen?.status ?? "unscreened")}">
      <h3 class="ws-work-title" dir="auto">${esc(w.title)}</h3>
      <p class="ws-work-meta"><span>${esc(authors)}</span> · <span>${esc(w.year ?? tr(lang, "بلا سنة", "no year", "sans année"))}</span> · <span>${esc(w.venue ?? tr(lang, "جهة غير مذكورة", "venue not listed", "source non indiquée"))}</span></p>
      <dl class="ws-work-fields">
        <dt>${esc(tr(lang, "النوع", "Type", "Type"))}</dt><dd data-ws-field="type">${esc(typeLabel(lang, w.type))}</dd>
        <dt>${esc(tr(lang, "المعرف", "Identifier", "Identifiant"))}</dt><dd data-ws-field="identifier">${ids.length ? ids.join(" · ") : "—"}</dd>
        <dt>${esc(tr(lang, "رابط السجل", "Record link", "Lien de la notice"))}</dt><dd><a href="${esc(w.record_url)}" dir="ltr" rel="noopener noreferrer" target="_blank">${esc(w.record_url)}</a></dd>
        <dt>${esc(tr(lang, "النص الكامل", "Full text", "Texte intégral"))}</dt><dd>${w.fulltext_url ? `<a href="${esc(w.fulltext_url)}" dir="ltr" rel="noopener noreferrer" target="_blank">${esc(w.fulltext_url)}</a>` : "—"}</dd>
        <dt>${esc(tr(lang, "اللغة", "Language", "Langue"))}</dt><dd data-ws-field="language">${esc(langLabel(lang, w.language))}</dd>
        <dt>${esc(tr(lang, "حالة الوصول", "Access", "Accès"))}</dt><dd>${esc(accessLabel(lang, w.access))}</dd>
        <dt>${esc(tr(lang, "المصدر", "Source", "Source"))}</dt><dd data-ws-field="source">${esc(src)}</dd>
      </dl>
      ${abstract}
      ${screeningUi(lang, w, screen)}
    </li>`;
}

function literatureSection(lang: Language, p: ResearchProject, url: URL): string {
  const langFilter = (url.searchParams.get("langfilter") ?? "").toLowerCase();
  const activeFilter = ["ar", "en", "fr", "other"].includes(langFilter) ? langFilter : "";
  const statusParam = (url.searchParams.get("status") ?? "").toLowerCase();
  const activeStatus = (["relevant", "not_relevant", "maybe_relevant", "duplicate", "full_text_needed", "unscreened"] as string[]).includes(statusParam) ? statusParam : "";
  const sc = screeningCounts(p);
  const filtered = p.literature.filter((w) => {
    if (activeFilter && w.language !== activeFilter) return false;
    const st = p.screening[w.key]?.status ?? "unscreened";
    if (activeStatus && st !== activeStatus) return false;
    return true;
  });
  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const page = Math.min(totalPages, Math.max(1, parseInt(url.searchParams.get("page") ?? "1", 10) || 1));
  const slice = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const counts: Record<string, number> = { ar: 0, en: 0, fr: 0, other: 0 };
  for (const w of p.literature) counts[w.language] = (counts[w.language] ?? 0) + 1;
  const pageHref = (over: Record<string, string | null>) => {
    const q = new URLSearchParams();
    q.set("project", p.id);
    if (lang !== "ar") q.set("lang", lang);
    const lf = over.langfilter !== undefined ? over.langfilter : activeFilter;
    if (lf) q.set("langfilter", lf);
    const sf = over.status !== undefined ? over.status : activeStatus;
    if (sf) q.set("status", sf);
    const pg = over.page !== undefined ? over.page : null;
    if (pg && pg !== "1") q.set("page", pg);
    return `/research?${q.toString()}`;
  };
  const filterLinks = [
    `<a class="pv-chip${activeFilter === "" ? " is-on" : ""}" href="${esc(pageHref({ langfilter: null, page: null }))}" data-ws-langfilter="">${esc(tr(lang, "الكل", "All", "Tout"))} (${p.literature.length})</a>`,
    ...(["ar", "en", "fr", "other"] as const).filter((c) => counts[c]! > 0).map((c) => `<a class="pv-chip${activeFilter === c ? " is-on" : ""}" href="${esc(pageHref({ langfilter: c, page: null }))}" data-ws-langfilter="${c}">${esc(langLabel(lang, c))} (${counts[c]})</a>`)
  ].join("");
  const statusChips = [
    `<a class="pv-chip${activeStatus === "" ? " is-on" : ""}" href="${esc(pageHref({ status: null, page: null }))}" data-ws-statusfilter="">${esc(tr(lang, "كل الحالات", "All statuses", "Tous les statuts"))} (${p.literature.length})</a>`,
    ...SCREENING_STATUSES.map((code) => `<a class="pv-chip ws-chip-${code}${activeStatus === code ? " is-on" : ""}" href="${esc(pageHref({ status: code, page: null }))}" data-ws-statusfilter="${code}">${esc(screeningStatusLabel(lang, code))} (${sc[code] ?? 0})</a>`),
    `<a class="pv-chip${activeStatus === "unscreened" ? " is-on" : ""}" href="${esc(pageHref({ status: "unscreened", page: null }))}" data-ws-statusfilter="unscreened">${esc(screeningStatusLabel(lang, "unscreened"))} (${sc.unscreened ?? 0})</a>`
  ].join("");
  const providersUsed = p.providers.filter((r) => r.count > 0);
  const items = slice.length
    ? `<ol class="ws-works" data-ws-literature-list>${slice.map((w) => workItemHtml(lang, w, p.screening[w.key] ?? null)).join("")}</ol>`
    : `<p class="pv-research-empty" role="status">${esc(tr(lang, "لا توجد سجلات بهذا الفلتر.", "No records for this filter.", "Aucune notice pour ce filtre."))}</p>`;
  const pager = `<nav class="ws-pager" aria-label="${esc(tr(lang, "صفحات النتائج", "Result pages", "Pages de résultats"))}">
      ${page > 1 ? `<a class="pv-btn-ghost" href="${esc(pageHref({ page: String(page - 1) }))}" rel="prev">${esc(tr(lang, "السابق", "Previous", "Précédent"))}</a>` : ""}
      <span class="ws-page-count" data-ws-page>${esc(tr(lang, `صفحة ${page} من ${totalPages}`, `Page ${page} of ${totalPages}`, `Page ${page} sur ${totalPages}`))}</span>
      ${page < totalPages ? `<a class="pv-btn" href="${esc(pageHref({ page: String(page + 1) }))}" rel="next" data-ws-load-more>${esc(tr(lang, "تحميل المزيد", "Load more", "Charger plus"))}</a>` : ""}
    </nav>`;
  return `<section class="pv-research-section" id="ws-literature" data-ws-section="literature" data-ws-total="${p.literature.length}" data-ws-filtered="${filtered.length}">
      <div class="pv-research-section-head">
        <h2>${esc(tr(lang, "الدراسات السابقة — Literature Collection", "Previous Studies — Literature Collection", "Études précédentes — Collection bibliographique"))}</h2>
        <span class="pv-research-fetched" data-ws-summary>${esc(tr(lang, `${p.literature.length} سجل · ${filtered.length} ظاهر`, `${p.literature.length} records · ${filtered.length} shown`, `${p.literature.length} notices · ${filtered.length} affichées`))}</span>
      </div>
      <p class="pv-hint">${esc(tr(lang, `عدد النتائج: ${p.literature.length} · وقت التنفيذ: ${p.literature_elapsed_ms ?? 0} مللي ثانية · آخر جلب: ${createdAt(p.literature_fetched_at)}`, `Results: ${p.literature.length} · execution time: ${p.literature_elapsed_ms ?? 0} ms · last fetch: ${createdAt(p.literature_fetched_at)}`, `Résultats : ${p.literature.length} · durée : ${p.literature_elapsed_ms ?? 0} ms · dernier import : ${createdAt(p.literature_fetched_at)}`))}</p>
      <p class="pv-hint" data-ws-providers>${esc(tr(lang, "المصادر التي أعادت سجلات: ", "Sources that returned records: ", "Sources ayant renvoyé des notices : "))}${providersUsed.length ? esc(providersUsed.map((r) => `${r.label} (${r.count})`).join(" · ")) : "—"}</p>
      <div class="ws-filters" role="group" aria-label="${esc(tr(lang, "فلتر اللغة", "Language filter", "Filtre de langue"))}">${filterLinks}</div>
      <div class="ws-filters ws-status-filters" role="group" aria-label="${esc(tr(lang, "فلتر حالة الفرز", "Screening status filter", "Filtre de statut de tri"))}" data-ws-status-counts="${esc(JSON.stringify(sc))}">${statusChips}</div>
      <p class="pv-hint" data-ws-screen-summary>${esc(tr(lang, `الفرز: مرتبطة ${sc.relevant} · غير مرتبطة ${sc.not_relevant} · ربما ${sc.maybe_relevant} · مكررة ${sc.duplicate} · تحتاج النص الكامل ${sc.full_text_needed} · لم تُفحص ${sc.unscreened}`, `Screening: relevant ${sc.relevant} · not relevant ${sc.not_relevant} · maybe ${sc.maybe_relevant} · duplicate ${sc.duplicate} · full text needed ${sc.full_text_needed} · unscreened ${sc.unscreened}`, `Tri : pertinente ${sc.relevant} · non pertinente ${sc.not_relevant} · peut-être ${sc.maybe_relevant} · doublon ${sc.duplicate} · texte intégral requis ${sc.full_text_needed} · non examinée ${sc.unscreened}`))}</p>
      ${items}
      ${filtered.length > PER_PAGE ? pager : ""}
    </section>`;
}

function searchStrategySection(lang: Language, p: ResearchProject): string {
  const dbQueries = p.queries.filter((q) => q.kind === "database");
  const rows = dbQueries.map((q) => `<tr data-ws-query="${esc(q.provider)}"><th scope="row">${esc(q.database)}</th><td><code dir="auto">${esc(q.query)}</code></td><td>${esc(q.note)}</td></tr>`).join("");
  return `<section class="pv-research-section" id="ws-search-strategy" data-ws-section="search-strategy">
      <div class="pv-research-section-head"><h2>${esc(tr(lang, "استراتيجية البحث — Search Strategy", "Search Strategy", "Stratégie de recherche"))}</h2></div>
      ${rows ? `<div class="ws-table-wrap"><table class="ws-table"><thead><tr><th>${esc(tr(lang, "قاعدة البيانات", "Database", "Base"))}</th><th>${esc(tr(lang, "الاستعلام", "Query", "Requête"))}</th><th>${esc(tr(lang, "ملاحظة", "Note", "Note"))}</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="pv-hint">${esc(tr(lang, "لم تُبنَ الاستعلامات بعد.", "Queries are not built yet.", "Les requêtes ne sont pas encore construites."))}</p>`}
    </section>`;
}

function planSection(lang: Language, p: ResearchProject): string {
  const items = p.plan.map((s) => `<li class="ws-plan-item${s.done ? " is-done" : ""}" data-ws-plan="${esc(s.id)}">
        <form class="ws-inline-form" data-ws-plan-form data-id="${esc(s.id)}">
          <label class="pv-sr" for="ws-plan-${esc(s.id)}">${esc(tr(lang, "تعديل الخطوة", "Edit step", "Modifier l'étape"))}</label>
          <input id="ws-plan-${esc(s.id)}" type="text" maxlength="500" value="${esc(s.text)}" data-ws-plan-input>
          <button type="submit" class="pv-btn-ghost">${esc(tr(lang, "حفظ", "Save", "Enregistrer"))}</button>
        </form>
      </li>`).join("");
  return `<section class="pv-research-section" id="ws-plan" data-ws-section="plan">
      <div class="pv-research-section-head"><h2>${esc(tr(lang, "خطة البحث — Research Plan", "Research Plan", "Plan de recherche"))}</h2></div>
      <p class="pv-hint">${esc(tr(lang, "خطة مبدئية قابلة للتعديل؛ كل تعديل يُسجَّل في ذاكرة البحث.", "An editable draft plan; every edit is saved in research memory.", "Plan initial modifiable ; chaque modification est enregistrée dans la mémoire de recherche."))}</p>
      ${items ? `<ol class="ws-plan-list">${items}</ol>` : `<p class="pv-hint">—</p>`}
    </section>`;
}

function memorySection(lang: Language, p: ResearchProject): string {
  const adopted = p.concepts.filter((c) => c.approved === true);
  const removed = p.concepts.filter((c) => c.approved === false);
  const sc = screeningCounts(p);
  const selected = p.literature.filter((w) => p.screening[w.key]?.status === "relevant" || p.memory.studies[w.key]?.decision === "selected");
  const rejected = p.literature.filter((w) => p.screening[w.key]?.status === "not_relevant" || p.memory.studies[w.key]?.decision === "rejected");
  const maybe = p.literature.filter((w) => p.screening[w.key]?.status === "maybe_relevant");
  const duplicates = p.literature.filter((w) => p.screening[w.key]?.status === "duplicate");
  const fullText = p.literature.filter((w) => p.screening[w.key]?.status === "full_text_needed");
  const screeningLog = p.literature
    .map((w) => ({ w, e: p.screening[w.key] }))
    .filter((x): x is { w: WorkType; e: ScreeningEntry } => Boolean(x.e));
  const screeningHtml = screeningLog.length
    ? `<ul class="ws-list ws-screening-log" data-ws-memory-screening>${screeningLog.map(({ w, e }) => `<li data-ws-memory-screen="${esc(w.key)}" data-status="${esc(e.status)}" data-stage="${esc(e.stage)}"><time dir="ltr">${esc(createdAt(e.at))}</time> — <strong>${esc(screeningStatusLabel(lang, e.status))}</strong> (${esc(screeningStageLabel(lang, e.stage))}): ${esc(w.title)}${e.reason ? ` · ${esc(tr(lang, "السبب", "Reason", "Raison"))}: ${esc(screeningReasonLabel(lang, e.reason))}` : ""}${e.note ? ` · ${esc(e.note)}` : ""}${e.history.length > 1 ? ` · <span class="pv-hint">${esc(tr(lang, `سجل: ${e.history.map((h) => screeningStatusLabel(lang, h.status)).join(" ← ")}`, `History: ${e.history.map((h) => screeningStatusLabel(lang, h.status)).join(" ← ")}`, `Historique : ${e.history.map((h) => screeningStatusLabel(lang, h.status)).join(" ← ")}`))}</span>` : ""}</li>`).join("")}</ul>`
    : `<p class="pv-hint" data-ws-memory-screening>—</p>`;
  const listWorks = (items: WorkType[]) => items.length ? `<ul class="ws-list">${items.map((w) => `<li>${esc(w.title)}</li>`).join("")}</ul>` : `<p class="pv-hint">—</p>`;
  const edits = p.memory.edits.length
    ? `<ul class="ws-list ws-edits">${p.memory.edits.slice(-15).reverse().map((e) => `<li><time dir="ltr">${esc(createdAt(e.at))}</time> — <strong>${esc(e.what)}</strong>: ${esc(e.from)} → ${esc(e.to)}</li>`).join("")}</ul>`
    : `<p class="pv-hint">—</p>`;
  const notes = p.memory.notes.length
    ? `<ul class="ws-list">${p.memory.notes.slice(-10).reverse().map((n) => `<li><time dir="ltr">${esc(createdAt(n.at))}</time> — ${esc(n.text)}</li>`).join("")}</ul>`
    : `<p class="pv-hint">—</p>`;
  return `<section class="pv-research-section" id="ws-memory" data-ws-section="memory">
      <div class="pv-research-section-head"><h2>${esc(tr(lang, "ذاكرة البحث — Research Memory", "Research Memory", "Mémoire de recherche"))}</h2></div>
      <p class="pv-hint">${esc(tr(lang, "قرارات الباحث المحفوظة مع المشروع: المصطلحات المعتمدة، قرارات فرز الأدبيات (مرتبطة/غير مرتبطة/ربما/مكررة/تحتاج النص الكامل) ومرحلتها، والتعديلات.", "The researcher's saved decisions in the project: adopted terms, literature screening decisions (relevant/not relevant/maybe/duplicate/full text needed) with stage, and edits.", "Les décisions enregistrées : termes adoptés, décisions de tri (pertinente/non pertinente/peut-être/doublon/texte intégral) avec stade, et modifications."))}</p>
      <h3>${esc(tr(lang, "قرارات فرز الأدبيات", "Literature screening decisions", "Décisions de tri de la littérature"))} (${screeningLog.length})</h3>
      <p class="pv-hint" data-ws-memory-screen-counts>${esc(tr(lang, `مرتبطة ${sc.relevant} · غير مرتبطة ${sc.not_relevant} · ربما ${sc.maybe_relevant} · مكررة ${sc.duplicate} · تحتاج النص الكامل ${sc.full_text_needed} · لم تُفحص ${sc.unscreened}`, `Relevant ${sc.relevant} · not relevant ${sc.not_relevant} · maybe ${sc.maybe_relevant} · duplicate ${sc.duplicate} · full text needed ${sc.full_text_needed} · unscreened ${sc.unscreened}`, `Pertinente ${sc.relevant} · non pertinente ${sc.not_relevant} · peut-être ${sc.maybe_relevant} · doublon ${sc.duplicate} · texte intégral requis ${sc.full_text_needed} · non examinée ${sc.unscreened}`))}</p>
      ${screeningHtml}
      <h3>${esc(tr(lang, "المصطلحات المعتمدة", "Adopted terms", "Termes adoptés"))} (${adopted.length})</h3>
      <p data-ws-memory-terms>${adopted.length ? esc(adopted.map((c) => `${c.ar || c.en} (${c.id})`).join(" · ")) : "—"}</p>
      <h3>${esc(tr(lang, "المصطلحات المستبعدة", "Removed terms", "Termes retirés"))} (${removed.length})</h3>
      <p>${removed.length ? esc(removed.map((c) => `${c.ar || c.en} (${c.id})`).join(" · ")) : "—"}</p>
      <h3>${esc(tr(lang, "الدراسات المختارة", "Selected studies", "Études sélectionnées"))} (${selected.length})</h3>
      <div data-ws-memory-selected>${listWorks(selected)}</div>
      <h3>${esc(tr(lang, "الدراسات المرفوضة", "Rejected studies", "Études rejetées"))} (${rejected.length})</h3>
      <div data-ws-memory-rejected>${listWorks(rejected)}</div>
      <h3>${esc(tr(lang, "ربما مرتبطة", "Maybe relevant", "Peut-être pertinentes"))} (${maybe.length})</h3>
      <div data-ws-memory-maybe>${listWorks(maybe)}</div>
      <h3>${esc(tr(lang, "مكررة", "Duplicates", "Doublons"))} (${duplicates.length})</h3>
      <div data-ws-memory-duplicate>${listWorks(duplicates)}</div>
      <h3>${esc(tr(lang, "تحتاج فحص النص الكامل", "Full text needed", "Texte intégral requis"))} (${fullText.length})</h3>
      <div data-ws-memory-fulltext>${listWorks(fullText)}</div>
      <h3>${esc(tr(lang, "التعديلات", "Edits", "Modifications"))} (${p.memory.edits.length})</h3>
      ${edits}
      <h3>${esc(tr(lang, "ملاحظات البحث", "Research notes", "Notes de recherche"))}</h3>
      ${notes}
      <form class="ws-inline-form" data-ws-note-form>
        <label class="pv-sr" for="ws-note-input">${esc(tr(lang, "ملاحظة بحثية", "Research note", "Note de recherche"))}</label>
        <input id="ws-note-input" type="text" maxlength="500" placeholder="${esc(tr(lang, "أضف ملاحظة بحثية…", "Add a research note…", "Ajouter une note…"))}">
        <button type="submit" class="pv-btn-ghost">${esc(tr(lang, "أضف للملاحظات", "Add note", "Ajouter"))}</button>
      </form>
    </section>`;
}

function reproducibilitySection(lang: Language, p: ResearchProject): string {
  const rows = p.searches.slice().reverse().map((s) => `<tr data-ws-search="${esc(s.provider)}"><td><time dir="ltr">${esc(createdAt(s.executed_at))}</time></td><td><code dir="auto">${esc(s.query)}</code></td><td dir="ltr">${esc(s.sources.length > 3 ? `${s.sources.length} sources` : s.sources.join(", "))}</td><td dir="ltr">${esc(JSON.stringify(s.filters))}</td><td>${esc(String(s.result_count))}</td></tr>`).join("");
  return `<section class="pv-research-section" id="ws-reproducibility" data-ws-section="reproducibility">
      <div class="pv-research-section-head"><h2>${esc(tr(lang, "إعادة إنتاج البحث — Search Reproducibility", "Search Reproducibility", "Reproductibilité des recherches"))}</h2></div>
      <p class="pv-hint">${esc(tr(lang, "كل استعلام محفوظ بنصه الأصلي والمصادر والفلاتر وتاريخ التنفيذ وعدد النتائج.", "Every query is saved with its original text, sources, filters, execution date and result count.", "Chaque requête est enregistrée avec son texte, ses sources, ses filtres, sa date et le nombre de résultats."))}</p>
      ${rows ? `<div class="ws-table-wrap"><table class="ws-table"><thead><tr><th>${esc(tr(lang, "تاريخ التنفيذ", "Executed at", "Exécutée le"))}</th><th>${esc(tr(lang, "الاستعلام الأصلي", "Original query", "Requête d'origine"))}</th><th>${esc(tr(lang, "المصادر", "Sources", "Sources"))}</th><th>${esc(tr(lang, "الفلاتر", "Filters", "Filtres"))}</th><th>${esc(tr(lang, "عدد النتائج", "Results", "Résultats"))}</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="pv-hint">—</p>`}
    </section>`;
}

function externalLinksSection(lang: Language, p: ResearchProject): string {
  const links = externalSearchLinks(p.chosen_topic || p.topic, analyzeTopicTerms(p.chosen_topic || p.topic, p.search_terms), lang);
  return `<section class="pv-research-section ws-external" id="ws-external-links" data-ws-section="external-links">
      <div class="pv-research-section-head"><h2>${esc(tr(lang, "بحث خارجي في مصادر بلا واجهة برمجية", "External search in sources without a machine API", "Recherche externe dans les sources sans API"))}</h2></div>
      <p class="pv-hint">${esc(tr(lang, "روابط بحث جاهزة فقط — ليست نتائج جلب، ولا تُخلط مع مجموعة الأدبيات أعلاه.", "Ready search links only — not fetched results, and never mixed with the literature collection above.", "Liens de recherche prêts — pas des résultats récupérés, et jamais mélangés avec la collection ci-dessus."))}</p>
      <ul class="ws-external-list">${links.map((l) => `<li data-ws-external="${esc(l.provider)}"><a href="${esc(l.url ?? "#")}" target="_blank" rel="noopener noreferrer">${esc(l.database)}</a> <span class="pv-hint" dir="auto">— ${esc(l.query)}</span></li>`).join("")}</ul>
    </section>`;
}

function truncLabel(text: string, max = 28): string {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

function evidenceGraphSection(lang: Language, p: ResearchProject, graph: EvidenceGraph): string {
  const NODE_W = 176, NODE_H = 28, ROW = 40, TOP = 58, LEFT = 18, COL = 200, PER_COL = 8;
  const byLayer: Record<string, GraphNode[]> = {};
  for (const l of GRAPH_LAYERS) byLayer[l] = graph.nodes.filter((n) => n.layer === l);
  const positions = new Map<string, { x: number; y: number }>();
  const columns: Array<{ x: number; title: string }> = [];
  let x = LEFT;
  let maxY = TOP;
  for (const layer of GRAPH_LAYERS) {
    const list = byLayer[layer]!;
    if (!list.length) continue;
    let first = true;
    for (let i = 0; i < list.length; i += PER_COL) {
      const chunk = list.slice(i, i + PER_COL);
      if (first) columns.push({ x, title: `${graphLayerLabel(lang, layer)} (${list.length})` });
      first = false;
      chunk.forEach((n, j) => {
        const y = TOP + j * ROW;
        positions.set(n.id, { x, y });
        maxY = Math.max(maxY, y + NODE_H);
      });
      x += COL;
    }
  }
  const width = Math.max(x + LEFT - (COL - NODE_W), 360);
  const height = maxY + 22;
  const nodeName = (id: string) => graph.nodes.find((n) => n.id === id)?.label ?? id;
  const edgeLines = graph.edges.map((e) => {
    const a = positions.get(e.from), b = positions.get(e.to);
    if (!a || !b) return "";
    const x1 = a.x + NODE_W / 2, y1 = a.y + NODE_H / 2, x2 = b.x + NODE_W / 2, y2 = b.y + NODE_H / 2;
    const cls = `ws-graph-edge is-${e.to.startsWith("concept:") ? "concept" : e.to.startsWith("subject:") ? "subject" : e.to.startsWith("article:") ? "article" : e.to.startsWith("author:") ? "author" : e.to.startsWith("institution:") ? "institution" : e.to.startsWith("reference:") ? "reference" : "topic"}`;
    return `<line class="${cls}" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" data-graph-edge="${esc(e.id)}"><title>${esc(`${graphEdgeLabel(lang, e.type)}: ${truncLabel(nodeName(e.from), 24)} → ${truncLabel(nodeName(e.to), 24)}`)}</title></line>` +
      `<line class="ws-graph-hit" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" data-graph-edge="${esc(e.id)}"></line>`;
  }).join("");
  const nodeGroups = graph.nodes.map((n) => {
    const pos = positions.get(n.id);
    if (!pos) return "";
    const layerLabel = graphLayerLabel(lang, n.layer);
    return `<g class="ws-graph-node is-${n.layer}" tabindex="0" role="button" data-graph-node="${esc(n.id)}" transform="translate(${pos.x},${pos.y})" aria-label="${esc(`${layerLabel}: ${n.label}`)}"><title>${esc(`${layerLabel}: ${n.label}`)}</title><rect width="${NODE_W}" height="${NODE_H}" rx="6"></rect><text x="8" y="18" direction="auto">${esc(truncLabel(n.label, 26))}</text></g>`;
  }).join("");
  const colTitles = columns.map((c) => `<text class="ws-graph-col-title" x="${c.x}" y="26">${esc(c.title)}</text>`).join("");
  const payload = {
    nodes: graph.nodes.map((n) => ({ id: n.id, layer: n.layer, layer_label: graphLayerLabel(lang, n.layer), label: n.label, sublabel: n.sublabel ?? "", href: n.href ?? "", source: n.source, evidence: n.evidence })),
    edges: graph.edges.map((e) => ({ id: e.id, from: e.from, to: e.to, type: e.type, type_label: graphEdgeLabel(lang, e.type), label: e.label, source: e.source, evidence: e.evidence, from_label: nodeName(e.from), to_label: nodeName(e.to) }))
  };
  const layerCounts = GRAPH_LAYERS.map((l) => `<li data-ws-graph-count="${l}">${esc(graphLayerLabel(lang, l))}: <strong>${graph.stats[l] ?? 0}</strong></li>`).join("");
  const nodeLists = GRAPH_LAYERS.filter((l) => byLayer[l]!.length).map((l) => `<h4>${esc(graphLayerLabel(lang, l))} (${byLayer[l]!.length})</h4><ul class="ws-graph-nodelist">${byLayer[l]!.map((n) => `<li><button type="button" class="ws-link-btn" data-graph-node-ref="${esc(n.id)}">${esc(n.label)}</button>${n.sublabel ? ` <span class="pv-hint" dir="auto">${esc(n.sublabel)}</span>` : ""}</li>`).join("")}</ul>`).join("");
  const edgeRows = graph.edges.map((e) => `<tr data-graph-edge-ref="${esc(e.id)}" data-edge-from="${esc(e.from)}" data-edge-to="${esc(e.to)}"><td><button type="button" class="ws-link-btn" data-graph-edge-pick="${esc(e.id)}">${esc(e.label)}</button></td><td>${esc(truncLabel(nodeName(e.from), 44))}</td><td>${esc(truncLabel(nodeName(e.to), 44))}</td><td>${esc(e.source)}</td><td>${esc(e.evidence)}</td></tr>`).join("");
  return `<section class="pv-research-section" id="ws-evidence-graph" data-ws-section="evidence-graph" data-ws-graph-nodes="${graph.nodes.length}" data-ws-graph-edges="${graph.edges.length}">
      <div class="pv-research-section-head"><h2>${esc(tr(lang, "شبكة الأدلة البحثية — Research Evidence Graph", "Research Evidence Graph", "Graphe des preuves de recherche"))}</h2></div>
      <p class="pv-hint">${esc(tr(lang, "شبكة حقيقية من بيانات المشروع فقط: الموضوع ← المفاهيم ← الموضوعات ← الدراسات ← المؤلفون ← المؤسسات ← المراجع. اضغط على أي عقدة أو علاقة (أو استخدم Tab وEnter) لترى مصدرها وسبب الربط.", "A real network from project data only: topic → concepts → subjects → articles → authors → institutions → references. Click any node or edge (or use Tab and Enter) to see its source and linking reason.", "Un réseau réel issu des données du projet : sujet → concepts → sujets → articles → auteurs → institutions → références. Cliquez un nœud ou une relation (Tab et Entrée) pour voir sa source et sa raison."))}</p>
      <ul class="ws-graph-counts">${layerCounts}</ul>
      <div class="ws-graph-detail" data-graph-detail role="region" aria-live="polite" aria-label="${esc(tr(lang, "تفاصيل العنصر المحدد", "Selected element details", "Détails de l’élément sélectionné"))}"><p class="pv-hint">${esc(tr(lang, "اختر عقدة أو علاقة لعرض المصدر وسبب الربط.", "Pick a node or an edge to see its source and reason.", "Choisissez un nœud ou une relation pour voir sa source et sa raison."))}</p></div>
      <div class="ws-graph-scroll" tabindex="0" role="region" aria-label="${esc(tr(lang, "رسم شبكة الأدلة", "Evidence graph drawing", "Dessin du graphe"))}">
        <svg class="ws-graph-svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="group" aria-label="${esc(tr(lang, "شبكة الأدلة البحثية", "Research evidence graph", "Graphe des preuves"))}">
          ${colTitles}
          <g class="ws-graph-edges">${edgeLines}</g>
          <g class="ws-graph-nodes">${nodeGroups}</g>
        </svg>
      </div>
      <script type="application/json" data-graph-json>${JSON.stringify(payload).replace(/</g, "\\u003c")}</script>
      <details class="ws-graph-details">
        <summary>${esc(tr(lang, `عقد الشبكة حسب الطبقة (${graph.nodes.length})`, `Graph nodes by layer (${graph.nodes.length})`, `Nœuds par couche (${graph.nodes.length})`))}</summary>
        ${nodeLists}
      </details>
      <details class="ws-graph-details">
        <summary>${esc(tr(lang, `جدول العلاقات والأدلة (${graph.edges.length})`, `Edges and evidence table (${graph.edges.length})`, `Table des relations et preuves (${graph.edges.length})`))}</summary>
        <div class="ws-table-wrap"><table class="ws-table"><thead><tr><th>${esc(tr(lang, "العلاقة", "Edge", "Relation"))}</th><th>${esc(tr(lang, "من", "From", "De"))}</th><th>${esc(tr(lang, "إلى", "To", "Vers"))}</th><th>${esc(tr(lang, "المصدر", "Source", "Source"))}</th><th>${esc(tr(lang, "سبب الربط", "Linking reason", "Raison du lien"))}</th></tr></thead><tbody>${edgeRows}</tbody></table></div>
      </details>
      <ul class="ws-list pv-hint">${graph.notes.map((n) => `<li>${esc(tr(lang, n.ar, n.en, n.fr))}</li>`).join("")}</ul>
    </section>`;
}

function methodologySection(lang: Language, p: ResearchProject, snapshot: Awaited<ReturnType<typeof snap>>): string {
  const askHref = `/assistant?mode=research&project=${esc(p.id)}${lang === "ar" ? "" : `&lang=${lang}`}&q=${encodeURIComponent(methodologyPrompt(lang))}`;
  const a = p.methodology_advisor;
  if (!a) {
    return `<section class="pv-research-section" id="ws-methodology" data-ws-section="methodology">
      <div class="pv-research-section-head"><h2>${esc(tr(lang, "المرشد المنهجي — Methodology Advisor", "Methodology Advisor", "Conseiller méthodologique"))}</h2></div>
      <p class="pv-hint">${esc(tr(lang, "لم تسأل هيباتيا بعد عن المنهجية. اسألها لتحصل على مناهج مناسبة لموضوعك وأدوات جمع البيانات وحدود كل منهج، مع مراجع منهجية حقيقية من مصادر البحث أو تصريح واضح بعدم كفايتها.", "You have not asked Hypatia about methodology yet. Ask to get suitable methods, data-collection tools and limits, with real methodology references from the research sources or a clear statement when they are not enough.", "Vous n’avez pas encore interrogé Hypatie sur la méthodologie. Demandez pour obtenir méthodes, outils, limites et de vraies références, ou une mention claire de leur insuffisance."))}</p>
      <p><a class="pv-btn" href="${askHref}" data-ws-ask-methodology>${esc(tr(lang, "اسأل هيباتيا عن المنهجية", "Ask Hypatia about methodology", "Demander à Hypatie"))}</a></p>
    </section>`;
  }
  // Guidance, tools, limits and reference notes are rendered in the page
  // language from the saved project data; the stored copy keeps the language
  // in which the researcher asked.
  const shown = a.lang === lang ? a : buildMethodologyAdvice(p, snapshot, a.question, lang);
  const suff = shown.sufficiency === "sufficient" ? "is-sufficient" : shown.sufficiency === "partial" ? "is-partial" : "is-none";
  const methodsHtml = shown.methods.map((m, i) => `<li class="ws-method" data-ws-method="${i}"><h3>${esc(m.name)}</h3><p>${esc(m.description)}</p><p><strong>${esc(tr(lang, "أدوات جمع البيانات", "Data-collection tools", "Outils de collecte"))}:</strong> ${esc(m.tools.join(lang === "ar" ? "؛ " : "; "))}</p><p><strong>${esc(tr(lang, "حدود المنهج", "Limits", "Limites"))}:</strong> ${esc(m.limits.join(lang === "ar" ? "؛ " : "; "))}</p></li>`).join("");
  const refsHtml = shown.references.length
    ? `<ol class="ws-list" data-ws-methodology-refs>${shown.references.map((r) => `<li data-ws-method-ref="${esc(r.key)}"><a href="${esc(r.record_url)}" dir="ltr" rel="noopener noreferrer" target="_blank">${esc(r.title)}</a> — ${esc(r.authors.slice(0, 3).join(lang === "ar" ? "، " : ", ") || tr(lang, "مؤلف غير مذكور", "author not listed", "auteur non indiqué"))}${r.year ? ` (${esc(r.year)})` : ""} · ${esc(r.source_label)}${r.doi ? ` · DOI ${esc(r.doi)}` : ""}<br><span class="pv-hint">${esc(r.why)}</span></li>`).join("")}</ol>`
    : `<p class="pv-hint" data-ws-methodology-refs>${esc(tr(lang, "لا توجد مراجع منهجية في مجموعة الأدبيات الحالية.", "No methodology references in the current literature collection.", "Aucune référence méthodologique dans la collection actuelle."))}</p>`;
  const glossHtml = shown.glossary.length
    ? `<ul class="ws-list" data-ws-methodology-glossary>${shown.glossary.map((g) => `<li><a href="${esc(g.url)}${lang === "ar" ? "" : `?lang=${lang}`}">${esc(g.title)}</a> <span class="badge pv-research-id" dir="ltr">${esc(g.id)}</span><br><span class="pv-hint" dir="auto">${esc(g.definition)}</span></li>`).join("")}</ul>`
    : "";
  return `<section class="pv-research-section" id="ws-methodology" data-ws-section="methodology" data-ws-sufficiency="${esc(a.sufficiency)}">
      <div class="pv-research-section-head"><h2>${esc(tr(lang, "المرشد المنهجي — Methodology Advisor", "Methodology Advisor", "Conseiller méthodologique"))}</h2></div>
      <p class="pv-hint">${esc(tr(lang, `آخر سؤال منهجي: ${createdAt(a.at)} · «${a.question}»`, `Last methodology question: ${createdAt(a.at)} · “${a.question}”`, `Dernière question méthodologique : ${createdAt(a.at)} · « ${a.question} »`))}</p>
      <p class="ws-method-sufficiency ${suff}" data-ws-sufficiency-note>${esc(shown.sufficiency_note)}</p>
      <h3>${esc(tr(lang, "المناهج المقترحة", "Suggested methods", "Méthodes suggérées"))} (${shown.methods.length})</h3>
      <ol class="ws-list ws-methods">${methodsHtml}</ol>
      <h3>${esc(tr(lang, "مراجع منهجية حقيقية من مجموعة أدبيات المشروع", "Real methodology references from the project literature", "Références méthodologiques réelles de la collection"))} (${shown.references.length})</h3>
      ${refsHtml}
      ${glossHtml ? `<h3>${esc(tr(lang, "مفاهيم SAL Gate بتعريفات منشورة", "SAL Gate concepts with published definitions", "Concepts SAL Gate avec définitions"))}</h3>${glossHtml}` : ""}
      <p><a class="pv-btn-ghost" href="${askHref}">${esc(tr(lang, "اسأل هيباتيا مرة أخرى", "Ask Hypatia again", "Redemander à Hypatie"))}</a></p>
    </section>`;
}

// --- Pages -----------------------------------------------------------------
export async function researchProjectPage(request: Request, env: Env, url: URL, _ctx?: ExecutionContext): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Use GET.", { status: 405, headers: { "content-type": "text/plain; charset=utf-8", allow: "GET, HEAD" } });
  }
  const lang = siteLanguage(request, url);
  const theme: Theme = siteTheme(request);
  const explicit = url.searchParams.get("lang");
  const setLang = explicit === "ar" || explicit === "en" || explicit === "fr";
  const found = await currentUser(request, env);
  const user = found ? found.user : null;
  const projectId = (url.searchParams.get("project") ?? "").trim();
  const project = found && /^RP-[A-Z0-9-]{4,30}$/i.test(projectId) ? await getProject(env, projectId) : null;

  if (!found) return signInPrompt(lang, theme, request, env, url, null, 401);
  if (!project || String(project.user_id) !== String(found.user.id)) {
    const body = `<div class="pv-wrap pv-research-ws">
      <p class="pv-back-line"><a class="pv-back" href="/research${lang === "ar" ? "" : "?lang=" + lang}">← ${esc(tr(lang, "مشاريع البحث", "Research projects", "Projets de recherche"))}</a></p>
      <section class="pv-research-section" data-ws-section="not-found"><h1>${esc(tr(lang, "المشروع غير موجود", "Project not found", "Projet introuvable"))}</h1>
      <p class="pv-hint">${esc(tr(lang, "تأكد من الرابط أو ابدأ مشروعًا جديدًا من هيباتيا.", "Check the link or start a new project from Hypatia.", "Vérifiez le lien ou démarrez un projet depuis Hypatie."))}</p>
      <p><a class="pv-btn" href="/assistant?mode=research${lang === "ar" ? "" : `&lang=${lang}`}">${esc(tr(lang, "ابدأ في هيباتيا", "Start in Hypatia", "Démarrer dans Hypatie"))}</a></p></section></div>`;
    const html = document({ title: `${tr(lang, "البحث العلمي", "Research", "Recherche scientifique")} — SAL Gate`, description: "", canonical: `${url.origin}/research`, robots: "noindex, follow", ogType: "website", body, lang, theme, extraHead: pageHeadStyles(), user, currentPath: "/research" });
    return shellResponse(html, lang, request, url, 404, setLang);
  }

  const snapshot = await snap(env);
  // Defensive completion for old/partial rows: topic-driven queries, glossary
  // only on a real match.
  if (project.chosen_topic && (!project.queries.length || !project.profile.topic)) {
    const terms = project.search_terms ?? templateTerms(project.chosen_topic);
    const analysis = analyzeTopicTerms(project.chosen_topic, terms);
    const gl = glossaryMatch(snapshot, project.chosen_topic);
    if (!project.concepts.length && gl.concepts.length) project.concepts = gl.concepts;
    if (!project.glossary_not_found.length && gl.not_found.length) project.glossary_not_found = gl.not_found;
    if (!project.queries.length) project.queries = buildQueries(project.chosen_topic, analysis, project.lang);
    if (!project.profile.topic) project.profile = buildProfile(project.chosen_topic, analysis, project.concepts, project.queries, project.answers, project.lang);
    if (!project.brief.idea) project.brief = buildBrief(project.chosen_topic, project.lang);
    if (!project.plan.length) project.plan = buildPlan(project.concepts, project.lang);
    await saveProject(env, project);
  }
  const edges = conceptMap(snapshot, project.concepts, lang);
  const freshGraph = buildEvidenceGraph(project, snapshot, lang);
  const stored = project.evidence_graph;
  if (!stored || JSON.stringify({ n: stored.nodes, e: stored.edges }) !== JSON.stringify({ n: freshGraph.nodes, e: freshGraph.edges })) {
    project.evidence_graph = freshGraph;
    await saveProject(env, project);
  }
  const langQuery = lang === "ar" ? "" : `?lang=${lang}`;
  const csrf = found.user.csrf_token ?? "";
  const back = `<p class="pv-back-line"><a class="pv-back" href="/research${langQuery}">← ${esc(tr(lang, "مشاريع البحث", "Research projects", "Projets de recherche"))}</a> · <a class="pv-back" href="#ws-literature">${esc(tr(lang, "الدراسات السابقة", "Previous studies", "Études précédentes"))}</a> · <a class="pv-back" href="/assistant?mode=research${langQuery ? langQuery + "&" : "?"}project=${esc(project.id)}">${esc(tr(lang, "تابع مع هيباتيا", "Continue with Hypatia", "Continuer avec Hypatie"))}</a> · <a class="pv-back" href="/assistant?mode=research&project=${esc(project.id)}${lang === "ar" ? "" : `&lang=${lang}`}&q=${encodeURIComponent(methodologyPrompt(lang))}">${esc(tr(lang, "المرشد المنهجي في هيباتيا", "Methodology advisor in Hypatia", "Conseiller méthodologique dans Hypatie"))}</a></p>`;
  const head = `<header class="ws-head">
      ${back}
      <h1>${esc(tr(lang, "ملف البحث", "Research file", "Dossier de recherche"))} <span class="pv-research-id" dir="ltr">${esc(project.id)}</span></h1>
      <p class="pv-dek" dir="auto">${esc(project.chosen_topic || project.topic)}</p>
      <p class="pv-hint">${esc(tr(lang, `أُنشئ: ${createdAt(project.created_at)} · آخر تحديث: ${createdAt(project.updated_at)}`, `Created: ${createdAt(project.created_at)} · Updated: ${createdAt(project.updated_at)}`, `Créé : ${createdAt(project.created_at)} · Mis à jour : ${createdAt(project.updated_at)}`))}</p>
    </header>`;

  const body = `<div class="pv-wrap pv-research-ws" data-research-workspace data-project="${esc(project.id)}" data-csrf="${esc(csrf)}" data-lang="${esc(lang)}">
    ${head}
    ${project.chosen_topic ? `
    ${profileSection(lang, project)}
    ${briefSection(lang, project)}
    ${conceptMapSection(lang, project, edges)}
    ${evidenceGraphSection(lang, project, freshGraph)}
    ${literatureSection(lang, project, url)}
    ${searchStrategySection(lang, project)}
    ${methodologySection(lang, project, snapshot)}
    ${planSection(lang, project)}
    ${memorySection(lang, project)}
    ${reproducibilitySection(lang, project)}
    ${externalLinksSection(lang, project)}` : `<section class="pv-research-section" data-ws-section="in-progress"><h2>${esc(tr(lang, "المشروع قيد الإعداد في هيباتيا", "Project still in progress in Hypatia", "Projet en cours dans Hypatie"))}</h2><p class="pv-hint">${esc(tr(lang, "أكمل خطوات هيباتيا: الأسئلة، ثم اختيار الموضوع الأضيق.", "Finish Hypatia's steps: the questions, then choose the narrower topic.", "Terminez les étapes d'Hypatie : les questions, puis le sujet précis."))}</p><p><a class="pv-btn" href="/assistant?mode=research&project=${esc(project.id)}${lang === "ar" ? "" : `&lang=${lang}`}">${esc(tr(lang, "تابع في هيباتيا", "Continue in Hypatia", "Continuer dans Hypatie"))}</a></p></section>`}
    <script src="/research.js" defer></script>
  </div>`;
  const html = document({
    title: `${tr(lang, "ملف البحث", "Research file", "Dossier de recherche")} ${project.id} — SAL Gate`,
    description: tr(lang, "ملف بحث علمي داخل هيباتيا في SAL Gate.", "A research file inside Hypatia at SAL Gate.", "Un dossier de recherche dans Hypatie sur SAL Gate."),
    canonical: `${url.origin}/research`, robots: "noindex, follow", ogType: "website", body, lang, theme,
    extraHead: pageHeadStyles(), user, currentPath: "/research"
  });
  return shellResponse(html, lang, request, url, 200, setLang);
}

// Logged-in research home: projects list + how it works + start in Hypatia.
// Returns null for guests so the existing public /research start page renders.
export async function researchHomePage(request: Request, env: Env, url: URL): Promise<Response | null> {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const found = await currentUser(request, env);
  if (!found) return null;
  const lang = siteLanguage(request, url);
  const theme: Theme = siteTheme(request);
  const explicit = url.searchParams.get("lang");
  const setLang = explicit === "ar" || explicit === "en" || explicit === "fr";
  const langQuery = lang === "ar" ? "" : `?lang=${lang}`;
  const projects = await listProjects(env, String(found.user.id));
  const list = projects.length
    ? `<ul class="ws-projects">${projects.map((p) => {
        const href = `/research?project=${encodeURIComponent(p.id)}${lang === "ar" ? "" : `&lang=${lang}`}`;
        const stage = p.stage === "done" ? tr(lang, "مكتمل", "complete", "terminé") : tr(lang, "قيد الإعداد", "in progress", "en cours");
        return `<li data-ws-project="${esc(p.id)}"><a href="${esc(href)}">${esc(p.topic || p.id)}</a> <span class="badge" dir="ltr">${esc(p.id)}</span> <span class="pv-hint">${esc(stage)} · ${esc(createdAt(p.updated_at))}</span></li>`;
      }).join("")}</ul>`
    : `<p class="pv-research-empty" role="status">${esc(tr(lang, "لا توجد مشاريع بحث محفوظة بعد. ابدأ من هيباتيا في وضع «البحث العلمي».", "No saved research projects yet. Start from Hypatia in Research mode.", "Aucun projet enregistré. Démarrez depuis Hypatie en mode Recherche."))}</p>`;
  const startHref = `/assistant?mode=research${lang === "ar" ? "" : `&lang=${lang}`}`;
  const body = `<div class="pv-wrap pv-research-ws" data-research-home>
      <header class="ws-head">
        <h1>${esc(tr(lang, "البحث العلمي في هيباتيا", "Research inside Hypatia", "La recherche dans Hypatie"))}</h1>
        <p class="pv-dek">${esc(tr(lang, "البحث العلمي خدمة من خدمات هيباتيا: اكتب موضوعك في المحادثة، جاوب أسئلتها القصيرة، اختر موضوعًا أضيق، واحصل على ملف بحث كامل بمفاهيم SAL Gate ومصادر حقيقية.", "Research is a Hypatia service: write your topic in the chat, answer its short questions, choose a narrower topic, and get a full research file with SAL Gate concepts and real sources.", "La recherche est un service d'Hypatie : écrivez votre sujet dans le chat, répondez à ses questions, choisissez un sujet précis et obtenez un dossier complet avec les concepts SAL Gate et de vraies sources."))}</p>
        <p><a class="pv-btn" href="${esc(startHref)}">${esc(tr(lang, "ابدأ في هيباتيا — البحث العلمي", "Start in Hypatia — Research", "Démarrer dans Hypatie — Recherche"))}</a></p>
      </header>
      <section class="pv-research-section" data-ws-section="projects">
        <div class="pv-research-section-head"><h2>${esc(tr(lang, "مشاريع البحث المحفوظة", "Saved research projects", "Projets de recherche enregistrés"))}</h2></div>
        ${list}
      </section>
      <section class="pv-research-section" data-ws-section="outputs-info">
        <h2>${esc(tr(lang, "ماذا يخرج من المشروع؟", "What does a project produce?", "Que produit un projet ?"))}</h2>
        <ul class="ws-list">
          <li>${esc(tr(lang, "Research Profile — الملف البحثي: الموضوع والعنوان والمفاهيم والنطاق وخطة الاكتشاف والمخرجات.", "Research Profile — topic, title, concepts, scope, discovery plan and outputs.", "Research Profile — sujet, titre, concepts, périmètre, plan de découverte et livrables."))}</li>
          <li>${esc(tr(lang, "Research Brief — الموجز: الفكرة والمشكلة والأسئلة والأهداف.", "Research Brief — idea, problem, questions and objectives.", "Research Brief — idée, problème, questions et objectifs."))}</li>
          <li>${esc(tr(lang, "Concept Map — المفاهيم وعلاقاتها من SAL Gate.", "Concept Map — concepts and their SAL Gate relations.", "Concept Map — concepts et leurs relations SAL Gate."))}</li>
          <li>${esc(tr(lang, "Literature Collection — دراسات حقيقية من مصادر موثّقة، العربي أولًا.", "Literature Collection — real studies from verified sources, Arabic first.", "Literature Collection — études réelles de sources vérifiées, arabe d'abord."))}</li>
          <li>${esc(tr(lang, "Search Strategy — استعلامات Boolean جاهزة لكل قاعدة بيانات.", "Search Strategy — ready Boolean queries per database.", "Search Strategy — requêtes booléennes prêtes par base."))}</li>
          <li>${esc(tr(lang, "Research Plan — خطة مبدئية قابلة للتعديل.", "Research Plan — an editable draft plan.", "Research Plan — un plan initial modifiable."))}</li>
          <li>${esc(tr(lang, "Literature Screening — فرز كل دراسة (مرتبطة/غير مرتبطة/ربما/مكررة/تحتاج النص الكامل) مع سبب الاستبعاد ومرحلة القرار وتاريخه.", "Literature Screening — screen each study (relevant/not relevant/maybe/duplicate/full text needed) with exclusion reason, decision stage and date.", "Literature Screening — trier chaque étude (pertinente/non pertinente/peut-être/doublon/texte intégral) avec motif, stade et date."))}</li>
          <li>${esc(tr(lang, "Research Evidence Graph — شبكة حقيقية: الموضوع ← المفاهيم ← الموضوعات ← الدراسات ← المؤلفون ← المؤسسات ← المراجع، بمصدر وسبب لكل عقدة وعلاقة.", "Research Evidence Graph — a real network: topic → concepts → subjects → articles → authors → institutions → references, each with its source and reason.", "Research Evidence Graph — réseau réel : sujet → concepts → sujets → articles → auteurs → institutions → références, avec source et raison."))}</li>
          <li>${esc(tr(lang, "Methodology Advisor — مناهج مقترحة وأدوات جمع البيانات وحدودها ومراجع منهجية حقيقية من مصادر البحث.", "Methodology Advisor — suggested methods, data-collection tools, limits and real methodology references from the research sources.", "Methodology Advisor — méthodes, outils de collecte, limites et vraies références méthodologiques."))}</li>
        </ul>
        <p class="pv-hint">${esc(tr(lang, "مع ذاكرة بحث (قراراتك: مصطلحات، فرز الدراسات، تعديلات) وسجل إعادة إنتاج الاستعلامات.", "With research memory (decisions: terms, study screening, edits) and a search reproducibility log.", "Avec une mémoire de recherche (termes, tri des études, modifications) et un journal de reproductibilité."))}</p>
      </section>
    </div>`;
  const html = document({
    title: `${tr(lang, "البحث العلمي", "Research", "Recherche scientifique")} — SAL Gate`,
    description: tr(lang, "البحث العلمي في هيباتيا: ملفات بحث ومفاهيم SAL Gate ومصادر حقيقية.", "Research inside Hypatia: research files, SAL Gate concepts and real sources.", "La recherche dans Hypatie : dossiers, concepts SAL Gate et sources réelles."),
    canonical: `${url.origin}/research`, robots: "noindex, follow", ogType: "website", body, lang, theme,
    extraHead: pageHeadStyles(), user: found.user, currentPath: "/research"
  });
  return shellResponse(html, lang, request, url, 200, setLang);
}

export { EXTERNAL_SOURCES, cleanTopicText, createProject, recordEdit };
