// Living Library — one presentation layer, two modes sharing one shell.
//
//  - PRODUCTION mode (homePage/conceptPage in routes/living.ts, routes /
//    and /c/<id>): published content ONLY. Lifecycle_state='published' AND
//    labels approved+published, statements approved+published and never
//    ai_draft, relations approved between published concepts. Drafts never
//    appear. Hypatia explains that the museum is still being prepared.
//  - PREVIEW mode (this file, routes /preview/, /preview/c/<id>): the
//    sandbox where imported drafts are shown with a clear draft badge.
//    noindex, never linked from production navigation. Read-only.
  // - Both modes read D1 read-only; numbers come from real rows only.
  //   Search never mixes an assistant answer into documented results.
  //   The guide figure is هيباتيا (Hypatia) since the identity update.

import { normalizeArabic } from "../lib/arabic";
import { escapeHtml } from "../lib/html";
import { shellPage } from "../lib/shell";
import { LANGUAGE_DIR, isLanguage, languageCookieHeader, siteLanguage, siteTheme, type Language } from "../lib/i18n";
import type { Env } from "../types";
import { conceptCitationPopoverHtml, trustBadgeHtml, type TrustState } from "../lib/components";

export type Row = Record<string, unknown>;
const LANGS: Language[] = ["ar", "en", "fr"];

