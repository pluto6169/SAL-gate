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
  extractConcepts,
  externalSearchLinks,
  getProject,
  listProjects,
  recordEdit,
  researchChat,
  saveProject,
  type ResearchConcept,
  type ResearchProject
} from "../lib/research-workspace";
import { EXTERNAL_SOURCES, PROVIDER_LABELS, type Work as WorkType } from "../lib/research-sources";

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
        <dt>${esc(tr(lang, "المفاهيم الأساسية", "Core concepts", "Concepts clés"))}</dt>
        <dd>${p.concepts.length ? `<span>${esc(p.concepts.map((c) => (lang === "en" ? c.en : lang === "fr" ? c.fr : c.ar) || c.en || c.ar).join("، "))}</span>` : `<span class="pv-hint">${esc(tr(lang, "لا توجد مفاهيم مطابقة في القاموس بعد.", "No matching glossary concepts yet.", "Aucun concept correspondant pour le moment."))}</span>`}</dd>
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
      ${p.concepts.length ? `<ul class="ws-concepts-map">${p.concepts.map((c) => `<li data-ws-map-concept="${esc(c.id)}"><a href="${esc(c.url)}${lang === "ar" ? "" : `?lang=${lang}`}">${esc(c.ar || c.en || c.id)}</a> <span class="ws-term-lang" lang="en" dir="ltr">${esc(c.en)}</span> <span class="ws-term-lang" lang="fr" dir="ltr">${esc(c.fr)}</span> <span class="badge pv-research-id" dir="ltr">${esc(c.id)}</span></li>`).join("")}</ul>` : `<p class="pv-hint">${esc(tr(lang, "لم تُستخرج مفاهيم بعد.", "No concepts extracted yet.", "Aucun concept extrait."))}</p>`}
      <h3>${esc(tr(lang, "العلاقات من SAL Gate", "Relations from SAL Gate", "Relations de SAL Gate"))}</h3>
      ${edgeHtml}
    </section>`;
}

function workItemHtml(lang: Language, w: WorkType, decision: string | null): string {
  const authors = w.authors.length ? w.authors.join("، ") : tr(lang, "مؤلف غير مذكور", "author not listed", "auteur non indiqué");
  const ids: string[] = [];
  if (w.doi) ids.push(`DOI: <a href="https://doi.org/${esc(w.doi)}" dir="ltr" rel="noopener noreferrer" target="_blank">${esc(w.doi)}</a>`);
  if (w.handle) ids.push(`Handle: <span dir="ltr">${esc(w.handle)}</span>`);
  const src = PROVIDER_LABELS[w.source] ?? w.source_label ?? w.source;
  const abstract = w.abstract ? `<details class="ws-abstract"><summary>${esc(tr(lang, "عرض المستخلص", "Show abstract", "Afficher le résumé"))}</summary><p dir="auto">${esc(w.abstract)}</p></details>` : "";
  const sel = decision === "selected";
  const rej = decision === "rejected";
  return `<li class="pv-research-item ws-work is-${esc(w.language)}" data-ws-item data-key="${esc(w.key)}" data-lang="${esc(w.language)}" data-source="${esc(w.source)}" data-decision="${esc(decision ?? "")}">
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
      <div class="ws-work-actions">
        <button type="button" class="pv-btn-ghost${sel ? " is-on" : ""}" data-ws-action="study_decision" data-key="${esc(w.key)}" data-decision="selected" aria-pressed="${sel}">${esc(tr(lang, "اخترت الدراسة", "Selected", "Sélectionnée"))}</button>
        <button type="button" class="pv-btn-ghost${rej ? " is-on" : ""}" data-ws-action="study_decision" data-key="${esc(w.key)}" data-decision="rejected" aria-pressed="${rej}">${esc(tr(lang, "رفضت الدراسة", "Rejected", "Rejetée"))}</button>
      </div>
    </section></li>`.replace("    </section></li>", "    </li>");
}

function literatureSection(lang: Language, p: ResearchProject, url: URL): string {
  const langFilter = (url.searchParams.get("langfilter") ?? "").toLowerCase();
  const activeFilter = ["ar", "en", "fr", "other"].includes(langFilter) ? langFilter : "";
  const filtered = activeFilter ? p.literature.filter((w) => w.language === activeFilter) : p.literature;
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
    const pg = over.page !== undefined ? over.page : null;
    if (pg && pg !== "1") q.set("page", pg);
    return `/research?${q.toString()}`;
  };
  const filterLinks = [
    `<a class="pv-chip${activeFilter === "" ? " is-on" : ""}" href="${esc(pageHref({ langfilter: null, page: null }))}" data-ws-langfilter="">${esc(tr(lang, "الكل", "All", "Tout"))} (${p.literature.length})</a>`,
    ...(["ar", "en", "fr", "other"] as const).filter((c) => counts[c]! > 0).map((c) => `<a class="pv-chip${activeFilter === c ? " is-on" : ""}" href="${esc(pageHref({ langfilter: c, page: null }))}" data-ws-langfilter="${c}">${esc(langLabel(lang, c))} (${counts[c]})</a>`)
  ].join("");
  const providersUsed = p.providers.filter((r) => r.count > 0);
  const items = slice.length
    ? `<ol class="ws-works" data-ws-literature-list>${slice.map((w) => workItemHtml(lang, w, p.memory.studies[w.key]?.decision ?? null)).join("")}</ol>`
    : `<p class="pv-research-empty" role="status">${esc(tr(lang, "لا توجد سجلات بهذا الفلتر.", "No records for this filter.", "Aucune notice pour ce filtre."))}</p>`;
  const pager = `<nav class="ws-pager" aria-label="${esc(tr(lang, "صفحات النتائج", "Result pages", "Pages de résultats"))}">
      ${page > 1 ? `<a class="pv-btn-ghost" href="${esc(pageHref({ page: String(page - 1) }))}" rel="prev">${esc(tr(lang, "السابق", "Previous", "Précédent"))}</a>` : ""}
      <span class="ws-page-count" data-ws-page>${esc(tr(lang, `صفحة ${page} من ${totalPages}`, `Page ${page} of ${totalPages}`, `Page ${page} sur ${totalPages}`))}</span>
      ${page < totalPages ? `<a class="pv-btn" href="${esc(pageHref({ page: String(page + 1) }))}" rel="next" data-ws-load-more>${esc(tr(lang, "تحميل المزيد", "Load more", "Charger plus"))}</a>` : ""}
    </nav>`;
  return `<section class="pv-research-section" id="ws-literature" data-ws-section="literature" data-ws-total="${p.literature.length}" data-ws-filtered="${filtered.length}">
      <div class="pv-research-section-head">
        <h2>${esc(tr(lang, "مجموعة الأدبيات — Literature Collection", "Literature Collection", "Collection bibliographique"))}</h2>
        <span class="pv-research-fetched" data-ws-summary>${esc(tr(lang, `${p.literature.length} سجل · ${filtered.length} ظاهر`, `${p.literature.length} records · ${filtered.length} shown`, `${p.literature.length} notices · ${filtered.length} affichées`))}</span>
      </div>
      <p class="pv-hint">${esc(tr(lang, `عدد النتائج: ${p.literature.length} · وقت التنفيذ: ${p.literature_elapsed_ms ?? 0} مللي ثانية · آخر جلب: ${createdAt(p.literature_fetched_at)}`, `Results: ${p.literature.length} · execution time: ${p.literature_elapsed_ms ?? 0} ms · last fetch: ${createdAt(p.literature_fetched_at)}`, `Résultats : ${p.literature.length} · durée : ${p.literature_elapsed_ms ?? 0} ms · dernier import : ${createdAt(p.literature_fetched_at)}`))}</p>
      <p class="pv-hint" data-ws-providers>${esc(tr(lang, "المصادر التي أعادت سجلات: ", "Sources that returned records: ", "Sources ayant renvoyé des notices : "))}${providersUsed.length ? esc(providersUsed.map((r) => `${r.label} (${r.count})`).join(" · ")) : "—"}</p>
      <div class="ws-filters" role="group" aria-label="${esc(tr(lang, "فلتر اللغة", "Language filter", "Filtre de langue"))}">${filterLinks}</div>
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
  const selected = p.literature.filter((w) => p.memory.studies[w.key]?.decision === "selected");
  const rejected = p.literature.filter((w) => p.memory.studies[w.key]?.decision === "rejected");
  const listWorks = (items: WorkType[]) => items.length ? `<ul class="ws-list">${items.map((w) => `<li>${esc(w.title)}</li>`).join("")}</ul>` : `<p class="pv-hint">—</p>`;
  const edits = p.memory.edits.length
    ? `<ul class="ws-list ws-edits">${p.memory.edits.slice(-15).reverse().map((e) => `<li><time dir="ltr">${esc(createdAt(e.at))}</time> — <strong>${esc(e.what)}</strong>: ${esc(e.from)} → ${esc(e.to)}</li>`).join("")}</ul>`
    : `<p class="pv-hint">—</p>`;
  const notes = p.memory.notes.length
    ? `<ul class="ws-list">${p.memory.notes.slice(-10).reverse().map((n) => `<li><time dir="ltr">${esc(createdAt(n.at))}</time> — ${esc(n.text)}</li>`).join("")}</ul>`
    : `<p class="pv-hint">—</p>`;
  return `<section class="pv-research-section" id="ws-memory" data-ws-section="memory">
      <div class="pv-research-section-head"><h2>${esc(tr(lang, "ذاكرة البحث — Research Memory", "Research Memory", "Mémoire de recherche"))}</h2></div>
      <p class="pv-hint">${esc(tr(lang, "قرارات الباحث المحفوظة مع المشروع: المصطلحات المعتمدة، الدراسات المختارة والمرفوضة، والتعديلات.", "The researcher's saved decisions in the project: adopted terms, selected and rejected studies, and edits.", "Les décisions enregistrées : termes adoptés, études sélectionnées et rejetées, modifications."))}</p>
      <h3>${esc(tr(lang, "المصطلحات المعتمدة", "Adopted terms", "Termes adoptés"))} (${adopted.length})</h3>
      <p data-ws-memory-terms>${adopted.length ? esc(adopted.map((c) => `${c.ar || c.en} (${c.id})`).join(" · ")) : "—"}</p>
      <h3>${esc(tr(lang, "المصطلحات المستبعدة", "Removed terms", "Termes retirés"))} (${removed.length})</h3>
      <p>${removed.length ? esc(removed.map((c) => `${c.ar || c.en} (${c.id})`).join(" · ")) : "—"}</p>
      <h3>${esc(tr(lang, "الدراسات المختارة", "Selected studies", "Études sélectionnées"))} (${selected.length})</h3>
      <div data-ws-memory-selected>${listWorks(selected)}</div>
      <h3>${esc(tr(lang, "الدراسات المرفوضة", "Rejected studies", "Études rejetées"))} (${rejected.length})</h3>
      <div data-ws-memory-rejected>${listWorks(rejected)}</div>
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
  const links = externalSearchLinks(p.concepts, p.chosen_topic || p.topic, lang);
  return `<section class="pv-research-section ws-external" id="ws-external-links" data-ws-section="external-links">
      <div class="pv-research-section-head"><h2>${esc(tr(lang, "بحث خارجي في مصادر بلا واجهة برمجية", "External search in sources without a machine API", "Recherche externe dans les sources sans API"))}</h2></div>
      <p class="pv-hint">${esc(tr(lang, "روابط بحث جاهزة فقط — ليست نتائج جلب، ولا تُخلط مع مجموعة الأدبيات أعلاه.", "Ready search links only — not fetched results, and never mixed with the literature collection above.", "Liens de recherche prêts — pas des résultats récupérés, et jamais mélangés avec la collection ci-dessus."))}</p>
      <ul class="ws-external-list">${links.map((l) => `<li data-ws-external="${esc(l.provider)}"><a href="${esc(l.url ?? "#")}" target="_blank" rel="noopener noreferrer">${esc(l.database)}</a> <span class="pv-hint" dir="auto">— ${esc(l.query)}</span></li>`).join("")}</ul>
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

  // Defensive completion for old/partial rows: never render a blank workspace.
  if (!project.profile.topic && project.chosen_topic) {
    const snapshot = await snap(env);
    if (!project.concepts.length) project.concepts = extractConcepts(snapshot, project.chosen_topic);
    if (!project.queries.length) project.queries = buildQueries(project.concepts, project.chosen_topic, project.lang);
    if (!project.profile.topic) project.profile = buildProfile(project.chosen_topic, project.concepts, project.queries, project.answers, project.lang);
    if (!project.brief.idea) project.brief = buildBrief(project.chosen_topic, project.lang);
    if (!project.plan.length) project.plan = buildPlan(project.concepts, project.lang);
    await saveProject(env, project);
  }
  const snapshot = await snap(env);
  const edges = conceptMap(snapshot, project.concepts, lang);
  const langQuery = lang === "ar" ? "" : `?lang=${lang}`;
  const csrf = found.user.csrf_token ?? "";
  const back = `<p class="pv-back-line"><a class="pv-back" href="/research${langQuery}">← ${esc(tr(lang, "مشاريع البحث", "Research projects", "Projets de recherche"))}</a> · <a class="pv-back" href="/assistant?mode=research${langQuery ? langQuery + "&" : "?"}project=${esc(project.id)}">${esc(tr(lang, "تابع مع هيباتيا", "Continue with Hypatia", "Continuer avec Hypatie"))}</a></p>`;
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
    ${literatureSection(lang, project, url)}
    ${searchStrategySection(lang, project)}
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
        </ul>
        <p class="pv-hint">${esc(tr(lang, "مع ذاكرة بحث (قراراتك: مصطلحات، دراسات، تعديلات) وسجل إعادة إنتاج الاستعلامات.", "With research memory (decisions: terms, studies, edits) and a search reproducibility log.", "Avec une mémoire de recherche (termes, études, modifications) et un journal de reproductibilité."))}</p>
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
