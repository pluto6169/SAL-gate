// Public AEO/GEO pages: about, 10 question-and-answer pages, and 50 concept
// pages, each in Arabic, English and French.
//
// Every page is plain server-rendered HTML: all content sits inside the HTML
// itself, and no JavaScript is needed to read it. The data comes from the
// static bundle in aeo-content.ts (generated from published catalogue data),
// so opening these pages never reads D1 or KV.
import { LANGUAGE_DIR, type Language } from "../lib/i18n";
import { absolute, jsonLdScript, pathForLang, SHARE_IMAGE, SITE_URL } from "../lib/seo";
import { shellPage } from "../lib/shell";
import {
  AEO_CONCEPTS,
  AEO_GENERATED_AT,
  AEO_STATS,
  type AeoConceptEntry,
  type AeoLang,
  type AeoLabels,
  type AeoSourceRef
} from "./aeo-content";
import { AEO_FAQS, AEO_FAQ_BY_SLUG, type AeoFaqEntry } from "./aeo-faq";

export const AEO_LASTMOD = AEO_GENERATED_AT;

const LANGS: AeoLang[] = ["ar", "en", "fr"];
const CONCEPT_BY_ID = new Map(AEO_CONCEPTS.map((c) => [c.id, c] as const));
const CONCEPT_IDS = new Set(AEO_CONCEPTS.map((c) => c.id));

export function aeoLocalizedPath(basePath: string, lang: AeoLang): string {
  return lang === "ar" ? basePath : `/${lang}${basePath}`;
}

export const AEO_BASE_PATHS: string[] = [
  "/about",
  "/faq",
  ...AEO_FAQS.map((faq) => `/faq/${faq.slug}`),
  "/concepts",
  ...AEO_CONCEPTS.map((concept) => `/concepts/${concept.id}`)
];

function esc(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (ch) =>
    ch === "&" ? "&amp;" : ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : ch === '"' ? "&quot;" : "&#039;"
  );
}

const T = {
  ar: {
    home: "الرئيسية",
    about: "عن المنصة",
    faq: "أسئلة وأجوبة",
    concepts: "المفاهيم",
    direct: "الجواب المباشر",
    definition: "التعريف",
    relations: "العلاقات ومفاهيم قريبة",
    nearby: "مفاهيم أخرى في المجال",
    sources: "المصادر والمراجع",
    relatedFaq: "أسئلة ذات صلة",
    relatedConcepts: "المفاهيم المرتبطة",
    browseConcepts: "تصفّح كل صفحات المفاهيم العامة",
    allFaq: "كل الأسئلة والأجوبة",
    aboutLink: "عن SAL Gate",
    fullCard: "اقرأ بطاقة المفهوم الكاملة",
    sourceDetails: "تفاصيل المصدر",
    sourceType: "نوع المصدر",
    published: "مفهوم منشور",
    altLabels: "التسميات بلغات أخرى",
    updated: "تاريخ تحديث بيانات المفهوم"
  },
  en: {
    home: "Home",
    about: "About",
    faq: "Questions and answers",
    concepts: "Concepts",
    direct: "Direct answer",
    definition: "Definition",
    relations: "Relations and nearby concepts",
    nearby: "More concepts in this field",
    sources: "Sources and references",
    relatedFaq: "Related questions",
    relatedConcepts: "Related concepts",
    browseConcepts: "Browse all public concept pages",
    allFaq: "All questions and answers",
    aboutLink: "About SAL Gate",
    fullCard: "Read the full concept card",
    sourceDetails: "Source details",
    sourceType: "Source type",
    published: "Published concept",
    altLabels: "Labels in other languages",
    updated: "Concept data updated"
  },
  fr: {
    home: "Accueil",
    about: "À propos",
    faq: "Questions et réponses",
    concepts: "Concepts",
    direct: "Réponse directe",
    definition: "Définition",
    relations: "Relations et concepts proches",
    nearby: "Autres concepts du domaine",
    sources: "Sources et références",
    relatedFaq: "Questions associées",
    relatedConcepts: "Concepts associés",
    browseConcepts: "Parcourir toutes les pages publiques des concepts",
    allFaq: "Toutes les questions et réponses",
    aboutLink: "À propos de SAL Gate",
    fullCard: "Lire la fiche complète du concept",
    sourceDetails: "Détails de la source",
    sourceType: "Type de source",
    published: "Concept publié",
    altLabels: "Libellés dans d’autres langues",
    updated: "Mise à jour des données du concept"
  }
} as const;

const CLASS_LABEL: Record<string, AeoLabels> = {
  field: { ar: "مجال", en: "Field", fr: "Domaine" },
  process: { ar: "عملية", en: "Process", fr: "Processus" },
  tool: { ar: "أداة", en: "Tool", fr: "Outil" },
  standard: { ar: "معيار", en: "Standard", fr: "Norme" },
  method: { ar: "منهج", en: "Method", fr: "Méthode" },
  organization: { ar: "مؤسسة", en: "Organization", fr: "Organisation" }
};

const SCOPE_LABEL: Record<string, AeoLabels> = {
  foundations: { ar: "الأساسات", en: "Foundations", fr: "Fondements" },
  libraries: { ar: "المكتبات", en: "Libraries", fr: "Bibliothèques" },
  collections: { ar: "المقتنيات", en: "Collections", fr: "Collections" },
  cataloguing: { ar: "الفهرسة", en: "Cataloguing", fr: "Catalogage" },
  organization: { ar: "تنظيم المعرفة", en: "Knowledge organization", fr: "Organisation des connaissances" },
  digital: { ar: "رقمي", en: "Digital", fr: "Numérique" },
  "reference-research": { ar: "المراجع والبحث", en: "Reference and research", fr: "Références et recherche" },
  archives: { ar: "الأرشيف", en: "Archives", fr: "Archives" },
  publishing: { ar: "النشر", en: "Publishing", fr: "Édition" },
  management: { ar: "الإدارة", en: "Management", fr: "Gestion" },
  emerging: { ar: "مستجد", en: "Emerging", fr: "Émergent" },
  "computer-vision": { ar: "الرؤية الحاسوبية", en: "Computer vision", fr: "Vision par ordinateur" },
  "ai-systems": { ar: "أنظمة الذكاء الاصطناعي", en: "AI systems", fr: "Systèmes d’IA" }
};

