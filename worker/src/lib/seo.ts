// Shared SEO metadata for every public page. Arabic is the canonical/primary
// version; English and French are alternate query variants. No page builds its
// own title/description/canonical/hreflang/social/structured-data head.
import type { Language } from "./i18n";

export const SITE_URL =
  (typeof globalThis !== "undefined" &&
    (globalThis as { __SAL_SITE_URL?: string }).__SAL_SITE_URL) ||
  "https://sal-gate-api.mohammedtarek882.workers.dev";

export const SHARE_IMAGE = `${SITE_URL}/brand/sal-gate-square.png`;

export type SeoPageKey =
  | "home" | "glossary" | "library" | "sources" | "research" | "assistant"
  | "search" | "compass" | "atlas" | "tree" | "tags" | "lingua" | "nut"
  | "guide-assistant" | "guide-sources" | "guide-apa";

export const SEO_ROUTES: Record<string, SeoPageKey> = {
  "/": "home",
  "/glossary": "glossary",
  "/library": "library",
  "/sources": "sources",
  "/research": "research",
  "/assistant": "assistant",
  "/search": "search",
  "/compass": "compass",
  "/atlas": "atlas",
  "/tree": "tree",
  "/tags": "tags",
  "/lingua": "lingua",
  "/nut": "nut",
  "/guide/arabic-research-assistant": "guide-assistant",
  "/guide/arabic-research-sources": "guide-sources",
  "/guide/apa-citation": "guide-apa"
};

export const GUIDE_PATHS = [
  "/guide/arabic-research-assistant",
  "/guide/arabic-research-sources",
  "/guide/apa-citation"
] as const;

export const PUBLIC_PATHS = [
  "/", "/glossary", "/library", "/sources", "/research", "/assistant",
  "/search", "/compass", "/atlas", "/tree", "/tags", "/lingua", "/nut",
  ...GUIDE_PATHS
] as const;

interface SeoCopy {
  title: string;
  description: string;
}

type SeoPage = Record<Language, SeoCopy>;