export const STR: Record<string, Record<Language, string>> = {
  badge: { ar: "نموذج معاينة", en: "Preview prototype", fr: "Prototype d’aperçu" },
  tagline: {
    ar: "كل معرفة تقود إلى اكتشاف جديد",
    en: "Every piece of knowledge leads to another discovery",
    fr: "Chaque savoir mène à une nouvelle découverte"
  },
  heroTitle: {
    ar: "مكتبة المعرفة الحية",
    en: "Alexandria: The Living Library",
    fr: "Alexandrie : la bibliothèque vivante"
  },
  heroText: {
    ar: "قاموس ثلاثي اللغة في علوم المكتبات والمعلومات. ابحث بالتسمية المفضّلة أو البديلة، وتتبّع العلاقات بين المفاهيم ومصادرها.",
    en: "A trilingual dictionary of library and information science. Search by preferred or alternative labels, and follow relations and sources.",
    fr: "Un dictionnaire trilingue des sciences de l’information. Cherchez par libellé préféré ou alternatif, puis suivez relations et sources."
  },
  deskTitle: {
    ar: "مكتب الاكتشاف",
    en: "The Discovery Desk",
    fr: "Le bureau de découverte"
  },
  deskHint: {
    ar: "اكتب بالعربية أو الإنجليزية أو الفرنسية. الأسهم للأعلى والأسفل للتنقل، وEnter للفتح.",
    en: "Type in Arabic, English or French. Arrow keys move, Enter opens.",
    fr: "Tapez en arabe, en anglais ou en français. Les flèches naviguent, Entrée ouvre."
  },
  searchPh: {
    ar: "ابحث عن مفهوم أو تسمية بديلة…",
    en: "Search a concept or an alternative label…",
    fr: "Rechercher un concept ou un libellé alternatif…"
  },
  filterAll: { ar: "كل اللغات", en: "All languages", fr: "Toutes les langues" },
  stateAll: { ar: "الكل", en: "All", fr: "Tout" },
  statePublished: { ar: "منشور", en: "Published", fr: "Published" },
  stateDraft: { ar: "مسودة", en: "Draft", fr: "Brouillon" },
  documented: { ar: "مفهوم موثق", en: "Documented concept", fr: "Concept documenté" },
  altLabel: { ar: "تسمية بديلة", en: "Alternative label", fr: "Libellé alternatif" },
  preferredLabel: { ar: "تسمية معتمدة", en: "Preferred label", fr: "Libellé préféré" },
  noResults: {
    ar: "لا نتائج مطابقة لهذا الاستعلام في المحتوى المنشور.",
    en: "No matching results in the dictionary yet.",
    fr: "Aucun résultat dans le dictionnaire pour le moment."
  },
  deskStartTitle: { ar: "ابدأ من هنا", en: "Start here", fr: "Commencez ici" },
  deskStartText: { ar: "جرّب مفهومًا مقترحًا أو اكتب مصطلحًا بالعربية أو الإنجليزية أو الفرنسية.", en: "Try a suggested concept, or type a term in Arabic, English or French.", fr: "Essayez un concept suggéré, ou tapez un terme en arabe, anglais ou français." },
  didYouMean: { ar: "هل تقصد", en: "Did you mean", fr: "Vouliez-vous dire" },
  noResultsHint: { ar: "جرّب كلمة أقصر، أو تحقق من الإملاء، أو تصفّح المفاهيم المقترحة أدناه.", en: "Try a shorter word, check the spelling, or browse the suggested concepts below.", fr: "Essayez un mot plus court, vérifiez l’orthographe, ou parcourez les concepts suggérés ci-dessous." },
  warraqPathTitle: {
    ar: "يبدو أنك تبحث في بداية الطريق. جرّب هذا المسار:",
    en: "You seem to be at the start of the road. Try this path:",
    fr: "Vous semblez au début du chemin. Essayez ce parcours :"
  },
  featured: { ar: "قطعة معرفية مختارة", en: "Featured knowledge piece", fr: "Pièce de connaissance choisie" },
  gates: { ar: "بوابات موضوعية", en: "Thematic gates", fr: "Portails thématiques" },
  products: { ar: "منتجات SAL Gate", en: "SAL Gate products", fr: "Produits SAL Gate" },
  mapTitle: { ar: "خريطة المعرفة", en: "Knowledge map", fr: "Carte des connaissances" },
  mapText: {
    ar: "فروع مباشرة من المفهوم الجذري في الشجرة، من علاقات «أعم» الحقيقية.",
    en: "Direct branches from the root concept, from real broader relations.",
    fr: "Branches directes du concept racine, issues de vraies relations hiérarchiques."
  },
  latest: { ar: "أحدث المفاهيم", en: "Latest concepts", fr: "Concepts récents" },
  newBadge: { ar: "جديد", en: "New", fr: "Nouveau" },
  showMore: { ar: "عرض المزيد", en: "Show more", fr: "Afficher plus" },
  openSource: { ar: "افتح المصدر", en: "Open source", fr: "Ouvrir la source" },
  definitionWord: { ar: "التعريف", en: "Definition", fr: "Définition" },
  scopeNote: { ar: "ملاحظة النطاق", en: "Scope note", fr: "Note de portée" },
  noteWord: { ar: "ملاحظة", en: "Note", fr: "Note" },
  labelsSection: { ar: "التسميات والمقابلات", en: "Labels & equivalents", fr: "Libellés et équivalents" },
  humanEdited: { ar: "تحرير بشري", en: "Human-edited", fr: "Édition humaine" },
  relBroader: { ar: "أعم", en: "Broader", fr: "Plus large" },
  relNarrower: { ar: "أخص", en: "Narrower", fr: "Plus étroit" },
  relRelated: { ar: "ذات صلة", en: "Related", fr: "Lié" },
  relExactMatch: { ar: "تطابق تام", en: "Exact match", fr: "Correspondance exacte" },
  relCloseMatch: { ar: "تطابق قريب", en: "Close match", fr: "Correspondance proche" },
  relPartOf: { ar: "جزء من", en: "Part of", fr: "Fait partie de" },
  relUsedIn: { ar: "مستخدم في", en: "Used in", fr: "Utilisé dans" },
  relSupports: { ar: "يدعم", en: "Supports", fr: "Soutient" },
  relPrecedes: { ar: "يسبق", en: "Precedes", fr: "Précède" },
  relTranslationOf: { ar: "ترجمة لـ", en: "Translation of", fr: "Traduction de" },
  relUse: { ar: "يستخدم", en: "Uses", fr: "Utilise" },
  relUsedFor: { ar: "مستخدم لـ", en: "Used for", fr: "Utilisé pour" },
  sourcesTitle: { ar: "مراجع منتقاة من القاعدة", en: "Selected sources from the database", fr: "Sources sélectionnées" },
  countsConcepts: { ar: "مفهوم", en: "concepts", fr: "concepts" },
  countsPublished: { ar: "منشور", en: "published", fr: "publiés" },
  countsDraft: { ar: "مسودة معروضة هنا بشارة واضحة", en: "drafts, badged here", fr: "brouillons, signalés ici" },
  countsSources: { ar: "مصدر", en: "sources", fr: "sources" },
  countsRelations: { ar: "علاقة", en: "relations", fr: "relations" },
  trailLabel: { ar: "مسار الزائر في المتحف:", en: "Visitor trail in the museum:", fr: "Parcours du visiteur :" },
  trailClear: { ar: "مسح", en: "Clear", fr: "Effacer" },
  ctrlKChip: { ar: "Ctrl+K", en: "Ctrl+K", fr: "Ctrl+K" },
  heroBadge: {
    ar: "خدمة معرفية مرجعية · محتوى منشور",
    en: "Reference knowledge service · published content",
    fr: "Service de connaissances de référence · contenu publié"
  },
  catalogueEyebrow: {
    ar: "مكتبة المعرفة الحية · الإسكندرية",
    en: "The Living Library · Alexandria",
    fr: "La bibliothèque vivante · Alexandrie"
  },
  hallsTitle: { ar: "قاعات المتحف", en: "Museum halls", fr: "Salles du musée" },
  warraqCaption: { ar: "هيباتيا — مرشد SAL Gate", en: "Hypatia — SAL Gate guide", fr: "Hypatie — guide SAL Gate" },
  marryAlt: { ar: "هيباتيا، مرشدة البحث في SAL Gate", en: "Hypatia, SAL Gate research guide", fr: "Hypatie, guide de recherche de SAL Gate" },
  plateCaption: {
    ar: "لوحة 01 — ساحل الإسكندرية · خطوط العلاقات",
    en: "Plate 01 — Alexandria coast · relation lines",
    fr: "Planche 01 — Côte d’Alexandrie · lignes de relations"
  },
    statPub: { ar: "مفهوم منشور", en: "Published concepts", fr: "Concepts publiés" },
  statReview: { ar: "قيد المراجعة", en: "In review", fr: "En relecture" },
  statRel: { ar: "علاقة منشورة", en: "Published relations", fr: "Relations publiées" },
  statStmt: { ar: "عبارة منشورة", en: "Published statements", fr: "Énoncés publiés" },
  statSources: { ar: "مصدر منشور", en: "Published sources", fr: "Sources publiées" },
  statStmtAiNote: {
    ar: "منها {n} مسودة آلية لم تُراجع علميًا — تُحرَّر من قِبَل المحرّر",
    en: "of which {n} are machine drafts not scientifically reviewed — edited by the editor",
    fr: "dont {n} sont des brouillons automatiques non relus scientifiquement — édités par l’éditeur"
  },
  trustConceptPublished: { ar: "المفهوم: منشور", en: "Concept: published", fr: "Concept : publié" },
  trustConceptDraft: { ar: "المفهوم: مسودة", en: "Concept: draft", fr: "Concept : brouillon" },
  trustDefAi: { ar: "التعريف: مولّد آليًا (مسودة آلية)", en: "Definition: machine-generated draft", fr: "Définition : brouillon généré automatiquement" },
  trustDefHuman: { ar: "التعريف: تحرير بشري", en: "Definition: human-edited", fr: "Définition : édition humaine" },
  trustDefMixed: { ar: "التعريفات: خليط من مسودات آلية وتحرير بشري", en: "Definitions: mix of machine drafts and human-edited text", fr: "Définitions : brouillons automatiques et édition humaine" },
  trustReviewed: { ar: "المراجعة العلمية: رُوجعت", en: "Scientific review: reviewed", fr: "Relecture scientifique : relue" },
  trustNotReviewed: { ar: "المراجعة العلمية: لم تُراجع بعد", en: "Scientific review: not yet reviewed", fr: "Relecture scientifique : pas encore relue" },
  trustUnspecified: { ar: "المراجعة العلمية: غير محددة", en: "Scientific review: unspecified", fr: "Relecture scientifique : non précisée" },
  trustSentenceAi: {
    ar: "المفهوم منشور من قِبَل المحرّر، لكن تعريفه مسودة مولّدة آليًا ولم تُراجع علميًا بعد.",
    en: "The editor has published this concept, but its definition is a machine-generated draft not yet scientifically reviewed.",
    fr: "L’éditeur a publié ce concept, mais sa définition est un brouillon généré automatiquement, pas encore relue scientifiquement."
  },
  trustSentenceHuman: {
    ar: "المفهوم منشور، وتعريفه تحرير بشري.",
    en: "This concept is published, and its definition is human-edited.",
    fr: "Ce concept est publié, et sa définition est d’édition humaine."
  },
  trustSentenceReviewed: {
    ar: "المفهوم منشور، وتعريفه تحرير بشري ورُوجع علميًا.",
    en: "This concept is published; its definition is human-edited and scientifically reviewed.",
    fr: "Ce concept est publié ; sa définition est d’édition humaine et scientifiquement relue."
  },
  trustSentenceAiReviewed: {
    ar: "المفهوم منشور، وتعريفه مسودة آلية راجعها مختص علميًا.",
    en: "This concept is published; its machine-draft definition has been scientifically reviewed by a specialist.",
    fr: "Ce concept est publié ; son brouillon automatique a été relu scientifiquement par un spécialiste."
  },
  scopeRow: { ar: "النطاق", en: "Scope", fr: "Portée" },
  tocLabel: { ar: "في هذه الصفحة", en: "On this page", fr: "Sur cette page" },
  copyLink: { ar: "انسخ الرابط", en: "Copy link", fr: "Copier le lien" },
  copiedShort: { ar: "تم النسخ ✓", en: "Copied ✓", fr: "Copié ✓" },
  openAtlas: { ar: "افتح في الأطلس", en: "Open in the Atlas", fr: "Ouvrir dans l’Atlas" },
  openInTree: { ar: "اعرض في الشجرة", en: "Show in the tree", fr: "Voir dans l’arbre" },
  locatorWord: { ar: "موضع الاستشهاد", en: "Citation locator", fr: "Localisation de la citation" },
  sourcesRefs: { ar: "المصادر والمراجع", en: "Sources and references", fr: "Sources et références" },
  citeThis: { ar: "استشهد بهذا المفهوم", en: "Cite this concept", fr: "Citer ce concept" },
    citeThisShort: { ar: "استشهد", en: "Cite", fr: "Citer" },
  citeHint: {
    ar: "الاستشهاد بمفهوم من SAL Gate بالصيغة التي تستخدمها.",
    en: "Cite a SAL Gate concept in the citation style you use.",
    fr: "Citer un concept SAL Gate dans le style de citation que vous utilisez."
  },
  citeCopy: { ar: "انسخ الاستشهاد", en: "Copy citation", fr: "Copier la citation" },
  citeCopied: { ar: "تم النسخ", en: "Copied", fr: "Copié" },
  citationCopied: {
    ar: "تم نسخ الاستشهاد. راجع الصيغة والبيانات قبل الإدراج النهائي.",
    en: "Citation copied. Verify formatting and metadata before final submission.",
    fr: "Citation copiée. Vérifiez le format et les métadonnées avant insertion finale."
  },
  citeCopyFailed: { ar: "انسخ يدويًا", en: "Copy manually", fr: "Copier manuellement" },
  coreLine: {
    ar: "نواة المتحف: {published} مفهوم منشور · {review} قيد المراجعة",
    en: "Museum core: {published} published · {review} in review",
    fr: "Noyau du musée : {published} publiés · {review} en relecture"
  },
  aiDraftBadge: {
    ar: "مسودة آلية — بانتظار المراجعة العلمية البشرية.",
    en: "Automated draft — pending human scholarly review.",
    fr: "Brouillon automatisé — en attente de révision scientifique humaine."
  },
  trustBlockLabel: { ar: "حالة المحتوى والثقة", en: "Content status & trust", fr: "Statut du contenu et confiance" },
  coreA: { ar: "نواة المتحف:", en: "Museum core:", fr: "Noyau du musée :" },
  coreB: { ar: "مفهوم منشور ·", en: "published ·", fr: "publiés ·" },
  coreC: { ar: "قيد المراجعة", en: "in review", fr: "en relecture" },
  coreNote: {
    ar: "محتوى منشور من قِبَل المحرّر — التعريفات الآلية الأصل مسودات لم تُراجع علميًا بعد، وتُحرَّر من قِبَل المحرّر.",
    en: "Content published by the editor — machine-generated definitions are drafts not yet scientifically reviewed; content is edited by the editor.",
    fr: "Contenu publié par l’éditeur — les définitions générées automatiquement sont des brouillons pas encore relus scientifiquement ; le contenu est édité par l’éditeur."
  },
  zeroNote: {
    ar: "ما زلنا نجهّز هذه القاعة — نواة المتحف المنشورة تظل مفتوحة، وبقية القاعات لدى المراجعين.",
    en: "This hall is still being prepared — the published core stays open; automatic drafts are under review.",
    fr: "Cette salle est encore en préparation — le noyau publié reste ouvert ; les brouillons automatiques sont en relecture."
  },
  linguaNote: {
    ar: "ملاحظة اللغات: التسميات المتعددة تُستخدم للربط المعرفي، وقد يختلف التكافؤ اللغوي عن التطابق المفاهيمي.",
    en: "Languages note: multiple labels serve knowledge linking, and linguistic equivalence may differ from conceptual identity.",
    fr: "Note Langues : les libellés multiples servent l’interconnexion, et l’équivalence linguistique peut différer de l’identité conceptuelle."
  },
  colTree: { ar: "SAL Tree · مسارات المفاهيم", en: "SAL Tree · Concept paths", fr: "SAL Tree · Parcours des concepts" },
  colGlossary: { ar: "SAL Glossary · بطاقة المفهوم", en: "SAL Glossary · Concept card", fr: "SAL Glossary · Fiche du concept" },
  colAtlas: { ar: "SAL Atlas · شبكة العلاقات", en: "SAL Atlas · Relation network", fr: "SAL Atlas · Réseau des relations" },
  statusPublished: { ar: "محتوى منشور من قِبَل المحرّر", en: "Published by the editor", fr: "Publié par l’éditeur" },
  reviewPending: {
    ar: "المحتوى المنشور يظهر هنا؛ التعريفات الآلية أصلًا مسودات لم تُراجع علميًا بعد.",
    en: "Published content appears here; machine-generated definitions are drafts not yet scientifically reviewed.",
    fr: "Le contenu publié paraît ici ; les définitions générées automatiquement sont des brouillons pas encore relus scientifiquement."
  },
  museumPreparing: {
    ar: "لم يُنشر هذا المفهوم بعد. جرّب البحث في مكتب الاكتشاف.",
    en: "This concept is not published yet — try the discovery desk search.",
    fr: "Ce concept n’est pas encore publié — essayez la recherche."
  },
  welcomeTitle: { ar: "أهلًا بك في المكتبة الحية", en: "Welcome to the living library", fr: "Bienvenue dans la bibliothèque vivante" },
  welcomeText: {
    ar: "أهلًا بك في SAL Gate — أنا هيباتيا، مرشدة البحث. أساعدك في تتبّع المفاهيم والتسميات والعلاقات في علوم المكتبات والمعلومات استنادًا إلى المصادر المنشورة في المنصة فقط.",
    en: "Welcome to SAL Gate — I am Hypatia, your research guide. I help you trace concepts, labels, and relations in Library and Information Science grounded strictly in sources published within this platform.",
    fr: "Bienvenue sur SAL Gate — je suis Hypatie, votre guide de recherche. Je vous aide à suivre les concepts, libellés et relations en sciences de l'information et des bibliothèques à partir des seules sources publiées ici."
  },
  close: { ar: "إغلاق", en: "Close", fr: "Fermer" },
  backHome: { ar: "العودة للإنتاج", en: "Back to production", fr: "Retour à la production" },
  previewNote: {
    ar: "نموذج تصميم فقط — لا يغيّر الموقع المنشور، ولا يُفهرس في محركات البحث.",
    en: "Design prototype only — it does not change the published site and is not indexed.",
    fr: "Prototype de design uniquement — ne modifie pas le site publié, non indexé."
  },
  definitions: { ar: "التعريفات", en: "Definitions", fr: "Définitions" },
  labels: { ar: "التسميات", en: "Labels", fr: "Libellés" },
  relations: { ar: "العلاقات", en: "Relations", fr: "Relations" },
  sources: { ar: "المصادر والاستشهادات", en: "Sources and citations", fr: "Sources et citations" },
  identifiers: { ar: "المعرّفات الخارجية", en: "External identifiers", fr: "Identifiants externes" },
  maturity: { ar: "النضج التحريري", en: "Editorial maturity", fr: "Maturité éditoriale" },
  notFound: { ar: "المفهوم غير موجود في المعاينة.", en: "This concept is not in the preview.", fr: "Ce concept n’existe pas dans l’aperçu." },
  footnote: {
    ar: "هامش الاستشهاد",
    en: "Citation footnote",
    fr: "Note de citation"
  },
  openConcept: { ar: "افتح المفهوم", en: "Open concept", fr: "Ouvrir le concept" },
  saveMine: { ar: "احفظ في قائمتي", en: "Save to my list", fr: "Ajouter à ma liste" },
  savedMine: { ar: "محفوظ في قائمتي ✓", en: "Saved ✓", fr: "Enregistré ✓" },
  readingList: { ar: "قائمة القراءة", en: "Reading list", fr: "Liste de lecture" },
  readingOpen: { ar: "قائمتي", en: "My list", fr: "Ma liste" },
  readingRemove: { ar: "حذف", en: "Remove", fr: "Retirer" },
  readingClear: { ar: "مسح القائمة", en: "Clear list", fr: "Vider la liste" },
  readingEmpty: { ar: "قائمتك فارغة. احفظ مفهومًا من صفحة المفهوم وسيظهر هنا.", en: "Your list is empty. Save a concept from its page and it will appear here.", fr: "Votre liste est vide. Enregistrez un concept depuis sa page." },
  readingCount: { ar: "مفهوم محفوظ في هذه الجلسة", en: "concepts saved this session", fr: "concepts enregistrés cette session" },
  discoverNearby: { ar: "اكتشف مفهومًا مرتبطًا", en: "Discover a related concept", fr: "Découvrir un concept lié" },
  discoverFallback: { ar: "اكتشف مفهومًا", en: "Discover a concept", fr: "Découvrir un concept" },
  discoverNote: { ar: "مبني على العلاقات المنشورة.", en: "Built from published relations.", fr: "Basé sur les relations publiées." },
  discoveryPath: { ar: "مسار اكتشاف", en: "Discovery path", fr: "Parcours de découverte" },
  stepOf: { ar: "الخطوة", en: "Step", fr: "Étape" },
  ofWord: { ar: "من", en: "of", fr: "sur" },
  nextStep: { ar: "الخطوة التالية", en: "Next step", fr: "Étape suivante" },
  prevStep: { ar: "الخطوة السابقة", en: "Previous step", fr: "Étape précédente" },
  endOfPath: { ar: "نهاية المسار — ابدأ من جديد أو اكتشف مفهومًا مرتبطًا.", en: "End of the path — start again or discover a related concept.", fr: "Fin du parcours — recommencez ou découvrez un concept lié." },
  startPath: { ar: "ابدأ مسار الاكتشاف", en: "Start discovery path", fr: "Commencer le parcours" },
  pathHint: { ar: "مسار قصير خطوة بخطوة على العلاقات المنشورة من المفهوم الحالي.", en: "A short step-by-step path on published relations from this concept.", fr: "Un court parcours étape par étape sur les relations publiées depuis ce concept." },
  pathMap: { ar: "خريطة المسار", en: "Path map", fr: "Carte du parcours" },
  backWord: { ar: "رجوع", en: "Back", fr: "Retour" },
  usedBy: { ar: "يستخدمه", en: "Used by", fr: "Utilisé par" },
  conceptsWord: { ar: "مفاهيم", en: "concepts", fr: "concepts" },
  refStandard: { ar: "معيار", en: "Standard", fr: "Norme" },
  refDataset: { ar: "مجموعة", en: "Dataset", fr: "Jeu de données" },
  refPublication: { ar: "منشور", en: "Publication", fr: "Publication" },
  refWebsite: { ar: "موقع", en: "Website", fr: "Site web" },
  refOther: { ar: "مرجع", en: "Reference", fr: "Référence" },
  usingConcepts: { ar: "مفاهيم تستخدم هذا المرجع", en: "Concepts using this reference", fr: "Concepts utilisant cette référence" },
  whenUse: { ar: "متى تستخدمه", en: "When to use it", fr: "Quand l’utiliser" },
  busyTitle: { ar: "المتحف مشغول الآن", en: "The museum is busy right now", fr: "Le musée est occupé" },
  busyText: {
    ar: "نقرأ المحتوى المنشور من قاعدة بيانات المتحف، وهي مشغولة حاليًا (وصلت حد الاستخدام اليومي المجاني). لم نفقد أي شيء — جرّب بعد قليل، أو ابحث من الصفحة الرئيسية.",
    en: "We read published content from the museum database, which is busy right now (it reached its free daily limit). Nothing is lost — try again shortly, or search from the home page.",
    fr: "Nous lisons le contenu publié dans la base du musée, actuellement occupée (limite gratuite quotidienne atteinte). Rien n’est perdu — réessayez bientôt, ou cherchez depuis la page d’accueil."
  },
  busyRetry: { ar: "حاول مرة أخرى", en: "Try again", fr: "Réessayer" },
  busySearch: { ar: "استخدم البحث", en: "Try search", fr: "Essayer la recherche" },
  workspaceArea: { ar: "مساحة العمل", en: "Workspace", fr: "Espace de travail" },
  workspaceHeading: { ar: "مساحة العمل", en: "Workspace", fr: "Espace de travail" },
  savedFavorite: { ar: "في مفضلتي", en: "In my favourites", fr: "Dans mes favoris" },
  saveFavorite: { ar: "احفظ في مفضلتي", en: "Save to favourites", fr: "Enregistrer dans mes favoris" },
  noteLabel: { ar: "ملاحظة", en: "Note", fr: "Note" },
  addNote: { ar: "أضف ملاحظة", en: "Add note", fr: "Ajouter une note" },
  addToCollection: { ar: "أضف إلى مجموعة", en: "Add to collection", fr: "Ajouter à une collection" },
  addToCollectionButton: { ar: "أضف إلى المجموعة", en: "Add to collection", fr: "Ajouter à la collection" },
  loginToSaveFavorite: {
    ar: "سجّل الدخول لحفظ هذا المفهوم في مفضلتك.",
    en: "Sign in to save this concept to your favorites.",
    fr: "Connectez-vous pour enregistrer ce concept dans vos favoris."
  },
  chooseCollection: { ar: "اختر مجموعة", en: "Choose a collection", fr: "Choisir une collection" },
  noCollectionsForConcept: {
    ar: "أنشئ مجموعة من مساحة العمل ثم أضف إليها هذا المفهوم.",
    en: "Create a collection in your workspace, then add this concept to it.",
    fr: "Créez une collection dans votre espace, puis ajoutez-y ce concept."
  },
  addTagHeading: { ar: "أضف وسمًا", en: "Add a tag", fr: "Ajouter un mot-clé" },
  tagTextLabel: { ar: "نص الوسم", en: "Tag text", fr: "Texte du mot-clé" },
  tagLangLabel: { ar: "لغة الوسم", en: "Tag language", fr: "Langue du mot-clé" },
  addTagButton: { ar: "أضف الوسم", en: "Add tag", fr: "Ajouter le mot-clé" },
  tagPendingMsg: {
    ar: "استُلم الوسم. سيظهر بعد نشر المراجعة.",
    en: "Tag received. It will appear after the review is published.",
    fr: "Mot-clé reçu. Il apparaîtra après publication de la relecture."
  },
  tagLoginRequired: {
    ar: "سجّل الدخول لإضافة وسم.",
    en: "Sign in to add a tag.",
    fr: "Connectez-vous pour ajouter un mot-clé."
  },
};