const REL_LABEL: Record<string, AeoLabels> = {
  broader: { ar: "أوسع", en: "Broader", fr: "Plus large" },
  narrower: { ar: "أضيق", en: "Narrower", fr: "Plus étroit" },
  related: { ar: "مرتبط", en: "Related", fr: "Lié" }
};

const SOURCE_TYPE_LABEL: Record<string, AeoLabels> = {
  standard: { ar: "معيار", en: "Standard", fr: "Norme" },
  report: { ar: "تقرير", en: "Report", fr: "Rapport" },
  website: { ar: "موقع إلكتروني", en: "Website", fr: "Site web" },
  dataset: { ar: "مجموعة بيانات", en: "Dataset", fr: "Jeu de données" },
  journal_article: { ar: "مقال دورية", en: "Journal article", fr: "Article de revue" },
  book: { ar: "كتاب", en: "Book", fr: "Livre" }
};

function classLabel(value: string, lang: AeoLang): string {
  return CLASS_LABEL[value]?.[lang] ?? value;
}

function scopeLabel(value: string, lang: AeoLang): string {
  return SCOPE_LABEL[value]?.[lang] ?? value;
}

function relLabel(value: string, lang: AeoLang): string {
  return REL_LABEL[value]?.[lang] ?? value;
}

function sourceTypeLabel(value: string, lang: AeoLang): string {
  return SOURCE_TYPE_LABEL[value]?.[lang] ?? value;
}

type AboutCopy = {
  h1: string;
  title: string;
  description: string;
  direct: string;
  whoHeading: string;
  who: string;
  whatHeading: string;
  what: string;
  features: Array<{ path: string; label: string }>;
  builtHeading: string;
  built: string;
  builtLink: string;
  dateHeading: string;
  date: string;
  freeHeading: string;
  free: string;
  statsHeading: string;
  statsLabels: { concepts: string; sources: string; relations: string; labels: string; statements: string };
  updated: string;
};

