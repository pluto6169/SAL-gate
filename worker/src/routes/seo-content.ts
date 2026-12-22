// Three genuine reference articles for researchers. Arabic is complete and
// primary; English and French are concise translations. All links point to
// real SAL Gate tools, never to a "coming soon" placeholder.
import { currentUser } from "../lib/accounts";
import { siteLanguage, siteTheme, type Language } from "../lib/i18n";
import { absolute, breadcrumbSchema, faqPageSchema, jsonLdScript, pathForLang, seoCopy, SITE_URL, type SeoPageKey } from "../lib/seo";
import { shell } from "./preview";
import { EXTRA_ARTICLES } from "./seo-guides";
import type { Env } from "../types";

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (c) => c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&#039;");
}

export interface Article {
  key: SeoPageKey;
  eyebrow: Record<Language, string>;
  title: Record<Language, string>;
  intro: Record<Language, string>;
  sections: Array<{
    heading: Record<Language, string>;
    body: Record<Language, string[]>;
  }>;
  steps?: Array<Record<Language, string>>;
  examples?: Array<{ text: Record<Language, string>; note: Record<Language, string> }>;
  faq?: Array<{ q: Record<Language, string>; a: Record<Language, string> }>;
  related: Array<{ href: string; label: Record<Language, string> }>;
}