export function s(lang: Language, key: string): string {
  return STR[key]?.[lang] ?? STR[key]?.ar ?? key;
}

export function esc(value: unknown): string {
  return escapeHtml(value ?? "");
}

const REL_LABEL_KEYS: Record<string, string> = {
  broader: "relBroader", narrower: "relNarrower", related: "relRelated",
  exact_match: "relExactMatch", close_match: "relCloseMatch", part_of: "relPartOf",
  used_in: "relUsedIn", supports: "relSupports", precedes: "relPrecedes",
  translation_of: "relTranslationOf", use: "relUse", used_for: "relUsedFor",
};
export function relationLabel(lang: Language, type: unknown): string {
  const key = REL_LABEL_KEYS[String(type ?? "")];
  return key ? s(lang, key) : String(type ?? "");
}
export function authorshipLabel(lang: Language, authorship: unknown): string {
  return String(authorship ?? "") === "ai_draft" ? s(lang, "aiDraftBadge") : s(lang, "humanEdited");
}
export function statementTypeLabel(lang: Language, type: unknown): string {
  const value = String(type ?? "");
  if (value === "definition") return s(lang, "definitionWord");
  if (value === "scope_note") return s(lang, "scopeNote");
  if (value === "note") return s(lang, "noteWord");
  return value;
}
export function languageName(code: string, uiLang: Language): string {
  const names: Record<string, Record<Language, string>> = {
    ar: { ar: "العربية", en: "Arabic", fr: "Arabe" },
    en: { ar: "الإنجليزية", en: "English", fr: "Anglais" },
    fr: { ar: "الفرنسية", en: "French", fr: "Français" },
  };
  return names[code]?.[uiLang] ?? code;
}
export function conceptClassLabel(lang: Language, value: unknown): string {
  const key = String(value ?? "").toLowerCase();
  const map: Record<string, Record<Language, string>> = {
    concept: { ar: "مفهوم", en: "Concept", fr: "Concept" },
    process: { ar: "عملية", en: "Process", fr: "Processus" },
    field: { ar: "مجال", en: "Field", fr: "Domaine" },
    discipline: { ar: "تخصص", en: "Discipline", fr: "Discipline" },
    standard: { ar: "معيار", en: "Standard", fr: "Norme" },
    tool: { ar: "أداة", en: "Tool", fr: "Outil" },
    method: { ar: "منهج", en: "Method", fr: "Méthode" },
    organization: { ar: "مؤسسة", en: "Organization", fr: "Organisation" },
  };
  return map[key]?.[lang] ?? (lang === "ar" ? "مفهوم" : String(value ?? ""));
}
export function scopeLabel(lang: Language, value: unknown): string {
  const key = String(value ?? "").toLowerCase();
  const map: Record<string, Record<Language, string>> = {
    cataloguing: { ar: "الفهرسة", en: "Cataloguing", fr: "Catalogage" },
    standards: { ar: "المعايير", en: "Standards", fr: "Normes" },
    retrieval: { ar: "استرجاع المعلومات", en: "Information retrieval", fr: "Recherche d’information" },
    knowledge: { ar: "علم المكتبات والمعلومات", en: "Library & information science", fr: "Sciences de l’information" },
    emerging: { ar: "قضايا ناشئة", en: "Emerging topics", fr: "Sujets émergents" },
    general: { ar: "عام", en: "General", fr: "Général" },
  };
  return map[key]?.[lang] ?? (lang === "ar" ? "عام" : String(value ?? ""));
}

export function latestConceptsHtml(
  lang: Language,
  cards: Array<{ public_id: unknown; title: string; en?: unknown; concept_class?: unknown; lifecycle_state?: unknown; canonical_url?: unknown; updatedAt?: string | null; publishedAt?: string | null; trustState?: TrustState; sourceCount?: number }>,
  hrefFor: (id: string) => string,
  langSuffix = "",
  origin = ""
): string {
  if (!cards.length) return "";
  return `<ul class="pv-latest-grid">${cards.map((c) => {
    const id = String(c.public_id ?? "");
    const state = String(c.lifecycle_state ?? "published");
    const canonical = String(c.canonical_url ?? hrefFor(id));
    const citeUrl = origin ? new URL(canonical, origin).href : canonical;
    return `<li class="pv-latest-item"><a class="pv-latest-card" href="${esc(hrefFor(id))}${langSuffix}">
      <span class="pv-latest-head"><span class="pv-latest-name">${esc(c.title)}</span><span class="pv-latest-chip is-new">${esc(s(lang, "newBadge"))}</span></span>
      ${c.en ? `<span class="pv-latest-alt" lang="en" dir="ltr">${esc(c.en)}</span>` : ""}
      <span class="pv-latest-meta"><span class="pv-latest-chip pv-latest-type">${esc(conceptClassLabel(lang, c.concept_class))}</span>${state !== "published" ? stateBadge(lang, state) : ""}<span class="pv-latest-id">${esc(id)}</span></span>
    </a><span class="pv-card-tools">${trustBadgeHtml(lang, { state: c.trustState ?? "partial_review", updatedAt: c.updatedAt, sourceCount: c.sourceCount })}${conceptCitationPopoverHtml({ lang, title: c.title, id, url: citeUrl, updatedAt: c.updatedAt, publishedAt: c.publishedAt })}</span></li>`;
  }).join("")}</ul>`;
}

export function groupRelationsHtml<T extends Row>(
  lang: Language,
  rows: T[],
  typeOf: (row: T) => string,
  renderItem: (row: T) => string,
  limit = 5
): string {
  if (!rows.length) return "";
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const type = typeOf(row);
    const group = groups.get(type) ?? [];
    group.push(row);
    groups.set(type, group);
  }
  return [...groups.entries()].map(([type, items], i) => {
    const visible = items.slice(0, limit);
    const hidden = items.slice(limit);
    const list = (listItems: T[]) => `<ul class="pv-relations">${listItems.map(renderItem).join("")}</ul>`;
    return `<section class="pv-rel-group" aria-labelledby="pv-rel-group-${i}">
      <h3 class="pv-rel-heading" id="pv-rel-group-${i}"><span class="pv-rel-type pv-rel-${esc(type)}">${esc(relationLabel(lang, type))}</span><span class="pv-rel-count">(${items.length})</span></h3>
      ${list(visible)}${hidden.length ? `<details class="pv-rel-more"><summary>${esc(s(lang, "showMore"))} (${hidden.length})</summary>${list(hidden)}</details>` : ""}
    </section>`;
  }).join("");
}

export function html(body: string, status = 200, headers: Record<string, string> = {}, mode: "preview" | "prod" = "preview"): Response {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, max-age=30",
      vary: "Cookie",
      ...(mode === "preview" ? { "x-robots-tag": "noindex, nofollow" } : {}),
      ...headers
    }
  });
}

export function methodNotAllowed(): Response {
  return new Response("Use GET.", {
    status: 405,
    headers: { "content-type": "text/plain; charset=utf-8", allow: "GET, HEAD" }
  });
}

export function warraqSvg(lang: Language, state: "welcome" | "zero" | "path" | "hero" = "welcome"): string {
  // هيباتيا (Hypatia) replaces the old drawn Warraq figure: a portrait image
  // served as an optimized WebP with the original PNG as fallback.
  // Files (web/brand/): hypatia.webp (520x780) + hypatia.png (1024x1536).
  const eager = state === "hero";
  return `<picture><source srcset="/brand/hypatia.webp" type="image/webp"><img class="marry" src="/brand/hypatia.png" sizes="260px" width="520" height="780" loading="${eager ? "eager" : "lazy"}"${eager ? ' fetchpriority="high"' : ""} decoding="async" alt="${esc(s(lang, "marryAlt"))}"></picture>`;
}

// Hand-drawn thin-line background motifs (transparent, palette vars only).
// Six motifs at most; the layer is aria-hidden and sits behind opaque cards,
// so pieces only peek out in the margins and gaps — never behind body text.
export function bgLayer(): string {
  const wrap = (cls: string, inner: string) =>
    `<svg class="pv-bg-svg ${cls}" viewBox="0 0 200 200" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${inner}</svg>`;
  const lighthouse = wrap("pv-bg-lighthouse",
    `<path d="M88 178 96 84h8l8 94"/><path d="M92 84h16l-2-14H94Z"/><path d="M100 70V52"/><path d="M92 52h16l4 10H88Z"/><path d="M100 40v4M76 58l10 2M124 58l-10 2M84 44l7 5M116 44l-7 5"/><path d="M96 110h8M94 136h12M92 160h16"/><path d="M52 184c10-7 20 3 30-3s18 2 28-3 20 2 30-2 14 4 20 1"/><circle cx="100" cy="57" r="2.4" fill="currentColor" stroke="none"/>`);
  const scroll = wrap("pv-bg-scroll",
    `<path d="M34 58h132M34 58v84h132M166 58v84"/><ellipse cx="34" cy="100" rx="10" ry="42"/><ellipse cx="166" cy="100" rx="10" ry="42"/><path d="M58 82h84M58 100h96M58 118h72"/><path d="M58 70h40"/>`);
  const card = wrap("pv-bg-card",
    `<rect x="42" y="52" width="116" height="96" rx="8"/><path d="M42 74h116"/><path d="M84 52v22"/><path d="M58 96h84M58 112h64M58 128h78"/><circle cx="146" cy="134" r="7"/><path d="m143 134 2 2 4-4"/>`);
  const seal = wrap("pv-bg-seal",
    `<circle cx="100" cy="92" r="52"/><circle cx="100" cy="92" r="40"/><path d="m100 66 7 16 17 2-12 12 3 17-15-8-15 8 3-17-12-12 17-2Z"/><path d="M78 138l-8 34 18-10 12 12 4-30M122 138l8 34-18-10-12 12-4-30"/><circle cx="100" cy="58" r="1.6" fill="currentColor" stroke="none"/><circle cx="134" cy="92" r="1.6" fill="currentColor" stroke="none"/><circle cx="100" cy="126" r="1.6" fill="currentColor" stroke="none"/><circle cx="66" cy="92" r="1.6" fill="currentColor" stroke="none"/>`);
  const coast = wrap("pv-bg-coast",
    `<path d="M18 140C44 96 60 84 92 66s58-16 90-4"/><path d="M18 158c30-30 52-38 84-50s56-12 80-6"/><path d="M30 174c34-22 58-26 88-32 26-5 44-4 62 2"/><circle cx="76" cy="96" r="4"/><circle cx="128" cy="72" r="4"/><path d="M162 48v24M150 60h24"/><path d="m162 44-4 8h8Z" fill="currentColor" stroke="none"/>`);
  const ink = wrap("pv-bg-ink",
    `<path d="M100 34c18 26 30 42 30 60a30 30 0 1 1-60 0c0-18 12-34 30-60Z"/><path d="M88 96c-2 10 3 18 12 21"/><circle cx="148" cy="128" r="3"/><circle cx="56" cy="140" r="2.2"/><circle cx="138" cy="64" r="2"/>`);
  return `<div class="pv-bg" aria-hidden="true">`
    + `<span class="pv-bg-item pv-bg-i1" style="--pv-depth:.9">${lighthouse}</span>`
    + `<span class="pv-bg-item pv-bg-i2" style="--pv-depth:.5">${scroll}</span>`
    + `<span class="pv-bg-item pv-bg-i3" style="--pv-depth:.7">${card}</span>`
    + `<span class="pv-bg-item pv-bg-i4" style="--pv-depth:.4">${seal}</span>`
    + `<span class="pv-bg-item pv-bg-i5" style="--pv-depth:.6">${coast}</span>`
    + `<span class="pv-bg-item pv-bg-i6" style="--pv-depth:1">${ink}</span>`
    + `</div>`;
}
export const INK_RULE_HTML = `<svg class="pv-ink-rule" viewBox="0 0 420 10" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path pathLength="100" d="M2 6C110 2 260 9 418 4"/></svg>`;
export const THREAD_HTML = `<div class="pv-thread" aria-hidden="true"><svg viewBox="0 0 600 24" preserveAspectRatio="none" focusable="false"><path pathLength="100" d="M2 12C120 3 240 21 360 10S540 16 598 11"/></svg></div>`;