const ABOUT: Record<AeoLang, AboutCopy> = {
  ar: {
    h1: "ما هو SAL Gate؟",
    title: "ما هو SAL Gate؟ — منصة معرفة لعلم المكتبات والمعلومات",
    description: "SAL Gate منصة معرفة ثلاثية اللغة لعلم المكتبات والمعلومات: تفهرس المفاهيم والمصادر، تربط بينها، وتوفر البحث ومساعد هيباتيا. تعرف على المنصة: لمن، وماذا تقدم، ومن بناها، ومتى بدأت.",
    direct: "SAL Gate منصة معرفة لعلم المكتبات والمعلومات. تفهرس المفاهيم والمصادر وتسمح بالبحث والربط بينها، بالعربية والإنجليزية والفرنسية. مساعدها البحثي هيباتيا يجيب من المحتوى المنشور مع روابط للتحقق. المنصة مجانية بالكامل للباحثين والطلاب وأمناء المكتبات.",
    whoHeading: "لمن هذه المنصة؟",
    who: "SAL Gate للباحثين وطلاب الدراسات العليا وأمناء المكتبات وأخصائيي المعلومات والأرشيف، وللمترجمين والمصطلحيين، وللمؤسسات التعليمية والبحثية. وتستفيد منها أيضًا أنظمة البحث والذكاء الاصطناعي التي تحتاج محتوى عربيًا منشورًا ومصادر موثّقة.",
    whatHeading: "ماذا يوجد في SAL Gate؟",
    what: "تجمع المنصة كتالوجًا واحدًا للمفاهيم والمصادر، وتعرضه بأدوات مختلفة: القاموس، صفحات المفاهيم العامة، الأسئلة والأجوبة، البحث، الشجرة، الأطلس، البوصلة، Lingua، الوسوم، المصادر، المكتبة، ومساحة البحث العلمي، إضافة إلى مساعد البحث هيباتيا.",
    features: [
      { path: "/concepts", label: "صفحات المفاهيم العامة" },
      { path: "/faq", label: "الأسئلة والأجوبة" },
      { path: "/glossary", label: "القاموس" },
      { path: "/sources", label: "المصادر" },
      { path: "/search", label: "البحث" },
      { path: "/assistant", label: "هيباتيا" },
      { path: "/tree", label: "الشجرة" },
      { path: "/atlas", label: "الأطلس" },
      { path: "/compass", label: "البوصلة" },
      { path: "/research", label: "البحث العلمي والمراجعة المنهجية" },
      { path: "/library", label: "المكتبة" },
      { path: "/lingua", label: "Lingua" },
      { path: "/tags", label: "الوسوم" },
      { path: "/nut", label: "نوت" }
    ],
    builtHeading: "من بنى SAL Gate؟",
    built: "بنى SAL Gate ويديره مشروع SAL Gate على GitHub، حيث يُنشر المستودع العام باسم pluto6169/SAL-gate. تعمل المنصة على Cloudflare Workers وقاعدة بيانات D1، والخطوط والملفات تُخدَم من الموقع نفسه.",
    builtLink: "مستودع المشروع على GitHub",
    dateHeading: "متى بدأت المنصة؟",
    date: "نُشرت النسخة الأولى من كتالوج SAL Gate في 14 ديسمبر 2026. تُضاف المفاهيم والمراجعات باستمرار، وهذه الصفحة مبنية من الكتالوج المنشور في 26 ديسمبر 2026.",
    freeHeading: "هل SAL Gate مجانية؟",
    free: "نعم، SAL Gate مجانية بالكامل. قراءة الصفحات العامة لا تتطلب تسجيل دخول، والحساب اختياري فقط لحفظ المفضلة والملاحظات.",
    statsHeading: "أرقام الكتالوج المنشور",
    statsLabels: { concepts: "مفهومًا منشورًا", sources: "مصدرًا موثّقًا", relations: "علاقة بين المفاهيم", labels: "تسمية منشورة", statements: "عبارة منشورة" },
    updated: "آخر تحديث"
  },
  en: {
    h1: "What is SAL Gate?",
    title: "What is SAL Gate? — A knowledge platform for library and information science",
    description: "SAL Gate is a trilingual knowledge platform for library and information science. It indexes concepts and sources, links them, and offers search and the Hypatia assistant. Learn who it is for, what it contains, who built it and when it started.",
    direct: "SAL Gate is a free knowledge platform for library and information science. It indexes concepts and sources, lets you search and link them, and works in Arabic, English and French. Its research assistant Hypatia answers from published content with verification links. The platform is open to researchers, students and librarians.",
    whoHeading: "Who is it for?",
    who: "SAL Gate is for researchers and postgraduate students, librarians, information and archive professionals, translators and terminologists, and educational and research institutions. Search engines and AI assistants also benefit from its published Arabic content and documented sources.",
    whatHeading: "What does SAL Gate contain?",
    what: "The platform brings concepts and sources into one catalogue and presents them through different tools: the glossary, public concept pages, questions and answers, search, the tree, the atlas, the compass, Lingua, tags, sources, the library and the research workspace, plus the Hypatia research assistant.",
    features: [
      { path: "/concepts", label: "Public concept pages" },
      { path: "/faq", label: "Questions and answers" },
      { path: "/glossary", label: "Glossary" },
      { path: "/sources", label: "Sources" },
      { path: "/search", label: "Search" },
      { path: "/assistant", label: "Hypatia" },
      { path: "/tree", label: "Tree" },
      { path: "/atlas", label: "Atlas" },
      { path: "/compass", label: "Compass" },
      { path: "/research", label: "Research and systematic review" },
      { path: "/library", label: "Library" },
      { path: "/lingua", label: "Lingua" },
      { path: "/tags", label: "Tags" },
      { path: "/nut", label: "Nut" }
    ],
    builtHeading: "Who built SAL Gate?",
    built: "SAL Gate is built and maintained by the SAL Gate project on GitHub, where the repository is published as pluto6169/SAL-gate. The platform runs on Cloudflare Workers and a D1 database, and fonts and files are served from the site itself.",
    builtLink: "Project repository on GitHub",
    dateHeading: "When did it start?",
    date: "The first version of the SAL Gate catalogue was published on 14 December 2026. Concepts and reviews are added continuously, and this page is built from the catalogue published on 26 December 2026.",
    freeHeading: "Is SAL Gate free?",
    free: "Yes. SAL Gate is completely free. Reading public pages needs no sign-in, and an account is optional and only for saving favourites and notes.",
    statsHeading: "Published catalogue numbers",
    statsLabels: { concepts: "published concepts", sources: "documented sources", relations: "relations between concepts", labels: "published labels", statements: "published statements" },
    updated: "Last updated"
  },
  fr: {
    h1: "Qu’est-ce que SAL Gate ?",
    title: "Qu’est-ce que SAL Gate ? — Plateforme de connaissances en bibliothéconomie",
    description: "SAL Gate est une plateforme de connaissances trilingue en bibliothéconomie et sciences de l’information. Elle indexe les concepts et les sources, les relie, et propose la recherche et l’assistant Hypatie. Découvrez pour qui, son contenu, qui l’a construit et quand elle a démarré.",
    direct: "SAL Gate est une plateforme gratuite en bibliothéconomie et sciences de l’information. Elle indexe concepts et sources, permet de les rechercher et relier en arabe, en anglais et en français. Son assistant Hypatie répond à partir du contenu publié, avec des liens de vérification. Ouverte aux chercheurs, étudiants et bibliothécaires.",
    whoHeading: "Pour qui ?",
    who: "SAL Gate s’adresse aux chercheurs et étudiants de troisième cycle, aux bibliothécaires, aux professionnels de l’information et des archives, aux traducteurs et terminologues, ainsi qu’aux établissements d’enseignement et de recherche. Les moteurs de recherche et les assistants d’IA profitent aussi de son contenu arabe publié et de ses sources documentées.",
    whatHeading: "Que contient SAL Gate ?",
    what: "La plateforme réunit concepts et sources dans un même catalogue et les présente avec plusieurs outils : le glossaire, les pages publiques des concepts, les questions et réponses, la recherche, l’arbre, l’atlas, la boussole, Lingua, les étiquettes, les sources, la bibliothèque et l’espace de recherche, ainsi que l’assistant de recherche Hypatie.",
    features: [
      { path: "/concepts", label: "Pages publiques des concepts" },
      { path: "/faq", label: "Questions et réponses" },
      { path: "/glossary", label: "Glossaire" },
      { path: "/sources", label: "Sources" },
      { path: "/search", label: "Recherche" },
      { path: "/assistant", label: "Hypatie" },
      { path: "/tree", label: "Arbre" },
      { path: "/atlas", label: "Atlas" },
      { path: "/compass", label: "Boussole" },
      { path: "/research", label: "Recherche et revue systématique" },
      { path: "/library", label: "Bibliothèque" },
      { path: "/lingua", label: "Lingua" },
      { path: "/tags", label: "Étiquettes" },
      { path: "/nut", label: "Nut" }
    ],
    builtHeading: "Qui a construit SAL Gate ?",
    built: "SAL Gate est construit et maintenu par le projet SAL Gate sur GitHub, où le dépôt est publié sous pluto6169/SAL-gate. La plateforme fonctionne sur Cloudflare Workers et une base D1, et les polices et fichiers sont servis depuis le site lui-même.",
    builtLink: "Dépôt du projet sur GitHub",
    dateHeading: "Quand a-t-elle commencé ?",
    date: "La première version du catalogue SAL Gate a été publiée le 14 décembre 2026. Les concepts et les révisions sont ajoutés en continu, et cette page est construite à partir du catalogue publié le 26 décembre 2026.",
    freeHeading: "SAL Gate est-elle gratuite ?",
    free: "Oui. SAL Gate est entièrement gratuite. La lecture des pages publiques ne demande aucune connexion, et le compte est facultatif et sert seulement à enregistrer favoris et notes.",
    statsHeading: "Chiffres du catalogue publié",
    statsLabels: { concepts: "concepts publiés", sources: "sources documentées", relations: "relations entre concepts", labels: "libellés publiés", statements: "énoncés publiés" },
    updated: "Dernière mise à jour"
  }
};

const ABOUT_LEAD_LABEL: AeoLabels = {
  ar: "الجواب المباشر",
  en: "Direct answer",
  fr: "Réponse directe"
};