const BASE_ARTICLES: Record<string, Article> = {
  "/guide/arabic-research-assistant": {
    key: "guide-assistant",
    eyebrow: { ar: "دليل الباحث", en: "Researcher guide", fr: "Guide du chercheur" },
    title: {
      ar: "مساعد بحث علمي عربي: هيباتيا والبحث في SAL Gate",
      en: "An Arabic academic research assistant: Hypatia and SAL Gate search",
      fr: "Un assistant de recherche arabe : Hypatie et la recherche SAL Gate"
    },
    intro: {
      ar: "يمكن للباحث العربي أن يبدأ عمله بكلمة واحدة لا بفكرة غامضة. SAL Gate يحوّل تلك الكلمة إلى مفهوم له تعريف، وعلاقات، ومصادر، ثم يتيح له أن يسأل هيباتيا سؤالًا أعمق. هذا الدليل يشرح التسلسل العملي من البحث إلى الإجابة الموثّقة دون أن يفترق الباحث عن المصدر.",
      en: "An Arabic researcher can begin with a single term rather than a vague idea. SAL Gate turns that term into a concept with a definition, relations and sources, then lets the researcher ask Hypatia a deeper question. This guide explains the practical sequence from search to a sourced answer.",
      fr: "Un chercheur arabe peut partir d’un seul terme. SAL Gate le transforme en concept avec définition, relations et sources, puis permet d’interroger Hypatie. Ce guide explique la suite pratique de la recherche à une réponse sourcée."
    },
    sections: [
      {
        heading: { ar: "ابدأ من القاموس", en: "Start from the glossary", fr: "Commencer par le glossaire" },
        body: {
          ar: [
            "افتح /glossary واكتب التسمية التي تعرفها، مثل «الفهرسة» أو «البيانات الوصفية». القاموس يبحث بالتسميات المفضّلة والبديلة في العربية والإنجليزية والفرنسية، لذلك لا تحتاج إلى معرفة المصطلح الإنجليزي قبل أن تبدأ. صفحة المفهوم تعرض التعريف أولًا، ثم التسميات بلغاتها، ثم العلاقات الأوسع والأضيق، ثم المصادر.",
            "اقرأ التعريف بوصفه نقطة انطلاق لا حكمًا نهائيًا. إذا كان المفهوم مرتبطًا بمصدر، افتح صفحة /sources المرتبطة وتحقق من سنة النشر والجهة والرابط. هذه العادة البسيطة تمنع خلط تعريف حديث بمرجع قديم.",
            "عند البحث، جرّب التسمية العربية أولًا، ثم جرّب مرادفها الإنجليزي إن لم تجد نتيجة. يساعدك /lingua على مقارنة التسميات الثلاث جنبًا إلى جنب، ويُظهر لك أي لغة ناقصة. إذا ظهر أكثر من مفهوم قريب، اقرأ التعريفين معًا قبل اختيار أحدهما؛ فالتشابه في اللفظ لا يعني تطابق المعنى. دوّن رقم المفهوم SAL-CON الموجود في أعلى الصفحة، لأنه الرابط الثابت الذي يعود إليه الطالب والمراجع."
          ],
          en: [
            "Open /glossary and type the term you already know, such as cataloging or metadata. The glossary searches preferred and alternative labels in Arabic, English and French, so you do not need the English term before you start. The concept page shows the definition first, then labels, relations and sources.",
            "Read the definition as a starting point, not a final judgement. When a concept has a source, open its /sources page and check the year, organisation and link."
          ],
          fr: [
            "Ouvrez /glossary et saisissez le terme connu, comme catalogage ou métadonnées. Le glossaire cherche les libellés préférés et alternatifs en arabe, en anglais et en français.",
            "Lisez la définition comme un point de départ. Lorsqu’une source est liée, ouvrez la page /sources et vérifiez l’année, l’organisation et le lien."
          ]
        }
      },
      {
        heading: { ar: "اسأل هيباتيا بصياغة بحثية", en: "Ask Hypatia a research-shaped question", fr: "Poser une question de recherche à Hypatie" },
        body: {
          ar: [
            "انتقل إلى /assistant واسأل مثلًا: «ما الفرق بين الفهرسة الوصفية والفهرسة الموضوعية؟» أو «كيف أستخدم مخطط PRISMA في مراجعة منهجية؟». الصياغة الجيدة تحدد المفهوم والغرض معًا. هيباتيا تجيب من المفاهيم والمصادر المنشورة في SAL Gate، وتعرض روابط تستطيع فتحها للتحقق.",
            "إن جاءت الإجابة عامة، أعد السؤال بكلمة من القاموس. إن لم تجد إجابة مدعومة، فالصياغة الصحيحة هي أن تقول إن المصدر غير متوفر، لا أن تُختلق إجابة. هذا هو الفرق بين مساعد بحثي ومولّد نصوص.",
            "اكتب السؤال في ثلاثة أجزاء: المفهوم، والعلاقة التي تريد فهمها، والغرض من البحث. مثلًا: «كيف ترتبط الفهرسة الموضوعية باسترجاع المعلومات في دراسة ميدانية واحدة؟» سؤال بهذا الشكل يساعد هيباتيا على اختيار المصادر المناسبة، ويجعل الإجابة قابلة للتحقق. بعد كل إجابة، افتح الرابط المرفق وقارنه بالنص المذكور؛ إن اختلفا، اعتمد المصدر الأصلي وسجّل ملاحظتك. لا تستخدم الإجابة بوصفها مرجعًا مستقلًا؛ استخدمها خريطةً تصل بها إلى المصدر الذي تقتبس منه."
          ],
          en: [
            "Go to /assistant and ask, for example, “What is the difference between descriptive and subject cataloging?” A good question names both the concept and the purpose. Hypatia answers from published SAL Gate concepts and sources and shows links you can open.",
            "If the answer is broad, repeat the question with a term from the glossary. If no supported answer exists, the honest result is to say that the source is unavailable."
          ],
          fr: [
            "Allez sur /assistant et demandez, par exemple, « Quelle est la différence entre catalogage descriptif et catalogage thématique ? » Une bonne question nomme le concept et l’objectif. Hypatie répond à partir des concepts et sources publiés.",
            "Si la réponse reste générale, reformulez avec un terme du glossaire. Si aucune source ne répond, il faut le dire plutôt que d’inventer."
          ]
        }
      },
      {
        heading: { ar: "من المفهوم إلى خطة بحث", en: "From concept to a research plan", fr: "Du concept au plan de recherche" },
        body: {
          ar: [
            "بعد أن تقرأ المفهوم ومصادره، افتح /compass. البوصلة تبني مسارًا من خمس خطوات من موضوعك إلى المفاهيم والعلاقات والوسوم والمصادر. استخدم المسار بوصفه خريطة عمل: ما المفهوم المركزي؟ ما العلاقات التي تستحق الفحص؟ أي مصدر يمثل نقطة الدخول الأفضل؟",
            "ثم افتح /research إذا أردت مراجعة منهجية. هناك تستطيع تشغيل عمليات بحث متعددة، وفرز الدراسات، وتسجيل أسباب الاستبعاد. لا تنتقل إلى الكتابة قبل أن يكون لديك سجل واضح للقرارات.",
            "دوّن في ورقة عمل صغيرة أربعة أعمدة: المفهوم، والسؤال، والمصدر، والقرار. هذا السجل يحميك من فقدان سبب اختيارك بعد أسبوع، ويجعل كتابة قسم المنهجية سهلة. إذا لاحظت أن البحث يعيد الدراسات نفسها، أعد صياغة الاستعلام بكلمة من /lingua بدل توسيع القائمة يدويًا. البحث الجيد ليس من يجمع أكثر عدد من النتائج، بل من يعرف لماذا استبعد ما استبعده."
          ],
          en: [
            "After reading the concept and its sources, open /compass. The compass builds a five-step path from your topic to concepts, relations, tags and sources. Use it as a work map: what is the central concept, which relations deserve inspection, and which source is the best entry point?",
            "Then open /research for a systematic review. You can run searches, screen studies and record exclusion reasons before writing."
          ],
          fr: [
            "Après avoir lu le concept et ses sources, ouvrez /compass. La boussole construit un parcours en cinq étapes. Utilisez-la comme carte de travail : concept central, relations à examiner et meilleure source d’entrée.",
            "Ouvrez ensuite /research pour une revue systématique : recherches, criblage et motifs d’exclusion avant la rédaction."
          ]
        }
      },
      {
        heading: { ar: "قائمة تحقق قصيرة", en: "A short checklist", fr: "Une courte liste de contrôle" },
        body: {
          ar: [
            "١) ابدأ بمصطلح من القاموس. ٢) اقرأ التعريف والتسميات الأخرى. ٣) افتح مصدرًا واحدًا على الأقل وتحقق من الرابط. ٤) اسأل هيباتيا سؤالًا محددًا. ٥) سجّل قرارك في /research إذا كان العمل مراجعة منهجية. ٦) استخدم /library و/sources عند جمع المصادر، و/glossary عند مراجعة المصطلحات.",
            "هذه الخطوات تجعل البحث العربي قابلًا للتتبع: كل إجابة لها مفهوم، وكل مفهوم له مصدر، وكل قرار له سبب.",
            "احتفظ بنسخة من استعلامك الأخير وعدد النتائج وتاريخ البحث داخل مشروع /research. عند كتابة القسم الختامي، تستطيع أن تقول بدقة من أين جاءت المصادر وكيف فرزتها، بدل أن تعتمد على الذاكرة. هذه التفاصيل الصغيرة هي ما يجعل البحث مقبولًا لدى المشرف والمراجع."
          ],
          en: [
            "1) Start with a glossary term. 2) Read the definition and other labels. 3) Open at least one source. 4) Ask Hypatia a specific question. 5) Record decisions in /research for a systematic review. 6) Use /library and /sources when collecting sources.",
            "These steps keep Arabic research traceable: every answer has a concept, every concept has a source, and every decision has a reason."
          ],
          fr: [
            "1) Partez d’un terme du glossaire. 2) Lisez la définition et les autres libellés. 3) Ouvrez au moins une source. 4) Posez une question précise à Hypatie. 5) Consignez les décisions dans /research. 6) Utilisez /library et /sources pour les références.",
            "Ces étapes rendent la recherche arabe traçable : chaque réponse a un concept, chaque concept une source et chaque décision une raison."
          ]
        }
      }
    ],
    faq: [
      {
        q: { ar: "كيف أبدأ بحثًا علميًا بالعربية باستخدام SAL Gate؟", en: "How do I start Arabic academic research with SAL Gate?", fr: "Comment débuter une recherche arabe avec SAL Gate ?" },
        a: { ar: "ابدأ من /search أو من مصطلح في /glossary، ثم افتح المفهوم لتتبع العلاقات والمصادر، واسأل هيباتيا في /assistant بصياغة واضحة.", en: "Start at /search or with a term in /glossary, open the concept to follow relations and sources, then ask Hypatia at /assistant.", fr: "Commencez par /search ou un terme du glossaire, ouvrez le concept, puis interrogez Hypatie." }
      },
      {
        q: { ar: "هل إجابات هيباتيا تستند إلى مصادر؟", en: "Are Hypatia’s answers based on sources?", fr: "Les réponses d’Hypatie sont-elles sourcées ?" },
        a: { ar: "نعم. تجيب هيباتيا من المفاهيم والمصادر المنشورة في SAL Gate، وتعرض روابط تفتحها للتحقق.", en: "Yes. Hypatia answers from published SAL Gate concepts and sources and shows links for verification.", fr: "Oui. Hypatie répond à partir des concepts et sources publiés et affiche des liens vérifiables." }
      }
    ],
    related: [
      { href: "/assistant", label: { ar: "اسأل هيباتيا", en: "Ask Hypatia", fr: "Interroger Hypatie" } },
      { href: "/search", label: { ar: "ابحث في القاموس", en: "Search concepts", fr: "Rechercher" } },
      { href: "/research", label: { ar: "مراجعة منهجية", en: "Systematic review", fr: "Revue systématique" } },
      { href: "/guide/research-assistant", label: { ar: "دليل مساعد البحث", en: "Research assistant guide", fr: "Guide de l’assistant" } },
      { href: "/guide/researcher-tools", label: { ar: "أدوات الباحث", en: "Researcher tools", fr: "Outils du chercheur" } }
    ]
  },
  "/guide/arabic-research-sources": {
    key: "guide-sources",
    eyebrow: { ar: "دليل الباحث", en: "Researcher guide", fr: "Guide du chercheur" },
    title: {
      ar: "مصادر عربية وأجنبية للباحثين في SAL Gate",
      en: "Arabic and international sources for researchers in SAL Gate",
      fr: "Sources arabes et internationales pour les chercheurs SAL Gate"
    },
    intro: {
      ar: "لا يكفي أن يعثر الباحث على رابط. عليه أن يعرف من أصدر المصدر، وما طبيعته، وكيف يرتبط بموضوعه. يجمع SAL Gate مصادر عربية ودولية في قسم واحد، ويصل كل مصدر بمفاهيم القاموس حتى يفهم الباحث لماذا يظهر في نتائجه.",
      en: "Finding a link is not enough. A researcher needs to know who issued a source, what kind of source it is, and how it relates to the topic. SAL Gate gathers Arabic and international sources in one section and links each source to glossary concepts.",
      fr: "Trouver un lien ne suffit pas. Le chercheur doit connaître l’éditeur, le type de source et son lien avec le sujet. SAL Gate réunit les sources arabes et internationales et les relie aux concepts."
    },
    sections: [
      {
        heading: { ar: "ابدأ من قسم المصادر", en: "Start with the sources section", fr: "Commencer par la section Sources" },
        body: {
          ar: [
            "افتح /sources واستخدم البحث والفلاتر. الصفحة تعرض عنوان المصدر وسنة النشر ونوعه والجهة المسؤولة، ثم مفاهيم SAL Gate المرتبطة به. من صفحة المصدر تستطيع فتح الرابط الأصلي والعودة إلى المفاهيم التي استشهدت به.",
            "الفرق بين /sources و/library عملي: /sources هو المدخل التفصيلي للمصدر وبياناته، و/library عرض مكتبة يسهل تصفحها عند بناء قائمة قراءة. استخدم الاثنين معًا: المكتبة للاختيار، وصفحة المصدر للتحقق.",
            "قبل أن تختار مصدرًا، اسأل ثلاثة أسئلة سريعة: هل العنوان يطابق موضوع بحثك، وهل السنة مناسبة لسؤالك، وهل الرابط يفتح فعلًا؟ الإجابة عن هذه الأسئلة في صفحة المصدر توفّر عليك وقتًا طويلًا في القراءة. إن كان المصدر مرتبطًا بمفهوم لا تفهمه، ارجع إلى /glossary واقرأ تعريفه قبل أن تضيف المصدر إلى قائمتك."
          ],
          en: [
            "Open /sources and use the search and filters. The page shows the title, year, type, responsible organisation and related SAL Gate concepts. From the source page you can open the original link and return to concepts that cite it.",
            "The difference between /sources and /library is practical: /sources is the detailed record, while /library is a browsable reading list view."
          ],
          fr: [
            "Ouvrez /sources et utilisez la recherche et les filtres. La page affiche titre, année, type, organisation et concepts associés.",
            "La différence entre /sources et /library est pratique : /sources est la fiche détaillée, /library une vue de lecture."
          ]
        }
      },
      {
        heading: { ar: "أنواع المصادر التي تهم الباحث العربي", en: "Source types that matter to an Arabic researcher", fr: "Types de sources utiles au chercheur arabe" },
        body: {
          ar: [
            "تحدد المعايير مثل ISO 5127 وW3C SKOS المصطلحات والعلاقات. وتصدر منظمات مثل IFLA وUNESCO تقارير السياسات. وتساعد قواعد البيانات مثل DOAJ وOpenAlex وCrossref وOpenAIRE في العثور على مقالات محكّمة. وتكشف فهارس المكتبات الوطنية والجامعية ما نُشر بالعربية. لكل نوع وظيفة مختلفة: المعيار يضبط المعنى، والقاعدة تكشف الإنتاج العلمي، والفهرس يكشف المقتنيات.",
            "عند استخدام مصدر أجنبي لبحث عربي، دوّن كيف ترجمت المصطلح. SAL Gate يعرض التسميات العربية والإنجليزية والفرنسية جنبًا إلى جنب في /lingua، ويمكنك الرجوع إلى المفهوم نفسه لترى الترجمة المعتمدة.",
            "قارن بين المعايير والتقارير من حيث الغرض: المعيار يقول كيف نصف الشيء، والتقرير يقول لماذا نختار وصفًا معينًا في سياق سياساتي. إذا استخدمت معيارًا قديمًا، اذكر سنة إصداره في قائمة المراجع؛ فالمعيار ليس خالدًا، وتحديثه قد يغيّر التسمية المفضّلة. في المقابل، لا تُسقط تقريرًا حديثًا لأنه لا يذكر تعريفًا تقنيًا؛ استخدمه لفهم السياق واترك التعريف للمصدر المتخصص."
          ],
          en: [
            "Standards such as ISO 5127 and W3C SKOS define terms and relations. Organisations such as IFLA and UNESCO publish policy reports. Databases such as DOAJ, OpenAlex, Crossref and OpenAIRE help locate scholarly articles. National and university catalogues reveal Arabic publishing. Each type has a distinct role.",
            "When using a foreign source for Arabic research, record how you translated the term. SAL Gate shows Arabic, English and French labels side by side in /lingua."
          ],
          fr: [
            "Les normes comme ISO 5127 et W3C SKOS définissent termes et relations. IFLA et UNESCO publient des rapports. DOAJ, OpenAlex, Crossref et OpenAIRE aident à trouver des articles. Les catalogues révèlent la production arabe.",
            "Avec une source étrangère, notez votre traduction. SAL Gate affiche les libellés arabe, anglais et français dans /lingua."
          ]
        }
      },
      {
        heading: { ar: "من المصدر إلى المراجعة المنهجية", en: "From a source to a systematic review", fr: "De la source à la revue systématique" },
        body: {
          ar: [
            "إذا كان بحثك مراجعة منهجية، فلا تكتفِ بإضافة المصادر إلى قائمة القراءة. افتح /research وشغّل البحث، ثم فرز الدراسات. سجّل المكرر وغير ذي الصلة والنص الذي يحتاج قراءة كاملة. هذه الأرقام هي التي يبني منها مخطط PRISMA، وهي أرقام فعلية من مشروعك لا أرقام تقديرية.",
            "عند تعذر الوصول إلى مصدر، اذكر ذلك بوضوح في السجل. المصادر المفتوحة أفضل للتحقق، لكن لا ترفع مصدرًا مغلقًا من بحثك فقط لأن رابطه لا يعمل؛ سجّل العائق وواصل البحث عن بديل موثّق.",
            "اجعل لكل مصدر رقمًا ثابتًا في دفترك، واربط به أرقام المفاهيم التي استخدمتها معه. بهذه الطريقة يستطيع القارئ أن يعيد مسارك من المفهوم إلى المصدر ثم إلى القرار. في /research يمكنك تسجيل هذا الترابط داخل المشروع، وستبقى الأرقام كما هي حتى لو تغيّر ترتيب النتائج في بحث لاحق."
          ],
          en: [
            "For a systematic review, do not stop at a reading list. Open /research, run the search, then screen studies. Record duplicates, irrelevant records and full-text requests. Those numbers feed the PRISMA flow and come from your project, not estimates.",
            "When a source cannot be reached, record that clearly. Open sources are easier to verify, but do not silently drop a relevant closed source because a link failed."
          ],
          fr: [
            "Pour une revue systématique, ouvrez /research, lancez la recherche puis criblez les études. Notez doublons, hors sujet et textes intégraux. Ces chiffres alimentent PRISMA.",
            "Si une source est inaccessible, consignez-le clairement plutôt que de la supprimer silencieusement."
          ]
        }
      },
      {
        heading: { ar: "كيف تقرأ نتيجة البحث في SAL Gate", en: "How to read a SAL Gate search result", fr: "Comment lire un résultat SAL Gate" },
        body: {
          ar: [
            "يعرض البحث في /search المفهوم والتسمية التي طابقت استعلامك ولغة المطابقة. افتح المفهوم ولا تكتفِ بالمقتطف، لأن المقتطف قد يُظهر كلمة بلا سياقها. ثم انظر إلى المصادر والعلاقات: إن كانت المصادر قديمة أو غائبة، فاعتمد التعريف بوصفه مدخلًا وواصل التحقق في قاعدة بيانات متخصصة.",
            "الهدف ليس أن تحل المنصة محل قاعدة بيانات أكبر، بل أن تمنحك نقطة انطلاق عربية موثّقة وخريطة مفاهيم تساعدك على صياغة البحث بلغة سليمة.",
            "عندما تجد نتيجة مفيدة، انسخ رابط المفهوم الدائم وضعه في ملاحظاتك، ثم اكتب بجواره جملة واحدة تشرح سبب اختياره. بعد أسبوع ستقرأ الجملة فتتذكر السياق كاملًا. إن احتجت إلى توسيع البحث، استخدم /lingua لترجمة الكلمة إلى الإنجليزية أو الفرنسية وأعد البحث في /search؛ غالبًا ستظهر مصادر لم تكن لتظهر لو بقيت في لغة واحدة."
          ],
          en: [
            "A /search result shows the concept, the matched label and the match language. Open the concept instead of relying on the snippet, which may show a word without context. Then inspect sources and relations.",
            "The platform does not replace a larger database; it gives you a trustworthy Arabic starting point and a concept map for better search wording."
          ],
          fr: [
            "Un résultat /search affiche le concept, le libellé correspondant et la langue. Ouvrez la fiche plutôt que de vous fier à l’extrait.",
            "La plateforme ne remplace pas une grande base : elle offre un point de départ arabe fiable et une carte conceptuelle."
          ]
        }
      }
    ],
    related: [
      { href: "/sources", label: { ar: "المصادر", en: "Sources", fr: "Sources" } },
      { href: "/library", label: { ar: "المكتبة", en: "Library", fr: "Bibliothèque" } },
      { href: "/guide/apa-citation", label: { ar: "دليل APA", en: "APA guide", fr: "Guide APA" } },
      { href: "/guide/arabic-databases", label: { ar: "قواعد بيانات عربية", en: "Arabic databases", fr: "Bases de données arabes" } },
      { href: "/guide/source-management-citations", label: { ar: "إدارة المصادر والاستشهادات", en: "Source management", fr: "Gestion des sources" } }
    ]
  },
  "/guide/apa-citation": {
    key: "guide-apa",
    eyebrow: { ar: "دليل الباحث", en: "Researcher guide", fr: "Guide du chercheur" },
    title: {
      ar: "الاستشهاد المرجعي ودليل APA للباحث العربي",
      en: "Referencing and the APA guide for Arabic researchers",
      fr: "Citation bibliographique et guide APA pour les chercheurs arabes"
    },
    intro: {
      ar: "الاستشهاد ليس زينة في نهاية البحث؛ هو الأداة التي تسمح للقارئ بالعودة إلى الدليل. دليل APA 7 هو أحد أكثر الأنظمة استخدامًا في العلوم الاجتماعية والتعليم والمكتبات. يشرح هذا الدليل كيف تنسّق مرجعًا بوضوح، وكيف تتعامل مع المصادر الإلكترونية، وكيف تستخدم أدوات SAL Gate لتوليد الصيغ المختلفة دون اختلاق بيانات.",
      en: "Referencing is not decoration at the end of a paper; it is the tool that lets a reader return to the evidence. APA 7 is widely used in social science, education and library studies. This guide explains how to format a reference clearly and how to use SAL Gate tools without inventing data.",
      fr: "La citation n’est pas un ornement : elle permet de revenir à la preuve. APA 7 est largement utilisé en sciences sociales, en éducation et en bibliothéconomie. Ce guide explique la mise en forme et l’usage des outils SAL Gate."
    },
    sections: [
      {
        heading: { ar: "مكوّنات المرجع", en: "Parts of a reference", fr: "Éléments d’une référence" },
        body: {
          ar: [
            "يتكوّن مرجع APA من المؤلف والسنة والعنوان والمصدر والمعرف مثل DOI أو الرابط. الترتيب مهم: المؤلف، ثم السنة بين قوسين، ثم العنوان، ثم اسم المصدر، ثم الرابط. إذا غابت السنة فلا تخترع تاريخًا؛ اكتب عبارة «دون تاريخ» بلغة البحث كما تفعل SAL Gate في أدوات الاستشهاد.",
            "في المقالات، يظهر عنوان المقال ثم اسم الدورية والمجلد والعدد وصفحات النطاق. في الكتب، يظهر عنوان الكتاب ثم دار النشر. في المصادر الإلكترونية، يظهر اسم الجهة أو المؤلف ثم السنة ثم العنوان ثم الرابط وتاريخ الوصول عند الحاجة.",
            "انتبه إلى الفرق بين العنوان والدورية: عنوان المقال يوضع كما هو، واسم الدورية يُكتب كاملًا دون اختصار في قائمة المراجع. الأرقام لا تُضاف من فراغ؛ إن لم تجد المجلد أو الصفحات في سجل /sources، اتركها واكتب ما توفّر فقط. الغموض المعلن أفضل من رقم متخيّل يبدو دقيقًا."
          ],
          en: [
            "An APA reference includes author, year, title, source and an identifier such as a DOI or URL. The order matters. If the year is missing, do not invent one; use the language’s no-date marker, as SAL Gate does.",
            "For articles, give the article title, journal, volume, issue and page range. For books, give the title and publisher. For web sources, give the author or organisation, year, title, URL and access date when needed."
          ],
          fr: [
            "Une référence APA comprend auteur, année, titre, source et identifiant. Si l’année manque, n’en inventez pas une.",
            "Pour un article : titre, revue, volume, numéro et pages. Pour un livre : titre et éditeur. Pour une source web : auteur, année, titre, URL et date de consultation."
          ]
        }
      },
      {
        heading: { ar: "أمثلة عملية", en: "Practical examples", fr: "Exemples pratiques" },
        body: {
          ar: [
            "كتاب: المؤلف، السنة. العنوان. الناشر. مقالة: المؤلف، السنة. عنوان المقالة. اسم الدورية، المجلد(العدد)، الصفحات. معيار أو وثيقة مؤسسية: الجهة، السنة. عنوان الوثيقة. الرابط. هذه الأمثلة قوالب، وليست مراجع حقيقية؛ املأها فقط ببيانات مصدر فعلي من صفحة /sources." ,
            "إن استخدمت تعريفًا من SAL Gate، استشهد بالمفهوم أو المصدر الأصلي لا بالصفحة وحدها إذا كان المصدر الأصلي متاحًا. الهدف هو أن يصل القارئ إلى الدليل، لا إلى وسيط فقط.",
            "عمليًا، افتح صفحة /sources وابحث عن المصدر الذي ذكرته، ثم انسخ بياناته كما هي: الاسم، والسنة، والعنوان، والرابط. لا تغيّر ترتيب المؤلفين تسهيلًا للقراءة، ولا تضيف ناشرًا لم يرد في السجل. إذا احتجت إلى صيغة مختصرة للعربية، استخدم زر الاستشهاد في صفحة المفهوم، ثم راجع النتيجة يدويًا قبل إدراجها في بحثك."
          ],
          en: [
            "Book: Author, Year. Title. Publisher. Article: Author, Year. Article title. Journal, volume(issue), pages. Institutional document: Organisation, Year. Title. URL. These are templates, not real references; fill them only with data from an actual /sources record.",
            "If you use a SAL Gate definition, cite the original source when available, not only the intermediate page."
          ],
          fr: [
            "Livre : Auteur, Année. Titre. Éditeur. Article : Auteur, Année. Titre de l’article. Revue, volume(numéro), pages. Document institutionnel : Organisation, Année. Titre. URL. Ce sont des modèles, pas des références réelles.",
            "Si vous utilisez une définition SAL Gate, citez la source originale lorsqu’elle est disponible."
          ]
        }
      },
      {
        heading: { ar: "الاستشهاد داخل النص", en: "In-text citation", fr: "Citation dans le texte" },
        body: {
          ar: [
            "في نمط APA، يُكتب اسم المؤلف وسنة النشر داخل النص، ثم يُحال القارئ إلى قائمة المراجع في النهاية. إذا نقلت نصًا حرفيًا فأضف رقم الصفحة أو القسم. إذا كان المصدر إلكترونيًا بلا صفحات، فاستخدم رقم القسم أو الفقرة إن وُجد.",
            "عند الاستشهاد بعمل عربي مترجم، اذكر الترجمة التي استخدمتها في قائمة المراجع، ولا تنسب إلى المؤلف الأجنبي معنى لم يكتبه. SAL Gate يعرض التسميات بلغاتها في /lingua، وهذا يساعد على ضبط المصطلح قبل الاقتباس.",
            "إن أشرت إلى فكرة دون نقل حرفي، يكفي اسم المؤلف والسنة داخل النص. وإن نقلت جملة كاملة، ضعها بين علامتي تنصيص وأضف الصفحة أو القسم. تكرار الاقتباس من مصدر واحد لا يغني عن عرضه في قائمة المراجع مرة واحدة فقط؛ أما الإحالات المتكررة داخل النص فتبقى مختصرة وواضحة."
          ],
          en: [
            "In APA, the author and year appear in the text, and the reader is sent to the reference list. For a direct quotation, add a page or section number. For a web source without pages, use a section or paragraph number if available.",
            "For a translated Arabic work, cite the translation you used. SAL Gate shows labels in three languages in /lingua so you can settle the term before quoting."
          ],
          fr: [
            "En APA, l’auteur et l’année figurent dans le texte. Pour une citation directe, ajoutez la page ou la section.",
            "Pour une œuvre traduite, citez la traduction utilisée. SAL Gate affiche les libellés dans /lingua."
          ]
        }
      },
      {
        heading: { ar: "أدوات SAL Gate للاستشهاد", en: "SAL Gate citation tools", fr: "Outils de citation SAL Gate" },
        body: {
          ar: [
            "تعرض كل صفحة مفهوم في SAL Gate صيغ استشهاد جاهزة: APA وMLA وBibTeX والصيغة العربية المختصرة، مع زر نسخ. الصيغ مولّدة من بيانات المصدر نفسها، فلا يوجد رقم سنة أو رابط مختلق. افتح أي مفهوم من /glossary وجرّب زر الاستشهاد، ثم راجع النتيجة قبل لصقها في بحثك.",
            "تذكّر أن أداة الاستشهاد تُسرّع الكتابة ولا تُغني عن القراءة. إذا كانت بيانات المصدر ناقصة، فإن الأداة تظهر عبارة صريحة بدل تخمين القيمة. يبقى التحقق مسؤولية الباحث.",
            "بعد النسخ، اقرأ المرجع مرتين: مرة للتأكد من اسم المؤلف، ومرة للتأكد من الرابط. كثير من الأخطاء يحدث في النسخ لا في الفهم. إن كتبت بحثًا بلغتين، اجعل قائمة المراجع واحدة بالصيغة التي اعتمدتها، ولا تكرر المصدر نفسه بصيغتين مختلفتين إلا إذا كنت تنشر العمل بلغتين منفصلتين."
          ],
          en: [
            "Every SAL Gate concept page shows ready citation formats: APA, MLA, BibTeX and a short Arabic style, with a copy button. The formats are generated from the source data itself, with no invented year or link.",
            "A citation tool speeds up writing but does not replace reading. When source data is missing, the tool shows an explicit marker instead of guessing."
          ],
          fr: [
            "Chaque fiche SAL Gate propose APA, MLA, BibTeX et une forme arabe courte, avec copie. Les formats viennent des données de la source.",
            "L’outil accélère la rédaction sans remplacer la lecture. Si une donnée manque, un marqueur explicite apparaît."
          ]
        }
      }
    ],
    related: [
      { href: "/glossary", label: { ar: "القاموس", en: "Glossary", fr: "Glossaire" } },
      { href: "/sources", label: { ar: "المصادر", en: "Sources", fr: "Sources" } },
      { href: "/guide/arabic-research-assistant", label: { ar: "مساعد البحث", en: "Research assistant", fr: "Assistant de recherche" } },
      { href: "/guide/source-management-citations", label: { ar: "إدارة المصادر والاستشهادات", en: "Source management and citations", fr: "Gestion des sources et citations" } },
      { href: "/guide/researcher-tools", label: { ar: "أدوات الباحث", en: "Researcher tools", fr: "Outils du chercheur" } }
    ]
  }
};