export function shell(
  lang: Language,
  theme: string,
  title: string,
  body: string,
  extraScript = "",
  mode: "preview" | "prod" = "preview",
  extraHead = "",
  currentPath = "/",
  user: { display_name: string; csrf_token?: string } | null = null
): string {
  return shellPage({
    lang,
    theme,
    title,
    body,
    description: STR.heroText?.[lang] ?? title,
    extraHead,
    extraScripts: extraScript,
    currentPath,
    mode,
    user
  });
}

export async function all<T extends Row>(env: Env, sql: string, ...binds: unknown[]): Promise<T[]> {
  const res = await env.DB.prepare(sql).bind(...binds).all<T>();
  return res.results;
}

// Calm busy page: used when D1 is unreachable (for example the free daily
// row-read limit). The museum shell still renders; no raw 500 reaches a
// visitor. Search stays reachable from the home desk.
export function busyPage(lang: Language, theme: string): Response {
  const body = `<div class="pv-wrap pv-busy-wrap">
    <section class="pv-card pv-busy" aria-labelledby="pv-busy-title">
      ${warraqSvg(lang, "zero")}
      <h1 id="pv-busy-title">${esc(s(lang, "busyTitle"))}</h1>
      <p>${esc(s(lang, "busyText"))}</p>
      <p class="pv-busy-actions">
        <a class="pv-btn" href="/">${esc(s(lang, "busySearch"))}</a>
        <a class="pv-btn-ghost" href="/">${esc(s(lang, "busyRetry"))}</a>
      </p>
      <p class="pv-meta">${esc(s(lang, "statusPublished"))}</p>
    </section>
  </div>`;
  return new Response(shell(lang, theme, s(lang, "busyTitle"), body, "", "prod"), {
    status: 503,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store, max-age=0" }
  });
}

export async function one<T extends Row>(env: Env, sql: string, ...binds: unknown[]): Promise<T | null> {
  return env.DB.prepare(sql).bind(...binds).first<T>();
}

function prefLabel(conceptId: number | null, labels: Row[] | undefined, lang: string): string {
  const found = (labels ?? []).find((l) => String(l.concept_id) === String(conceptId) && l.lang === lang && l.label_type === "preferred");
  return found ? String(found.text) : "";
}

// Trust block: three separate facts, never one blended badge.
//  1) concept state - lifecycle_state (preview) / presence in snapshot (prod)
//  2) definition origin - authorship_type of the statements shown
//  3) scientific review - a HUMAN reviewer (agents.agent_type = 'person')
//     recorded in reviewed_by_agent_id + reviewed_at. A bare reviewed_at
//     stamp is NOT proof: the bulk-publish script stamps every imported
//     ai_draft with the importer organization as reviewer. So: human
//     reviewer -> "reviewed"; ai_draft without one -> "not yet reviewed";
//     anything else without one -> "unspecified". Never invent a state.
export function trustIndicatorsHtml(
  lang: Language,
  conceptState: "published" | "draft",
  statements: Array<{ authorship_type?: unknown; reviewed_at?: unknown; reviewer_agent_type?: unknown }>
): string {
  const ai = statements.some((r) => String(r.authorship_type) === "ai_draft");
  const human = statements.some((r) => String(r.authorship_type) && String(r.authorship_type) !== "ai_draft");
  // Only a person reviewer counts as scientific review. The bulk importer
  // (agent_type 'organization') stamps reviewed_at on every ai_draft import,
  // and older snapshots carry no reviewer type at all - both are "not a
  // human review", never proof of one.
  const humanReviewed = statements.some(
    (r) => Boolean(r.reviewed_at) && String(r.reviewer_agent_type ?? "") === "person"
  );
  const defKey = ai && human ? "trustDefMixed" : ai ? "trustDefAi" : statements.length ? "trustDefHuman" : "";
  const revKey = humanReviewed ? "trustReviewed" : ai ? "trustNotReviewed" : "trustUnspecified";
  const sentKey = ai && !humanReviewed ? "trustSentenceAi" : humanReviewed && ai ? "trustSentenceAiReviewed" : humanReviewed ? "trustSentenceReviewed" : "trustSentenceHuman";
  const chip = (cls: string, key: string) => (key ? `<span class="pv-trust-chip ${cls}">${esc(s(lang, key))}</span>` : "");
  return `<div class="pv-trust" role="group" aria-label="${esc(s(lang, "trustBlockLabel"))}">
    ${chip(conceptState === "published" ? "is-published" : "is-draft", conceptState === "published" ? "trustConceptPublished" : "trustConceptDraft")}
    ${chip(ai && human ? "is-mixed" : ai ? "is-ai" : "is-human", defKey)}
    ${chip(humanReviewed ? "is-reviewed" : ai ? "is-notreviewed" : "is-unspecified", revKey)}
    <p class="pv-trust-sentence">${esc(s(lang, sentKey))}</p>
  </div>`;
}

export function stateBadge(lang: Language, lifecycle: string): string {
  if (lifecycle === "published") return `<span class="pv-state is-published">${esc(lang === "ar" ? "منشور" : lang === "fr" ? "Publié" : "Published")}</span>`;
  return `<span class="pv-state is-draft">${esc(s(lang, "stateDraft"))}</span>`;
}

export const GATE_DEFS = [
  { key: "cataloguing", ext: "lis:cataloguing", label: { ar: "التنظيم والفهرسة", en: "Organization & cataloguing", fr: "Organisation et catalogage" } },
  { key: "standards", ext: "lis:marc21", label: { ar: "معايير الوصف الببليوجرافي", en: "Bibliographic standards", fr: "Normes bibliographiques" } },
  { key: "retrieval", ext: "lis:information-retrieval", label: { ar: "استرجاع المعلومات والبحث", en: "Information retrieval", fr: "Recherche d’information" } },
  { key: "knowledge", ext: "lis:library-information-science", label: { ar: "علم المكتبات والمعلومات", en: "Library & information science", fr: "Sciences des bibliothèques" } }
];

export const PRODUCTS = [
  { href: "/glossary", hall: "glossary", ar: "القاموس", en: "Glossary", fr: "Glossaire", when: { ar: "عندما تريد بطاقة مفهومًا كاملة بتسمياتها البديلة.", en: "When you want the full concept entry with its alternative labels.", fr: "Quand vous voulez la fiche complète du concept et ses libellés alternatifs." }, icon: `<rect x="3" y="2.5" width="18" height="19" rx="1.5"/><path d="M3 8h18M7 12.5h10M7 16h6"/>`, desc: { ar: "بطاقة المفهوم والتسميات البديلة", en: "Concept entry and alternative labels", fr: "Fiche du concept et libellés alternatifs" } },
  { href: "/tree", hall: "tree", ar: "الشجرة", en: "Tree", fr: "Arbre", when: { ar: "عندما تتتبع المفهوم من الأعم إلى الأخص.", en: "When you follow a concept from broader to narrower.", fr: "Quand vous suivez un concept du plus large au plus étroit." }, icon: `<path d="M12 21v-6M12 15 6.5 10.5M12 15l5.5-4.5M6.5 10.5V6M17.5 10.5V6M12 15V4"/><circle cx="12" cy="21" r="1.6"/><circle cx="6.5" cy="4.5" r="1.6"/><circle cx="17.5" cy="4.5" r="1.6"/><circle cx="12" cy="4" r="1.6"/>`, desc: { ar: "مسارات أعم/أخص من الجذر", en: "Broader/narrower paths from the root", fr: "Parcours depuis la racine" } },
  { href: "/atlas", hall: "atlas", ar: "الأطلس", en: "Atlas", fr: "Atlas", when: { ar: "عندما ترى شبكة العلاقات بين المفاهيم.", en: "When you view the network of relations between concepts.", fr: "Quand vous voyez le réseau de relations entre concepts." }, icon: `<circle cx="12" cy="12" r="2"/><circle cx="5" cy="5" r="1.8"/><circle cx="19" cy="5" r="1.8"/><circle cx="5" cy="19" r="1.8"/><circle cx="19" cy="19" r="1.8"/><path d="M13.4 10.6 17 6.4M10.6 10.6 7 6.4M13.4 13.4 17 17.6M10.6 13.4 7 17.6"/>`, desc: { ar: "شبكة العلاقات بين المفاهيم", en: "The network of relations between concepts", fr: "Le réseau des relations entre concepts" } },
  { href: "/sources", hall: "library", ar: "المكتبة", en: "Library", fr: "Bibliothèque", when: { ar: "عندما تتصفح المصادر والاستشهادات المنتقاة.", en: "When you browse the selected sources and citations.", fr: "Quand vous parcourez les sources et citations sélectionnées." }, icon: `<path d="M4 4v16M8 4v16M4 4h4M4 20h4"/><path d="M12 5.5 16 4v15.5l-4 1.5zM18 6l2.5.8v13L18 19"/>`, desc: { ar: "المصادر والاستشهادات", en: "Sources and citations", fr: "Sources et citations" } },
  { href: "/compass", hall: "compass", ar: "البوصلة", en: "Compass", fr: "Boussole", when: { ar: "عندما تريد مسارًا مرشدًا خطوة بخطوة من بيانات SAL Gate.", en: "When you want a guided step-by-step path from SAL Gate data.", fr: "Quand vous voulez un parcours guidé pas à pas à partir des données SAL Gate." }, icon: `<circle cx="12" cy="12" r="10"/><path d="m16.24 7.76-3.54 8.48-4.94 1.99 1.99-4.94z"/>`, desc: { ar: "مسار إرشاد خطوة بخطوة", en: "A step-by-step guided path", fr: "Un parcours guidé pas à pas" } },
  { href: "/lingua", hall: "lingua", ar: "اللغات", en: "Languages", fr: "Langues", when: { ar: "عندما تقارن التسميات عبر اللغات الثلاث.", en: "When you compare labels across the three languages.", fr: "Quand vous comparez les libellés dans les trois langues." }, icon: `<path d="M5 6h14M5 12h9M12 6c2 3 5 4.5 7 5.5M12 12c.8-.4 1.7-.9 2.6-1.6"/><path d="M15 18l3.5-6 3.5 6M16.2 16h4.6"/>`, desc: { ar: "التسميات عبر اللغات الثلاث", en: "Labels across the three languages", fr: "Libellés dans les trois langues" } },
  { href: "/search", hall: "search", ar: "البحث", en: "Search", fr: "Recherche", when: { ar: "عندما تبحث بالتسمية المفضّلة أو البديلة.", en: "When you search by a preferred or alternative label.", fr: "Quand vous cherchez par libellé préféré ou alternatif." }, icon: `<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M8 10.5h5M10.5 8v5"/>`, desc: { ar: "بالتسمية المفضّلة أو البديلة", en: "By preferred or alternative label", fr: "Par libellé préféré ou alternatif" } },
  { href: "/assistant", hall: "assistant", ar: "هيباتيا", en: "Hypatia", fr: "Hypatie", when: { ar: "عندما تسأل ويُجاب من المصادر الموثقة.", en: "When you ask and get an answer from documented sources.", fr: "Quand vous posez une question, réponse depuis les sources documentées." }, icon: `<path d="M4 5h16v10H9l-5 4z"/><path d="M8 9h8M8 12h5"/>`, desc: { ar: "تساعدك هيباتيا على تتبع المفاهيم من المصادر الموثقة في المعجم", en: "Hypatia helps you trace concepts from the documented sources", fr: "Hypatie vous aide à suivre les concepts depuis les sources documentées" } },
  { href: "/research", hall: "research", ar: "البحث العلمي", en: "Research", fr: "Recherche scientifique", when: { ar: "عندما تطلب من هيباتيا بناء ملف بحث كامل بمصادره.", en: "When you ask Hypatia to build a full research file with its sources.", fr: "Quand vous demandez à Hypatie un dossier de recherche complet avec ses sources." }, icon: `<path d="M9 3h6v4H9z"/><path d="M5 7h14v14H5z"/><path d="M8 11h8M8 15h6"/>`, desc: { ar: "ملف بحث كامل داخل هيباتيا: مفاهيم ومصادر حقيقية", en: "A full research file inside Hypatia: concepts and real sources", fr: "Un dossier complet dans Hypatie : concepts et sources réelles" } },
  { href: "/tags", hall: "tags", ar: "الوسوم", en: "Tags", fr: "Mots-clés", when: { ar: "عندما تجمع المفاهيم بمفتاح موضوعي.", en: "When you gather concepts under a theme key.", fr: "Quand vous regroupez les concepts par clé thématique." }, icon: `<path d="M3.5 12.5 12 3.5h8.5v8.5l-8.5 8.5z"/><circle cx="16.5" cy="7.5" r="1.5"/>`, desc: { ar: "مفاتيح موضوعية تجمع المفاهيم", en: "Theme keys gathering concepts", fr: "Clés thématiques reliant les concepts" } }
];