// Natural, researcher-facing wording, not repeated templates.
const PAGES: Record<SeoPageKey, SeoPage> = {
  home: {
    ar: {
      title: "SAL Gate — مساعد بحث علمي عربي وقاموس مصطلحات المكتبات",
      description: "منصة مرجعية عربية ثلاثية اللغة تجمع قاموس مصطلحات علم المكتبات والمعلومات، ومصادر بحث موثّقة، ومساعد هيباتيا للبحث العلمي، وأدوات الشجرة والأطلس والبوصلة."
    },
    en: {
      title: "SAL Gate — Arabic academic research assistant and library science glossary",
      description: "A trilingual reference platform with an Arabic library and information science glossary, verified research sources, the Hypatia research assistant, and concept mapping tools."
    },
    fr: {
      title: "SAL Gate — assistant de recherche arabe et glossaire de bibliothéconomie",
      description: "Une plateforme de référence trilingue : glossaire arabe de bibliothéconomie et de sciences de l’information, sources vérifiées, assistant Hypatia et outils de cartographie conceptuelle."
    }
  },
  glossary: {
    ar: {
      title: "قاموس مصطلحات علم المكتبات والمعلومات | SAL Gate",
      description: "ابحث في قاموس عربي ثلاثي اللغة لمصطلحات المكتبات والمعلومات، مع التعريفات والعلاقات والمصادر الموثّقة وخيارات التصفية حسب اللغة والمراجعة."
    },
    en: {
      title: "Library and information science glossary | SAL Gate",
      description: "Search a trilingual Arabic-first glossary of library and information science with definitions, relations, verified sources, and language and review filters."
    },
    fr: {
      title: "Glossaire de bibliothéconomie et de sciences de l’information | SAL Gate",
      description: "Consultez un glossaire trilingue à priorité arabe des sciences de l’information, avec définitions, relations, sources vérifiées et filtres de langue et de revue."
    }
  },
  library: {
    ar: {
      title: "مكتبة المصادر العلمية للباحثين | SAL Gate",
      description: "تصفّح مكتبة مصادر بحثية عربية وأجنبية مرتبطة بمفاهيم القاموس، مع بيانات النشر وروابط الوصول وملخصات الاستشهاد."
    },
    en: {
      title: "Research source library for scholars | SAL Gate",
      description: "Browse Arabic and international research sources linked to glossary concepts, with publication data, access links, and citation summaries."
    },
    fr: {
      title: "Bibliothèque de sources scientifiques | SAL Gate",
      description: "Parcourez des sources de recherche arabes et internationales reliées aux concepts du glossaire, avec données de publication, liens d’accès et résumés de citation."
    }
  },
  sources: {
    ar: {
      title: "مصادر بحثية عربية وأجنبية موثّقة | SAL Gate",
      description: "مصادر علمية موثّقة في علوم المكتبات والمعلومات، تشمل المعايير والمنظمات والدوريات، مع روابطها ومفاهيمها المرتبطة."
    },
    en: {
      title: "Verified Arabic and international research sources | SAL Gate",
      description: "Verified scholarly sources in library and information science, including standards, organisations and journals, with links and related concepts."
    },
    fr: {
      title: "Sources de recherche vérifiées, arabes et internationales | SAL Gate",
      description: "Sources savantes vérifiées en bibliothéconomie et sciences de l’information : normes, organisations et revues, avec liens et concepts associés."
    }
  },
  research: {
    ar: {
      title: "البحث العلمي هيباتيا — أدوات الفرز والمراجعة المنهجية | SAL Gate",
      description: "اعمل على مراجعة علمية منهجية: ابحث في مصادر مفتوحة، فرز الدراسات، دوّن القرارات، واستخرج مخطط PRISMA وخريطة الأدلة."
    },
    en: {
      title: "Hypatia research workspace — screening and systematic review tools | SAL Gate",
      description: "Run a systematic review: search open sources, screen studies, record decisions, and build a PRISMA flow and evidence map."
    },
    fr: {
      title: "Espace de recherche Hypatia — criblage et revue systématique | SAL Gate",
      description: "Menez une revue systématique : recherchez dans des sources ouvertes, criblez les études, enregistrez les décisions et générez un diagramme PRISMA."
    }
  },
  assistant: {
    ar: {
      title: "هيباتيا — مساعد بحث علمي عربي | SAL Gate",
      description: "اسأل هيباتيا بالعربية أو الإنجليزية أو الفرنسية عن مفاهيم علوم المكتبات والمعلومات، واحصل على إجابات تستند إلى مصادر القاموس المنشورة."
    },
    en: {
      title: "Hypatia — Arabic academic research assistant | SAL Gate",
      description: "Ask Hypatia in Arabic, English or French about library and information science and get answers grounded in published glossary sources."
    },
    fr: {
      title: "Hypatie — assistant de recherche scientifique arabe | SAL Gate",
      description: "Interrogez Hypatie en arabe, en anglais ou en français sur les sciences de l’information et obtenez des réponses fondées sur les sources publiées."
    }
  },
  search: {
    ar: {
      title: "البحث في مفاهيم SAL Gate | SAL Gate",
      description: "ابحث بالعربية أو الإنجليزية أو الفرنسية في مفاهيم القاموس المنشورة والتسميات والتعريفات والمصادر المرتبطة."
    },
    en: {
      title: "Search SAL Gate concepts | SAL Gate",
      description: "Search published SAL Gate concepts, labels, definitions and related sources in Arabic, English and French."
    },
    fr: {
      title: "Rechercher les concepts SAL Gate | SAL Gate",
      description: "Recherchez les concepts, libellés, définitions et sources publiés de SAL Gate en arabe, en anglais et en français."
    }
  },
  compass: {
    ar: {
      title: "بوصلة البحث — مسار اكتشاف المفاهيم | SAL Gate",
      description: "ابدأ من موضوع بحثي واتبع مسارًا من خمس خطوات يربط المفاهيم والعلاقات والوسوم والمصادر المنشورة."
    },
    en: {
      title: "Research compass — concept discovery path | SAL Gate",
      description: "Start from a research topic and follow a five-step path linking published concepts, relations, tags and sources."
    },
    fr: {
      title: "Boussole de recherche — parcours de découverte | SAL Gate",
      description: "Partez d’un sujet et suivez un parcours en cinq étapes reliant concepts, relations, étiquettes et sources publiés."
    }
  },
  atlas: {
    ar: {
      title: "أطلس المفاهيم — خريطة علوم المكتبات والمعلومات | SAL Gate",
      description: "استكشف خريطة تفاعلية للعلاقات بين مفاهيم القاموس، مع تجميع حسب النوع وروابط دائمة لكل مفهوم."
    },
    en: {
      title: "Concept atlas — library and information science map | SAL Gate",
      description: "Explore an interactive map of relations between glossary concepts, grouped by type with permanent links to every concept."
    },
    fr: {
      title: "Atlas conceptuel — cartographie des sciences de l’information | SAL Gate",
      description: "Explorez une carte interactive des relations entre concepts, regroupée par type avec des liens permanents vers chaque concept."
    }
  },
  tree: {
    ar: {
      title: "شجرة المفاهيم — التصنيف الهرمي لعلوم المكتبات | SAL Gate",
      description: "تصفّح المفاهيم المنشورة في شجرة هرمية من العام إلى الخاص، مع الجذور والفروع والعلاقات الأوسع والأضيق."
    },
    en: {
      title: "Concept tree — library science taxonomy | SAL Gate",
      description: "Browse published concepts in a hierarchy from broad to narrow, with roots, branches and broader and narrower relations."
    },
    fr: {
      title: "Arbre conceptuel — taxonomie de bibliothéconomie | SAL Gate",
      description: "Parcourez les concepts publiés dans une hiérarchie du général au particulier, avec racines, branches et relations génériques."
    }
  },
  tags: {
    ar: {
      title: "وسوم المفاهيم — تصفح SAL Gate حسب الموضوع | SAL Gate",
      description: "استكشف الوسوم المستخلصة من المفاهيم المنشورة، واعرض المفاهيم المرتبطة بكل وسم مع عددها ونوعها."
    },
    en: {
      title: "Concept tags — browse SAL Gate by topic | SAL Gate",
      description: "Explore tags derived from published concepts and see the related concepts, counts and types for each tag."
    },
    fr: {
      title: "Étiquettes conceptuelles — parcourir SAL Gate par sujet | SAL Gate",
      description: "Explorez les étiquettes dérivées des concepts publiés et consultez les concepts associés, leurs comptes et leurs types."
    }
  },
  lingua: {
    ar: {
      title: "Lingua — التسميات العربية والإنجليزية والفرنسية | SAL Gate",
      description: "قارن التسميات المفضّلة والبديلة لكل مفهوم بالعربية والإنجليزية والفرنسية، وتعرف على المفاهيم الناقصة في لغة ما."
    },
    en: {
      title: "Lingua — Arabic, English and French labels | SAL Gate",
      description: "Compare preferred and alternative labels for every concept in Arabic, English and French and find concepts missing in a language."
    },
    fr: {
      title: "Lingua — libellés arabe, anglais et français | SAL Gate",
      description: "Comparez les libellés préférés et alternatifs de chaque concept en arabe, en anglais et en français et repérez les traductions manquantes."
    }
  },
  nut: {
    ar: {
      title: "نوت — خريطة النجوم المعرفية في SAL Gate",
      description: "استكشف خريطة نجمية مبنية على مفاهيم SAL Gate المنشورة، مع كوكبة لكل نجم وروابط إلى صفحات المفاهيم."
    },
    en: {
      title: "Nut — SAL Gate knowledge star map | SAL Gate",
      description: "Explore a star map built from published SAL Gate concepts, with a constellation for each star and links to concept pages."
    },
    fr: {
      title: "Nut — carte étoilée des connaissances SAL Gate",
      description: "Explorez une carte étoilée construite à partir des concepts publiés, avec une constellation par étoile et des liens vers les fiches."
    }
  },
  "guide-assistant": {
    ar: {
      title: "مساعد بحث علمي عربي: كيف تستخدم هيباتيا والبحث | SAL Gate",
      description: "دليل عملي للبحث العلمي بالعربية: ابدأ من كلمة في القاموس، اسأل هيباتيا، وتتبّع الإجابة إلى المصادر والعلاقات مع أمثلة قابلة للتطبيق."
    },
    en: {
      title: "Arabic academic research assistant: using Hypatia and search | SAL Gate",
      description: "A practical guide to Arabic academic research: start from a glossary term, ask Hypatia, and trace answers back to sources and relations."
    },
    fr: {
      title: "Assistant de recherche arabe : utiliser Hypatie et la recherche | SAL Gate",
      description: "Guide pratique de la recherche arabe : partez d’un terme du glossaire, interrogez Hypatie et suivez les réponses jusqu’aux sources."
    }
  },
  "guide-sources": {
    ar: {
      title: "مصادر عربية وأجنبية للباحثين | SAL Gate",
      description: "كيف تجمع مصادر عربية ودولية موثّقة لبحثك: قسم المصادر في SAL Gate، والمعايير، والفهرس، وقواعد البيانات، وروابط البحث المفتوحة."
    },
    en: {
      title: "Arabic and international sources for researchers | SAL Gate",
      description: "How to gather trustworthy Arabic and international sources: SAL Gate sources, standards, catalogues, databases and open research links."
    },
    fr: {
      title: "Sources arabes et internationales pour les chercheurs | SAL Gate",
      description: "Comment réunir des sources fiables : sources SAL Gate, normes, catalogues, bases de données et liens de recherche ouverts."
    }
  },
  "guide-apa": {
    ar: {
      title: "الاستشهاد المرجعي ودليل APA | SAL Gate",
      description: "شرح عملي للاستشهاد المرجعي وفق APA 7 بالعربية والإنجليزية والفرنسية، مع أمثلة للكتب والمقالات والمصادر الإلكترونية وكيفية تنسيقها."
    },
    en: {
      title: "Referencing and the APA style guide | SAL Gate",
      description: "A practical guide to APA 7 references in Arabic, English and French, with examples for books, articles and web sources."
    },
    fr: {
      title: "Citation bibliographique et guide APA | SAL Gate",
      description: "Guide pratique des références APA 7 en arabe, en anglais et en français, avec exemples de livres, d’articles et de sources web."
    }
  }
};