const ARTICLES: Record<string, Article> = { ...BASE_ARTICLES, ...EXTRA_ARTICLES };

function articleHtml(article: Article, lang: Language): string {
  const t = <K extends keyof typeof article>(v: Record<Language, string>) => esc(v[lang] ?? v.ar);
  const sections = article.sections.map((s, i) => `<section class="sg-guide-section" aria-labelledby="guide-sec-${i}">
    <h2 id="guide-sec-${i}">${t(s.heading)}</h2>
    ${(s.body[lang] ?? s.body.ar).map((p) => `<p>${esc(p)}</p>`).join("\n")}
  </section>`).join("\n");
  const faq = article.faq ? `<section class="sg-guide-section" aria-labelledby="guide-faq">
    <h2 id="guide-faq">${esc(lang === "ar" ? "أسئلة شائعة" : lang === "en" ? "Frequently asked questions" : "Questions fréquentes")}</h2>
    <dl>${article.faq.map((f) => `<dt>${t(f.q)}</dt><dd>${t(f.a)}</dd>`).join("")}</dl>
  </section>` : "";
  const steps = article.steps ? `<section class="sg-guide-section" aria-labelledby="guide-steps">
    <h2 id="guide-steps">${esc(lang === "ar" ? "خطوات عملية" : lang === "en" ? "Practical steps" : "Étapes pratiques")}</h2>
    <ol class="sg-guide-steps">${article.steps.map((step) => `<li>${t(step)}</li>`).join("")}</ol>
  </section>` : "";
  const examples = article.examples ? `<section class="sg-guide-section" aria-labelledby="guide-examples">
    <h2 id="guide-examples">${esc(lang === "ar" ? "أمثلة استعلامات" : lang === "en" ? "Example queries" : "Exemples de requêtes")}</h2>
    <ul class="sg-guide-examples">${article.examples.map((ex) => {
      const query = ex.text[lang] ?? ex.text.ar;
      const href = lang === "ar" ? `/search?q=${encodeURIComponent(query)}` : `/search?q=${encodeURIComponent(query)}&lang=${lang}`;
      return `<li><a href="${esc(href)}">${esc(query)}</a><span>${t(ex.note)}</span></li>`;
    }).join("")}</ul>
  </section>` : "";
  const related = `<nav class="sg-guide-related" aria-label="${esc(lang === "ar" ? "صفحات ذات صلة" : lang === "en" ? "Related pages" : "Pages connexes")}">
    <h2>${esc(lang === "ar" ? "تابع من هنا" : lang === "en" ? "Continue here" : "Pour continuer")}</h2>
    ${article.related.map((r) => `<a href="${esc(pathForLang(r.href, lang))}">${t(r.label)}</a>`).join("")}
  </nav>`;
  return `<article class="sg-guide">
    <p class="sg-guide-eyebrow">${t(article.eyebrow)}</p>
    <h1>${t(article.title)}</h1>
    <p class="sg-guide-lead">${t(article.intro)}</p>
    ${sections}
    ${steps}
    ${examples}
    ${faq}
    ${related}
  </article>`;
}