export const HALL_KEYS = ["glossary", "tree", "atlas", "compass", "library", "lingua", "search", "assistant", "tags"] as const;
export type HallKey = (typeof HALL_KEYS)[number];
export function hallKeyForHref(href: string): HallKey {
  const h = href.replace(/\/$/, "");
  if (h.includes("glossary")) return "glossary";
  if (h.includes("tree")) return "tree";
  if (h.includes("atlas")) return "atlas";
  if (h.includes("sources") || h.includes("library")) return "library";
  if (h.includes("compass")) return "compass";
  if (h.includes("lingua")) return "lingua";
  if (h.includes("rag") || h.includes("assistant")) return "assistant";
  if (h.includes("tags")) return "tags";
  return "search";
}
export function productIcon(inner: string): string {
  return `<svg class="pv-prod-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${inner}</svg>`;
}

export type PathNode = { publicId: string; label: string; href: string; rel: string };
export function discoveryPathHtml(lang: Language, nodes: PathNode[], currentIndex: number): string {
  if (nodes.length < 2) return "";
  const idx = Math.max(0, Math.min(currentIndex, nodes.length - 1));
  const cur = nodes[idx]!;
  const next = nodes[idx + 1] ?? null;
  const progress = nodes.map((n, i) => `<li class="${i <= idx ? "is-done" : ""} ${i === idx ? "is-now" : ""}"><a href="${esc(n.href)}" ${i === idx ? 'aria-current="step"' : ""}><span class="pv-path-dot" aria-hidden="true">${i + 1}</span><span>${esc(n.label)}</span></a></li>`).join("");
  const mini = `<svg class="pv-path-map" viewBox="0 0 ${Math.max(160, nodes.length * 52)} 28" aria-hidden="true" focusable="false">${nodes.map((n, i) => {
    const x = 14 + i * 52, y = 14;
    const line = i < nodes.length - 1 ? `<line x1="${x}" y1="${y}" x2="${x + 52}" y2="${y}" stroke="var(--accent)" stroke-width="1.6" opacity=".7"/>` : "";
    const dot = i <= idx ? `<circle cx="${x}" cy="${y}" r="${i === idx ? 7 : 5}" fill="var(--accent-fill)" stroke="var(--text)" stroke-width="1.2"/>` : `<circle cx="${x}" cy="${y}" r="5" fill="none" stroke="var(--text-muted)" stroke-width="1.6"/>`;
    return line + dot;
  }).join("")}</svg>`;
  return `<section class="pv-discovery-path" aria-labelledby="pv-path-title">
    <h2 id="pv-path-title" class="pv-sec-label">${esc(s(lang, "discoveryPath"))}</h2>
    <p class="pv-path-counter"><strong>${esc(s(lang, "stepOf"))} ${idx + 1} ${esc(s(lang, "ofWord"))} ${nodes.length}</strong> · ${esc(cur.rel === "start" ? s(lang, "discoverFallback") : cur.rel)} — ${esc(cur.label)}</p>
    <ol class="pv-path-steps">${progress}</ol>
    ${mini}
    <p class="pv-hint">${esc(s(lang, "pathHint"))} ${esc(s(lang, "discoverNote"))}</p>
    <p class="pv-path-nav">${idx > 0 ? `<a class="pv-btn-ghost" href="${esc(nodes[idx - 1]!.href)}">← ${esc(s(lang, "prevStep"))}</a> ` : ""}${next ? `<a class="pv-btn" href="${esc(next.href)}">${esc(s(lang, "nextStep"))} — ${esc(next.label)} →</a>` : `<span class="pv-hint">${esc(s(lang, "endOfPath"))}</span>`}</p>
  </section>`;
}

export function sourceKind(lang: Language, sourceType: unknown): { key: string; label: string } {
  const t = String(sourceType ?? "").toLowerCase();
  if (t === "standard") return { key: "standard", label: s(lang, "refStandard") };
  if (t === "dataset") return { key: "dataset", label: s(lang, "refDataset") };
  if (t === "journal_article" || t === "article" || t === "book" || t === "report" || t === "thesis" || t === "publication") return { key: "publication", label: s(lang, "refPublication") };
  if (t === "website" || t === "web" || t === "online") return { key: "website", label: s(lang, "refWebsite") };
  return { key: "other", label: s(lang, "refOther") };
}

export async function neighboursOf(env: Env, conceptId: number, prod: boolean, limit = 14): Promise<Array<{ other_id: number; other_pub: string; other_url: string; rel: string; other_ar: string | null; other_en: string | null }>> {
  return all<Row>(env, `
    SELECT other_id, other_pub, other_url, rel, label AS other_ar, en AS other_en FROM (
      SELECT CASE WHEN r.from_concept_id = ? THEN r.to_concept_id ELSE r.from_concept_id END AS other_id,
        other.public_id AS other_pub, other.canonical_url AS other_url, r.relation_type AS rel,
        (SELECT text FROM labels l WHERE l.concept_id = other.id AND l.lang='ar' AND l.label_type='preferred' ${prod ? "AND l.status='approved' AND l.published_at IS NOT NULL" : ""} LIMIT 1) AS label,
        (SELECT text FROM labels l WHERE l.concept_id = other.id AND l.lang='en' AND l.label_type='preferred' ${prod ? "AND l.status='approved' AND l.published_at IS NOT NULL" : ""} LIMIT 1) AS en
      FROM relations r JOIN concepts other ON other.id = CASE WHEN r.from_concept_id = ? THEN r.to_concept_id ELSE r.from_concept_id END
      WHERE (r.from_concept_id = ? OR r.to_concept_id = ?) AND r.status ${prod ? "= 'approved'" : "IN ('approved','draft')"}
      ${prod ? "AND other.lifecycle_state='published'" : ""}
    ) LIMIT ${Math.max(1, Math.min(40, limit))}`, conceptId, conceptId, conceptId, conceptId) as Promise<Array<{ other_id: number; other_pub: string; other_url: string; rel: string; other_ar: string | null; other_en: string | null }>>;
}

export async function buildDiscoveryPath(env: Env, startId: number, opts: { prod: boolean; lang: Language; base: string; langSuffix: string }, maxSteps = 4): Promise<PathNode[]> {
  const seen = new Set<number>([startId]);
  const nodes: PathNode[] = [];
  let cur = startId;
  let curLabel = "";
  let curHref = "";
  // seed with start label
  const startRow = await one<Row>(env, `SELECT public_id, canonical_url FROM concepts WHERE id = ?`, startId);
  const sl = await one<Row>(env, `SELECT text FROM labels WHERE concept_id = ? AND lang = ? AND label_type='preferred' ${opts.prod ? "AND status='approved' AND published_at IS NOT NULL" : ""} LIMIT 1`, startId, opts.lang);
  const slAr = sl ? String(sl.text ?? "") : "";
  curLabel = slAr || String(startRow?.public_id ?? "");
  curHref = opts.prod ? `${String(startRow?.canonical_url ?? `${opts.base}c/${startRow?.public_id}`)}${opts.langSuffix}` : `${opts.base}c/${startRow?.public_id}${opts.langSuffix}`;
  nodes.push({ publicId: String(startRow?.public_id ?? ""), label: curLabel, href: curHref, rel: "start" });
  for (let step = 0; step < maxSteps && nodes.length < 5; step++) {
    const ns = await neighboursOf(env, cur, opts.prod, 20);
    const fresh = ns.filter((n) => !seen.has(n.other_id));
    if (!fresh.length) break;
    const pick = fresh.find((n) => n.rel === "broader") ?? fresh.find((n) => n.rel === "narrower") ?? fresh.find((n) => n.rel === "related") ?? fresh[0]!;
    seen.add(pick.other_id);
    const lbl = opts.lang === "en" ? (pick.other_en ?? pick.other_ar ?? pick.other_pub) : opts.lang === "fr" ? (pick.other_ar ?? pick.other_en ?? pick.other_pub) : (pick.other_ar ?? pick.other_en ?? pick.other_pub);
    const href = opts.prod ? `${pick.other_url}${opts.langSuffix}` : `${opts.base}c/${pick.other_pub}${opts.langSuffix}`;
    nodes.push({ publicId: pick.other_pub, label: String(lbl), href, rel: pick.rel });
    cur = pick.other_id;
  }
  return nodes;
}

// Small relation diagram for a catalogue entry: the concept as the
// centre node, up to five real neighbours as satellites, lines coloured
// by relation type (fixed relation colours, unchanged across themes).
export function relationSketch(lang: Language, selfLabel: string, links: Array<{ href: string; label: string; type: string }>): string {
  if (!links.length) return "";
  const pts: Array<[number, number]> = [[78, 34], [8, 62], [148, 62], [78, 98], [122, 30]];
  return `<div class="pv-rel-sketch" role="img" aria-label="${esc(s(lang, "relations"))}">
    <svg viewBox="0 0 156 124" aria-hidden="true" focusable="false">
      ${links.map((l, i) => {
        const [x, y] = pts[i % pts.length] ?? [78, 62];
        return `<line x1="78" y1="62" x2="${x}" y2="${y}" stroke="var(--rel-${esc(l.type)})" stroke-width="1.3" opacity=".75"/>`;
      }).join("")}
      <circle cx="78" cy="62" r="7" fill="var(--accent-fill)"/>
      ${links.map((l, i) => {
        const [x, y] = pts[i % pts.length] ?? [78, 62];
        return `<circle cx="${x}" cy="${y}" r="4" fill="none" stroke="var(--rel-${esc(l.type)})" stroke-width="1.6"/>`;
      }).join("")}
    </svg>
    <p class="pv-rel-sketch-cap">${esc(selfLabel)}</p>
  </div>`;
}

export function coastPlate(lang: Language, notes: Array<{ href: string; label: string; meta: string }>): string {
  return `<aside class="pv-plate" aria-label="${esc(s(lang, "plateCaption"))}">
    <svg class="pv-plate-svg" viewBox="0 0 400 210" fill="none" aria-hidden="true" focusable="false">
      <path d="M-6 118C70 78 150 138 222 102S340 64 406 88" stroke="var(--accent)" stroke-width="1.1" opacity=".7"/>
      <path d="M-6 142C76 108 160 160 238 124S348 90 406 110" stroke="var(--accent-text)" stroke-width="1" opacity=".45"/>
      <path d="M-6 164C90 136 176 180 256 146S352 118 406 132" stroke="var(--text-faint)" stroke-width="1" opacity=".5"/>
      <path d="M96 96v44M292 74v40" stroke="var(--accent-text)" stroke-width="1" stroke-dasharray="2 4"/>
      <circle cx="96" cy="144" r="3.4" fill="var(--accent)"/>
      <circle cx="292" cy="118" r="3.4" fill="var(--accent)"/>
      <circle cx="286" cy="72" r="2.2" fill="var(--accent-text)"/>
    </svg>
    <ul class="pv-plate-notes">
      ${notes.map((n) => `<li><a href="${esc(n.href)}">${esc(n.label)}</a><span class="pv-meta">${esc(n.meta)}</span></li>`).join("")}
    </ul>
    <p class="pv-plate-cap">${esc(s(lang, "plateCaption"))}</p>
  </aside>`;
}