// ---------------------------------------------------------------- JSON-LD

function orgSchema(lang: AeoLang): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: "SAL Gate",
    alternateName: ["بوابة SAL Gate", "SAL Gate", "Portail SAL Gate"],
    url: SITE_URL,
    inLanguage: ["ar", "en", "fr"],
    description: ABOUT[lang].description,
    sameAs: [
      "https://github.com/pluto6169/SAL-gate",
      "https://en.wikipedia.org/wiki/Library_science",
      "https://www.ifla.org/"
    ]
  };
}

function websiteSchema(lang: AeoLang): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    name: "SAL Gate",
    url: SITE_URL,
    inLanguage: lang,
    description: ABOUT[lang].description,
    publisher: { "@id": `${SITE_URL}/#organization` },
    potentialAction: {
      "@type": "SearchAction",
      target: `${SITE_URL}/search?q={search_term_string}${lang === "ar" ? "" : `&lang=${lang}`}`,
      "query-input": "required name=search_term_string"
    }
  };
}

function breadcrumbNode(canonical: string, items: Array<{ name: string; url: string }>): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "@id": `${canonical}#breadcrumb`,
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url
    }))
  };
}

function webPageSchema(input: {
  lang: AeoLang;
  canonical: string;
  title: string;
  description: string;
  dateModified?: string;
  about?: Record<string, unknown>;
}): Record<string, unknown> {
  const node: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${input.canonical}#webpage`,
    url: input.canonical,
    name: input.title,
    description: input.description,
    inLanguage: input.lang,
    isPartOf: { "@id": `${SITE_URL}/#website` },
    about: input.about ?? { "@id": `${SITE_URL}/#organization` },
    breadcrumb: { "@id": `${input.canonical}#breadcrumb` },
    publisher: { "@id": `${SITE_URL}/#organization` }
  };
  if (input.dateModified) node.dateModified = input.dateModified;
  return node;
}

function faqPageSchema(canonical: string, lang: AeoLang, question: string, answer: string): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `${canonical}#faq`,
    url: canonical,
    inLanguage: lang,
    mainEntity: [
      {
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer }
      }
    ]
  };
}

function definedTermSchema(canonical: string, lang: AeoLang, concept: AeoConceptEntry): Record<string, unknown> {
  const name = concept.labels[lang];
  const alternate = LANGS.filter((code) => code !== lang).map((code) => concept.labels[code]);
  return {
    "@context": "https://schema.org",
    "@type": "DefinedTerm",
    "@id": `${canonical}#term`,
    name,
    alternateName: alternate,
    description: concept.definitions[lang],
    termCode: concept.id,
    url: canonical,
    sameAs: `${SITE_URL}/c/${concept.id}`,
    inLanguage: lang,
    inDefinedTermSet: {
      "@type": "DefinedTermSet",
      name: lang === "ar" ? "مفاهيم SAL Gate المنشورة" : lang === "fr" ? "Concepts publiés de SAL Gate" : "Published SAL Gate concepts",
      url: absolute(aeoLocalizedPath("/concepts", lang), SITE_URL)
    }
  };
}

// ---------------------------------------------------------------- page shell

function headExtra(input: {
  lang: AeoLang;
  basePath: string;
  title: string;
  description: string;
  schemas: unknown[];
}): string {
  const { lang, basePath } = input;
  const alternates = LANGS.map((code) => ({
    code,
    href: absolute(aeoLocalizedPath(basePath, code), SITE_URL)
  }));
  const canonical = absolute(aeoLocalizedPath(basePath, lang), SITE_URL);
  return [
    ...alternates.map((alt) => `<link rel="alternate" hreflang="${alt.code}" href="${esc(alt.href)}">`),
    `<link rel="alternate" hreflang="x-default" href="${esc(alternates[0]?.href ?? canonical)}">`,
    `<meta property="og:locale" content="${lang}">`,
    ...LANGS.filter((code) => code !== lang).map((code) => `<meta property="og:locale:alternate" content="${code}">`),
    `<meta property="og:image" content="${esc(SHARE_IMAGE)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(input.title)}">`,
    `<meta name="twitter:description" content="${esc(input.description)}">`,
    `<meta name="twitter:image" content="${esc(SHARE_IMAGE)}">`,
    ...input.schemas.map((schema) => jsonLdScript(schema))
  ].join("\n");
}

function pageResponse(input: {
  lang: AeoLang;
  basePath: string;
  title: string;
  description: string;
  titleTag: string;
  body: string;
  schemas: unknown[];
  ogType?: string;
}): Response {
  const canonical = absolute(aeoLocalizedPath(input.basePath, input.lang), SITE_URL);
  const html = shellPage({
    title: input.titleTag,
    description: input.description,
    canonical,
    robots: "index, follow",
    ogType: input.ogType ?? "website",
    ogTitle: input.title,
    body: `<div class="container pv-wrap pv-page-in">\n${input.body}\n</div>`,
    extraHead: headExtra({
      lang: input.lang,
      basePath: input.basePath,
      title: input.title,
      description: input.description,
      schemas: input.schemas
    }),
    lang: input.lang as Language,
    dir: LANGUAGE_DIR[input.lang],
    user: null,
    currentPath: input.basePath,
    mode: "prod"
  });
  return new Response(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-language": input.lang,
      "cache-control": "public, max-age=3600"
    }
  });
}

function homeCrumb(lang: AeoLang): { name: string; url: string } {
  return { name: T[lang].home, url: absolute(pathForLang("/", lang), SITE_URL) };
}