function html(body: string, status = 200, lang: Language = "ar"): Response {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=300",
      vary: "Cookie",
      "content-language": lang
    }
  });
}

export async function seoArticlePage(
  request: Request,
  env: Env,
  url: URL,
  path: string,
  forcedLang?: Language
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Use GET.", { status: 405, headers: { "content-type": "text/plain; charset=utf-8", allow: "GET, HEAD" } });
  }
  const article = ARTICLES[path];
  const lang = forcedLang ?? siteLanguage(request, url);
  if (!article) return html("<h1>404</h1>", 404, lang);
  const theme = siteTheme(request);
  const found = await currentUser(request, env).catch(() => null);
  const copy = seoCopy(article.key, lang);
  const visibleTitle = article.title[lang] ?? article.title.ar;
  const visibleIntro = article.intro[lang] ?? article.intro.ar;
  const canonicalUrl = absolute(pathForLang(path, lang), SITE_URL);
  const homeUrl = absolute(pathForLang("/", lang), SITE_URL);
  const homeLabel = lang === "ar" ? "الرئيسية" : lang === "fr" ? "Accueil" : "Home";
  const schemas: unknown[] = [
    {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: visibleTitle,
      description: visibleIntro,
      inLanguage: lang,
      mainEntityOfPage: canonicalUrl,
      url: canonicalUrl,
      author: { "@type": "Organization", name: "SAL Gate" },
      publisher: { "@id": `${SITE_URL.replace(/\/$/, "")}/#organization` },
      isPartOf: { "@id": `${SITE_URL.replace(/\/$/, "")}/#website` }
    },
    breadcrumbSchema([
      { name: homeLabel, url: homeUrl },
      { name: visibleTitle, url: canonicalUrl }
    ])
  ];
  if (article.faq?.length) {
    schemas.push(faqPageSchema(
      article.faq.map((entry) => ({ q: entry.q[lang] ?? entry.q.ar, a: entry.a[lang] ?? entry.a.ar })),
      lang
    ));
  }
  const headExtra = schemas.map(jsonLdScript).join("\n");
  const body = `<div class="container pv-wrap pv-page-in">${articleHtml(article, lang)}</div>`;
  const response = html(shell(lang, theme, copy.title, body, "", "prod", headExtra, path, found?.user ?? null), 200, lang);
  return request.method === "HEAD" ? new Response(null, response) : response;
}

export const SEO_ARTICLE_PATHS = Object.keys(ARTICLES);
export function isSeoArticlePath(path: string): boolean {
  return Object.hasOwn(ARTICLES, path);
}