export async function previewHomePage(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();
  const lang: Language = siteLanguage(request, url);
  const theme = siteTheme(request);
  const headers: Record<string, string> = {};
  if (isLanguage(url.searchParams.get("lang"))) headers["set-cookie"] = languageCookieHeader(lang);

  const statsRow = await one<Row>(env, `
    SELECT
      (SELECT COUNT(*) FROM concepts) AS total,
      (SELECT COUNT(*) FROM concepts WHERE lifecycle_state = 'published') AS published,
      (SELECT COUNT(*) FROM concepts WHERE lifecycle_state = 'draft') AS draft,
      (SELECT COUNT(*) FROM sources) AS sources,
      (SELECT COUNT(*) FROM relations WHERE status = 'draft') AS relations_draft,
      (SELECT COUNT(*) FROM statements WHERE status = 'approved' AND published_at IS NOT NULL) AS statements_published,
      (SELECT COUNT(*) FROM statements WHERE status = 'approved' AND published_at IS NOT NULL AND authorship_type = 'ai_draft') AS statements_ai_draft_published,
      (SELECT COUNT(*) FROM statements) AS statements,
      (SELECT COUNT(*) FROM relations WHERE relation_type = 'broader' AND status = 'draft') AS broader`);
  const featured = await one<Row>(env, `
    SELECT c.id, c.public_id, c.lifecycle_state, c.canonical_url,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'ar' AND label_type = 'preferred') AS ar,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'en' AND label_type = 'preferred') AS en,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'fr' AND label_type = 'preferred') AS fr,
      (SELECT text FROM statements WHERE concept_id = c.id AND lang = 'ar' AND statement_type = 'definition' LIMIT 1) AS def_ar,
      (SELECT COUNT(*) FROM relations r WHERE (r.from_concept_id = c.id OR r.to_concept_id = c.id) AND r.status = 'draft') AS rel_count
    FROM concepts c JOIN concept_identifiers i ON i.concept_id = c.id
    WHERE i.external_key = 'lis:library-information-science'`);
  const latest = await all<Row>(env, `
    SELECT c.public_id, c.lifecycle_state, c.concept_class,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'ar' AND label_type = 'preferred') AS ar,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'en' AND label_type = 'preferred') AS en,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'fr' AND label_type = 'preferred') AS fr
    FROM concepts c ORDER BY c.id DESC LIMIT 8`);
  const sources = await all<Row>(env, `SELECT public_id, title, year, source_type, url FROM sources ORDER BY id DESC LIMIT 6`);

  // Knowledge map: direct narrower branches of the root concept.
  let mapNodes: Row[] = [];
  if (featured) {
    mapNodes = await all<Row>(env, `
      SELECT c.public_id, c.lifecycle_state,
        (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'ar' AND label_type = 'preferred') AS ar,
        (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'en' AND label_type = 'preferred') AS en
      FROM relations r JOIN concepts c ON c.id = r.from_concept_id
      WHERE r.to_concept_id = ? AND r.relation_type = 'broader' AND r.status = 'draft'
      ORDER BY c.public_id LIMIT 12`, featured.id);
  }

  // Thematic gates resolve to real concepts by external key.
  const gateRows: Array<{ def: (typeof GATE_DEFS)[number]; row: Row | null }> = [];
  for (const def of GATE_DEFS) {
    const row = await one<Row>(env, `
      SELECT c.public_id, c.lifecycle_state,
        (SELECT COUNT(*) FROM relations r WHERE (r.from_concept_id = c.id OR r.to_concept_id = c.id) AND r.status = 'draft') AS rel_count,
        (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'ar' AND label_type = 'preferred') AS ar
      FROM concepts c JOIN concept_identifiers i ON i.concept_id = c.id WHERE i.external_key = ?`, def.ext);
    gateRows.push({ def, row });
  }

  const langSuffix = lang === "ar" ? "" : `?lang=${lang}`;
  const title = (row: Row | null) => (row ? String(row[lang] ?? row.ar ?? row.public_id ?? "") : "");

  const desk = `<section class="pv-desk" aria-labelledby="pv-desk-title">
    <h2 id="pv-desk-title">${esc(s(lang, "deskTitle"))}</h2>
    <p class="pv-hint">${esc(s(lang, "deskHint"))}</p>
    <form class="pv-search-form" id="pv-search-form" role="search" action="/preview/" method="get">
      <label class="visually-hidden" for="pv-q">${esc(s(lang, "deskTitle"))}</label>
      <input id="pv-q" name="q" type="search" autocomplete="off" spellcheck="false"
        placeholder="${esc(s(lang, "searchPh"))}" aria-describedby="pv-hint pv-results-live"
        role="combobox" aria-expanded="false" aria-controls="pv-results" aria-haspopup="listbox" aria-autocomplete="list">
      <input type="hidden" name="lang" value="${esc(lang)}">
      <button type="submit" class="pv-btn">${esc(s(lang, "stateAll") === "الكل" ? "ابحث" : "Search")}</button>
    </form>
    <div class="pv-filters" role="group" aria-label="${esc(s(lang, "deskTitle"))} — ${esc(s(lang, "labels"))}">
      ${["ar", "en", "fr", "all"].map((c) => `<button type="button" class="pv-chip" data-pv-lang="${c}" aria-pressed="${c === "all"}">${c === "all" ? esc(s(lang, "filterAll")) : c.toUpperCase()}</button>`).join("")}
      <span class="pv-chip-sep" aria-hidden="true">·</span>
      ${["all", "published", "draft"].map((c) => `<button type="button" class="pv-chip" data-pv-state="${c}" aria-pressed="${c === "all"}">${c === "all" ? esc(s(lang, "stateAll")) : c === "published" ? esc(s(lang, "statePublished")) : esc(s(lang, "stateDraft"))}</button>`).join("")}
    </div>
    <div class="pv-filters pv-type-filters" role="group" aria-label="${esc(s(lang, "deskTitle"))} — ${lang === "ar" ? "نوع النتيجة" : lang === "fr" ? "Type de résultat" : "Result type"}">
      ${([["all", lang === "ar" ? "الكل" : lang === "fr" ? "Tout" : "All"], ["concept", lang === "ar" ? "مفهوم" : "Concept"], ["source", lang === "ar" ? "مصدر" : lang === "fr" ? "Source" : "Source"], ["tag", lang === "ar" ? "وسم" : lang === "fr" ? "Mot-clé" : "Tag"]] as const).map(([c, label]) => `<button type="button" class="pv-chip" data-pv-type="${c}" aria-pressed="${c === "all"}">${esc(label)}</button>`).join("")}
    </div>
    <div class="pv-desk-recent" id="pv-recent-queries" aria-live="polite"></div>
    <p id="pv-results-live" class="visually-hidden" role="status"></p>
    <div class="pv-desk-start" id="pv-desk-start">
      <h3>${esc(s(lang, "deskStartTitle"))}</h3>
      <p class="pv-hint">${esc(s(lang, "deskStartText"))}</p>
      <ol class="pv-path">${gateRows.filter((g) => g.row).slice(0, 4).map((g) => `<li><a href="/preview/c/${esc(g.row!.public_id)}${langSuffix}">${esc(g.row!.ar ?? g.row!.public_id)}</a></li>`).join("")}</ol>
      <p class="pv-hint">${lang === "ar" ? "أو جرّب:" : lang === "fr" ? "Ou essayez :" : "Or try:"} ${["الفهرسة", "Cataloguing", "MARC 21", "Linked Data"].map((q) => `<button type="button" class="pv-chip" data-pv-example="${esc(q)}">${esc(q)}</button>`).join(" ")}</p>
    </div>
    <ul class="pv-results" id="pv-results" role="listbox" aria-label="${esc(s(lang, "documented"))}"></ul>
    <div class="pv-zero" id="pv-zero" data-state="zero" hidden>
      ${warraqSvg(lang, "zero")}
      <div>
        <p>${esc(s(lang, "noResults"))}</p>
        <p class="pv-hint">${esc(s(lang, "noResultsHint"))}</p>
        <p id="pv-suggestions" class="pv-suggestions"></p>
        <p>${esc(s(lang, "warraqPathTitle"))}</p>
        <ol class="pv-path">
          <li><a href="/preview/c/SAL-CON-000059${langSuffix}">الفهرسة</a></li>
          <li><a href="/preview/c/SAL-CON-000083${langSuffix}">MARC 21</a></li>
          <li><a href="/preview/c/SAL-CON-000300${langSuffix}">BIBFRAME</a></li>
          <li><a href="/preview/c/SAL-CON-000124${langSuffix}">Linked Data</a></li>
          <li><a href="/preview/c/SAL-CON-000123${langSuffix}">Semantic Web</a></li>
        </ol>
      </div>
    </div>
    <p class="pv-separation">${esc(s(lang, "documented"))} ≠ ${esc(s(lang, "altLabel"))} ≠ ${lang === "ar" ? "إجابة هيباتيا" : lang === "fr" ? "Réponse d’Hypatie" : "Hypatia answer"}</p>
  </section>`;

  const statsStrip = `<dl class="pv-band" aria-label="${esc(s(lang, "countsConcepts"))}">
    <div><dd data-count>${esc(statsRow?.published ?? 0)}</dd><dt>${esc(s(lang, "statPub"))}</dt></div>
    ${Number(statsRow?.draft ?? 0) > 0 ? `<div><dd>${esc(statsRow?.draft ?? 0)}</dd><dt>${esc(s(lang, "statReview"))}</dt></div>` : ""}
    <div><dd data-count>${esc(statsRow?.relations_draft ?? 0)}</dd><dt>${esc(s(lang, "statRel"))}</dt></div>
    <div><dd data-count>${esc(statsRow?.statements ?? 0)}</dd><dt>${esc(s(lang, "statStmt"))}</dt>${Number(statsRow?.statements_ai_draft_published ?? 0) > 0 ? `<dt class="pv-band-note">${esc(s(lang, "statStmtAiNote").replace("{n}", String(statsRow!.statements_ai_draft_published)))}</dt>` : ""}</div>
  </dl>`;

  const gateNotes = gateRows.filter((g) => g.row).slice(0, 2).map((g) => ({
    href: `/preview/c/${String(g.row!.public_id)}${langSuffix}`,
    label: String(g.row!.ar ?? g.row!.public_id),
    meta: String(g.row!.public_id)
  }));

  const heroWide = `<section class="pv-hero" aria-labelledby="pv-hero-title">
    <div class="pv-hero-grid">
      <div class="pv-hero-text">
        <p class="pv-eyebrow">${esc(s(lang, "catalogueEyebrow"))}</p>
        <h1 id="pv-hero-title">${esc(s(lang, "tagline"))}</h1>
        <p class="pv-dek">${esc(s(lang, "heroText"))}</p>
        <p class="pv-hero-cta"><a class="pv-btn" href="#pv-desk-title">${esc(s(lang, "deskTitle"))}</a></p>
      </div>
      ${coastPlate(lang, gateNotes)}
    </div>
    <aside class="pv-warraq-note" id="pv-welcome" hidden>
      <div class="pv-warraq-fig">${warraqSvg(lang)}</div>
      <div>
        <p class="pv-warraq-cap">${esc(s(lang, "warraqCaption"))}</p>
        <h2>${esc(s(lang, "welcomeTitle"))}</h2>
        <p>${esc(s(lang, "welcomeText"))}</p>
        <button type="button" class="pv-btn-ghost" id="pv-welcome-close">${esc(s(lang, "close"))}</button>
      </div>
    </aside>
    ${statsStrip}
  </section>`;

  const featuredHtml = featured ? `<section class="pv-featured" aria-labelledby="pv-feat-title">
    <p class="pv-kicker">${esc(s(lang, "featured"))}</p>
    <h2 id="pv-feat-title">${esc(title(featured))} ${stateBadge(lang, String(featured.lifecycle_state))}</h2>
    <p class="pv-trilingual" lang="en" dir="ltr">${esc(featured.en ?? "")} · <span lang="fr">${esc(featured.fr ?? "")}</span></p>
    ${featured.def_ar ? `<p class="pv-cat-lede">${esc(featured.def_ar)}</p>` : ""}
    <p><a class="pv-btn" href="/preview/c/${esc(featured.public_id)}${langSuffix}">${esc(s(lang, "openConcept"))} · ${esc(featured.public_id)}</a>
    <span class="pv-meta">${esc(featured.rel_count ?? 0)} ${esc(s(lang, "countsRelations"))}</span></p>
  </section>` : "";

  const gatesHtml = `<section aria-labelledby="pv-gates-title">
    <p class="pv-sec-label">${esc(s(lang, "gates"))}</p>
    <h2 id="pv-gates-title" class="pv-section-title">${esc(s(lang, "gates"))}</h2>
    <ul class="pv-hairlist">${gateRows.filter((g) => g.row).map((g) => `<li><a class="pv-row" href="/preview/c/${esc(g.row!.public_id)}${langSuffix}">
        <span class="pv-row-num">${esc(g.def.key.slice(0, 2).toUpperCase())}</span>
        <span class="pv-row-main"><span class="pv-row-name">${esc(g.def.label[lang])}</span>
        <span class="pv-row-desc">${esc(g.row!.ar ?? g.row!.public_id)}</span></span>
        <span class="pv-meta">${esc(g.row!.public_id)} · ${esc(g.row!.rel_count)} ${esc(s(lang, "countsRelations"))}</span>
      </a></li>`).join("")}</ul>
  </section>`;

  const productsHtml = `<section aria-labelledby="pv-prod-title">
    <p class="pv-sec-label">${esc(s(lang, "hallsTitle"))}</p>
    <h2 id="pv-prod-title" class="pv-section-title">${esc(s(lang, "products"))}</h2>
    <nav class="pv-index" aria-label="${esc(s(lang, "products"))}">
      ${PRODUCTS.map((p, i) => `<a class="pv-index-row pv-hall-${esc(p.hall)}" data-hall="${esc(p.hall)}" href="${p.href}${langSuffix}"><span class="pv-index-num">${String(i + 1).padStart(2, "0")}</span><span class="pv-index-main"><span class="pv-index-name pv-index-name-icon">${productIcon(p.icon)}<span>${esc(p[lang])}</span></span><span class="pv-index-desc">${esc(p.desc[lang])}</span><span class="pv-index-when"><span class="pv-when-k">${esc(s(lang, "whenUse"))}:</span> ${esc(p.when[lang])}</span></span><span class="pv-index-arrow" aria-hidden="true">←</span></a>`).join("")}
    </nav>
  </section>`;

  const mapHtml = mapNodes.length ? `<section class="pv-card" aria-labelledby="pv-map-title">
    <h2 id="pv-map-title" class="pv-section-title">${esc(s(lang, "mapTitle"))}</h2>
    <p class="pv-hint">${esc(s(lang, "mapText"))} (${esc(statsRow?.broader ?? 0)} ${esc(s(lang, "countsRelations"))} broader)</p>
    <svg class="pv-map" viewBox="0 0 800 360" role="img" aria-label="${esc(s(lang, "mapTitle"))}">
      ${mapNodes.map((n, i) => {
        const angle = (i / Math.max(mapNodes.length, 1)) * Math.PI * 2 - Math.PI / 2;
        const x = 400 + Math.cos(angle) * 270;
        const y = 180 + Math.sin(angle) * 118;
        return `<line x1="400" y1="180" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--accent)" stroke-width="1.4" opacity=".55" class="pv-map-edge"/>
        <a href="/preview/c/${esc(n.public_id)}${langSuffix}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" fill="var(--surface-3)" stroke="var(--accent)" stroke-width="2" class="pv-map-node"/>
        <text x="${x.toFixed(1)}" y="${(y - 12).toFixed(1)}" text-anchor="middle" fill="var(--text)" font-size="13">${esc(String(n[lang] ?? n.ar ?? n.public_id))}</text></a>`;
      }).join("")}
      <circle cx="400" cy="180" r="14" fill="var(--accent-fill)"/>
      <text x="400" y="168" text-anchor="middle" fill="var(--text)" font-size="14">${esc(featured ? title(featured) : "")}</text>
    </svg>
  </section>` : "";

  const latestHtml = latest.length ? `<section aria-labelledby="pv-latest-title">
    <p class="pv-sec-label">${esc(s(lang, "latest"))}</p>
    <h2 id="pv-latest-title" class="pv-section-title">${esc(s(lang, "latest"))}</h2>
    ${latestConceptsHtml(lang, latest.map((c) => ({ public_id: c.public_id, title: title(c), en: c.en, concept_class: c.concept_class, lifecycle_state: c.lifecycle_state, canonical_url: `/preview/c/${String(c.public_id)}` })), (id) => `/preview/c/${id}`, langSuffix, url.origin)}
  </section>` : "";

  const sourcesHtml = sources.length ? `<section aria-labelledby="pv-src-title">
    <p class="pv-sec-label">${esc(s(lang, "sourcesTitle"))}</p>
    <h2 id="pv-src-title" class="pv-section-title">${esc(s(lang, "sourcesTitle"))}</h2>
    <ul class="pv-source-list pv-hairlist">${sources.map((src) => { const kind = sourceKind(lang, src.source_type); return `<li class="pv-source-card"><strong>${esc(src.title)}</strong> <span class="pv-meta">${esc(src.public_id)}${src.year ? " · " + esc(src.year) : ""} · ${esc(kind.label)}</span> ${src.url ? `<a class="pv-source-open" href="${esc(src.url)}" rel="noopener" target="_blank">${esc(s(lang, "openSource"))}</a>` : ""}</li>`; }).join("")}</ul>
  </section>` : "";

  const body = `<div class="pv-wrap pv-home">
    ${bgLayer()}
    ${heroWide}
    ${THREAD_HTML}
    ${desk}
    ${featuredHtml}
    ${gatesHtml}
    ${productsHtml}
    ${mapHtml}
    ${latestHtml}
    ${sourcesHtml}
  </div>`;

  const response = html(shell(lang, theme, s(lang, "heroTitle"), body, "", "preview", "", "/preview"), 200, headers);
  return request.method === "HEAD" ? new Response(null, response) : response;
}

