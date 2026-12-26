// Public question-and-answer pages (AEO/GEO).
// Every answer is grounded in published SAL Gate concepts and sources:
// the concept ids below point to entries in aeo-content.ts, generated from
// the live published catalogue. The direct answer is the first paragraph on
// the page and stays between 40 and 60 words in each language.
import type { AeoLabels } from "./aeo-content";

export interface AeoFaqEntry {
  slug: string;
  question: AeoLabels;
  direct: AeoLabels;
  body: Record<"ar" | "en" | "fr", string[]>;
  conceptIds: string[];
  related: string[];
}

export const AEO_FAQS: AeoFaqEntry[] = [
  {
    slug: "what-is-library-and-information-science",
    question: {
      ar: "ما هو علم المكتبات والمعلومات؟",
      en: "What is library and information science?",
      fr: "Que sont les sciences de l’information et des bibliothèques ?"
    },
    direct: {
      ar: "علم المكتبات والمعلومات مجال يدرس إنتاج المعلومات وتنظيمها وإتاحتها وحفظها واستخدامها، ومؤسساتها وتقنياتها. في SAL Gate يُعرَّف بهذا المعنى، ويرتبط بمفاهيم المكتبة والفهرسة والتصنيف والبيانات الوصفية واسترجاع المعلومات. تُعرض في صفحة المفهوم مصادره الموثّقة مثل معيار ISO 5127:2017 وODLIS، مع روابط للمفاهيم القريبة.",
      en: "Library and information science is the field that studies how information is created, organized, made accessible, preserved and used, together with its institutions and technologies. In SAL Gate the concept is defined this way and linked to libraries, cataloguing, classification, metadata and information retrieval. Its documented sources include ISO 5127:2017 and ODLIS.",
      fr: "Les sciences de l’information et des bibliothèques étudient la création, l’organisation, l’accès, la préservation et l’utilisation de l’information, ainsi que ses institutions et ses technologies. Dans SAL Gate, ce concept est défini ainsi et relié aux bibliothèques, au catalogage, à la classification, aux métadonnées et à la recherche d’information. Ses sources documentées incluent ISO 5127:2017 et ODLIS."
    },
    body: {
      ar: ["يظهر المفهوم في كتالوج SAL Gate بالمعرّف SAL-CON-000002، وله تسميات بالعربية والإنجليزية والفرنسية. ترتبط به مفاهيم أساسية مثل المكتبة والمعلومات وتنظيم المعرفة، وتساعد هذه الروابط الباحث على الانتقال من المجال العام إلى الموضوعات الأكثر تخصصًا."],
      en: ["The concept appears in the SAL Gate catalogue as SAL-CON-000002 and has labels in Arabic, English and French. It links to core concepts such as Library, Information and Knowledge Organization, helping researchers move from the broad field to more specialised topics."],
      fr: ["Le concept figure dans le catalogue SAL Gate sous SAL-CON-000002 et possède des libellés en arabe, en anglais et en français. Il est relié à des concepts fondamentaux comme Bibliothèque, Information et Organisation des connaissances, ce qui aide le chercheur à passer du domaine général aux sujets spécialisés."]
    },
    conceptIds: ["SAL-CON-000002", "SAL-CON-000022", "SAL-CON-000059", "SAL-CON-000093", "SAL-CON-000155", "SAL-CON-000147"],
    related: ["cataloguing-vs-classification", "what-is-knowledge-organization"]
  },
  {
    slug: "what-is-marc-21",
    question: {
      ar: "ما هو مارك 21؟",
      en: "What is MARC 21?",
      fr: "Qu’est-ce que MARC 21 ?"
    },
    direct: {
      ar: "مارك 21 مجموعة معايير لترميز البيانات الببليوجرافية والاستنادية وبيانات المقتنيات وتبادلها بصيغ مقروءة آليًا. يستخدمه أمناء المكتبات لبناء التسجيلات وتبادل البيانات بين الأنظمة. في SAL Gate يرتبط مارك 21 بالفهرسة والتسجيل الببليوجرافي وحقول مارك، وتُعرض مصادره الموثّقة من مكتبة الكونجرس، مع روابط للمفاهيم القريبة.",
      en: "MARC 21 is a set of standards for encoding and exchanging bibliographic, authority and holdings data in machine-readable form. Librarians use it to build records and exchange data between systems. In SAL Gate, MARC 21 links to cataloguing, bibliographic records and MARC fields, and its documented sources come from the Library of Congress.",
      fr: "MARC 21 est un ensemble de normes pour encoder et échanger les données bibliographiques, d’autorité et d’exemplaires sous forme lisible par machine. Les bibliothécaires l’utilisent pour créer des notices et échanger des données entre systèmes. Dans SAL Gate, MARC 21 est relié au catalogage, aux notices bibliographiques et aux zones MARC, avec des sources documentées de la Library of Congress."
    },
    body: {
      ar: ["في SAL Gate يرتبط مارك 21 بمفاهيم حقل مارك ومؤشر مارك والحقل الفرعي، وكلها منشورة بتعريفات ثلاثية اللغة. افتح صفحة المفهوم لقراءة التعريف الكامل والمصادر والروابط."],
      en: ["In SAL Gate, MARC 21 links to the concepts MARC Field, MARC Indicator and Subfield, all published with trilingual definitions. Open the concept page to read the full definition, sources and links."],
      fr: ["Dans SAL Gate, MARC 21 est relié aux concepts Zone MARC, Indicateur MARC et Sous-zone, tous publiés avec des définitions trilingues. Ouvrez la page du concept pour lire la définition complète, les sources et les liens."]
    },
    conceptIds: ["SAL-CON-000083", "SAL-CON-000084", "SAL-CON-000085", "SAL-CON-000086", "SAL-CON-000059"],
    related: ["cataloguing-vs-classification", "what-is-rda"]
  },
  {
    slug: "cataloguing-vs-classification",
    question: {
      ar: "ما الفرق بين الفهرسة والتصنيف؟",
      en: "What is the difference between cataloguing and classification?",
      fr: "Quelle est la différence entre le catalogage et la classification ?"
    },
    direct: {
      ar: "الفهرسة عملية إنشاء التسجيلات الببليوجرافية وضبط نقاط الإتاحة وربطها بموارد المعلومات. التصنيف تجميع الموضوعات أو الموارد في فئات وفق خصائص أو مبادئ محددة. الفهرسة تصف المورد وتنظم بياناته، والتصنيف يحدد موقعه الموضوعي بين فئات المعرفة. في SAL Gate لكل منهما تعريف ومصادر وروابط.",
      en: "Cataloguing is the process of creating bibliographic records, controlling access points and linking them to information resources. Classification is grouping subjects or resources into classes according to defined characteristics or principles. Cataloguing describes a resource and organizes its data; classification places it among subject classes. SAL Gate gives each concept its own definition, sources and links.",
      fr: "Le catalogage crée les notices bibliographiques, contrôle les points d’accès et les relie aux ressources d’information. La classification regroupe les sujets ou les ressources en classes selon des caractéristiques définies. Le catalogage décrit la ressource et organise ses données ; la classification situe son sujet parmi des classes. SAL Gate donne à chacun sa définition, ses sources et ses liens."
    },
    body: {
      ar: ["توضح صفحتا الفهرسة والتصنيف الفرق بينهما: الفهرسة تصف المورد وتضبط نقاط إتاحته، بينما التصنيف يوزع الموضوعات على فئات. وترتبط الفهرسة بالفهرسة الوصفية والفهرسة الموضوعية، ويرتبط التصنيف بخطط مثل تصنيف ديوي العشري وتصنيف مكتبة الكونجرس."],
      en: ["The Cataloguing and Classification pages show the difference: cataloguing describes a resource and controls its access points, while classification groups subjects into classes. Cataloguing links to Descriptive Cataloguing and Subject Cataloguing, and Classification links to schemes such as the Dewey Decimal Classification and the Library of Congress Classification."],
      fr: ["Les pages Catalogage et Classification montrent la différence : le catalogage décrit une ressource et contrôle ses points d’accès, tandis que la classification regroupe les sujets en classes. Le catalogage est relié au catalogage descriptif et au catalogage matière, et la classification à des plans comme la Classification décimale de Dewey et la Classification de la Library of Congress."]
    },
    conceptIds: ["SAL-CON-000059", "SAL-CON-000093", "SAL-CON-000060", "SAL-CON-000061", "SAL-CON-000095", "SAL-CON-000096"],
    related: ["what-is-marc-21", "what-is-rda", "what-is-knowledge-organization"]
  },
  {
    slug: "knowledge-core-theory",
    question: {
      ar: "ما هي نظرية النواة المعرفية؟",
      en: "What is the knowledge core theory?",
      fr: "Qu’est-ce que la théorie de la connaissance noyau ?"
    },
    direct: {
      ar: "لا يوجد في كتالوج SAL Gate المنشور مفهوم باسم «نظرية النواة المعرفية» حتى تاريخ هذه الصفحة. لا نعرض تعريفًا غير موثّق. يمكن بدل ذلك قراءة مفهومي تنظيم المعرفة وإدارة المعرفة المنشورين، والاطلاع على تعريفاتهما ومصادرهما الموثّقة مثل ISO 5127:2017 وODLIS، ثم المقارنة بينهما عبر الروابط أدناه.",
      en: "SAL Gate has no published concept named “knowledge core theory” as of this page’s date, and this page does not present an unverified definition. You can instead read the published concepts Knowledge Organization and Knowledge Management, review their documented definitions and sources such as ISO 5127:2017 and ODLIS, and compare them through the links below.",
      fr: "SAL Gate ne publie aucun concept nommé « théorie de la connaissance noyau » à la date de cette page, et cette page ne présente pas de définition non vérifiée. Vous pouvez consulter les concepts Organisation des connaissances et Gestion des connaissances, examiner leurs définitions et sources comme ISO 5127:2017 et ODLIS, puis les comparer avec les liens ci-dessous."
    },
    body: {
      ar: ["هذه الصفحة تجيب من بيانات SAL Gate الفعلية فقط. البحث في الكتالوج لا يُظهر مفهومًا باسم «نظرية النواة المعرفية»، لذلك لا نكتب تعريفًا من عندنا. يمكنك قراءة مفهوم تنظيم المعرفة وإدارة المعرفة ومقارنة تعريفاتهما ومصادرهما."],
      en: ["This page answers only from actual SAL Gate data. The catalogue has no concept named “knowledge core theory”, so no definition is written here. You can read the published concepts Knowledge Organization and Knowledge Management and compare their definitions and sources."],
      fr: ["Cette page répond uniquement à partir des données réelles de SAL Gate. Le catalogue ne contient aucun concept nommé « théorie de la connaissance noyau » ; aucune définition n’est donc rédigée ici. Vous pouvez lire les concepts publiés Organisation des connaissances et Gestion des connaissances et comparer leurs définitions et sources."]
    },
    conceptIds: ["SAL-CON-000015", "SAL-CON-000016"],
    related: ["what-is-knowledge-organization", "what-is-metadata"]
  },
  {
    slug: "what-is-knowledge-organization",
    question: {
      ar: "ما هو تنظيم المعرفة؟",
      en: "What is knowledge organization?",
      fr: "Qu’est-ce que l’organisation des connaissances ?"
    },
    direct: {
      ar: "تنظيم المعرفة هو وصف المفاهيم والعلاقات بينها وترتيبها لتيسير اكتشاف المعرفة واسترجاعها. يشمل بناء المخططات والتصنيفات التي تجعل المحتوى قابلًا للبحث والفهم. في SAL Gate يرتبط تنظيم المعرفة بالمكتبة والفهرسة والتصنيف والبيانات الوصفية، وتُعرض تعريفاته ومصادره الموثّقة مثل ISO 5127:2017 وODLIS.",
      en: "Knowledge organization is the representation of concepts and their relationships to support knowledge discovery and retrieval. It builds schemes and classifications that make content searchable and understandable. In SAL Gate, knowledge organization links to libraries, cataloguing, classification and metadata, and shows documented definitions and sources such as ISO 5127:2017 and ODLIS.",
      fr: "L’organisation des connaissances est la représentation des concepts et de leurs relations afin de faciliter la découverte et la recherche des connaissances. Elle construit des schémas et classifications qui rendent le contenu cherchable et compréhensible. Dans SAL Gate, elle est reliée aux bibliothèques, au catalogage, à la classification et aux métadonnées, avec des sources comme ISO 5127:2017 et ODLIS."
    },
    body: {
      ar: ["تنظيم المعرفة مفهوم أساسي في SAL Gate يرتبط بالمعرفة والتصنيف والمكتبة والفهرسة. تعرض صفحته التعريفات الثلاثية والعلاقات والمصادر مع تاريخها وجهة نشرها."],
      en: ["Knowledge organization is a core concept in SAL Gate linked to Knowledge, Classification, Library and Cataloguing. Its page shows trilingual definitions, relations and sources with their dates and publishers."],
      fr: ["L’organisation des connaissances est un concept central de SAL Gate, relié à Connaissance, Classification, Bibliothèque et Catalogage. Sa page présente les définitions trilingues, les relations et les sources avec leurs dates et éditeurs."]
    },
    conceptIds: ["SAL-CON-000015", "SAL-CON-000016", "SAL-CON-000094", "SAL-CON-000093"],
    related: ["knowledge-core-theory", "cataloguing-vs-classification", "what-is-metadata"]
  },
  {
    slug: "what-is-metadata",
    question: {
      ar: "ما هي البيانات الوصفية؟",
      en: "What is metadata?",
      fr: "Que sont les métadonnées ?"
    },
    direct: {
      ar: "البيانات الوصفية بيانات تصف موردًا أو كيانًا أو سياقًا، وتدعم التعرف على المورد وإدارته واكتشافه واستخدامه. تشمل مثلًا العنوان والمؤلف والتاريخ والموضوع. في SAL Gate يرتبط هذا المفهوم بأنواع البيانات الوصفية مثل الوصفية والبنيوية والإدارية والتقنية ووصفية الحفظ، وتُعرض مصادره الموثّقة.",
      en: "Metadata is data that describes a resource, entity or context and supports its identification, management, discovery and use. Examples include title, author, date and subject. In SAL Gate, metadata links to descriptive, structural, administrative, technical and preservation metadata, and its documented sources are shown with the concept.",
      fr: "Les métadonnées sont des données qui décrivent une ressource, une entité ou un contexte et facilitent son identification, sa gestion, sa découverte et son utilisation. Elles comprennent par exemple le titre, l’auteur, la date et le sujet. Dans SAL Gate, les métadonnées sont reliées aux métadonnées descriptives, structurelles, administratives, techniques et de préservation, avec leurs sources documentées."
    },
    body: {
      ar: ["البيانات الوصفية مفهوم واسع يظهر في SAL Gate مع أنواع متعددة مثل البيانات الوصفية التعريفية والبنيوية والإدارية والتقنية ووصفية الحفظ. تربط صفحة المفهوم بين هذه الأنواع، وتذكر المصادر المعتمدة في الكتالوج."],
      en: ["Metadata is a broad concept shown in SAL Gate with several types: descriptive, structural, administrative, technical and preservation metadata. The concept page links these types and lists the sources recorded in the catalogue."],
      fr: ["Les métadonnées sont un concept large présenté dans SAL Gate avec plusieurs types : métadonnées descriptives, structurelles, administratives, techniques et de préservation. La page du concept relie ces types et liste les sources enregistrées dans le catalogue."]
    },
    conceptIds: ["SAL-CON-000155", "SAL-CON-000157", "SAL-CON-000158", "SAL-CON-000161", "SAL-CON-000125"],
    related: ["what-is-knowledge-organization", "what-is-rag"]
  },
  {
    slug: "what-is-information-retrieval",
    question: {
      ar: "ما هو استرجاع المعلومات؟",
      en: "What is information retrieval?",
      fr: "Qu’est-ce que la recherche d’information ?"
    },
    direct: {
      ar: "استرجاع المعلومات هو تحديد الموارد ذات الصلة باستفسار المستخدم واسترجاعها من مجموعة معلومات. يبحث في النصوص والفهارس وقواعد البيانات ليعيد النتائج الأقرب إلى حاجة الباحث. في SAL Gate يرتبط استرجاع المعلومات بمحرك البحث والبحث العلمي والذكاء الاصطناعي، مع تعريفه ومصادره الموثّقة.",
      en: "Information retrieval is identifying and retrieving resources relevant to a user’s query from an information collection. It searches texts, indexes and databases to return results closest to the researcher’s need. In SAL Gate, information retrieval links to search engines, research and artificial intelligence, with its definition and documented sources.",
      fr: "La recherche d’information identifie et récupère, dans un corpus, les ressources pertinentes pour la requête d’un utilisateur. Elle explore textes, index et bases de données pour renvoyer les résultats proches du besoin du chercheur. Dans SAL Gate, elle est reliée aux moteurs de recherche, à la recherche et à l’intelligence artificielle, avec sa définition et ses sources documentées."
    },
    body: {
      ar: ["استرجاع المعلومات مفهوم أساسي في SAL Gate يرتبط بمحرك البحث والبحث العلمي والذكاء الاصطناعي. تعرض صفحته التعريفات الثلاثية والعلاقات والمصادر الموثّقة."],
      en: ["Information retrieval is a core concept in SAL Gate linked to Search Engine, Research and Artificial Intelligence. Its page shows trilingual definitions, relations and documented sources."],
      fr: ["La recherche d’information est un concept fondamental de SAL Gate, relié au Moteur de recherche, à la Recherche et à l’Intelligence artificielle. Sa page présente les définitions trilingues, les relations et les sources documentées."]
    },
    conceptIds: ["SAL-CON-000147", "SAL-CON-000148", "SAL-CON-000134", "SAL-CON-000480", "SAL-CON-000279"],
    related: ["what-is-rag", "what-is-systematic-review"]
  },
  {
    slug: "what-is-rda",
    question: {
      ar: "ما هو وصف الموارد وإتاحتها (RDA)؟",
      en: "What is Resource Description and Access (RDA)?",
      fr: "Que sont les RDA (Ressources : description et accès) ?"
    },
    direct: {
      ar: "وصف الموارد وإتاحتها (RDA) إطار معياري يوجّه وصف الموارد وإتاحة البيانات المرتبطة بها في البيئات الببليوجرافية المتغيرة. يُستخدم في الفهرسة الحديثة، ويُستعمل إلى جانب معايير الوصف الببليوجرافي مثل ISBD. في SAL Gate يرتبط RDA بالفهرسة الوصفية والوصف الببليوجرافي وISBD، وتُعرض مصادره الموثّقة.",
      en: "Resource Description and Access (RDA) is a standard framework that guides resource description and access to related data in changing bibliographic environments. It is used in modern cataloguing alongside bibliographic description standards such as ISBD. In SAL Gate, RDA links to descriptive cataloguing and bibliographic description, and its documented sources are shown.",
      fr: "Ressources : description et accès (RDA) est un cadre normatif qui guide la description des ressources et l’accès aux données associées dans des environnements bibliographiques évolutifs. Il s’utilise dans le catalogage moderne avec les normes de description bibliographique comme ISBD. Dans SAL Gate, RDA est relié au catalogage descriptif et à la description bibliographique, avec ses sources documentées."
    },
    body: {
      ar: ["يرتبط RDA في SAL Gate بالفهرسة الوصفية والوصف الببليوجرافي والمعيار الدولي للوصف الببليوجرافي ISBD ونموذج المكتبة المرجعي LRM. تعرض الصفحات المعنية تعريفاتها ومصادرها."],
      en: ["In SAL Gate, RDA links to descriptive cataloguing, bibliographic description, the International Standard Bibliographic Description (ISBD) and the IFLA Library Reference Model (LRM). The linked pages show their definitions and sources."],
      fr: ["Dans SAL Gate, RDA est relié au catalogage descriptif, à la description bibliographique, à la Description bibliographique internationale normalisée (ISBD) et au Modèle de référence de l’IFLA (LRM). Les pages liées présentent leurs définitions et sources."]
    },
    conceptIds: ["SAL-CON-000070", "SAL-CON-000060", "SAL-CON-000062", "SAL-CON-000069", "SAL-CON-000071"],
    related: ["cataloguing-vs-classification", "what-is-marc-21"]
  },
  {
    slug: "what-is-systematic-review",
    question: {
      ar: "ما هي المراجعة المنهجية؟",
      en: "What is a systematic review?",
      fr: "Qu’est-ce qu’une revue systématique ?"
    },
    direct: {
      ar: "المراجعة المنهجية مراجعة تجيب عن سؤال محدد ببحث شامل ومعايير معلنة لاختيار الدراسات وتقييمها وتركيب نتائجها. تتبع خطوات موثّقة تسمح بالتحقق من النتائج وتكرارها. في SAL Gate يرتبط هذا المفهوم باستراتيجية البحث والمراجعة الأدبية والتحليل التلوي، وتُعرض تعريفاته ومصادره الموثّقة.",
      en: "A systematic review addresses a focused question through comprehensive searching and explicit criteria for selecting, appraising and synthesizing studies. It follows documented steps that let others check and repeat the results. In SAL Gate, this concept links to search strategy, literature review and meta-analysis, with its definitions and documented sources.",
      fr: "Une revue systématique répond à une question ciblée par une recherche exhaustive et des critères explicites de sélection, d’évaluation et de synthèse des études. Elle suit des étapes documentées, vérifiables et reproductibles. Dans SAL Gate, ce concept est relié à la stratégie de recherche, à la revue de littérature et à la méta-analyse, avec ses définitions et sources documentées."
    },
    body: {
      ar: ["المراجعة المنهجية مفهوم منشور في SAL Gate بالمعرّف SAL-CON-000142. تعرض صفحته التعريفات باللغات الثلاث والعلاقات مع مفاهيم المنهجية والتحليل التلوي، إضافة إلى مصادره الموثّقة."],
      en: ["Systematic review is published in SAL Gate as SAL-CON-000142. Its page gives definitions in all three languages, relations to methodology and meta-analysis concepts, and its documented sources."],
      fr: ["La revue systématique est publiée dans SAL Gate sous SAL-CON-000142. Sa page donne les définitions dans les trois langues, les relations avec les concepts de méthodologie et de méta-analyse, ainsi que ses sources documentées."]
    },
    conceptIds: ["SAL-CON-000142", "SAL-CON-000134", "SAL-CON-000147"],
    related: ["what-is-information-retrieval", "what-is-library-and-information-science"]
  },
  {
    slug: "what-is-rag",
    question: {
      ar: "ما هو التوليد المعزز بالاسترجاع (RAG)؟",
      en: "What is retrieval-augmented generation (RAG)?",
      fr: "Qu’est-ce que la génération augmentée par récupération (RAG) ?"
    },
    direct: {
      ar: "التوليد المعزز بالاسترجاع (RAG) نهج يزوّد النموذج بمعلومات مسترجعة من مصادر خارجية وقت الإجابة لدعم الاستجابة بالسياق والأدلة. يربط إجابات الذكاء الاصطناعي بمستندات منشورة يمكن للباحث الرجوع إليها والتحقق منها. في SAL Gate يرتبط RAG باسترجاع المعلومات والذكاء الاصطناعي والبيانات الوصفية، وتُعرض مصادره الموثّقة.",
      en: "Retrieval-augmented generation (RAG) is an approach that supplies a model with information retrieved from external sources at answer time to ground its response in context and evidence. It connects artificial-intelligence answers to documents that readers can check. In SAL Gate, RAG links to information retrieval and artificial intelligence, with its documented sources shown.",
      fr: "La génération augmentée par récupération (RAG) fournit au modèle des informations récupérées depuis des sources externes au moment de la réponse pour l’ancrer dans un contexte et des éléments probants. Elle relie les réponses de l’intelligence artificielle à des documents vérifiables. Dans SAL Gate, RAG est relié à la recherche d’information et à l’intelligence artificielle, avec ses sources documentées."
    },
    body: {
      ar: ["التوليد المعزز بالاسترجاع مفهوم منشور في SAL Gate بالمعرّف SAL-CON-000480، وترتبط به مفاهيم الذكاء الاصطناعي ووكيل الذكاء الاصطناعي واسترجاع المعلومات. تعرض صفحاتها التعريفات والعلاقات والمصادر."],
      en: ["Retrieval-augmented generation is published in SAL Gate as SAL-CON-000480, linked to Artificial Intelligence, AI Agent and Information Retrieval. Their pages show definitions, relations and sources."],
      fr: ["La génération augmentée par récupération est publiée dans SAL Gate sous SAL-CON-000480, reliée à l’Intelligence artificielle, à l’Agent d’intelligence artificielle et à la Recherche d’information. Leurs pages présentent définitions, relations et sources."]
    },
    conceptIds: ["SAL-CON-000480", "SAL-CON-000147", "SAL-CON-000279", "SAL-CON-000155", "SAL-CON-000501"],
    related: ["what-is-information-retrieval", "what-is-metadata"]
  }
];

export const AEO_FAQ_BY_SLUG = new Map(AEO_FAQS.map((entry) => [entry.slug, entry]));