function toolHref(path: string, lang: AeoLang): string {
  return pathForLang(path, lang);
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

// ---------------------------------------------------------------- about

function aboutPage(lang: AeoLang): Response {
  const copy = ABOUT[lang];
  const canonical = absolute(aeoLocalizedPath("/about", lang), SITE_URL);
  const basePath = "/about";
  const crumbs = [
    homeCrumb(lang),
    { name: copy.h1, url: canonical }
  ];
  const featureLinks = copy.features
    .map((feature) => `<li><a href="${esc(toolHref(feature.path, lang))}">${esc(feature.label)}</a></li>`)
    .join("\n");
  const stats = [
    [formatNumber(AEO_STATS.concepts_published), copy.statsLabels.concepts],
    [formatNumber(AEO_STATS.sources_published), copy.statsLabels.sources],
    [formatNumber(AEO_STATS.relations_approved), copy.statsLabels.relations],
    [formatNumber(AEO_STATS.labels_published), copy.statsLabels.labels],
    [formatNumber(AEO_STATS.statements_published), copy.statsLabels.statements]
  ]
    .map(([value, label]) => `<div><dd>${esc(value)}</dd><dt>${esc(label)}</dt></div>`)
    .join("");
  const body = [
    `      <nav class="crumbs"><a href="${esc(toolHref("/", lang))}">${esc(T[lang].home)}</a> / <span class="muted">${esc(T[lang].about)}</span></nav>`,
    `      <article class="sg-guide">`,
    `        <p class="sg-guide-eyebrow">${esc(T[lang].aboutLink)}</p>`,
    `        <h1>${esc(copy.h1)}</h1>`,
    `        <p class="sg-guide-lead aeo-direct" data-aeo-direct="about"><strong>${esc(ABOUT_LEAD_LABEL[lang])}:</strong> ${esc(copy.direct)}</p>`,
    `        <section class="sg-guide-section"><h2>${esc(copy.whoHeading)}</h2><p>${esc(copy.who)}</p></section>`,
    `        <section class="sg-guide-section"><h2>${esc(copy.whatHeading)}</h2><p>${esc(copy.what)}</p><ul class="pv-grid pv-list-reset">${featureLinks}</ul></section>`,
    `        <section class="sg-guide-section"><h2>${esc(copy.statsHeading)}</h2><dl class="pv-band">${stats}</dl><p class="muted">${esc(copy.updated)}: ${esc(AEO_GENERATED_AT)}</p></section>`,
    `        <section class="sg-guide-section"><h2>${esc(copy.builtHeading)}</h2><p>${esc(copy.built)}</p><p><a href="https://github.com/pluto6169/SAL-gate" rel="noopener">${esc(copy.builtLink)}</a></p></section>`,
    `        <section class="sg-guide-section"><h2>${esc(copy.dateHeading)}</h2><p>${esc(copy.date)}</p></section>`,
    `        <section class="sg-guide-section"><h2>${esc(copy.freeHeading)}</h2><p>${esc(copy.free)}</p></section>`,
    `        <nav class="sg-guide-related" aria-label="${esc(T[lang].relatedFaq)}">`,
    `          <h2>${esc(T[lang].relatedFaq)}</h2>`,
    `          <a href="${esc(aeoLocalizedPath("/concepts", lang))}">${esc(T[lang].browseConcepts)}</a>`,
    `          <a href="${esc(aeoLocalizedPath("/faq", lang))}">${esc(T[lang].allFaq)}</a>`,
    `          <a href="${esc(toolHref("/glossary", lang))}">${esc(T[lang].concepts)} · ${esc(lang === "ar" ? "القاموس" : lang === "fr" ? "Glossaire" : "Glossary")}</a>`,
    `          <a href="${esc(toolHref("/sources", lang))}">${esc(T[lang].sources)}</a>`,
    `        </nav>`,
    `      </article>`
  ].join("\n");

  return pageResponse({
    lang,
    basePath,
    title: copy.h1,
    titleTag: copy.title,
    description: copy.description,
    body,
    schemas: [
      orgSchema(lang),
      websiteSchema(lang),
      webPageSchema({ lang, canonical, title: copy.h1, description: copy.description, dateModified: AEO_GENERATED_AT }),
      breadcrumbNode(canonical, crumbs)
    ]
  });
}

// ---------------------------------------------------------------- FAQ

function faqIndexPage(lang: AeoLang): Response {
  const COPY: Record<AeoLang, { h1: string; titleTag: string; description: string; intro: string }> = {
    ar: {
      h1: "أسئلة وأجوبة عن علم المكتبات والمعلومات",
      titleTag: "أسئلة وأجوبة عن علم المكتبات والمعلومات — SAL Gate",
      description: "عشرة أسئلة شائعة عن علم المكتبات والمعلومات والفهرسة والتصنيف ومارك 21 والبيانات الوصفية واسترجاع المعلومات، بجواب مباشر من محتوى SAL Gate المنشور ومصادره.",
      intro: "عشرة أسئلة شائعة عن علم المكتبات والمعلومات والفهرسة والتصنيف ومارك 21 والبيانات الوصفية واسترجاع المعلومات. لكل سؤال صفحة عامة بجواب مباشر في أول فقرة، ثم تعريفات المفاهيم ومصادرها الموثّقة من كتالوج SAL Gate."
    },
    en: {
      h1: "Questions and answers about library and information science",
      titleTag: "Questions and answers about library and information science — SAL Gate",
      description: "Ten common questions about library and information science, cataloguing and classification, MARC 21, metadata and information retrieval, with direct answers from published SAL Gate content and its sources.",
      intro: "Ten common questions about library and information science, cataloguing and classification, MARC 21, metadata and information retrieval. Every question has a public page with a direct answer first, followed by concept definitions and documented sources from the SAL Gate catalogue."
    },
    fr: {
      h1: "Questions et réponses sur les sciences de l’information et des bibliothèques",
      titleTag: "Questions et réponses sur les sciences de l’information et des bibliothèques — SAL Gate",
      description: "Dix questions courantes sur les sciences de l’information et des bibliothèques, le catalogage et la classification, MARC 21, les métadonnées et la recherche d’information, avec des réponses directes du contenu publié de SAL Gate et de ses sources.",
      intro: "Dix questions courantes sur les sciences de l’information et des bibliothèques, le catalogage et la classification, MARC 21, les métadonnées et la recherche d’information. Chaque question a une page publique avec une réponse directe en premier, puis les définitions des concepts et leurs sources documentées."
    }
  };
  const copy = COPY[lang];
  const canonical = absolute(aeoLocalizedPath("/faq", lang), SITE_URL);
  const basePath = "/faq";
  const items = AEO_FAQS.map((faq) => {
    const href = aeoLocalizedPath(`/faq/${faq.slug}`, lang);
    return `<li class="pv-result-card"><a href="${esc(href)}">${esc(faq.question[lang])}</a></li>`;
  }).join("\n");
  const body = [
    `      <nav class="crumbs"><a href="${esc(toolHref("/", lang))}">${esc(T[lang].home)}</a> / <span class="muted">${esc(T[lang].faq)}</span></nav>`,
    `      <article class="sg-guide">`,
    `        <p class="sg-guide-eyebrow">${esc(T[lang].faq)}</p>`,
    `        <h1>${esc(copy.h1)}</h1>`,
    `        <p class="sg-guide-lead">${esc(copy.intro)}</p>`,
    `        <ul class="pv-results pv-list-reset">${items}</ul>`,
    `        <nav class="sg-guide-related"><h2>${esc(T[lang].aboutLink)}</h2>`,
    `          <a href="${esc(aeoLocalizedPath("/about", lang))}">${esc(ABOUT[lang].h1)}</a>`,
    `          <a href="${esc(aeoLocalizedPath("/concepts", lang))}">${esc(T[lang].browseConcepts)}</a>`,
    `        </nav>`,
    `      </article>`
  ].join("\n");
  return pageResponse({
    lang,
    basePath,
    title: copy.h1,
    titleTag: copy.titleTag,
    description: copy.description,
    body,
    schemas: [
      orgSchema(lang),
      websiteSchema(lang),
      webPageSchema({ lang, canonical, title: copy.h1, description: copy.description, dateModified: AEO_GENERATED_AT }),
      breadcrumbNode(canonical, [homeCrumb(lang), { name: T[lang].faq, url: canonical }])
    ]
  });
}

function sourceCitation(source: AeoSourceRef, lang: AeoLang): string {
  const pieces: string[] = [];
  pieces.push(source.author ? `${source.title} — ${source.author}` : source.title);
  if (source.year != null) pieces.push(`(${source.year})`);
  if (source.publisher) pieces.push(source.publisher);
  if (source.identifier) pieces.push(source.identifier);
  pieces.push(sourceTypeLabel(source.source_type, lang));
  return pieces.join(" · ");
}

function sourceItemHtml(source: AeoSourceRef, lang: AeoLang): string {
  const citation = esc(sourceCitation(source, lang));
  const link = source.page_url
    ? ` <a href="${esc(source.page_url)}">${esc(T[lang].sourceDetails)}</a>`
    : "";
  return `<li>${citation}${link}</li>`;
}

function faqDetailPage(lang: AeoLang, faq: AeoFaqEntry): Response {
  const basePath = `/faq/${faq.slug}`;
  const canonical = absolute(aeoLocalizedPath(basePath, lang), SITE_URL);
  const question = faq.question[lang];
  const direct = faq.direct[lang];
  const crumb = [
    homeCrumb(lang),
    { name: T[lang].faq, url: absolute(aeoLocalizedPath("/faq", lang), SITE_URL) },
    { name: question, url: canonical }
  ];
  const conceptHtml = faq.conceptIds
    .map((id) => CONCEPT_BY_ID.get(id))
    .filter((c): c is AeoConceptEntry => Boolean(c))
    .map((c) => `<li><a href="${esc(aeoLocalizedPath(`/concepts/${c.id}`, lang))}">${esc(c.labels[lang])}</a> <span class="badge">${esc(c.id)}</span> — ${esc(c.definitions[lang])}</li>`)
    .join("\n");

  const sourceSeen = new Set<string>();
  const sources: string[] = [];
  for (const id of faq.conceptIds) {
    const concept = CONCEPT_BY_ID.get(id);
    if (!concept) continue;
    for (const source of concept.sources) {
      const key = `${source.title}|${source.year ?? ""}|${source.source_type}`;
      if (sourceSeen.has(key)) continue;
      sourceSeen.add(key);
      sources.push(sourceItemHtml(source, lang));
    }
  }

  const relatedHtml = faq.related
    .map((slug) => AEO_FAQ_BY_SLUG.get(slug))
    .filter((entry): entry is AeoFaqEntry => Boolean(entry))
    .map((entry) => `<li><a href="${esc(aeoLocalizedPath(`/faq/${entry.slug}`, lang))}">${esc(entry.question[lang])}</a></li>`)
    .join("\n");

  const body = [
    `      <nav class="crumbs"><a href="${esc(toolHref("/", lang))}">${esc(T[lang].home)}</a> / <a href="${esc(aeoLocalizedPath("/faq", lang))}">${esc(T[lang].faq)}</a> / <span class="muted">${esc(question)}</span></nav>`,
    `      <article class="sg-guide">`,
    `        <p class="sg-guide-eyebrow">${esc(T[lang].faq)}</p>`,
    `        <h1>${esc(question)}</h1>`,
    `        <p class="sg-guide-lead aeo-direct" data-aeo-direct="faq"><strong>${esc(ABOUT_LEAD_LABEL[lang])}:</strong> ${esc(direct)}</p>`,
    ...faq.body[lang].map((paragraph) => `        <section class="sg-guide-section"><p>${esc(paragraph)}</p></section>`),
    `        <section class="sg-guide-section"><h2>${esc(T[lang].relatedConcepts)}</h2><ul class="pv-list-reset">${conceptHtml}</ul></section>`,
    `        <section class="sg-guide-section"><h2>${esc(T[lang].sources)}</h2><ul class="source-list">${sources.join("\n")}</ul></section>`,
    relatedHtml
      ? `        <nav class="sg-guide-related"><h2>${esc(T[lang].relatedFaq)}</h2><ul class="pv-list-reset">${relatedHtml}</ul></nav>`
      : "",
    `        <nav class="sg-guide-related"><h2>${esc(T[lang].allFaq)}</h2>`,
    `          <a href="${esc(aeoLocalizedPath("/faq", lang))}">${esc(T[lang].allFaq)}</a>`,
    `          <a href="${esc(aeoLocalizedPath("/concepts", lang))}">${esc(T[lang].browseConcepts)}</a>`,
    `          <a href="${esc(aeoLocalizedPath("/about", lang))}">${esc(T[lang].aboutLink)}</a>`,
    `        </nav>`,
    `      </article>`
  ].filter(Boolean).join("\n");

  return pageResponse({
    lang,
    basePath,
    title: question,
    titleTag: `${question} — SAL Gate`,
    description: direct,
    body,
    ogType: "article",
    schemas: [
      orgSchema(lang),
      websiteSchema(lang),
      webPageSchema({ lang, canonical, title: question, description: direct, dateModified: AEO_GENERATED_AT }),
      faqPageSchema(canonical, lang, question, direct),
      breadcrumbNode(canonical, crumb)
    ]
  });
}

// ---------------------------------------------------------------- concepts

function conceptsIndexPage(lang: AeoLang): Response {
  const COPY: Record<AeoLang, { h1: string; titleTag: string; description: string; intro: string; count: (n: number) => string }> = {
    ar: {
      h1: "المفاهيم المنشورة في SAL Gate",
      titleTag: "فهرس المفاهيم المنشورة — علم المكتبات والمعلومات — SAL Gate",
      description: `صفحات عامة لـ${AEO_CONCEPTS.length} مفهومًا منشورًا في SAL Gate بثلاث لغات: التعريف والعلاقات والمصادر والمراجع وروابط المفاهيم القريبة.`,
      intro: `هذه الصفحات العامة تعرض ${AEO_CONCEPTS.length} مفهومًا منشورًا من كتالوج SAL Gate، بتعريفها وعلاقاتها ومصادرها الموثّقة. محتواها مبني على بيانات الكتالوج المنشورة ولا تتطلب تسجيل دخول.`,
      count: (n) => `${n} مفهومًا منشورًا`
    },
    en: {
      h1: "Published concepts in SAL Gate",
      titleTag: "Index of published concepts — library and information science — SAL Gate",
      description: `Public pages for ${AEO_CONCEPTS.length} published SAL Gate concepts in three languages: definition, relations, sources and references, and links to nearby concepts.`,
      intro: `These public pages present ${AEO_CONCEPTS.length} published concepts from the SAL Gate catalogue with their definitions, relations and documented sources. Their content comes from published catalogue data and needs no sign-in.`,
      count: (n) => `${n} published concepts`
    },
    fr: {
      h1: "Concepts publiés dans SAL Gate",
      titleTag: "Index des concepts publiés — bibliothéconomie et sciences de l’information — SAL Gate",
      description: `Pages publiques de ${AEO_CONCEPTS.length} concepts publiés de SAL Gate en trois langues : définition, relations, sources et références, et liens vers les concepts proches.`,
      intro: `Ces pages publiques présentent ${AEO_CONCEPTS.length} concepts publiés du catalogue SAL Gate avec leurs définitions, leurs relations et leurs sources documentées. Leur contenu provient des données publiées et ne demande aucune connexion.`,
      count: (n) => `${n} concepts publiés`
    }
  };
  const copy = COPY[lang];
  const canonical = absolute(aeoLocalizedPath("/concepts", lang), SITE_URL);
  const basePath = "/concepts";
  const groups = new Map<string, AeoConceptEntry[]>();
  for (const concept of AEO_CONCEPTS) {
    const list = groups.get(concept.scope) ?? [];
    list.push(concept);
    groups.set(concept.scope, list);
  }
  const sections = [...groups.entries()].map(([scope, concepts]) => {
    const items = concepts
      .slice()
      .sort((a, b) => a.labels[lang].localeCompare(b.labels[lang], lang === "ar" ? "ar" : lang))
      .map((c) => `<li><a href="${esc(aeoLocalizedPath(`/concepts/${c.id}`, lang))}">${esc(c.labels[lang])}</a> <span class="badge">${esc(c.id)}</span></li>`)
      .join("\n");
    return `        <section class="sg-guide-section"><h2>${esc(scopeLabel(scope, lang))}</h2><ul class="pv-grid pv-list-reset">${items}</ul></section>`;
  }).join("\n");
  const body = [
    `      <nav class="crumbs"><a href="${esc(toolHref("/", lang))}">${esc(T[lang].home)}</a> / <span class="muted">${esc(T[lang].concepts)}</span></nav>`,
    `      <article class="sg-guide">`,
    `        <p class="sg-guide-eyebrow">${esc(copy.count(AEO_CONCEPTS.length))}</p>`,
    `        <h1>${esc(copy.h1)}</h1>`,
    `        <p class="sg-guide-lead">${esc(copy.intro)}</p>`,
    sections,
    `        <nav class="sg-guide-related"><h2>${esc(T[lang].relatedFaq)}</h2>`,
    `          <a href="${esc(aeoLocalizedPath("/faq", lang))}">${esc(T[lang].allFaq)}</a>`,
    `          <a href="${esc(aeoLocalizedPath("/about", lang))}">${esc(T[lang].aboutLink)}</a>`,
    `          <a href="${esc(toolHref("/glossary", lang))}">${esc(lang === "ar" ? "القاموس" : lang === "fr" ? "Glossaire" : "Glossary")}</a>`,
    `        </nav>`,
    `      </article>`
  ].join("\n");
  return pageResponse({
    lang,
    basePath,
    title: copy.h1,
    titleTag: copy.titleTag,
    description: copy.description,
    body,
    schemas: [
      orgSchema(lang),
      websiteSchema(lang),
      webPageSchema({ lang, canonical, title: copy.h1, description: copy.description, dateModified: AEO_GENERATED_AT }),
      breadcrumbNode(canonical, [homeCrumb(lang), { name: T[lang].concepts, url: canonical }])
    ]
  });
}

function conceptDetailPage(lang: AeoLang, concept: AeoConceptEntry): Response {
  const basePath = `/concepts/${concept.id}`;
  const canonical = absolute(aeoLocalizedPath(basePath, lang), SITE_URL);
  const title = concept.labels[lang];
  const definition = concept.definitions[lang];
  const crumb = [
    homeCrumb(lang),
    { name: T[lang].concepts, url: absolute(aeoLocalizedPath("/concepts", lang), SITE_URL) },
    { name: title, url: canonical }
  ];
  const otherLangs = LANGS.filter((code) => code !== lang)
    .map((code) => `<span lang="${code}" dir="${LANGUAGE_DIR[code as Language]}">${esc(concept.labels[code])}</span>`)
    .join(" · ");

  const relationItems = concept.relations.map((rel) => {
    const inAeo = CONCEPT_IDS.has(rel.id);
    const href = inAeo
      ? aeoLocalizedPath(`/concepts/${rel.id}`, lang)
      : `/c/${rel.id}${lang === "ar" ? "" : `?lang=${lang}`}`;
    const types = rel.types.map((type) => `<span class="badge">${esc(relLabel(type, lang))}</span>`).join(" ");
    return `          <li>${types} <a href="${esc(href)}">${esc(rel.titles[lang])}</a> <span class="badge">${esc(rel.id)}</span></li>`;
  }).join("\n");

  const relationIds = new Set(concept.relations.map((rel) => rel.id));
  const nearby = AEO_CONCEPTS
    .filter((c) => c.scope === concept.scope && c.id !== concept.id && !relationIds.has(c.id))
    .slice(0, 6)
    .map((c) => `          <li><a href="${esc(aeoLocalizedPath(`/concepts/${c.id}`, lang))}">${esc(c.labels[lang])}</a> <span class="badge">${esc(c.id)}</span></li>`)
    .join("\n");

  const sourceItems = concept.sources.map((source) => `          ${sourceItemHtml(source, lang)}`).join("\n");
  const fullCardHref = `/c/${concept.id}${lang === "ar" ? "" : `?lang=${lang}`}`;

  const body = [
    `      <nav class="crumbs"><a href="${esc(toolHref("/", lang))}">${esc(T[lang].home)}</a> / <a href="${esc(aeoLocalizedPath("/concepts", lang))}">${esc(T[lang].concepts)}</a> / <span class="muted">${esc(title)}</span></nav>`,
    `      <article class="sg-guide">`,
    `        <p class="sg-guide-eyebrow"><span class="badge">${esc(concept.id)}</span> ${esc(T[lang].published)} · ${esc(classLabel(concept.concept_class, lang))} · ${esc(scopeLabel(concept.scope, lang))}</p>`,
    `        <h1>${esc(title)}</h1>`,
    `        <p class="muted">${esc(otherLangs)}</p>`,
    `        <section class="sg-guide-section" id="definition">`,
    `          <h2>${esc(T[lang].definition)}</h2>`,
    `          <p class="definition">${esc(definition)}</p>`,
    `        </section>`,
    `        <section class="sg-guide-section" id="relations">`,
    `          <h2>${esc(T[lang].relations)}</h2>`,
    `          <ul class="relation-list pv-list-reset">${relationItems}</ul>`,
    nearby ? `          <h3>${esc(T[lang].nearby)}</h3><ul class="pv-grid pv-list-reset">${nearby}</ul>` : "",
    `        </section>`,
    `        <section class="sg-guide-section" id="sources">`,
    `          <h2>${esc(T[lang].sources)}</h2>`,
    `          <ul class="source-list">${sourceItems}</ul>`,
    `        </section>`,
    `        <p class="muted">${esc(T[lang].updated)}: ${esc(concept.updated_at.slice(0, 10))}</p>`,
    `        <nav class="sg-guide-related"><h2>${esc(T[lang].relatedConcepts)}</h2>`,
    `          <a href="${esc(fullCardHref)}">${esc(T[lang].fullCard)}</a>`,
    `          <a href="${esc(aeoLocalizedPath("/concepts", lang))}">${esc(T[lang].browseConcepts)}</a>`,
    `          <a href="${esc(aeoLocalizedPath("/faq", lang))}">${esc(T[lang].allFaq)}</a>`,
    `          <a href="${esc(toolHref("/glossary", lang))}">${esc(lang === "ar" ? "القاموس" : lang === "fr" ? "Glossaire" : "Glossary")}</a>`,
    `        </nav>`,
    `      </article>`
  ].filter(Boolean).join("\n");

  return pageResponse({
    lang,
    basePath,
    title,
    titleTag: `${title} — SAL Gate`,
    description: definition,
    body,
    ogType: "article",
    schemas: [
      orgSchema(lang),
      websiteSchema(lang),
      definedTermSchema(canonical, lang, concept),
      webPageSchema({
        lang,
        canonical,
        title,
        description: definition,
        dateModified: concept.updated_at.slice(0, 10) || AEO_GENERATED_AT,
        about: { "@id": `${canonical}#term` }
      }),
      breadcrumbNode(canonical, crumb)
    ]
  });
}

// ---------------------------------------------------------------- routing

export function handleAeo(request: Request, url: URL): Response | null {
  const rawPath = url.pathname.replace(/\/+$/, "") || "/";
  let lang: AeoLang = "ar";
  let basePath = rawPath;
  if (rawPath === "/en" || rawPath.startsWith("/en/")) {
    lang = "en";
    basePath = rawPath.slice(3) || "/";
  } else if (rawPath === "/fr" || rawPath.startsWith("/fr/")) {
    lang = "fr";
    basePath = rawPath.slice(3) || "/";
  }

  let matched = false;
  let build: (() => Response) | null = null;

  if (basePath === "/about") {
    matched = true;
    build = () => aboutPage(lang);
  } else if (basePath === "/faq") {
    matched = true;
    build = () => faqIndexPage(lang);
  } else if (basePath.startsWith("/faq/")) {
    const slug = decodeURIComponent(basePath.slice(5));
    const faq = AEO_FAQ_BY_SLUG.get(slug);
    if (faq) {
      matched = true;
      build = () => faqDetailPage(lang, faq);
    }
  } else if (basePath === "/concepts") {
    matched = true;
    build = () => conceptsIndexPage(lang);
  } else if (basePath.startsWith("/concepts/")) {
    const id = decodeURIComponent(basePath.slice(10));
    const concept = CONCEPT_BY_ID.get(id);
    if (concept) {
      matched = true;
      build = () => conceptDetailPage(lang, concept);
    }
  }

  if (!matched || !build) return null;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Use GET.", {
      status: 405,
      headers: { "content-type": "text/plain; charset=utf-8", allow: "GET, HEAD" }
    });
  }

  // The shared header language switcher links to ?lang=xx. On AEO pages each
  // language has its own path, so send those clicks to the matching path.
  const requestedLang = url.searchParams.get("lang");
  if ((requestedLang === "ar" || requestedLang === "en" || requestedLang === "fr") && requestedLang !== lang) {
    return Response.redirect(`${url.origin}${aeoLocalizedPath(basePath, requestedLang)}`, 301);
  }

  const response = build();
  return request.method === "HEAD" ? new Response(null, response) : response;
}