export async function previewSearchApi(env: Env, url: URL): Promise<Response> {
  const q = (url.searchParams.get("q") ?? "").trim();
  const langParam = url.searchParams.get("lang");
  const stateParam = url.searchParams.get("state");
  if (q.length < 2) {
    return new Response(JSON.stringify({ items: [], query: q }), {
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=30" }
    });
  }
  const norm = normalizeArabic(q).replace(/[%_]/g, "");
  const like = `%${norm}%`;
  const clauses = ["l.text_normalized LIKE ?"];
  const binds: unknown[] = [like];
  if (isLanguage(langParam)) { clauses.push("l.lang = ?"); binds.push(langParam); }
  if (stateParam === "published" || stateParam === "draft") { clauses.push("c.lifecycle_state = ?"); binds.push(stateParam); }

  const items = await all<Row>(env, `
    SELECT DISTINCT c.public_id, c.lifecycle_state,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'ar' AND label_type = 'preferred') AS ar,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'en' AND label_type = 'preferred') AS en,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang = 'fr' AND label_type = 'preferred') AS fr,
      m.lang AS matched_lang, m.text AS matched_text, m.label_type AS matched_type
    FROM concepts c JOIN labels m ON m.concept_id = c.id
    WHERE m.text_normalized LIKE ? ${isLanguage(langParam) ? "AND m.lang = ?" : ""}
      ${stateParam === "published" || stateParam === "draft" ? "AND c.lifecycle_state = ?" : ""}
    ORDER BY (m.label_type = 'preferred') DESC, c.public_id LIMIT 12`,
    like, ...(isLanguage(langParam) ? [langParam] : []), ...(stateParam === "published" || stateParam === "draft" ? [stateParam] : []));

  let suggestions: Row[] = [];
  if (!items.length) {
    const core = norm.replace(/\s+/g, "").slice(0, 12);
    if (core.length >= 2) {
      suggestions = await all<Row>(env, `
        SELECT DISTINCT c.public_id, c.lifecycle_state,
          (SELECT text FROM labels WHERE concept_id = c.id AND lang='ar' AND label_type='preferred') AS ar,
          (SELECT text FROM labels WHERE concept_id = c.id AND lang='en' AND label_type='preferred') AS en,
          (SELECT text FROM labels WHERE concept_id = c.id AND lang='fr' AND label_type='preferred') AS fr,
          m.text AS matched_text, m.lang AS matched_lang
        FROM concepts c JOIN labels m ON m.concept_id = c.id
        WHERE m.text_normalized LIKE ? OR m.text_normalized LIKE ?
        ORDER BY (m.label_type='preferred') DESC, c.public_id LIMIT 5`,
        `%${core.slice(0, 3)}%`, `%${core.slice(0, Math.max(2, core.length - 1))}%`);
    }
  }
  return new Response(JSON.stringify({ query: q, items, suggestions }), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=30" }
  });
}

