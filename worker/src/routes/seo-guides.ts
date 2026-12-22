// Arabic-first deep-SEO guides for the six core researcher search topics.
// Each page is a real article with steps, example queries, an FAQ and links
// to existing SAL Gate tools. English and French are complete translations.
import type { Article } from "./seo-content";

export const EXTRA_ARTICLES: Record<string, Article> = {
  "/guide/research-assistant": {
    key: "guide-research-assistant",
    eyebrow: { ar: "دليل الباحث", en: "Researcher guide", fr: "Guide du chercheur" },
    title: {
      ar: "مساعد بحث عربي: كيف يعمل هيباتيا وكيف تستخدمه",
      en: "An Arabic research assistant: how Hypatia works and how to use it",
      fr: "Un assistant de recherche arabe : comment utiliser Hypatie"
    },
    intro: {
      ar: "مساعد البحث في SAL Gate اسمه هيباتيا. هو أداة تسألها بالعربية أو الإنجليزية أو الفرنسية فتعيدك إلى المفاهيم والمصادر المنشورة في المنصة، لا إلى إجابات عامة بلا مرجع. يشرح هذا الدليل ما يقدمه المساعد، وكيف تصوغ سؤالك، وكيف تتحقق من الإجابة قبل أن تستشهد بها في بحثك.",
      en: "SAL Gate's research assistant is called Hypatia. You ask in Arabic, English or French, and it leads you back to concepts and sources published on the platform instead of giving unsourced general answers. This guide explains what the assistant offers, how to ask a good question, and how to verify an answer before citing it.",
      fr: "L’assistant de recherche de SAL Gate s’appelle Hypatie. Vous posez une question en arabe, en anglais ou en français, et il vous ramène aux concepts et sources publiés sur la plateforme plutôt qu’à des réponses générales sans référence. Ce guide explique ce qu’il propose, comment formuler une question et vérifier une réponse."
    },
    sections: [
      {
        heading: { ar: "ما هو مساعد البحث؟", en: "What is the research assistant?", fr: "Qu’est-ce que l’assistant de recherche ?" },
        body: {
          ar: [
            "هيباتيا مساعد بحثي عربي مدمج في المنصة. وظيفته الأساسية أن يساعدك على الانتقال من سؤال غامض إلى مفهوم واضح له تعريف وتسميات وعلاقات ومصادر. هو لا يكتب بحثك بدلًا عنك، ولا يخترع مراجع لا وجود لها، بل يعمل فوق بيانات القاموس والمصادر المنشورة في SAL Gate.",
            "يمكنك الوصول إليه من صفحة /assistant أو من زر «اسأل» العائم في أسفل الشاشة. تعمل الواجهة بالعربية أولًا، ثم الإنجليزية والفرنسية، وتعرض روابط يمكنك فتحها لمواصلة القراءة في صفحات المفاهيم والمصادر."
          ],
          en: [
            "Hypatia is an Arabic-first research assistant built into the platform. Its main job is to move you from a vague question to a clear concept with a definition, labels, relations and sources. It does not write your paper for you, and it does not invent references; it works over SAL Gate's published glossary and source data.",
            "You can open it at /assistant or from the floating Ask button at the bottom of the screen. The interface works in Arabic first, then English and French, and shows links you can open to continue reading on concept and source pages."
          ],
          fr: [
            "Hypatie est un assistant de recherche intégré, à priorité arabe. Son rôle est de vous conduire d’une question vague à un concept clair, avec définition, libellés, relations et sources. Il n’écrit pas votre mémoire à votre place et n’invente pas de références : il travaille sur les données publiées de SAL Gate.",
            "Ouvrez-le sur /assistant ou avec le bouton Demander en bas de l’écran. L’interface fonctionne d’abord en arabe, puis en anglais et en français, et affiche des liens vers les fiches de concepts et de sources."
          ]
        }
      },
      {
        heading: { ar: "ماذا يقدم لك هيباتيا؟", en: "What Hypatia offers", fr: "Ce que propose Hypatie" },
        body: {
          ar: [
            "يقدم المساعد ثلاثة أوضاع عملية: وضع «تنقل وبحث» للعثور على مفهوم أو مصدر، ووضع «ساعدني أفكر» لتفكيك سؤال بحثي وربطه بمفاهيم المنصة، ووضع «البحث العلمي» للانتقال إلى مساحة المراجعة المنهجية. تستطيع تبديل الوضع من أعلى نافذة المحادثة قبل إرسال السؤال.",
            "بعد كل إجابة تعرض الواجهة روابط للمفاهيم والمصادر التي استندت إليها. هذه الروابط هي الجزء الأهم: منها تفتح صفحة المفهوم لقراءة التعريف والعلاقات، أو صفحة المصدر لقراءة بياناته والرابط الأصلي. وإذا لم تتوفر مصادر كافية، يخبرك المساعد بذلك بدل أن يملأ الفراغ بتخمين."
          ],
          en: [
            "The assistant offers three practical modes: Navigate and search to find a concept or source, Help me think to break down a research question and connect it to platform concepts, and Research to move into the systematic review workspace. You can switch modes at the top of the chat before sending a question.",
            "Every answer shows links to the concepts and sources behind it. These links matter most: open a concept page to read its definition and relations, or a source page to read its record and original link. When there is not enough evidence, the assistant says so instead of filling the gap with a guess."
          ],
          fr: [
            "L’assistant propose trois modes : Navigation et recherche pour trouver un concept ou une source, Aidez-moi à réfléchir pour décomposer une question et la relier aux concepts, et Recherche pour passer à l’espace de revue systématique. Changez de mode en haut de la fenêtre avant d’envoyer la question.",
            "Chaque réponse affiche des liens vers les concepts et sources utilisés. Ouvrez une fiche pour lire la définition et les relations, ou une source pour consulter sa notice et son lien d’origine. Faute de preuves suffisantes, l’assistant le dit au lieu de deviner."
          ]
        }
      },
      {
        heading: { ar: "كيف تصوغ سؤالًا جيدًا؟", en: "How to ask a good question", fr: "Comment bien formuler sa question" },
        body: {
          ar: [
            "السؤال الجيد يذكر المفهوم والعلاقة التي تريد فهمها والغرض من البحث. بدل أن تسأل «أريد بحثًا عن الفهرسة»، قل: «ما الفرق بين الفهرسة الوصفية والفهرسة الموضوعية، وكيف يظهر الفرق في دراسة ميدانية؟». هكذا يعرف المساعد أي مفهومين يربط بينهما وأي نوع من المصادر يناسبك.",
            "إن جاءت الإجابة قصيرة أو بعيدة عن غرضك، أعد صياغة السؤال بكلمة من القاموس. استخدم /glossary أو /lingua لمعرفة التسمية العربية والإنجليزية والفرنسية للمفهوم، ثم اكتب السؤال مرة أخرى. يمكنك أيضًا فتح /search مباشرة لرؤية المفاهيم القريبة قبل أن تسأل هيباتيا."
          ],
          en: [
            "A good question names the concept, the relation you want to understand, and the purpose of the research. Instead of asking for a paper about cataloguing, ask: What is the difference between descriptive and subject cataloguing, and how does that difference appear in a field study? The assistant can then connect two concepts and choose the right kind of source.",
            "If the answer is short or off target, rewrite the question with a term from the glossary. Use /glossary or /lingua to check the Arabic, English and French labels, then ask again. You can also open /search to see nearby concepts before asking Hypatia."
          ],
          fr: [
            "Une bonne question nomme le concept, la relation à comprendre et le but de la recherche. Au lieu de demander un travail sur le catalogage, demandez : quelle différence entre catalogage descriptif et catalogage thématique, et comment se voit-elle sur le terrain ? L’assistant relie alors deux concepts et choisit le bon type de source.",
            "Si la réponse est courte ou hors sujet, reformulez avec un terme du glossaire. Utilisez /glossary ou /lingua pour vérifier les libellés arabe, anglais et français, puis reposez la question. Vous pouvez aussi ouvrir /search pour voir les concepts proches."
          ]
        }
      },
      {
        heading: { ar: "حدود المساعد والتحقق من الإجابة", en: "Assistant limits and verification", fr: "Limites de l’assistant et vérification" },
        body: {
          ar: [
            "هيباتيا أداة مساعدة، وليست حكمًا علميًا نهائيًا. قد لا يجد المفهوم الذي تقصده إذا كتبته بعبارة غير معتادة، وقد تكون بيانات بعض المصادر ناقصة. لذلك افتح الرابط الذي تعرضه الإجابة، واقرأ التعريف والمصدر بنفسك، وتأكد من العنوان والسنة والرابط قبل النقل.",
            "إذا استخدمت الإجابة في بحث، استشهد بالمصدر الأصلي أو بالمفهوم مع رقمه الثابت، ولا تكتب «قال المساعد» فقط. وإذا كانت المصادر المنشورة قليلة في موضوعك، اذكر ذلك في حدود بحثك. هذا الصدق مع البيانات يجعل العمل قابلًا للمراجعة، ويمنع الأخطاء التي تنتقل من ملخص آلي إلى ورقة نهائية."
          ],
          en: [
            "Hypatia is an aid, not a final scholarly authority. It may miss your concept if you use an unusual phrase, and some source records are incomplete. Always open the link in the answer, read the definition and source yourself, and check title, year and link before quoting.",
            "If you use an answer in a paper, cite the original source or the concept with its permanent ID; do not stop at saying the assistant said so. When published sources on your topic are few, state that as a limitation. Honesty about the data makes your work reviewable and stops errors from moving from a machine summary into a final paper."
          ],
          fr: [
            "Hypatie est une aide, pas une autorité scientifique finale. Il peut manquer votre concept si la formulation est inhabituelle, et certaines notices sont incomplètes. Ouvrez toujours le lien proposé, lisez la définition et la source, et vérifiez titre, année et lien avant de citer.",
            "Si vous utilisez une réponse dans un travail, citez la source d’origine ou le concept avec son identifiant permanent. Lorsque les sources publiées sont rares sur votre sujet, dites-le dans vos limites. Cette honnêteté rend le travail vérifiable et empêche les erreurs de passer d’un résumé automatique à un mémoire."
          ]
        }
      }
    ],
    steps: [
      { ar: "افتح /assistant واختر الوضع المناسب لسؤالك.", en: "Open /assistant and choose the mode that fits your question.", fr: "Ouvrez /assistant et choisissez le mode adapté." },
      { ar: "اكتب مفهومًا واحدًا واضحًا واذكر العلاقة التي تريد فهمها.", en: "Write one clear concept and name the relation you want to understand.", fr: "Écrivez un concept clair et nommez la relation à comprendre." },
      { ar: "أرسل السؤال ثم اقرأ الروابط المرفقة قبل الأخذ بالإجابة.", en: "Send the question, then read the linked concepts and sources before using the answer.", fr: "Envoyez la question, puis lisez les concepts et sources liés avant d’utiliser la réponse." },
      { ar: "تحقق من عنوان المصدر وسنته ورابطه في /sources.", en: "Check the source title, year and link in /sources.", fr: "Vérifiez le titre, l’année et le lien de la source dans /sources." },
      { ar: "انتقل إلى /research إذا كنت تبني مراجعة منهجية وتحتاج إلى تسجيل القرارات.", en: "Move to /research if you are building a systematic review and need to record decisions.", fr: "Passez à /research pour une revue systématique et l’enregistrement des décisions." }
    ],
    examples: [
      { text: { ar: "ما الفرق بين الفهرسة الوصفية والفهرسة الموضوعية؟", en: "What is the difference between descriptive and subject cataloguing?", fr: "Quelle différence entre catalogage descriptif et thématique ?" }, note: { ar: "يفتح هذا الاستعلام مفاهيم القاموس المقابلة.", en: "Opens the matching glossary concepts.", fr: "Ouvre les concepts correspondants du glossaire." } },
      { text: { ar: "الفهرسة", en: "cataloguing", fr: "catalogage" }, note: { ar: "مثال قصير للبدء من مصطلح واحد.", en: "A short example that starts from one term.", fr: "Un exemple court à partir d’un seul terme." } },
      { text: { ar: "البيانات الوصفية", en: "metadata", fr: "métadonnées" }, note: { ar: "جرّب التسمية العربية ثم الإنجليزية في /search.", en: "Try the Arabic then the English label in /search.", fr: "Essayez le libellé arabe puis anglais dans /search." } },
      { text: { ar: "MARC 21", en: "MARC 21", fr: "MARC 21" }, note: { ar: "مثال لمعيار يظهر بوسومه اللاتينية.", en: "An example of a standard searched by its Latin tag.", fr: "Exemple d’une norme recherchée par sa balise latine." } },
      { text: { ar: "استرجاع المعلومات", en: "information retrieval", fr: "recherche d’information" }, note: { ar: "مفهوم واسع يصلح للانتقال إلى العلاقات.", en: "A broad concept that leads into relations.", fr: "Un concept large qui mène aux relations." } }
    ],
    faq: [
      { q: { ar: "هل هيباتيا مجانية؟", en: "Is Hypatia free to use?", fr: "Hypatie est-elle gratuite ?" }, a: { ar: "نعم، المساعد متاح على المنصة دون اشتراك. الاستخدام اليومي محدود بحصة الخدمة المجانية، لذا اكتب سؤالًا واضحًا وابدأ من القاموس عند الحاجة.", en: "Yes. The assistant is available on the platform without a subscription. Daily use is limited by the free service quota, so write clear questions and start from the glossary when needed.", fr: "Oui, l’assistant est accessible sans abonnement. L’usage quotidien reste limité par le quota gratuit : posez des questions claires." } },
      { q: { ar: "هل يكتب المساعد بحثًا كاملًا؟", en: "Does the assistant write a complete paper?", fr: "L’assistant rédige-t-il un mémoire complet ?" }, a: { ar: "لا. هو يساعد في فهم المفاهيم والعثور على المصادر وصياغة الأسئلة. الكتابة والتحليل والاستشهاد النهائي مسؤوليتك، ويجب أن تراجع كل مصدر بنفسك.", en: "No. It helps you understand concepts, find sources and shape questions. Writing, analysis and final citation remain your responsibility, and you must check every source yourself.", fr: "Non. Il aide à comprendre les concepts, trouver des sources et formuler des questions. La rédaction et la citation finale restent votre responsabilité." } },
      { q: { ar: "لماذا لا يجد المساعد إجابة لسؤالي؟", en: "Why does the assistant have no answer for my question?", fr: "Pourquoi l’assistant n’a-t-il pas de réponse ?" }, a: { ar: "قد يكون الموضوع خارج المفاهيم المنشورة، أو أن صياغتك بعيدة عن تسميات القاموس. جرّب مرادفًا عربيًا أو إنجليزيًا من /lingua، أو ابحث في /glossary أولًا.", en: "Your topic may be outside the published concepts, or your wording may differ from glossary labels. Try an Arabic or English synonym from /lingua, or search /glossary first.", fr: "Le sujet dépasse peut-être les concepts publiés, ou votre formulation diffère des libellés. Essayez un synonyme via /lingua ou cherchez dans /glossary." } }
    ],
    related: [
      { href: "/assistant", label: { ar: "افتح مساعد البحث", en: "Open the research assistant", fr: "Ouvrir l’assistant" } },
      { href: "/glossary", label: { ar: "القاموس", en: "Glossary", fr: "Glossaire" } },
      { href: "/search", label: { ar: "البحث", en: "Search", fr: "Recherche" } },
      { href: "/sources", label: { ar: "المصادر", en: "Sources", fr: "Sources" } },
      { href: "/library", label: { ar: "المكتبة", en: "Library", fr: "Bibliothèque" } },
      { href: "/research", label: { ar: "البحث العلمي", en: "Research workspace", fr: "Espace de recherche" } },
      { href: "/nut", label: { ar: "خريطة نوت", en: "Nut map", fr: "Carte Nut" } },
      { href: "/guide/arabic-research-assistant", label: { ar: "دليل هيباتيا المفصّل", en: "Detailed Hypatia guide", fr: "Guide détaillé d’Hypatie" } },
      { href: "/guide/research-methodology", label: { ar: "منهجية البحث العلمي", en: "Research methodology", fr: "Méthodologie" } },
      { href: "/guide/researcher-tools", label: { ar: "أدوات الباحث", en: "Researcher tools", fr: "Outils du chercheur" } }
    ]
  },

  "/guide/arabic-databases": {
    key: "guide-arabic-databases",
    eyebrow: { ar: "دليل الباحث", en: "Researcher guide", fr: "Guide du chercheur" },
    title: {
      ar: "قواعد بيانات عربية للباحثين: كيف تبحث وتصل إلى المصدر؟",
      en: "Arabic databases for researchers: how to search and reach the source",
      fr: "Bases de données arabes : chercher et atteindre la source"
    },
    intro: {
      ar: "الباحث العربي لا تنقصه الروابط، بل تنقصه طريقة تصل بين المصطلح والمصدر. تجمع قواعد البيانات العربية والإقليمية إنتاجًا علميًا وفهارس ومستودعات، لكن كل واحدة تغطي جانبًا مختلفًا. يشرح هذا الدليل أنواع هذه القواعد، وكيف تبحث فيها بكلمات مناسبة، وكيف تساعدك SAL Gate قبل البحث وبعد العثور على مصدر.",
      en: "Arabic researchers do not lack links; they need a reliable path from a term to a source. Arabic and regional databases hold journals, catalogues and repositories, but each covers a different part of the record. This guide explains the main types, how to search them with the right terms, and how SAL Gate helps before and after you find a source.",
      fr: "Les chercheurs arabes ne manquent pas de liens : il leur faut un chemin fiable du terme à la source. Les bases arabes et régionales réunissent revues, catalogues et dépôts, chacune couvrant un aspect différent. Ce guide explique les types, la recherche avec les bons termes et l’apport de SAL Gate."
    },
    sections: [
      {
        heading: { ar: "ما نعنيه بقواعد البيانات العربية؟", en: "What we mean by Arabic databases", fr: "Ce que sont les bases de données arabes" },
        body: {
          ar: [
            "عندما نقول «قواعد بيانات عربية» فإننا نقصد مصادر رقمية منظمة تحتوي على إنتاج عربي أو تغطي المنطقة العربية: منصات للدوريات والرسائل الجامعية مثل بنك المعرفة المصري ودار المنظومة، وفهارس المكتبات الوطنية والجامعية، والمستودعات المؤسسية، وقواعد المعايير والمصطلحات. لكل نوع سؤال يناسبه: هل تريد مقالًا محكّمًا، أم أطروحة، أم كتابًا، أم تعريفًا معياريًا؟",
            "الفرق بين الأنواع مهم. منصة الدوريات تجيب عن «من كتب عن الموضوع؟»، والفهرس يجيب عن «أين توجد النسخة؟»، والمستودع يجيب عن «هل يوجد نص كامل متاح؟»، وقاعدة المصطلحات تجيب عن «ما المعنى المعتمد؟». إذا خلطت بين هذه الأسئلة ضاعت وقتك في قواعد لا تحتوي ما تبحث عنه أصلًا."
          ],
          en: [
            "When we say Arabic databases, we mean structured digital sources that hold Arabic scholarship or cover the Arab region: journal and thesis platforms such as the Egyptian Knowledge Bank and Dar Almandumah, national and university library catalogues, institutional repositories, and standards or terminology databases. Each type answers a different question: is it a peer-reviewed article, a thesis, a book, a full text, or an agreed definition?",
            "The difference matters. A journal platform answers who wrote on the topic, a catalogue answers where a copy is held, a repository answers whether full text is open, and a terminology database answers what the accepted meaning is. Mixing these questions wastes time in databases that never held what you need."
          ],
          fr: [
            "Par bases de données arabes, nous entendons des sources numériques structurées contenant la production arabe ou couvrant la région : plateformes de revues et thèses comme la Bibliothèque égyptienne du savoir et Dar Almandumah, catalogues nationaux et universitaires, dépôts institutionnels et bases de normes ou de terminologie. Chaque type répond à une question différente.",
            "La distinction est importante : une plateforme indique qui a écrit, un catalogue indique où se trouve l’exemplaire, un dépôt indique si le texte est ouvert, une base terminologique indique le sens retenu. Mélanger ces questions fait perdre du temps."
          ]
        }
      },
      {
        heading: { ar: "لماذا لا تكفي قاعدة واحدة؟", en: "Why one database is not enough", fr: "Pourquoi une seule base ne suffit pas" },
        body: {
          ar: [
            "لا توجد قاعدة عربية واحدة تجمع كل شيء. تغطية المنصات التجارية تختلف عن المستودعات المفتوحة، وكثير من الأدلة والرسائل لا يظهر إلا في فهرس الجامعة، وبعض المقالات العربية تُنشر في دوريات غير مفهرسة تجاريًا. لذلك ابحث في أكثر من مكان وسجّل أين بحثت وما وجدت، لأن البحث في المصادر نفسها جزء من منهجيتك.",
            "احذر من الاعتماد على نتيجة واحدة. إذا وجدت مقالًا في منصة، ابحث عن عنوانه في فهرس أو محرك أكاديمي آخر للتحقق من بيانات النشر. وإذا لم تجد النص الكامل، فذلك لا يعني أن المصدر غير موجود؛ قد يكون مطبوعًا أو متاحًا في نسخة أخرى. دوّن هذه الحالة بوضوح بدل حذف المصدر من قائمتك."
          ],
          en: [
            "No single Arabic database holds everything. Commercial platforms differ from open repositories, many theses appear only in a university catalogue, and some Arabic articles are published in journals not indexed commercially. Search more than one place and record where you searched and what you found, because this record is part of your method.",
            "Do not rely on one hit. If you find an article on a platform, check its title in another catalogue or academic index to confirm the publication data. If full text is missing, the source is not necessarily absent; it may exist in print or another copy. Record that status clearly instead of silently deleting the source."
          ],
          fr: [
            "Aucune base arabe ne contient tout. Les plateformes commerciales diffèrent des dépôts ouverts, beaucoup de thèses n’apparaissent que dans un catalogue universitaire, et certaines revues arabes ne sont pas indexées. Cherchez à plusieurs endroits et notez où vous avez cherché : ce journal fait partie de la méthode.",
            "Ne vous fiez pas à un seul résultat. Vérifiez le titre dans un autre catalogue ou index pour confirmer les données de publication. Si le texte intégral manque, la source n’est pas forcément absente : elle peut exister en papier ou ailleurs. Notez ce statut au lieu de la supprimer."
          ]
        }
      },
      {
        heading: { ar: "كيف تبني استعلامًا عربيًا أدق؟", en: "How to build a sharper Arabic query", fr: "Construire une requête arabe plus précise" },
        body: {
          ar: [
            "ابدأ بتسمية المفهوم في القاموس قبل أن تفتح أي قاعدة. في /glossary تجد التسميات المفضّلة والبديلة بالعربية والإنجليزية والفرنسية، وفي /lingua يمكنك مقارنتها. إذا كان بحثك عن «الفهرسة» فجرّب أيضًا «التكشيف» و«cataloguing» و«catalogage»، لأن اختلاف المنصة في المصطلح قد يخفي نتائج مهمة.",
            "استخدم عبارات قصيرة ثم ضيّق بالكلمات المفتاحية: اسم الموضوع، والمنهج، والسنة، واللغة. لا تبدأ بسؤال طويل يشبه فقرة. وإن كانت النتائج كثيرة جدًا، أضف كلمة من العنوان أو اسم دورية معروفة. وإن كانت قليلة، احذف قيدًا واحدًا في كل مرة حتى تعرف أي كلمة كانت تحجب النتائج."
          ],
          en: [
            "Start with the concept label in the glossary before opening any database. In /glossary you find preferred and alternative labels in Arabic, English and French, and /lingua compares them. For cataloguing, also try indexing, cataloguing and catalogage, because terminology differences hide relevant records.",
            "Use short phrases, then narrow with keywords for topic, method, year and language. Do not start with a long paragraph. If results are too many, add a word from a known title or journal. If too few, remove one restriction at a time so you learn which term blocked the results."
          ],
          fr: [
            "Commencez par le libellé du concept dans le glossaire avant d’ouvrir une base. Dans /glossary figurent les libellés préférés et alternatifs en arabe, anglais et français, comparés dans /lingua. Pour le catalogage, essayez aussi indexation et cataloguing.",
            "Utilisez des phrases courtes, puis affinez par mots-clés : sujet, méthode, année, langue. Ne partez pas d’un paragraphe. Si les résultats sont trop nombreux, ajoutez un mot d’un titre connu. S’ils sont trop rares, retirez une contrainte à la fois."
          ]
        }
      },
      {
        heading: { ar: "كيف تساعدك SAL Gate قبل البحث وبعده؟", en: "How SAL Gate helps before and after searching", fr: "L’apport de SAL Gate avant et après" },
        body: {
          ar: [
            "SAL Gate لا يستبدل قواعد البيانات الكبيرة، بل يجهّزك للوصول إليها. قبل البحث استخدم /glossary و/search لضبط المصطلح، و/lingua لمعرفة مقابله الإنجليزي والفرنسي. وإذا أردت أن ترى العلاقات بين الموضوعات، افتح /tree و/atlas. بعد البحث استخدم /sources و/library لقراءة سجلات المصادر المرتبطة بمفاهيم المنصة، ومقارنة النوع والسنة والرابط.",
            "عندما تعود من قاعدة عربية بمصدر جديد، سجّل بياناته كاملة في دفترك: العنوان، الجهة، السنة، الرابط، تاريخ الاطلاع. ثم اربط المصدر بالمفهوم الذي درسته. هذه العادة الصغيرة تحوّل قائمة الروابط إلى مكتبة بحث حقيقية، وتجعل الاقتباس والاستشهاد في النهاية أسهل بكثير."
          ],
          en: [
            "SAL Gate does not replace large databases; it prepares you to use them well. Before searching, use /glossary and /search to settle the term, and /lingua to find its English and French counterpart. To see how topics connect, open /tree and /atlas. After searching, use /sources and /library to read records linked to platform concepts and compare type, year and link.",
            "When you return from an Arabic database with a new source, record its full details: title, publisher, year, link and access date. Then link it to the concept you studied. This small habit turns a list of links into a real research library and makes citation much easier at the end."
          ],
          fr: [
            "SAL Gate ne remplace pas les grandes bases : il vous prépare à mieux les utiliser. Avant, utilisez /glossary et /search pour fixer le terme, et /lingua pour son équivalent anglais et français. Pour voir les liens entre sujets, ouvrez /tree et /atlas. Après, utilisez /sources et /library pour lire les notices liées aux concepts et comparer type, année et lien.",
            "Quand vous revenez d’une base arabe avec une source, notez titre, éditeur, année, lien et date de consultation, puis reliez-la au concept étudié. Cette habitude transforme une liste de liens en bibliothèque réelle."
          ]
        }
      }
    ],
    steps: [
      { ar: "حدّد نوع المصدر المطلوب: مقال، أطروحة، كتاب، معيار أم تعريف.", en: "Decide the source type you need: article, thesis, book, standard or definition.", fr: "Définissez le type voulu : article, thèse, livre, norme ou définition." },
      { ar: "اضبط المصطلح من /glossary و/lingua قبل فتح القاعدة.", en: "Settle the term in /glossary and /lingua before opening a database.", fr: "Fixez le terme dans /glossary et /lingua avant d’ouvrir une base." },
      { ar: "ابدأ باستعلام قصير ثم أضف قيدًا واحدًا في كل مرة.", en: "Start with a short query, then add one restriction at a time.", fr: "Commencez par une requête courte, puis ajoutez une contrainte à la fois." },
      { ar: "سجّل المكان الذي بحثت فيه وتاريخ البحث وما استبعدته.", en: "Record where you searched, the date, and what you excluded.", fr: "Notez où vous avez cherché, la date et ce que vous avez exclu." },
      { ar: "تحقق من بيانات المصدر في صفحة /sources أو في الفهرس الرسمي.", en: "Verify the source record on /sources or in the official catalogue.", fr: "Vérifiez la notice dans /sources ou dans le catalogue officiel." }
    ],
    faq: [
      { q: { ar: "هل SAL Gate قاعدة بيانات عربية؟", en: "Is SAL Gate an Arabic database?", fr: "SAL Gate est-il une base de données arabe ?" }, a: { ar: "SAL Gate منصة مرجعية تجمع قاموسًا ومصادر مرتبطة به، وليست بديلًا عن قواعد الدوريات الكبيرة. استخدمها لضبط المصطلحات والوصول إلى المصادر ثم ابحث في القواعد المتخصصة.", en: "SAL Gate is a reference platform with a glossary and linked sources, not a replacement for large journal databases. Use it to settle terminology and reach sources, then search specialist databases.", fr: "SAL Gate est une plateforme de référence avec glossaire et sources liées, pas un substitut aux grandes bases de revues. Utilisez-la pour fixer les termes puis cherchez ailleurs." } },
      { q: { ar: "هل أحتاج إلى معرفة الإنجليزية للبحث؟", en: "Do I need English to search?", fr: "Faut-il connaître l’anglais pour chercher ?" }, a: { ar: "لا، لكن معرفة المقابل الإنجليزي تساعد كثيرًا. استخدم /lingua لترى التسميات الثلاث وتختار الكلمة التي تفتح نتائج أكثر في كل قاعدة.", en: "No, but knowing the English equivalent helps. Use /lingua to see all three labels and choose the word that opens more results in each database.", fr: "Non, mais l’équivalent anglais aide. Utilisez /lingua pour voir les trois libellés et choisir le mot le plus efficace." } },
      { q: { ar: "ماذا أفعل إذا لم أجد النص الكامل؟", en: "What if I cannot find the full text?", fr: "Que faire sans texte intégral ?" }, a: { ar: "ابحث عن نسخة أخرى أو نسخة مطبوعة، وسجّل حالة الوصول بوضوح. لا تعتمد على ملخص وحده إذا كان القرار يعتمد على تفاصيل المنهجية أو النتائج.", en: "Look for another copy or a print copy, and record the access status clearly. Do not rely on an abstract alone when your decision depends on method or results.", fr: "Cherchez un autre exemplaire ou la version papier, et notez le statut d’accès. Ne vous fiez pas au seul résumé si la méthode compte." } }
    ],
    related: [
      { href: "/sources", label: { ar: "المصادر", en: "Sources", fr: "Sources" } },
      { href: "/library", label: { ar: "المكتبة", en: "Library", fr: "Bibliothèque" } },
      { href: "/glossary", label: { ar: "القاموس", en: "Glossary", fr: "Glossaire" } },
      { href: "/search", label: { ar: "البحث", en: "Search", fr: "Recherche" } },
      { href: "/assistant", label: { ar: "مساعد البحث", en: "Research assistant", fr: "Assistant de recherche" } },
      { href: "/research", label: { ar: "البحث العلمي", en: "Research workspace", fr: "Espace de recherche" } },
      { href: "/nut", label: { ar: "خريطة نوت", en: "Nut map", fr: "Carte Nut" } },
      { href: "/guide/arabic-research-sources", label: { ar: "دليل المصادر", en: "Sources guide", fr: "Guide des sources" } },
      { href: "/guide/source-management-citations", label: { ar: "إدارة المصادر والاستشهادات", en: "Source management and citations", fr: "Gestion des sources et citations" } },
      { href: "/guide/researcher-tools", label: { ar: "أدوات الباحث", en: "Researcher tools", fr: "Outils du chercheur" } }
    ]
  },

  "/guide/arabic-scientific-research": {
    key: "guide-arabic-research",
    eyebrow: { ar: "دليل الباحث", en: "Researcher guide", fr: "Guide du chercheur" },
    title: {
      ar: "بحث علمي عربي: خطوات عملية من السؤال إلى المصدر",
      en: "Arabic academic research: practical steps from question to source",
      fr: "Recherche scientifique arabe : de la question à la source"
    },
    intro: {
      ar: "البحث العلمي بالعربية ليس ترجمة حرفية لمنهج أجنبي، بل عمل له لغته ومصادره وأدواته. يبدأ من سؤال ضيق واضح، ثم يمر بتحديد المصطلح وجمع المصادر وفرزها، وينتهي بكتابة قابلة للتحقق. يعرض هذا الدليل مسارًا عمليًا يستخدم أدوات SAL Gate في كل مرحلة، من القاموس إلى مساحة البحث العلمي.",
      en: "Academic research in Arabic is not a literal translation of a foreign method; it has its own language, sources and tools. It starts with a narrow, clear question, moves through terminology and source screening, and ends with verifiable writing. This guide offers a practical path using SAL Gate at each stage.",
      fr: "La recherche scientifique en arabe n’est pas une traduction littérale d’une méthode étrangère : elle a sa langue, ses sources et ses outils. Elle part d’une question précise, passe par la terminologie et le tri des sources, et aboutit à un texte vérifiable. Ce guide propose un parcours avec SAL Gate."
    },
    sections: [
      {
        heading: { ar: "ابدأ بسؤال ضيق لا بموضوع واسع", en: "Start with a narrow question, not a broad topic", fr: "Partir d’une question précise" },
        body: {
          ar: [
            "أكثر ما يتعثر فيه الباحث المبتدئ أن يبدأ بموضوع مثل «المكتبات الرقمية» ثم يجد آلاف النتائج ولا يعرف أيها يخدمه. حوّل الموضوع إلى سؤال: ما أثر رقمنة الفهارس على استخدام الباحثين للمصادر العربية في الجامعات؟ السؤال الضيق يحدد المجتمع والسياق والمتغير الذي تدرسه، ويجعل اختيار المصادر أسهل.",
            "اكتب السؤال في جملة واحدة، ثم اكتب تحته ثلاثة أسئلة فرعية. إذا لم تستطع، فالسؤال ما زال واسعًا. استخدم /compass لبناء مسار من الموضوع إلى المفاهيم والعلاقات والوسوم، واستخدم /search للتأكد من أن المصطلحات التي اخترتها موجودة في القاموس وليست منفصلة عن الاستخدام العلمي."
          ],
          en: [
            "A common mistake is to start with a broad topic such as digital libraries and then face thousands of results without a way to choose. Turn the topic into a question: how does catalogue digitisation affect researchers' use of Arabic sources in universities? A narrow question fixes the setting, the context and the variable, and makes source selection easier.",
            "Write the question in one sentence, then list three sub-questions. If you cannot, the question is still too broad. Use /compass to build a path from topic to concepts, relations and tags, and /search to confirm that your terms exist in the glossary and in scholarly usage."
          ],
          fr: [
            "L’erreur fréquente est de partir d’un sujet large comme les bibliothèques numériques, puis d’affronter des milliers de résultats sans critère. Transformez le sujet en question : comment la numérisation des catalogues affecte-t-elle l’usage des sources arabes à l’université ? Une question précise fixe le contexte et la variable.",
            "Écrivez la question en une phrase, puis trois sous-questions. Sinon, elle reste trop large. Utilisez /compass pour construire un parcours concepts-relations-mots-clés, et /search pour vérifier les termes dans le glossaire."
          ]
        }
      },
      {
        heading: { ar: "اضبط المصطلح قبل جمع المصادر", en: "Settle terminology before collecting sources", fr: "Fixer les termes avant les sources" },
        body: {
          ar: [
            "المصطلح في العلوم العربية يتغير بين مدرسة وأخرى: ما يسمى «التكشيف» قد يظهر باسم «الفهرسة الموضوعية»، وما يسمى «الميتاداتا» يظهر أحيانًا «البيانات الوصفية». إذا بحثت بلفظ واحد فقط فستفوتك مصادر كثيرة. افتح /glossary واقرأ التسميات المفضّلة والبديلة، ثم قارنها في /lingua قبل أن تبدأ البحث في القواعد.",
            "دوّن قائمة مصطلحاتك في جدول من ثلاثة أعمدة: العربي، الإنجليزي، الفرنسي. استخدمها في كل قاعدة وأضف إليها المرادفات التي تظهر في عناوين المصادر. هذه القائمة ستكون أيضًا مفتاح فهرسك النهائي وستساعد القارئ على فهم لماذا اخترت هذه الكلمات في البحث."
          ],
          en: [
            "Arabic scholarly terminology varies between schools: indexing may appear as subject cataloguing, and metadata may appear as descriptive data. Searching with one word will miss many sources. Open /glossary, read preferred and alternative labels, and compare them in /lingua before searching databases.",
            "Keep a three-column terminology table: Arabic, English, French. Use it in every database and add synonyms that appear in source titles. This table later becomes the key to your final index and shows the reader why you chose these search terms."
          ],
          fr: [
            "La terminologie arabe varie selon les écoles : l’indexation peut apparaître comme catalogage thématique, les métadonnées comme données descriptives. Chercher avec un seul mot fait manquer des sources. Ouvrez /glossary, lisez les libellés préférés et alternatifs, comparez-les dans /lingua.",
            "Tenez un tableau à trois colonnes : arabe, anglais, français. Utilisez-le dans chaque base et ajoutez les synonymes vus dans les titres. Ce tableau servira aussi d’index final et expliquera vos choix au lecteur."
          ]
        }
      },
      {
        heading: { ar: "اجمع المصادر وافرزها بأثر مكتوب", en: "Collect and screen sources with a written trail", fr: "Collecter et trier avec une trace écrite" },
        body: {
          ar: [
            "لا تجمع المصادر في قائمة بلا قرارات. أنشئ سجلًا صغيرًا لكل مصدر: العنوان، المؤلف، السنة، نوعه، لماذا اخترته أو استبعدته. استخدم /sources لقراءة سجلات المنصة و/library لبناء قائمة قراءة أولية، ثم انتقل إلى /research إذا كان بحثك مراجعة منهجية. هناك تسجّل نتائج البحث والفرز والمكرر والمستبعد، ويُبنى من قراراتك مخطط تدفق واضح.",
            "اقرأ العنوان والملخص أولًا، ثم لا تقرأ النص الكامل إلا إذا اجتاز المصدر سؤال الفرز. سجّل سبب الاستبعاد بجملة واحدة، مثل «عينته طلاب مدارس فقط» أو «لا يتناول السياق العربي». هذه الجمل ستوفر عليك أسابيع عند كتابة المنهجية، وتحميك من إعادة قراءة ما استبعدته."
          ],
          en: [
            "Do not collect sources in a list without decisions. Keep a small record for each: title, author, year, type, and why you included or excluded it. Use /sources to read platform records and /library to build an initial reading list, then move to /research for a systematic review. There you record searches, screening, duplicates and exclusions, and your decisions feed a clear flow diagram.",
            "Read title and abstract first; read the full text only if the source passes your screening question. Record each exclusion in one sentence, such as school pupils only or no Arab context. These notes save weeks when writing the method section."
          ],
          fr: [
            "Ne collectionnez pas des sources sans décisions. Tenez une fiche par source : titre, auteur, année, type, raison d’inclusion ou d’exclusion. Utilisez /sources pour les notices et /library pour une liste de lecture, puis /research pour une revue systématique : recherches, criblage, doublons et exclusions alimentent un diagramme clair.",
            "Lisez titre et résumé d’abord ; le texte intégral seulement si la source passe votre question de tri. Notez chaque exclusion en une phrase : élèves du secondaire seulement, pas de contexte arabe. Ces notes font gagner des semaines."
          ]
        }
      },
      {
        heading: { ar: "اكتب واستشهد دون أن تفقد الدليل", en: "Write and cite without losing the evidence", fr: "Rédiger et citer sans perdre la preuve" },
        body: {
          ar: [
            "ابدأ الكتابة من مخطط الأقسام لا من المقدمة. لكل قسم فكرة واحدة ودليل واحد على الأقل من مصدر قرأته. استخدم زر الاستشهاد في صفحة المفهوم أو صفحة المصدر للحصول على صيغة APA أو MLA أو BibTeX، ثم راجع البيانات يدويًا قبل اللصق لأن المسؤولية النهائية لك.",
            "إذا لم تجد دليلًا يدعم جملة، فاحذف الجملة أو أعد صياغتها كسؤال. وإذا كان المصدر ناقص البيانات، اذكر ذلك بوضوح ولا تخترع سنة أو صفحة. في النهاية راجع قائمة المراجع مرة واحدة للتأكد من أن كل اقتباس داخل النص له مرجع، وأن كل مرجع استُخدم فعلًا."
          ],
          en: [
            "Write from a section outline, not from the introduction. Each section needs one idea and at least one piece of evidence from a source you read. Use the citation button on a concept or source page for APA, MLA or BibTeX, then check the data manually because final responsibility is yours.",
            "If no evidence supports a sentence, delete it or turn it into a question. If a source record is incomplete, say so clearly and do not invent a year or page. At the end, check that every in-text citation has a reference and every reference was actually used."
          ],
          fr: [
            "Rédigez à partir d’un plan, pas de l’introduction. Chaque section porte une idée et au moins une preuve lue. Utilisez le bouton de citation d’une fiche concept ou source pour APA, MLA ou BibTeX, puis vérifiez les données à la main.",
            "Sans preuve, supprimez la phrase ou transformez-la en question. Si une notice est incomplète, dites-le et n’inventez ni année ni page. Vérifiez enfin que chaque citation dans le texte a sa référence et vice versa."
          ]
        }
      }
    ],
    steps: [
      { ar: "حوّل موضوعك إلى سؤال واحد وثلاثة أسئلة فرعية.", en: "Turn your topic into one question and three sub-questions.", fr: "Transformez le sujet en une question et trois sous-questions." },
      { ar: "ثبّت المصطلحات العربية والإنجليزية والفرنسية في /glossary و/lingua.", en: "Fix the Arabic, English and French terms in /glossary and /lingua.", fr: "Fixez les termes arabe, anglais et français dans /glossary et /lingua." },
      { ar: "ابحث في أكثر من مصدر وسجّل مكان البحث وتاريخه.", en: "Search in more than one source and record where and when you searched.", fr: "Cherchez dans plusieurs sources et notez où et quand." },
      { ar: "افرز الدراسات في /research وسجّل سبب كل استبعاد.", en: "Screen studies in /research and record each exclusion reason.", fr: "Criblez les études dans /research et notez chaque motif d’exclusion." },
      { ar: "استشهد بالمصادر الأصلية وراجع قائمتك النهائية.", en: "Cite the original sources and review your final reference list.", fr: "Citez les sources d’origine et relisez la bibliographie." }
    ],
    faq: [
      { q: { ar: "كيف أختار موضوع بحث علمي؟", en: "How do I choose a research topic?", fr: "Comment choisir un sujet de recherche ?" }, a: { ar: "ابدأ من سؤال تشتغل عليه لا من عنوان جميل. ابحث في /search عن ثلاثة مفاهيم قريبة، وتأكد أن لديك مصدرًا أو مصدرين يمكنك قراءتهما، ثم صغّر الموضوع حتى يصبح سؤالًا قابلًا للإجابة.", en: "Start from a question you can work on, not a nice title. Search three nearby concepts in /search, make sure you have one or two readable sources, then narrow the topic into an answerable question.", fr: "Partez d’une question traitable, pas d’un joli titre. Cherchez trois concepts proches dans /search, assurez-vous d’avoir une ou deux sources lisibles, puis resserrez." } },
      { q: { ar: "هل يمكنني الاعتماد على هيباتيا في البحث؟", en: "Can I rely on Hypatia for research?", fr: "Puis-je m’appuyer sur Hypatie ?" }, a: { ar: "استخدمها للاستكشاف وضبط السؤال، ثم افتح الروابط والمصادر وتحقق منها. هي ليست بديلًا عن قراءة الأدبيات ولا عن حكم المشرف.", en: "Use it to explore and shape the question, then open and verify the linked sources. It does not replace reading the literature or your supervisor's judgement.", fr: "Utilisez-le pour explorer et cadrer, puis ouvrez et vérifiez les sources. Il ne remplace ni la lecture ni l’avis du directeur." } },
      { q: { ar: "ما الفرق بين /search و/research؟", en: "What is the difference between /search and /research?", fr: "Quelle différence entre /search et /research ?" }, a: { ar: "‏/search يبحث في مفاهيم القاموس وتسمياته، أما /research فمساحة مشروع للمراجعة المنهجية تشمل البحث والفرز والقرارات ومخطط PRISMA.", en: "/search looks up glossary concepts and labels, while /research is a project workspace for systematic review, screening, decisions and a PRISMA flow.", fr: "/search cherche dans les concepts et libellés du glossaire ; /research est un espace de revue systématique avec criblage, décisions et diagramme PRISMA." } }
    ],
    related: [
      { href: "/research", label: { ar: "البحث العلمي", en: "Research workspace", fr: "Espace de recherche" } },
      { href: "/glossary", label: { ar: "القاموس", en: "Glossary", fr: "Glossaire" } },
      { href: "/search", label: { ar: "البحث", en: "Search", fr: "Recherche" } },
      { href: "/assistant", label: { ar: "مساعد البحث", en: "Research assistant", fr: "Assistant de recherche" } },
      { href: "/sources", label: { ar: "المصادر", en: "Sources", fr: "Sources" } },
      { href: "/library", label: { ar: "المكتبة", en: "Library", fr: "Bibliothèque" } },
      { href: "/nut", label: { ar: "خريطة نوت", en: "Nut map", fr: "Carte Nut" } },
      { href: "/guide/research-methodology", label: { ar: "منهجية البحث العلمي", en: "Research methodology", fr: "Méthodologie" } },
      { href: "/guide/arabic-databases", label: { ar: "قواعد بيانات عربية", en: "Arabic databases", fr: "Bases de données arabes" } },
      { href: "/guide/source-management-citations", label: { ar: "إدارة المصادر والاستشهادات", en: "Source management and citations", fr: "Gestion des sources et citations" } }
    ]
  },

  "/guide/research-methodology": {
    key: "guide-research-methodology",
    eyebrow: { ar: "دليل الباحث", en: "Researcher guide", fr: "Guide du chercheur" },
    title: {
      ar: "منهجية البحث العلمي: دليل عملي خطوة بخطوة",
      en: "Research methodology: a practical step-by-step guide",
      fr: "Méthodologie de la recherche : guide pratique étape par étape"
    },
    intro: {
      ar: "منهجية البحث العلمي هي الجواب عن سؤال: كيف ستجيب عن سؤالك بطريقة يمكن لغيرك فحصها؟ ليست قائمة مصطلحات، بل سلسلة قرارات مترابطة: تصميم البحث، والعينة، والأدوات، والتحليل، والأخلاقيات. يشرح هذا الدليل كل قرار بلغة مبسّطة، ويبيّن كيف تستخدم SAL Gate لتوثيق مسارك من السؤال إلى النتائج.",
      en: "Research methodology answers one question: how will you answer your question in a way another person can check? It is a chain of connected decisions: design, sample, instruments, analysis and ethics. This guide explains each decision in plain language and shows how SAL Gate helps you document the path from question to results.",
      fr: "La méthodologie répond à une question : comment répondrez-vous de façon vérifiable par autrui ? C’est une chaîne de décisions : design, échantillon, outils, analyse et éthique. Ce guide explique chaque étape simplement et montre comment SAL Gate aide à documenter le parcours."
    },
    sections: [
      {
        heading: { ar: "السؤال والفرضية والأهداف", en: "Question, hypothesis and objectives", fr: "Question, hypothèse et objectifs" },
        body: {
          ar: [
            "المنهجية تبدأ من السؤال لا من الأداة. إذا كان سؤالك «كيف؟» أو «لماذا؟» فأنت أقرب إلى التصميم النوعي، وإذا كان «ما مدى العلاقة بين متغيرين؟» فأنت أقرب إلى التصميم الكمي. اكتب نوع السؤال قبل أن تختار الاستبيان أو المقابلة، لأن اختيار الأداة قبل السؤال هو أكثر سبب شائع لبحث لا يجيب عن شيء.",
            "الفرضية ليست شرطًا في كل بحث، لكن إن استخدمتها فيجب أن تكون قابلة للاختبار ومربوطة بمتغيرات واضحة. اكتب هدفًا واحدًا رئيسيًا وثلاثة أهداف فرعية، ثم تحقق أن كل هدف يقابله سؤال أو مؤشر. إذا لم تستطع ربط هدف بمؤشر، فالأرجح أنه أوسع من بحثك."
          ],
          en: [
            "Methodology starts from the question, not the tool. A how or why question usually points to qualitative design; a question about the relation between two variables points to quantitative design. Write the question type before choosing a survey or interview, because choosing the tool first is a common reason a study answers nothing.",
            "A hypothesis is not required in every study, but if you use one it must be testable and tied to clear variables. Write one main objective and three sub-objectives, then check that each objective matches a question or indicator. If an objective has no indicator, it is probably outside your study."
          ],
          fr: [
            "La méthode part de la question, pas de l’outil. Une question comment ou pourquoi mène plutôt à un design qualitatif ; une question sur la relation entre deux variables à un design quantitatif. Écrivez le type de question avant de choisir questionnaire ou entretien.",
            "L’hypothèse n’est pas obligatoire, mais si vous l’utilisez elle doit être testable et liée à des variables claires. Écrivez un objectif principal et trois sous-objectifs, puis associez chaque objectif à une question ou un indicateur."
          ]
        }
      },
      {
        heading: { ar: "اختيار التصميم والعينة", en: "Choosing design and sample", fr: "Choisir le design et l’échantillon" },
        body: {
          ar: [
            "التصميم هو خطة جمع البيانات وتحليلها. حدد أولًا مجتمع البحث بدقة: من هم الأفراد أو الوثائق أو المؤسسات الذين ينطبق عليهم سؤالك؟ ثم اختر طريقة الوصول إليهم: مسح شامل، عينة عشوائية، عينة قصدية، أو دراسة حالة. لا تكتب «عينة عشوائية» إن كنت ستسأل زملاءك فقط، فالوصف يجب أن يطابق ما فعلته.",
            "اكتب حجم العينة أو عدد الوثائق قبل البدء، واذكر معيار الإدخال والاستبعاد. في البحوث الوثائقية والمكتبية، العينة قد تكون سجلًا أو مجموعة مقالات أو فترة زمنية محددة. اجعل المعيار قابلًا للتطبيق ومكتوبًا قبل رؤية النتائج، حتى لا تتحول المنهجية إلى تبرير لما جمعته."
          ],
          en: [
            "Design is your plan for collecting and analysing data. First define the population precisely: which people, documents or institutions does your question concern? Then choose access: full census, random sample, purposive sample or case study. Do not call it random if you only ask colleagues; the description must match what you did.",
            "State sample size or number of documents before starting, with inclusion and exclusion criteria. In documentary and library research, the sample may be a register, a set of articles or a defined period. Write criteria before seeing results so methodology does not become a justification for what you collected."
          ],
          fr: [
            "Le design est votre plan de collecte et d’analyse. Définissez d’abord la population : quelles personnes, quels documents, quelles institutions ? Puis le mode d’accès : recensement, échantillon aléatoire, raisonné ou étude de cas. Ne dites pas aléatoire si vous interrogez seulement des collègues.",
            "Fixez la taille ou le nombre de documents avant de commencer, avec critères d’inclusion et d’exclusion. En recherche documentaire, l’échantillon peut être un registre, un corpus d’articles ou une période. Écrivez les critères avant de voir les résultats."
          ]
        }
      },
      {
        heading: { ar: "جمع البيانات وأخلاقيات البحث", en: "Data collection and research ethics", fr: "Collecte des données et éthique" },
        body: {
          ar: [
            "أداة جمع البيانات يجب أن تقيس ما وعدت به في السؤال. اختبر الاستبيان أو دليل المقابلة على حالة صغيرة قبل التطبيق، وسجّل التعديلات التي أجريتها. في البحوث التي تشمل أشخاصًا، احصل على موافقتهم المستنيرة، واحم بياناتهم، ولا تنشر ما يسمح بتمييزهم دون إذن. وفي البحوث الوثائقية، احترم حقوق النشر واذكر طريقة الاقتباس.",
            "سجّل تاريخ الجمع والمكان والأداة المستخدمة. إذا استخدمت ملفات أو ملاحظات، احتفظ بنسخة أصلية ونسخة للتحليل، ولا تعدّل الأصل. هذه التفاصيل تجعل البحث قابلًا للتكرار، وتساعدك إذا سألك المشرف كيف وصلت إلى رقم معين أو كيف تعاملت مع البيانات الناقصة."
          ],
          en: [
            "Your instrument must measure what your question promised. Test the questionnaire or interview guide on a small case before use and record changes. In research with people, obtain informed consent, protect their data and do not publish identifiable details without permission. In documentary research, respect copyright and state your citation method.",
            "Record collection date, place and instrument. If you use files or notes, keep an original copy and an analysis copy, and do not edit the original. These details make the study repeatable and help you answer your supervisor about any number or missing data."
          ],
          fr: [
            "Votre outil doit mesurer ce que la question annonce. Testez questionnaire ou guide d’entretien sur un petit cas et notez les modifications. Pour les personnes, obtenez un consentement éclairé, protégez les données et ne publiez rien d’identifiable sans accord. Pour les documents, respectez le droit d’auteur.",
            "Notez date, lieu et outil de collecte. Conservez une copie originale et une copie d’analyse sans modifier l’original. Ces détails rendent l’étude reproductible."
          ]
        }
      },
      {
        heading: { ar: "التحليل وكتابة قسم المنهجية", en: "Analysis and writing the methods section", fr: "Analyse et rédaction de la méthode" },
        body: {
          ar: [
            "التحليل يبدأ من أسئلتك. في البيانات الكمية استخدم الإحصاء المناسب لنوع المتغيرات، واذكر البرنامج أو الطريقة. في البيانات النوعية حدد طريقة الترميز: كيف صنفت المقاطع إلى موضوعات، وهل راجعت التصنيف مع شخص آخر؟ لا تكتب «تم التحليل» فقط؛ القارئ يحتاج إلى أن يفهم كيف انتقلت من البيانات الخام إلى النتيجة.",
            "قسم المنهجية يُكتب بصيغة الماضي وبترتيب زمني واضح: التصميم، العينة، الأداة، الجمع، التحليل، الحدود. استخدم /research لتسجيل قرارات المراجعة المنهجية وفرز الدراسات، و/compass لضبط المفاهيم، و/glossary لتعريف المصطلحات. وإذا استخدمت مساعدًا آليًا في أي مرحلة، فاذكره بوضوح ولا تنسب إليه قرارًا علميًا لم تراجعه."
          ],
          en: [
            "Analysis starts from your questions. For quantitative data, use statistics suitable for your variable types and name the software or method. For qualitative data, describe coding: how you grouped passages into themes and whether someone reviewed the coding. Do not write only that analysis was performed; the reader must see how raw data led to results.",
            "Write the methods section in the past tense and clear order: design, sample, instrument, collection, analysis, limitations. Use /research to record systematic review decisions and screening, /compass to frame concepts, and /glossary to define terms. If you used an automated assistant at any stage, disclose it and do not attribute an unreviewed scholarly decision to it."
          ],
          fr: [
            "L’analyse part de vos questions. Pour les données quantitatives, utilisez les statistiques adaptées et nommez l’outil. Pour les données qualitatives, décrivez le codage : regroupement en thèmes, relecture par un tiers. N’écrivez pas seulement que l’analyse a été faite.",
            "Rédigez la méthode au passé et dans l’ordre : design, échantillon, outil, collecte, analyse, limites. Utilisez /research pour les décisions de revue systématique, /compass pour le cadre conceptuel et /glossary pour les termes. Déclarez tout usage d’un assistant automatique."
          ]
        }
      }
    ],
    steps: [
      { ar: "اكتب السؤال ونوعه ثم حدد هدفًا رئيسيًا وثلاثة أهداف فرعية.", en: "Write the question and its type, then one main and three sub-objectives.", fr: "Écrivez la question et son type, puis un objectif principal et trois sous-objectifs." },
      { ar: "حدد مجتمع البحث والعينة ومعياري الإدخال والاستبعاد.", en: "Define the population, sample and inclusion and exclusion criteria.", fr: "Définissez population, échantillon et critères d’inclusion et d’exclusion." },
      { ar: "اختر الأداة واختبرها على حالة صغيرة قبل التطبيق.", en: "Choose the instrument and test it on a small case before use.", fr: "Choisissez l’outil et testez-le sur un petit cas." },
      { ar: "وثّق الجمع والتحليل والقرارات في /research إن كان العمل مراجعة منهجية.", en: "Document collection, analysis and decisions in /research for a systematic review.", fr: "Documentez collecte, analyse et décisions dans /research pour une revue systématique." },
      { ar: "اكتب قسم المنهجية بالترتيب واذكر حدود البحث بوضوح.", en: "Write the methods section in order and state limitations clearly.", fr: "Rédigez la méthode dans l’ordre et exposez clairement les limites." }
    ],
    faq: [
      { q: { ar: "ما الفرق بين المنهج والطريقة؟", en: "What is the difference between methodology and method?", fr: "Différence entre méthodologie et méthode ?" }, a: { ar: "المنهج هو الإطار العام ومنطق البحث: كيف نعرف؟ أما الطريقة فهي الإجراء العملي مثل الاستبيان أو المقابلة أو تحليل المحتوى. المنهجية تجمع الاثنين في خطة واحدة.", en: "Methodology is the overall framework and logic of inquiry; a method is a practical procedure such as a survey, interview or content analysis. Methodology connects both in one plan.", fr: "La méthodologie est le cadre et la logique de la recherche ; la méthode est une procédure concrète : questionnaire, entretien, analyse de contenu." } },
      { q: { ar: "هل يجب استخدام برنامج إحصائي؟", en: "Must I use statistical software?", fr: "Faut-il un logiciel statistique ?" }, a: { ar: "إذا كان تحليلك كميًا فاستخدم الأداة المناسبة واذكرها. أما في البحوث الوثائقية البسيطة فقد يكفي جدول منظم، لكن يجب أن يكون التصنيف واضحًا وقابلًا للتكرار.", en: "For quantitative analysis use a suitable tool and name it. Simple documentary work may only need a structured table, but coding must be clear and repeatable.", fr: "Pour une analyse quantitative, utilisez un outil adapté et nommez-le. Un travail documentaire simple peut se contenter d’un tableau structuré, si le codage reste clair." } },
      { q: { ar: "كيف أوثّق قرارات الفرز في المراجعة المنهجية؟", en: "How do I record screening decisions in a systematic review?", fr: "Comment consigner les décisions de criblage ?" }, a: { ar: "افتح /research وأنشئ مشروعًا، ثم سجّل نتائج البحث ومكررها وما استبعدته وسببه. هذه القرارات تُستخدم لبناء مخطط PRISMA وخريطة الأدلة.", en: "Open /research, create a project, and record search results, duplicates, exclusions and reasons. These decisions build the PRISMA flow and evidence map.", fr: "Ouvrez /research, créez un projet et notez résultats, doublons, exclusions et motifs. Ces décisions alimentent le diagramme PRISMA et la carte des preuves." } }
    ],
    related: [
      { href: "/research", label: { ar: "البحث العلمي", en: "Research workspace", fr: "Espace de recherche" } },
      { href: "/glossary", label: { ar: "القاموس", en: "Glossary", fr: "Glossaire" } },
      { href: "/search", label: { ar: "البحث", en: "Search", fr: "Recherche" } },
      { href: "/assistant", label: { ar: "مساعد البحث", en: "Research assistant", fr: "Assistant de recherche" } },
      { href: "/sources", label: { ar: "المصادر", en: "Sources", fr: "Sources" } },
      { href: "/library", label: { ar: "المكتبة", en: "Library", fr: "Bibliothèque" } },
      { href: "/nut", label: { ar: "خريطة نوت", en: "Nut map", fr: "Carte Nut" } },
      { href: "/compass", label: { ar: "البوصلة", en: "Compass", fr: "Boussole" } },
      { href: "/guide/arabic-scientific-research", label: { ar: "بحث علمي عربي", en: "Arabic academic research", fr: "Recherche scientifique arabe" } },
      { href: "/guide/researcher-tools", label: { ar: "أدوات الباحث", en: "Researcher tools", fr: "Outils du chercheur" } }
    ]
  },

  "/guide/source-management-citations": {
    key: "guide-source-citations",
    eyebrow: { ar: "دليل الباحث", en: "Researcher guide", fr: "Guide du chercheur" },
    title: {
      ar: "إدارة المصادر والاستشهادات: دليل الباحث العربي",
      en: "Source management and citations: a guide for Arabic researchers",
      fr: "Gestion des sources et citations : guide du chercheur arabe"
    },
    intro: {
      ar: "إدارة المصادر ليست خطوة أخيرة قبل التسليم، بل عادة ترافق البحث من أول يوم. حين تعرف ماذا قرأت ولماذا احتفظت به، يصبح الاستشهاد أسرع وأصدق. يشرح هذا الدليل كيف تنظم سجلاتك، وكيف تستشهد داخل النص وتبني قائمة المراجع، وكيف تستخدم أدوات SAL Gate لتقليل الأخطاء دون أن تخترع بيانات.",
      en: "Source management is not a last step before submission; it is a habit that starts on day one. When you know what you read and why you kept it, citation becomes faster and more honest. This guide explains how to organise records, cite in text and build a reference list, and how SAL Gate tools reduce errors without inventing data.",
      fr: "Gérer ses sources n’est pas une étape finale : c’est une habitude dès le premier jour. Savoir ce que vous avez lu et pourquoi vous le gardez rend la citation plus rapide et plus honnête. Ce guide explique l’organisation des fiches, la citation dans le texte, la bibliographie et l’usage de SAL Gate."
    },
    sections: [
      {
        heading: { ar: "ابدأ سجل المصادر من أول قراءة", en: "Start a source record on your first read", fr: "Ouvrir une fiche dès la première lecture" },
        body: {
          ar: [
            "أنشئ لكل مصدر سجلًا واحدًا يحتوي: المؤلف، السنة، العنوان، نوع المصدر، الناشر أو الدورية، الرابط أو DOI، تاريخ الاطلاع، وملاحظة من سطرين عن الفكرة التي تخدم بحثك. لا تنتظر حتى تكتب الفصل الأول؛ فبعد أسبوعين لن تتذكر من أي صفحة أخذت الجملة ولا لماذا حفظت الرابط.",
            "استخدم /library لبناء قائمة قراءة أولية من مصادر المنصة، و/sources لقراءة السجل التفصيلي للمصدر ومفاهيمه المرتبطة. إذا وجدت مصدرًا خارج المنصة، أضفه إلى ملفك الخاص بالبيانات نفسها. الهدف أن يكون لديك مصدر واحد للحقيقة، لا أوراق متفرقة في المتصفح والهاتف."
          ],
          en: [
            "Create one record per source with author, year, title, source type, publisher or journal, link or DOI, access date, and a two-line note on the idea it contributes to your study. Do not wait until you write the first chapter; after two weeks you will not remember which page a sentence came from or why you saved the link.",
            "Use /library to build an initial reading list from platform sources, and /sources to read a detailed record and its linked concepts. For sources outside the platform, add them to your own file with the same fields. You want one source of truth, not scattered browser tabs and phone notes."
          ],
          fr: [
            "Créez une fiche par source : auteur, année, titre, type, éditeur ou revue, lien ou DOI, date de consultation, et deux lignes sur l’idée apportée. N’attendez pas le premier chapitre : deux semaines plus tard, vous ne saurez plus d’où vient une phrase.",
            "Utilisez /library pour une liste de lecture à partir des sources de la plateforme et /sources pour la notice détaillée et ses concepts liés. Pour les sources externes, ajoutez-les à votre fichier avec les mêmes champs. Une seule source de vérité vaut mieux que des onglets éparpillés."
          ]
        }
      },
      {
        heading: { ar: "البيانات الناقصة: ماذا تكتب؟", en: "Missing data: what do you write?", fr: "Données manquantes : que écrire ?" },
        body: {
          ar: [
            "ليست كل المصادر مكتملة البيانات. قد تجد مصدرًا بلا سنة أو بلا مؤلف فردي، أو وثيقة مؤسسية بلا تاريخ. لا تخترع معلومة لتكتمل الصيغة. في APA مثلًا تكتب «دون تاريخ» في الموضع المخصص، وإذا كان المؤلف جهة تكتب اسمها كاملًا. اطلب البيانات الصحيحة من الفهرس أو الموقع الرسمي إن أمكن.",
            "في SAL Gate تعرض صفحة المفهوم والمصدر صيغ استشهاد جاهزة مبنية على البيانات المتاحة فقط. إذا كانت السنة أو المؤلف غير موجودين، ستظهر العبارة الصريحة بدل رقم مخترع. راجع الصيغة بعد النسخ، وأكمل من المصدر الأصلي إن وجدت المعلومة هناك، لكن لا تملأ الفراغ بالتخمين."
          ],
          en: [
            "Not every source has complete data. You may find a source with no year or no individual author, or an institutional document with no date. Never invent information to complete the format. In APA, use the no-date marker in the proper place; if the author is an organisation, write its full name. Check the catalogue or official page for correct data when possible.",
            "On SAL Gate, concept and source pages show ready citation formats built only from available data. When year or author is missing, an explicit phrase appears instead of an invented value. Review the format after copying and complete it from the original source if you find the fact there, but do not guess."
          ],
          fr: [
            "Toutes les sources n’ont pas de données complètes : ni année, ni auteur individuel, ou document institutionnel sans date. N’inventez jamais pour remplir un modèle. En APA, utilisez la mention sans date ; pour une organisation, écrivez son nom complet. Vérifiez le catalogue ou le site officiel.",
            "Dans SAL Gate, les fiches concept et source proposent des formats construits à partir des seules données présentes. Si l’année ou l’auteur manque, une mention explicite apparaît. Relisez le format et complétez depuis la source d’origine sans deviner."
          ]
        }
      },
      {
        heading: { ar: "الاستشهاد داخل النص وقائمة المراجع", en: "In-text citation and the reference list", fr: "Citation dans le texte et bibliographie" },
        body: {
          ar: [
            "في نمط APA يُكتب اسم المؤلف والسنة بين قوسين داخل النص، مثل (اسم المؤلف، السنة)، ثم يأتي المرجع كاملًا في نهاية البحث. عند الاقتباس الحرفي أضف رقم الصفحة أو القسم. وإذا كان المرجع مؤسسيًا فاكتب اسم الجهة كما يظهر في قائمة المراجع، لا اختصارًا لم تذكره هناك.",
            "قائمة المراجع مرتبة أبجديًا باسم المؤلف أو الجهة، ومتسقة في علامات الترقيم. لا تخلط بين نمطين مثل APA وMLA في العمل نفسه. إذا استخدمت مصادر مترجمة أو كتبًا بالعربية والإنجليزية، وحّد طريقة كتابة الأسماء والتاريخ. راجع كل مدخل مرة أخيرة: هل له اقتباس في النص؟ وهل بياناته مطابقة للرابط؟"
          ],
          en: [
            "In APA, put author and year in parentheses in the text, such as (Author, Year), and give the full reference at the end. For a direct quotation add a page or section number. For an institutional work, write the organisation name as it appears in the reference list, not a short form you did not introduce.",
            "Order the reference list alphabetically by author or organisation and keep punctuation consistent. Do not mix APA and MLA in one paper. For translated or bilingual sources, unify how names and dates are written. Check every entry: is it cited in the text, and do its details match the link?"
          ],
          fr: [
            "En APA, mettez l’auteur et l’année entre parenthèses dans le texte, puis la référence complète en fin de travail. Pour une citation directe, ajoutez la page ou la section. Pour un document institutionnel, écrivez le nom de l’organisme tel qu’il figure en bibliographie.",
            "Classez la bibliographie par ordre alphabétique et gardez une ponctuation cohérente. Ne mélangez pas APA et MLA. Unifiez l’écriture des noms et dates pour les sources bilingues. Vérifiez chaque entrée : citée dans le texte, et conforme au lien."
          ]
        }
      },
      {
        heading: { ar: "أدوات SAL Gate وأخطاء شائعة", en: "SAL Gate tools and common mistakes", fr: "Outils SAL Gate et erreurs fréquentes" },
        body: {
          ar: [
            "توفّر صفحات المفاهيم في SAL Gate صيغ APA وMLA وBibTeX وصيغة عربية مبسطة مع زر نسخ. ابدأ من /glossary أو /sources، وافتح المفهوم أو المصدر، ثم انسخ الصيغة التي تحتاجها. وإذا أردت تفصيلًا أكبر عن APA راجع /guide/apa-citation، وإذا أردت تنظيم مسار المصادر راجع /guide/arabic-research-sources.",
            "من الأخطاء الشائعة: الاستشهاد بمصدر لم تقرأه، أو نقل اقتباس من وسيط دون ذكر «نقلًا عن»، أو ترك رابط لا يعمل، أو إغفال تاريخ الاطلاع. خطأ آخر هو تكرار المصدر بصيغتين مختلفتين في القائمة. خصص دقائق أسبوعية لمراجعة سجلاتك وحذف المكرر وتحديث الروابط، وستجد أن قائمة المراجع النهائية تكاد تكتب نفسها بنفسها."
          ],
          en: [
            "SAL Gate concept pages offer APA, MLA, BibTeX and a short Arabic format with a copy button. Start from /glossary or /sources, open the concept or source, then copy the format you need. For more detail on APA see /guide/apa-citation; for organising your source workflow see /guide/arabic-research-sources.",
            "Common mistakes include citing a source you did not read, quoting through a secondary source without saying so, leaving a dead link, or omitting the access date. Another is listing the same source twice in different formats. Spend a few minutes each week cleaning duplicates and checking links, and the final list almost writes itself."
          ],
          fr: [
            "Les fiches de concepts SAL Gate proposent APA, MLA, BibTeX et un format arabe court avec bouton de copie. Partez de /glossary ou /sources, ouvrez la fiche, copiez le format utile. Pour APA, voir /guide/apa-citation ; pour organiser vos sources, voir /guide/arabic-research-sources.",
            "Erreurs fréquentes : citer une source non lue, citer de seconde main sans le dire, laisser un lien mort, oublier la date de consultation, ou doubler une source en deux formats. Consacrez quelques minutes par semaine au nettoyage des doublons et des liens."
          ]
        }
      }
    ],
    steps: [
      { ar: "أنشئ سجلًا واحدًا لكل مصدر فور قراءته الأولية.", en: "Create one record per source as soon as you first read it.", fr: "Créez une fiche par source dès la première lecture." },
      { ar: "املأ المؤلف والسنة والعنوان والرابط وتاريخ الاطلاع، واترك الناقص صريحًا.", en: "Fill author, year, title, link and access date; mark anything missing explicitly.", fr: "Remplissez auteur, année, titre, lien et date ; signalez ce qui manque." },
      { ar: "استخدم زر الاستشهاد في صفحة المفهوم أو المصدر ثم راجع الناتج.", en: "Use the citation button on a concept or source page, then review the output.", fr: "Utilisez le bouton de citation d’une fiche puis relisez le résultat." },
      { ar: "وحّد نمطًا واحدًا مثل APA في النص وفي قائمة المراجع.", en: "Keep one style, such as APA, in the text and in the reference list.", fr: "Gardez un seul style, par exemple APA, dans le texte et la bibliographie." },
      { ar: "راجع الروابط والمكرر قبل التسليم النهائي.", en: "Check links and duplicates before final submission.", fr: "Vérifiez liens et doublons avant le dépôt final." }
    ],
    faq: [
      { q: { ar: "هل يمكن الاستشهاد بصفحة SAL Gate نفسها؟", en: "Can I cite a SAL Gate page itself?", fr: "Peut-on citer une page SAL Gate ?" }, a: { ar: "نعم إذا استخدمت التعريف أو المعلومة من المنصة، لكن إن كان المصدر الأصلي متاحًا فاستشهد به أولًا. صفحة المفهوم تعرض صيغ استشهاد جاهزة مع رقم المفهوم ورابطه الدائم.", en: "Yes, if you use a definition or information from the platform, but cite the original source first when available. Concept pages provide ready citation formats with the permanent ID and link.", fr: "Oui si vous utilisez une définition de la plateforme, mais citez d’abord la source d’origine si elle existe. Les fiches proposent des formats avec identifiant et lien permanents." } },
      { q: { ar: "ماذا أكتب إذا لم توجد سنة النشر؟", en: "What do I write when the publication year is missing?", fr: "Que faire sans année de publication ?" }, a: { ar: "اكتب عبارة «دون تاريخ» في الموضع المخصص لها في النمط المستخدم، ولا تخترع سنة. يمكنك البحث عن السنة في الفهرس الرسمي قبل التسليم.", en: "Use the no-date marker in the right place for your style; do not invent a year. You can check the official catalogue for the year before submission.", fr: "Utilisez la mention sans date à la place prévue par votre style, sans inventer d’année. Vérifiez le catalogue officiel avant le dépôt." } },
      { q: { ar: "هل يكفي الرابط بدل بيانات المرجع؟", en: "Is a link enough instead of reference data?", fr: "Un lien suffit-il à la place des données ?" }, a: { ar: "لا. الرابط قد يتغير أو يتوقف، أما بيانات المؤلف والعنوان والسنة والناشر فتبقى. اذكر الرابط مع البيانات، ولا تجعل الرابط بديلًا عنها.", en: "No. Links change or stop working, while author, title, year and publisher remain. Include the link with the data, not instead of it.", fr: "Non. Un lien change ou disparaît, tandis que auteur, titre, année et éditeur demeurent. Ajoutez le lien aux données, pas à leur place." } }
    ],
    related: [
      { href: "/sources", label: { ar: "المصادر", en: "Sources", fr: "Sources" } },
      { href: "/library", label: { ar: "المكتبة", en: "Library", fr: "Bibliothèque" } },
      { href: "/glossary", label: { ar: "القاموس", en: "Glossary", fr: "Glossaire" } },
      { href: "/search", label: { ar: "البحث", en: "Search", fr: "Recherche" } },
      { href: "/assistant", label: { ar: "مساعد البحث", en: "Research assistant", fr: "Assistant de recherche" } },
      { href: "/research", label: { ar: "البحث العلمي", en: "Research workspace", fr: "Espace de recherche" } },
      { href: "/nut", label: { ar: "خريطة نوت", en: "Nut map", fr: "Carte Nut" } },
      { href: "/guide/apa-citation", label: { ar: "دليل APA", en: "APA guide", fr: "Guide APA" } },
      { href: "/guide/arabic-research-sources", label: { ar: "دليل المصادر", en: "Sources guide", fr: "Guide des sources" } },
      { href: "/guide/researcher-tools", label: { ar: "أدوات الباحث", en: "Researcher tools", fr: "Outils du chercheur" } }
    ]
  },

  "/guide/researcher-tools": {
    key: "guide-researcher-tools",
    eyebrow: { ar: "دليل الباحث", en: "Researcher guide", fr: "Guide du chercheur" },
    title: {
      ar: "أدوات الباحث: دليل SAL Gate من السؤال إلى الاستشهاد",
      en: "Researcher tools: the SAL Gate guide from question to citation",
      fr: "Outils du chercheur : le guide SAL Gate de la question à la citation"
    },
    intro: {
      ar: "أدوات الباحث الجيدة لا تكثر الخيارات أمامه، بل تقلّل الخطوات بين سؤاله ودليله. يجمع SAL Gate أدوات مترابطة: قاموسًا للمصطلحات، وبحثًا، وشجرة وأطلسًا للمفاهيم، وبوصلة، ومصادر ومكتبة، ومساعد بحث، ومساحة مراجعة منهجية. يعرض هذا الدليل ما تفعله كل أداة ومتى تستخدمها، مع مسار عمل مقترح.",
      en: "Good researcher tools do not multiply choices; they shorten the path between a question and its evidence. SAL Gate brings together connected tools: a glossary, search, a concept tree and atlas, a compass, sources and a library, a research assistant and a systematic review workspace. This guide explains what each tool does, when to use it and a suggested workflow.",
      fr: "De bons outils ne multiplient pas les choix : ils raccourcissent le chemin entre la question et la preuve. SAL Gate réunit un glossaire, une recherche, un arbre et un atlas conceptuels, une boussole, des sources et une bibliothèque, un assistant et un espace de revue systématique. Ce guide explique chaque outil et propose un parcours."
    },
    sections: [
      {
        heading: { ar: "أدوات ضبط المصطلح والمعرفة", en: "Tools for terminology and knowledge", fr: "Outils de terminologie et de connaissance" },
        body: {
          ar: [
            "ابدأ من /glossary لقراءة بطاقة المفهوم: التعريف، التسميات البديلة، العلاقات، والمصادر. وإذا أردت رؤية الصورة الأكبر فافتح /tree لتصفح التصنيف من العام إلى الخاص، و/atlas لخريطة العلاقات، و/tags لاستكشاف المفاهيم حسب الموضوع. هذه الأدوات تساعدك على اكتشاف مفاهيم لم تكن في بالك.",
            "استخدم /lingua لمقارنة التسميات العربية والإنجليزية والفرنسية، و/search للعثور على مفهوم أو مصدر بكلمة، و/compass لبناء مسار من خمس خطوات يربط موضوعك بالمفاهيم والمصادر. وإذا أردت خريطة مختلفة للاستكشاف المفتوح، افتح /nut لخريطة النجوم المعرفية المبنية على المفاهيم المنشورة."
          ],
          en: [
            "Start with /glossary to read a concept record: definition, alternative labels, relations and sources. For the bigger picture, open /tree for the hierarchy from broad to narrow, /atlas for the relation map, and /tags to explore concepts by topic. These tools help you discover concepts you had not considered.",
            "Use /lingua to compare Arabic, English and French labels, /search to find a concept or source by a word, and /compass to build a five-step path linking your topic to concepts and sources. For a more open exploration, /nut offers a knowledge star map built from published concepts."
          ],
          fr: [
            "Commencez par /glossary pour la fiche concept : définition, libellés alternatifs, relations et sources. Pour la vue d’ensemble, ouvrez /tree pour la hiérarchie, /atlas pour la carte des relations et /tags pour explorer par sujet. Ces outils révèlent des concepts auxquels vous n’aviez pas pensé.",
            "Utilisez /lingua pour comparer les libellés arabe, anglais et français, /search pour trouver un concept ou une source par mot, et /compass pour un parcours en cinq étapes reliant sujet, concepts et sources. Pour une exploration ouverte, /nut propose une carte étoilée des connaissances."
          ]
        }
      },
      {
        heading: { ar: "أدوات المصادر والقراءة", en: "Source and reading tools", fr: "Outils de sources et de lecture" },
        body: {
          ar: [
            "‏/sources هو سجل المصادر الموثّقة: العنوان، السنة، النوع، الجهة، الرابط، والمفاهيم المرتبطة. و/library عرض مكتبة أسهل للتصفح وبناء قائمة قراءة. استخدم /sources عندما تريد التحقق من مصدر بعينه، و/library عندما تريد استعراض مجموعة واختيار ما تقرأه أولًا.",
            "صفحات المفاهيم والمصادر تعرض روابط دائمة وصيغ استشهاد واستشهادات داخلية تساعدك على العودة إلى الدليل. وإذا احتجت إلى مساعدة في صياغة سؤال أو فهم علاقة بين مفهومين، استخدم /assistant. ويمكنك حفظ ما تجده والرجوع إليه لاحقًا عبر أدوات الحساب ومساحة العمل المتاحة في المنصة."
          ],
          en: [
            "/sources is the record of documented sources: title, year, type, organisation, link and related concepts. /library is a browsable view for building a reading list. Use /sources to verify one specific record and /library to survey a group and choose what to read first.",
            "Concept and source pages offer permanent links, citation formats and internal references that lead back to evidence. When you need help shaping a question or understanding a relation between two concepts, use /assistant. You can also save items and return to them through the account and workspace tools on the platform."
          ],
          fr: [
            "/sources est le registre des sources documentées : titre, année, type, organisme, lien et concepts associés. /library offre une vue de lecture pour bâtir une liste. Utilisez /sources pour vérifier une notice et /library pour parcourir un ensemble et choisir quoi lire.",
            "Les fiches proposent liens permanents, formats de citation et renvois internes vers la preuve. Pour formuler une question ou comprendre une relation, utilisez /assistant. Vous pouvez aussi enregistrer des éléments via les outils de compte et d’espace de travail."
          ]
        }
      },
      {
        heading: { ar: "أدوات البحث والمراجعة المنهجية", en: "Research and systematic review tools", fr: "Outils de recherche et de revue systématique" },
        body: {
          ar: [
            "‏/research مساحة مشروع للمراجعة المنهجية: تشغّل عمليات بحث في مصادر مفتوحة، وتفرز الدراسات، وتسجّل قرارات الإدراج والاستبعاد، ثم تحصل على مخطط PRISMA وخريطة أدلة مبنية على قراراتك الفعلية. استخدمها عندما يكون لديك سؤال واضح وتريد سجلًا يمكن للمراجع فحصه.",
            "‏/assistant مناسب للمرحلة الاستكشافية: تفكيك السؤال، مقارنة مفهومين، أو العثور على نقطة بداية. لا تستخدمه بدل قراءة المصادر. القاعدة العملية: استخدم الأدوات السريعة للاستكشاف، ثم انتقل إلى /research عندما تحتاج إلى توثيق منهجي وقرارات قابلة للتتبع."
          ],
          en: [
            "/research is a project workspace for systematic review: run searches in open sources, screen studies, record inclusion and exclusion decisions, then get a PRISMA flow and evidence map built from your actual decisions. Use it when you have a clear question and need a record a reviewer can inspect.",
            "/assistant suits exploration: breaking down a question, comparing two concepts or finding a starting point. Do not use it instead of reading sources. The practical rule is to use quick tools for exploration and move to /research when you need documented method and traceable decisions."
          ],
          fr: [
            "/research est un espace de projet pour la revue systématique : recherches dans des sources ouvertes, criblage, décisions d’inclusion et d’exclusion, puis diagramme PRISMA et carte des preuves construits sur vos décisions. Utilisez-le pour une question claire et une trace vérifiable.",
            "/assistant sert à l’exploration : décomposer une question, comparer deux concepts, trouver un point de départ. Ne l’utilisez pas à la place de la lecture. Règle pratique : outils rapides pour explorer, /research pour documenter la méthode."
          ]
        }
      },
      {
        heading: { ar: "كيف تختار الأداة المناسبة؟", en: "How to choose the right tool", fr: "Choisir le bon outil" },
        body: {
          ar: [
            "إذا كنت في بداية البحث ولا تعرف المصطلح الدقيق، ابدأ من /glossary أو /search. إذا كنت تعرف المصطلح وتريد رؤية العلاقات، افتح /tree أو /atlas. إذا أردت جمع مواد قراءة، استخدم /sources و/library. وإذا احتجت إلى مسار مقترح من موضوعك، استخدم /compass. وإذا انتقلت إلى مراجعة منهجية، فالمكان هو /research.",
            "لا تفتح كل الأدوات في وقت واحد. اختر أداة واحدة لهدف واحد، ثم انتقل. دوّن في ملاحظاتك ما استخدمته وما وصلت إليه، خصوصًا الروابط الدائمة للمفاهيم والمصادر. بهذه الطريقة يبقى مسارك واضحًا لك وللقارئ، وتصبح أدوات الباحث وسيلة لتقليل الوقت لا لإضافته."
          ],
          en: [
            "At the start, when you do not know the exact term, begin with /glossary or /search. If you know the term and want relations, open /tree or /atlas. To collect reading material, use /sources and /library. For a suggested path from a topic, use /compass. For systematic review, go to /research.",
            "Do not open every tool at once. Pick one tool for one purpose, then move on. Note what you used and what you found, especially permanent links to concepts and sources. This keeps your path clear for you and for the reader, and makes tools save time instead of adding it."
          ],
          fr: [
            "Au début, si le terme exact vous échappe, commencez par /glossary ou /search. Si vous connaissez le terme et voulez les relations, ouvrez /tree ou /atlas. Pour réunir des lectures, utilisez /sources et /library. Pour un parcours depuis un sujet, /compass. Pour une revue systématique, /research.",
            "N’ouvrez pas tous les outils à la fois. Choisissez un outil pour un objectif, puis avancez. Notez ce que vous avez utilisé et trouvé, surtout les liens permanents. Votre parcours reste clair et les outils font gagner du temps."
          ]
        }
      }
    ],
    steps: [
      { ar: "ابدأ من /glossary أو /search لضبط المصطلح الأساسي.", en: "Start with /glossary or /search to settle the core term.", fr: "Commencez par /glossary ou /search pour fixer le terme." },
      { ar: "استكشف العلاقات في /tree أو /atlas، وابنِ مسارًا في /compass.", en: "Explore relations in /tree or /atlas, and build a path in /compass.", fr: "Explorez les relations dans /tree ou /atlas, et construisez un parcours dans /compass." },
      { ar: "اجمع مصادرك من /sources و/library واحفظ الروابط الدائمة.", en: "Collect sources from /sources and /library and save permanent links.", fr: "Rassemblez les sources via /sources et /library et gardez les liens permanents." },
      { ar: "استخدم /assistant لفهم العلاقات وصياغة سؤال أدق.", en: "Use /assistant to understand relations and refine a question.", fr: "Utilisez /assistant pour comprendre les relations et affiner la question." },
      { ar: "انتقل إلى /research عند بناء مراجعة منهجية موثّقة.", en: "Move to /research when building a documented systematic review.", fr: "Passez à /research pour une revue systématique documentée." },
      { ar: "انسخ الاستشهاد وراجعه قبل إدراجه في بحثك.", en: "Copy the citation and review it before inserting it in your paper.", fr: "Copiez la citation et vérifiez-la avant de l’insérer." }
    ],
    faq: [
      { q: { ar: "ما أفضل نقطة بداية في SAL Gate؟", en: "What is the best starting point in SAL Gate?", fr: "Quel est le meilleur point de départ ?" }, a: { ar: "ابدأ من /search أو /glossary إذا كان لديك مصطلح، ومن /compass إذا كان لديك موضوع عام. بعدها افتح صفحة المفهوم لتقرأ التعريف والعلاقات والمصادر.", en: "Start at /search or /glossary if you have a term, and at /compass if you have a broad topic. Then open the concept page to read definition, relations and sources.", fr: "Commencez par /search ou /glossary avec un terme, ou /compass avec un sujet large. Ouvrez ensuite la fiche pour définition, relations et sources." } },
      { q: { ar: "هل أحتاج إلى حساب لاستخدام الأدوات؟", en: "Do I need an account to use the tools?", fr: "Faut-il un compte pour utiliser les outils ?" }, a: { ar: "الأدوات العامة مثل القاموس والبحث والمصادر ومساعد البحث متاحة للمتصفح. بعض ميزات الحفظ ومساحة العمل تحتاج إلى حساب زائر، ولوحة المراجعة تحتاج إلى صلاحية المالك.", en: "Public tools such as the glossary, search, sources and the research assistant are open to browse. Some saving and workspace features need a visitor account, and the review dashboard needs owner access.", fr: "Les outils publics comme le glossaire, la recherche, les sources et l’assistant sont ouverts. Certaines fonctions d’enregistrement demandent un compte visiteur, et le tableau de revue un accès propriétaire." } },
      { q: { ar: "أين تبدأ إذا كان بحثي مراجعة منهجية؟", en: "Where do I start for a systematic review?", fr: "Par où commencer une revue systématique ?" }, a: { ar: "ابدأ بـ /compass لضبط السؤال والمفاهيم، ثم افتح /research لتشغيل البحث والفرز وتسجيل القرارات ورؤية مخطط PRISMA وخريطة الأدلة.", en: "Start with /compass to settle the question and concepts, then open /research to run searches, screen, record decisions and see the PRISMA flow and evidence map.", fr: "Commencez par /compass pour cadrer question et concepts, puis /research pour les recherches, le criblage, les décisions et le diagramme PRISMA." } }
    ],
    related: [
      { href: "/glossary", label: { ar: "القاموس", en: "Glossary", fr: "Glossaire" } },
      { href: "/search", label: { ar: "البحث", en: "Search", fr: "Recherche" } },
      { href: "/sources", label: { ar: "المصادر", en: "Sources", fr: "Sources" } },
      { href: "/library", label: { ar: "المكتبة", en: "Library", fr: "Bibliothèque" } },
      { href: "/assistant", label: { ar: "مساعد البحث", en: "Research assistant", fr: "Assistant de recherche" } },
      { href: "/research", label: { ar: "البحث العلمي", en: "Research workspace", fr: "Espace de recherche" } },
      { href: "/nut", label: { ar: "خريطة نوت", en: "Nut map", fr: "Carte Nut" } },
      { href: "/guide/research-assistant", label: { ar: "دليل مساعد البحث", en: "Research assistant guide", fr: "Guide de l’assistant" } },
      { href: "/guide/research-methodology", label: { ar: "منهجية البحث العلمي", en: "Research methodology", fr: "Méthodologie" } },
      { href: "/guide/source-management-citations", label: { ar: "إدارة المصادر والاستشهادات", en: "Source management and citations", fr: "Gestion des sources et citations" } }
    ]
  }
};