export function seoCopy(key: SeoPageKey, lang: Language): SeoCopy {
  return PAGES[key][lang];
}

export function pathForLang(path: string, lang: Language): string {
  if (lang === "ar") return path;
  const [pathname, query = ""] = path.split("?");
  const params = new URLSearchParams(query);
  params.set("lang", lang);
  return `${pathname}?${params.toString()}`;
}

export function absolute(path: string, origin = SITE_URL): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${origin.replace(/\/$/, "")}${path.startsWith("/") ? path : `/${path}`}`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&#039;");
}

function jsonLd(value: unknown): string {
  return `<script type="application/ld+json">${JSON.stringify(value).replace(/</g, "\\u003c")}</script>`;
}

const LOCALES: Record<Language, string> = { ar: "ar", en: "en", fr: "fr" };

// Called by shellPage for every public page. `currentPath` is the canonical
// Arabic route; the language parameter is an alternate, never a separate path.
export function seoHead(path: string, lang: Language, origin = SITE_URL): string {
  const key = SEO_ROUTES[path.replace(/\/+$/, "") || "/"];
  if (!key) return "";
  const copy = seoCopy(key, lang);
  const canonical = absolute(pathForLang(path, lang), origin);
  const ar = absolute(path, origin);
  const en = absolute(pathForLang(path, "en"), origin);
  const fr = absolute(pathForLang(path, "fr"), origin);
  const alternates = [
    `<link rel="alternate" hreflang="ar" href="${escapeHtml(ar)}">`,
    `<link rel="alternate" hreflang="en" href="${escapeHtml(en)}">`,
    `<link rel="alternate" hreflang="fr" href="${escapeHtml(fr)}">`,
    `<link rel="alternate" hreflang="x-default" href="${escapeHtml(ar)}">`
  ].join("\n");
  const sameAs = [
    "https://en.wikipedia.org/wiki/Library_science",
    "https://www.ifla.org/"
  ];
  const schemas: unknown[] = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": `${origin.replace(/\/$/, "")}/#organization`,
      name: "SAL Gate",
      alternateName: ["بوابة SAL Gate", "SAL Gate", "Portail SAL Gate"],
      url: origin,
      inLanguage: ["ar", "en", "fr"],
      description: seoCopy("home", "ar").description,
      sameAs
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": `${origin.replace(/\/$/, "")}/#website`,
      name: "SAL Gate",
      url: origin,
      inLanguage: "ar",
      publisher: { "@id": `${origin.replace(/\/$/, "")}/#organization` },
      potentialAction: {
        "@type": "SearchAction",
        target: `${origin.replace(/\/$/, "")}/search?q={search_term_string}`,
        "query-input": "required name=search_term_string"
      }
    },
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "SAL Gate",
      applicationCategory: "EducationalApplication",
      operatingSystem: "Web",
      url: origin,
      inLanguage: ["ar", "en", "fr"],
      description: seoCopy("home", "ar").description,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }
    }
  ];
  if (key === "glossary") {
    schemas.push({
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: seoCopy("glossary", "ar").title,
      url: ar,
      inLanguage: ["ar", "en", "fr"],
      isPartOf: { "@id": `${origin.replace(/\/$/, "")}/#website` }
    });
  }
  if (key === "sources" || key === "library") {
    schemas.push({
      "@context": "https://schema.org",
      "@type": "Dataset",
      name: seoCopy(key, "ar").title,
      url: ar,
      inLanguage: ["ar", "en", "fr"],
      description: seoCopy(key, "ar").description,
      license: "https://creativecommons.org/licenses/by-sa/4.0/"
    });
  }
  if (key === "guide-assistant") {
    schemas.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      name: seoCopy(key, "ar").title,
      mainEntity: [
        {
          "@type": "Question",
          name: "كيف أبدأ بحثًا علميًا بالعربية باستخدام SAL Gate؟",
          acceptedAnswer: { "@type": "Answer", text: "ابدأ من /search أو من مصطلح في /glossary، ثم افتح المفهوم لتتبع العلاقات والمصادر، واسأل هيباتيا في /assistant بصياغة واضحة." }
        },
        {
          "@type": "Question",
          name: "هل إجابات هيباتيا تستند إلى مصادر؟",
          acceptedAnswer: { "@type": "Answer", text: "نعم. تجيب هيباتيا من المفاهيم والمصادر المنشورة في SAL Gate، وتعرض روابط تفتحها للتحقق." }
        }
      ]
    });
  }
  return [
    `<!-- sal-seo -->`,
    `<link rel="canonical" href="${escapeHtml(canonical)}">`,
    alternates,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${escapeHtml(copy.title)}">`,
    `<meta name="twitter:description" content="${escapeHtml(copy.description)}">`,
    `<meta name="twitter:image" content="${escapeHtml(SHARE_IMAGE)}">`,
    `<meta property="og:image" content="${escapeHtml(SHARE_IMAGE)}">`,
    `<meta property="og:image:alt" content="شعار SAL Gate — بوابة المعرفة">`,
    `<meta property="og:locale" content="${LOCALES[lang]}">`,
    `<meta property="og:locale:alternate" content="ar">`,
    `<meta property="og:locale:alternate" content="en">`,
    `<meta property="og:locale:alternate" content="fr">`,
    ...schemas.map((schema) => jsonLd(schema))
  ].join("\n");
}