export async function previewPathApi(env: Env, url: URL): Promise<Response> {
  const from = url.searchParams.get("from") ?? "";
  const langParam = url.searchParams.get("lang");
  const lang: Language = isLanguage(langParam) ? langParam : "ar";
  const langSuffix = lang === "ar" ? "" : "?lang=" + lang;
  if (!/^SAL-CON-[0-9]{6}$/.test(from)) return new Response(JSON.stringify({ nodes: [] }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=30" } });
  const start = await one<Row>(env, "SELECT id FROM concepts WHERE public_id = ?", from);
  if (!start) return new Response(JSON.stringify({ nodes: [] }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=30" } });
  const nodes = await buildDiscoveryPath(env, Number(start.id), { prod: false, lang, base: "/preview/", langSuffix });
  return new Response(JSON.stringify({ nodes }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=30" } });
}

export async function previewDiscoverApi(env: Env, url: URL): Promise<Response> {
  const from = url.searchParams.get("from") ?? "";
  const langParam = url.searchParams.get("lang");
  const lang: Language = isLanguage(langParam) ? langParam : "ar";
  const langSuffix = lang === "ar" ? "" : "?lang=" + lang;
  let pick: Row | null = null;
  if (/^SAL-CON-[0-9]{6}$/.test(from)) {
    const start = await one<Row>(env, "SELECT id FROM concepts WHERE public_id = ?", from);
    if (start) {
      const ns = await neighboursOf(env, Number(start.id), false, 20);
      if (ns.length) {
        const c = ns[Math.floor(Math.random() * ns.length)]!;
        const row = await one<Row>(env, "SELECT public_id, canonical_url FROM concepts WHERE id = ?", c.other_id);
        if (row) { pick = { public_id: row.public_id, canonical_url: row.canonical_url, rel: c.rel, ar: c.other_ar, en: c.other_en }; }
      }
    }
  }
  if (!pick) {
    pick = await one<Row>(env, "SELECT public_id, canonical_url, (SELECT text FROM labels WHERE concept_id = concepts.id AND lang='ar' AND label_type='preferred' LIMIT 1) AS ar, (SELECT text FROM labels WHERE concept_id = concepts.id AND lang='en' AND label_type='preferred' LIMIT 1) AS en, 'random' AS rel FROM concepts ORDER BY RANDOM() LIMIT 1");
  }
  const href = pick ? `/preview/c/${String(pick.public_id)}${langSuffix}` : "";
  const label = pick ? String((lang === "en" ? pick.en : pick.ar) ?? pick.ar ?? pick.public_id ?? "") : "";
  return new Response(JSON.stringify({ concept: pick ? { public_id: pick.public_id, href, label, rel: pick.rel } : null }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store" } });
}

export async function previewSourceConceptsApi(env: Env, url: URL): Promise<Response> {
  const ref = url.searchParams.get("ref") ?? "";
  const langParam = url.searchParams.get("lang");
  const lang: Language = isLanguage(langParam) ? langParam : "ar";
  const langSuffix = lang === "ar" ? "" : "?lang=" + lang;
  if (!/^SAL-SRC-[0-9]{6}$/.test(ref)) return new Response(JSON.stringify({ items: [], source: null }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=30" } });
  const source = await one<Row>(env, "SELECT public_id, title, source_type FROM sources WHERE public_id = ?", ref);
  if (!source) return new Response(JSON.stringify({ items: [], source: null }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=30" } });
  const items = await all<Row>(env, `
    SELECT DISTINCT c.public_id, c.lifecycle_state,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang='ar' AND label_type='preferred') AS ar,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang='en' AND label_type='preferred') AS en,
      (SELECT text FROM labels WHERE concept_id = c.id AND lang='fr' AND label_type='preferred') AS fr
    FROM statement_evidence se JOIN statements st ON st.id = se.statement_id JOIN sources s ON s.id = se.source_id JOIN concepts c ON c.id = st.concept_id
    WHERE s.public_id = ? ORDER BY c.public_id LIMIT 40`, ref);
  const kind = sourceKind(lang, source.source_type);
  return new Response(JSON.stringify({ source: { public_id: source.public_id, title: source.title, type: source.source_type, kind: kind.key, label: kind.label }, items: items.map((r) => ({ public_id: r.public_id, lifecycle_state: r.lifecycle_state, ar: r.ar, en: r.en, fr: r.fr, href: `/preview/c/${String(r.public_id)}${langSuffix}` })) }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=30" } });
}

export async function previewConceptPage(request: Request, env: Env, url: URL, publicId: string): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed();
  const lang: Language = siteLanguage(request, url);
  const theme = siteTheme(request);
  const headers: Record<string, string> = {};
  if (isLanguage(url.searchParams.get("lang"))) headers["set-cookie"] = languageCookieHeader(lang);
  const langSuffix = lang === "ar" ? "" : `?lang=${lang}`;

  const concept = /^SAL-CON-[0-9]{6}$/.test(publicId)
    ? await one<Row>(env, `SELECT id, public_id, canonical_url, page_title, concept_class, lifecycle_state, scope, updated_at FROM concepts WHERE public_id = ?`, publicId)
    : null;

  if (!concept) {
    const body = `<div class="pv-wrap"><section class="pv-card pv-notfound">${warraqSvg(lang, "path")}<h1>${esc(s(lang, "notFound"))}</h1><p><a class="pv-btn" href="/preview/${lang === "ar" ? "" : "?lang=" + lang}">${esc(s(lang, "deskTitle"))}</a></p></section></div>`;
    const response = html(shell(lang, theme, s(lang, "notFound"), body, "", "preview", "", "/preview"), 404, headers);
    return request.method === "HEAD" ? new Response(null, response) : response;
  }

  const labels = await all<Row>(env, `SELECT lang, label_type, text FROM labels WHERE concept_id = ? ORDER BY lang, label_type, text`, concept.id);
  const statements = await all<Row>(env, `
    SELECT s.id, s.lang, s.statement_type, s.authorship_type, s.text, s.status, s.reviewed_at,
      ra.agent_type AS reviewer_agent_type
    FROM statements s LEFT JOIN agents ra ON ra.id = s.reviewed_by_agent_id WHERE s.concept_id = ?
    ORDER BY CASE s.lang WHEN 'ar' THEN 0 WHEN 'en' THEN 1 ELSE 2 END, s.statement_type, s.id`, concept.id);
  const editorial = await one<Row>(env, `SELECT terminological_status, translation_review_status, classification_review_status, source_release FROM concept_editorial_metadata WHERE concept_id = ?`, concept.id);
  const identifiers = await all<Row>(env, `SELECT scheme, identifier, external_key FROM concept_identifiers WHERE concept_id = ?`, concept.id);
  const relations = await all<Row>(env, `
    SELECT r.relation_type, r.status,
      CASE WHEN r.from_concept_id = ? THEN 'outgoing' ELSE 'incoming' END AS direction,
      other.public_id AS other_id, other.lifecycle_state AS other_state,
      (SELECT text FROM labels WHERE concept_id = other.id AND lang = 'ar' AND label_type = 'preferred') AS other_ar,
      (SELECT text FROM labels WHERE concept_id = other.id AND lang = 'en' AND label_type = 'preferred') AS other_en
    FROM relations r
    JOIN concepts other ON other.id = CASE WHEN r.from_concept_id = ? THEN r.to_concept_id ELSE r.from_concept_id END
    WHERE r.from_concept_id = ? OR r.to_concept_id = ?
    ORDER BY r.relation_type, other.public_id LIMIT 200`, concept.id, concept.id, concept.id, concept.id);

  const pathNodes = await buildDiscoveryPath(env, Number(concept.id), { prod: false, lang, base: "/preview/", langSuffix });
  const currentIdx = pathNodes.findIndex((n) => n.publicId === String(concept.public_id));
  // Evidence footnotes: number sources in order of first appearance.
  const evidence = statements.length ? await all<Row>(env, `
    SELECT se.statement_id, se.locator, se.evidence_type, se.evidence_role,
      src.public_id AS src_id, src.title AS src_title, src.year AS src_year, src.source_type AS src_type
    FROM statement_evidence se JOIN sources src ON src.id = se.source_id
    WHERE se.statement_id IN (${statements.map(() => "?").join(",")})
    ORDER BY se.id`, ...statements.map((st) => st.id)) : [];
  const footnoteIndex = new Map<string, number>();
  const footnotes: Row[] = [];
  for (const ev of evidence) {
    const key = String(ev.src_id);
    if (!footnoteIndex.has(key)) { footnoteIndex.set(key, footnotes.length + 1); footnotes.push(ev); }
  }
  const marksFor = (statementId: unknown) => evidence
    .filter((e) => String(e.statement_id) === String(statementId))
    .map((e) => footnoteIndex.get(String(e.src_id)))
    .filter(Boolean) as number[];

  const titleText = prefLabel(Number(concept.id), labels, lang) || prefLabel(Number(concept.id), labels, "ar") || String(concept.page_title);
  const byLang = (rows: Row[], field: string) => LANGS.filter((l) => rows.some((r) => r.lang === l)).map((l) => rows.filter((r) => r.lang === l));

  const labelsByLang = byLang(labels, "lang").map((rows) => {
    const l = String(rows[0]?.lang ?? "ar");
    return `<section class="pv-lang-block" lang="${esc(l)}" dir="${l === "ar" ? "rtl" : "ltr"}">
      <h3>${esc(languageName(l, lang))}</h3>
      <ul>${rows.map((r) => `<li><span class="pv-label-type">${esc(String(r.label_type) === "preferred" ? s(lang, "preferredLabel") : s(lang, "altLabel"))}</span> ${esc(r.text)}</li>`).join("")}</ul>
    </section>`;
  }).join("");

  const definitionRows = statements.filter((r) => String(r.statement_type) === "definition");
  const noteRows = statements.filter((r) => String(r.statement_type) !== "definition");
  const originChip = (authorship: unknown) => `<span class="pv-origin-chip${String(authorship) === "ai_draft" ? " is-ai" : ""}">${esc(authorshipLabel(lang, authorship))}</span>`;
  const defByLang = byLang(definitionRows, "lang").map((rows) => {
    const l = String(rows[0]?.lang ?? "ar");
    return `<section class="pv-def-block" lang="${esc(l)}" dir="${l === "ar" ? "rtl" : "ltr"}">
      <p class="pv-def-lang">${esc(languageName(l, lang))}</p>
      ${rows.map((r) => `<p class="pv-definition">${esc(r.text)} ${originChip(r.authorship_type)}${marksFor(r.id).map((n) => `<sup><a href="#fn-${n}" id="fnref-${n}-${esc(r.id)}">[${n}]</a></sup>`).join(" ")}</p>`).join("")}
    </section>`;
  }).join("");
  const definitionHtml = definitionRows.length ? `<section class="pv-def" aria-labelledby="pv-def-title">
    <p class="pv-sec-label" id="pv-def-title">${esc(s(lang, "definitionWord"))}</p>
    ${defByLang}
  </section>` : "";
  const notesHtml = noteRows.length ? `<div class="pv-cat-row"><span class="pv-cat-key">${esc(s(lang, "scopeNote"))}</span><div class="pv-cat-val">${byLang(noteRows, "lang").map((rows) => {
    const l = String(rows[0]?.lang ?? "ar");
    return `<section class="pv-def-block" lang="${esc(l)}" dir="${l === "ar" ? "rtl" : "ltr"}"><p class="pv-def-lang">${esc(languageName(l, lang))}</p>${rows.map((r) => `<p class="pv-note">${esc(r.text)} ${originChip(r.authorship_type)}${marksFor(r.id).map((n) => `<sup><a href="#fn-${n}" id="fnref-${n}-${esc(r.id)}">[${n}]</a></sup>`).join(" ")}</p>`).join("")}</section>`;
  }).join("")}</div></div>` : "";

  const relationsHtml = relations.length ? `<div class="pv-cat-rel">
    ${relationSketch(lang, titleText, relations.slice(0, 5).map((r) => ({ href: `/preview/c/${String(r.other_id)}${langSuffix}`, label: String(r[lang] === "ar" ? r.other_ar : r.other_en ?? r.other_ar ?? r.other_id), type: String(r.relation_type) })))}
    <div class="pv-rel-groups">${groupRelationsHtml(lang, relations, (r) => String(r.relation_type), (r) => `<li><a href="/preview/c/${esc(r.other_id)}${langSuffix}">${esc(String(r[lang] === "ar" ? r.other_ar : r.other_en ?? r.other_ar ?? r.other_id))}</a> <span class="pv-meta">${esc(r.other_id)}</span> ${stateBadge(lang, String(r.other_state))}</li>`)}</div>
  </div>` : `<p class="pv-hint">—</p>`;

  const usedByMap = new Map<string, number>();
  if (footnotes.length) {
    const ub = await all<Row>(env, `
      SELECT s.public_id AS sid, COUNT(DISTINCT st.concept_id) AS n
      FROM statement_evidence se JOIN statements st ON st.id = se.statement_id JOIN sources s ON s.id = se.source_id
      WHERE s.public_id IN (${footnotes.map(() => "?").join(",")})
      GROUP BY s.public_id`, ...footnotes.map((f) => f.src_id));
    for (const u of ub) usedByMap.set(String(u.sid), Number(u.n ?? 0));
  }
  const footnotesHtml = footnotes.length ? `<ol class="pv-footnotes manuscript-margin">
    ${footnotes.map((f, i) => { const k = sourceKind(lang, (f as Row).src_type ?? ""); const n = usedByMap.get(String(f.src_id)) ?? 0; return `<li id="fn-${i + 1}"><a href="#fnref-${i + 1}-${esc(statements[0]?.id ?? "")}">↑</a>
      <strong>${esc(f.src_title)}</strong> <span class="pv-ref-badge" data-kind="${esc(k.key)}">${esc(k.label)}</span>${n > 0 ? ` <a class="pv-used-by" href="/api/preview/source-concepts?ref=${esc(f.src_id)}&lang=${esc(lang)}" data-pv-ref="${esc(f.src_id)}">${esc(s(lang, "usedBy"))} ${esc(n)} ${esc(s(lang, "conceptsWord"))}</a>` : ""} <a class="pv-source-open" href="/sources/${esc(f.src_id)}${langSuffix}">${esc(s(lang, "openSource"))} ${esc(f.src_id)}</a> <span class="pv-meta">${esc(f.src_id)}${f.src_year ? " · " + esc(f.src_year) : ""}</span>
      ${f.locator ? `<span class="pv-locator">${esc(f.locator)}</span>` : ""}</li>`; }).join("")}
  </ol><div class="pv-ref-list" id="pv-ref-list" hidden></div>` : "";

  const body = `<div class="pv-wrap pv-page-in pv-concept">
    <p class="pv-crumb"><a href="/preview/${lang === "ar" ? "" : "?lang=" + lang}">${esc(s(lang, "deskTitle"))}</a> / <span>${esc(concept.public_id)}</span></p>
    <header class="pv-concept-head">
      <h1>${esc(titleText)}</h1>
      <p class="pv-trilingual">
        ${LANGS.map((l) => `<span lang="${l}">${esc(prefLabel(Number(concept.id), labels, l))}</span>`).filter((x) => !x.includes("></span>")).join(" · ")}
      </p>
      <p class="pv-meta">${esc(concept.public_id)} · ${esc(conceptClassLabel(lang, concept.concept_class))} · ${esc(scopeLabel(lang, concept.scope))} · ${stateBadge(lang, String(concept.lifecycle_state))}</p>
      ${trustIndicatorsHtml(lang, String(concept.lifecycle_state) === "published" ? "published" : "draft", statements)}
    </header>

    ${definitionHtml}

    <div class="pv-cat-row"><span class="pv-cat-key">${esc(s(lang, "labelsSection"))}</span><div class="pv-cat-val">${labelsByLang}</div></div>

    ${notesHtml}

    <div class="pv-cat-row"><span class="pv-cat-key">${esc(s(lang, "scopeRow"))}</span><div class="pv-cat-val"><p class="pv-cat-scope">${esc(scopeLabel(lang, concept.scope))}</p>${editorial ? `<p class="pv-meta">${esc(s(lang, "maturity"))}: ${esc(editorial.terminological_status)} · ${esc(editorial.translation_review_status)} · ${esc(editorial.classification_review_status)}${editorial.source_release ? " · " + esc(editorial.source_release) : ""}</p>` : ""}</div></div>

    <div class="pv-cat-row"><span class="pv-cat-key">${esc(s(lang, "relations"))} (${relations.length})</span><div class="pv-cat-val">${relationsHtml}</div></div>

    <div class="pv-cat-row"><span class="pv-cat-key">${esc(s(lang, "sources"))} (${footnotes.length})</span><div class="pv-cat-val">
      <p class="pv-hint">${esc(s(lang, "sourcesRefs"))} · ${esc(concept.canonical_url ?? "")} · ${esc(concept.updated_at ?? "")}</p>
      ${footnotesHtml || `<p class="pv-hint">—</p>`}
    </div></div>

    ${identifiers.length ? `<div class="pv-cat-row"><span class="pv-cat-key">${esc(s(lang, "identifiers"))}</span><div class="pv-cat-val"><ul class="pv-ids">${identifiers.map((i) => `<li><code dir="ltr">${esc(i.external_key)}</code> <span class="pv-meta">${esc(i.scheme)}:${esc(i.identifier)}</span></li>`).join("")}</ul></div></div>` : ""}

    <div class="pv-cat-row"><span class="pv-cat-key">${esc(s(lang, "discoveryPath"))}</span><div class="pv-cat-val">
      <p class="pv-concept-actions"><button type="button" class="pv-btn-ghost" data-pv-save data-pv-id="${esc(concept.public_id)}" data-pv-title="${esc(titleText)}" data-pv-url="/preview/c/${esc(concept.public_id)}">${esc(s(lang, "saveMine"))}</button>
      <button type="button" class="pv-btn" data-pv-discover data-pv-from="${esc(concept.public_id)}">${esc(s(lang, "discoverNearby"))}</button></p>
      <p class="pv-hint">${esc(s(lang, "pathHint"))}</p>
      ${discoveryPathHtml(lang, pathNodes, currentIdx >= 0 ? currentIdx : 0)}
    </div></div>
  </div>`;

  const response = html(shell(lang, theme, `${titleText} — ${concept.public_id}`, body, "", "preview", "", `/preview/c/${publicId}`), 200, headers);
  return request.method === "HEAD" ? new Response(null, response) : response;
}
