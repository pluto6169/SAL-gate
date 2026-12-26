// GENERATED FILE — do not edit by hand.
// Regenerate with: cd worker && npm run build:aeo
// Source: live SAL Gate public API (published snapshot): https://sal-gate-api.mohammedtarek882.workers.dev
// Generated: 2026-12-26
// Public AEO pages render from this static data. They never read D1 or KV.

export type AeoLang = "ar" | "en" | "fr";

export interface AeoLabels {
  ar: string;
  en: string;
  fr: string;
}

export interface AeoSourceRef {
  public_id: string | null;
  title: string;
  author: string | null;
  year: number | null;
  publisher: string | null;
  identifier: string | null;
  source_type: string;
  url: string | null;
  page_url: string | null;
}

export interface AeoRelationRef {
  id: string;
  types: string[];
  titles: AeoLabels;
}

export interface AeoConceptEntry {
  id: string;
  concept_class: string;
  scope: string;
  labels: AeoLabels;
  definitions: AeoLabels;
  relations: AeoRelationRef[];
  sources: AeoSourceRef[];
  updated_at: string;
}

export const AEO_GENERATED_AT = "2026-12-26";

export const AEO_STATS = {
  "concepts_published": 850,
  "labels_published": 2710,
  "statements_published": 5269,
  "relations_approved": 2316,
  "sources_published": 54
};

export const AEO_CONCEPTS: AeoConceptEntry[] = [
  {
    "id": "SAL-CON-000002",
    "concept_class": "field",
    "scope": "foundations",
    "labels": {
      "ar": "علم المكتبات والمعلومات",
      "en": "Library and Information Science",
      "fr": "Sciences de l’information et des bibliothèques"
    },
    "definitions": {
      "ar": "مجال يدرس إنتاج المعلومات وتنظيمها وإتاحتها وحفظها واستخدامها ومؤسساتها وتقنياتها.",
      "en": "The field studying the creation, organization, access, preservation, and use of information and its institutions and technologies.",
      "fr": "Discipline qui étudie la création, l’organisation, l’accès, la préservation et l’utilisation de l’information, de ses institutions et de ses technologies."
    },
    "relations": [
      {
        "id": "SAL-CON-000003",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "علم المكتبات",
          "en": "Library Science",
          "fr": "Bibliothéconomie"
        }
      },
      {
        "id": "SAL-CON-000134",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "البحث العلمي",
          "en": "Research",
          "fr": "Recherche"
        }
      },
      {
        "id": "SAL-CON-000004",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "علم المعلومات",
          "en": "Information Science",
          "fr": "Science de l’information"
        }
      },
      {
        "id": "SAL-CON-000005",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "المعلومات",
          "en": "Information",
          "fr": "Information"
        }
      },
      {
        "id": "SAL-CON-000018",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "أخصائي معلومات",
          "en": "Information Professional",
          "fr": "Professionnel de l’information"
        }
      },
      {
        "id": "SAL-CON-000059",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الفهرسة",
          "en": "Cataloguing",
          "fr": "Catalogage"
        }
      },
      {
        "id": "SAL-CON-000199",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الأرشيف",
          "en": "Archives",
          "fr": "Archives"
        }
      },
      {
        "id": "SAL-CON-000221",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الاتصال العلمي",
          "en": "Scholarly Communication",
          "fr": "Communication scientifique"
        }
      },
      {
        "id": "SAL-CON-000279",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الذكاء الاصطناعي",
          "en": "Artificial Intelligence (AI)",
          "fr": "Intelligence artificielle (IA)"
        }
      },
      {
        "id": "SAL-CON-000297",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "تقنيات المكتبات",
          "en": "Library Technology",
          "fr": "Technologies des bibliothèques"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000001",
        "title": "ISO 5127:2017 — Information and documentation — Foundation and vocabulary",
        "author": "International Organization for Standardization (ISO)",
        "year": 2017,
        "publisher": "International Organization for Standardization (ISO)",
        "identifier": "ISO 5127:2017",
        "source_type": "standard",
        "url": "https://www.iso.org/standard/59743.html",
        "page_url": "/sources/SAL-SRC-000001"
      },
      {
        "public_id": "SAL-SRC-000013",
        "title": "Online Dictionary for Library and Information Science (ODLIS)",
        "author": "Joan M. Reitz",
        "year": 2004,
        "publisher": "Libraries Unlimited",
        "identifier": null,
        "source_type": "book",
        "url": "https://products.abc-clio.com/ODLIS/odlis_about.aspx",
        "page_url": "/sources/SAL-SRC-000013"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000003",
    "concept_class": "field",
    "scope": "foundations",
    "labels": {
      "ar": "علم المكتبات",
      "en": "Library Science",
      "fr": "Bibliothéconomie"
    },
    "definitions": {
      "ar": "مجال يدرس المكتبات ومجموعاتها وعملياتها وخدماتها وإدارتها.",
      "en": "The study of libraries, their collections, operations, services, and management.",
      "fr": "Étude des bibliothèques, de leurs collections, opérations, services et gestion."
    },
    "relations": [
      {
        "id": "SAL-CON-000002",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "علم المكتبات والمعلومات",
          "en": "Library and Information Science",
          "fr": "Sciences de l’information et des bibliothèques"
        }
      },
      {
        "id": "SAL-CON-000022",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "المكتبة",
          "en": "Library",
          "fr": "Bibliothèque"
        }
      },
      {
        "id": "SAL-CON-000251",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "إدارة المكتبات",
          "en": "Library Management",
          "fr": "Gestion des bibliothèques"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000001",
        "title": "ISO 5127:2017 — Information and documentation — Foundation and vocabulary",
        "author": "International Organization for Standardization (ISO)",
        "year": 2017,
        "publisher": "International Organization for Standardization (ISO)",
        "identifier": "ISO 5127:2017",
        "source_type": "standard",
        "url": "https://www.iso.org/standard/59743.html",
        "page_url": "/sources/SAL-SRC-000001"
      },
      {
        "public_id": "SAL-SRC-000013",
        "title": "Online Dictionary for Library and Information Science (ODLIS)",
        "author": "Joan M. Reitz",
        "year": 2004,
        "publisher": "Libraries Unlimited",
        "identifier": null,
        "source_type": "book",
        "url": "https://products.abc-clio.com/ODLIS/odlis_about.aspx",
        "page_url": "/sources/SAL-SRC-000013"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000004",
    "concept_class": "field",
    "scope": "foundations",
    "labels": {
      "ar": "علم المعلومات",
      "en": "Information Science",
      "fr": "Science de l’information"
    },
    "definitions": {
      "ar": "مجال يدرس خصائص المعلومات وسلوكها وتدفقها وتنظيمها واسترجاعها واستخدامها.",
      "en": "The study of the properties, behavior, flow, organization, retrieval, and use of information.",
      "fr": "Étude des propriétés, du comportement, du flux, de l’organisation, de la recherche et de l’utilisation de l’information."
    },
    "relations": [
      {
        "id": "SAL-CON-000002",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "علم المكتبات والمعلومات",
          "en": "Library and Information Science",
          "fr": "Sciences de l’information et des bibliothèques"
        }
      },
      {
        "id": "SAL-CON-000005",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "المعلومات",
          "en": "Information",
          "fr": "Information"
        }
      },
      {
        "id": "SAL-CON-000011",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "السلوك المعلوماتي",
          "en": "Information Behavior",
          "fr": "Comportement informationnel"
        }
      },
      {
        "id": "SAL-CON-000014",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "إدارة المعلومات",
          "en": "Information Management",
          "fr": "Gestion de l’information"
        }
      },
      {
        "id": "SAL-CON-000015",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "تنظيم المعرفة",
          "en": "Knowledge Organization",
          "fr": "Organisation des connaissances"
        }
      },
      {
        "id": "SAL-CON-000017",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "أخلاقيات المعلومات",
          "en": "Information Ethics",
          "fr": "Éthique de l’information"
        }
      },
      {
        "id": "SAL-CON-000021",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الثقافة المعلوماتية",
          "en": "Information Literacy",
          "fr": "Culture informationnelle"
        }
      },
      {
        "id": "SAL-CON-000147",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "استرجاع المعلومات",
          "en": "Information Retrieval",
          "fr": "Recherche d’information"
        }
      },
      {
        "id": "SAL-CON-000377",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "هندسة المعلومات",
          "en": "Information Architecture",
          "fr": "Architecture de l’information"
        }
      },
      {
        "id": "SAL-CON-000722",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "دراسات المعلومات النقدية",
          "en": "Critical Information Studies",
          "fr": "Études critiques de l’information"
        }
      },
      {
        "id": "SAL-CON-000728",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الثقافة المنصاتية",
          "en": "Platform Literacy",
          "fr": "Littératie des plateformes"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000001",
        "title": "ISO 5127:2017 — Information and documentation — Foundation and vocabulary",
        "author": "International Organization for Standardization (ISO)",
        "year": 2017,
        "publisher": "International Organization for Standardization (ISO)",
        "identifier": "ISO 5127:2017",
        "source_type": "standard",
        "url": "https://www.iso.org/standard/59743.html",
        "page_url": "/sources/SAL-SRC-000001"
      },
      {
        "public_id": "SAL-SRC-000013",
        "title": "Online Dictionary for Library and Information Science (ODLIS)",
        "author": "Joan M. Reitz",
        "year": 2004,
        "publisher": "Libraries Unlimited",
        "identifier": null,
        "source_type": "book",
        "url": "https://products.abc-clio.com/ODLIS/odlis_about.aspx",
        "page_url": "/sources/SAL-SRC-000013"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000005",
    "concept_class": "field",
    "scope": "foundations",
    "labels": {
      "ar": "المعلومات",
      "en": "Information",
      "fr": "Information"
    },
    "definitions": {
      "ar": "بيانات جرى تنظيمها أو تفسيرها بما يمنحها معنى في سياق معين.",
      "en": "Data that have been organized or interpreted to convey meaning in a particular context.",
      "fr": "Données organisées ou interprétées de manière à prendre un sens dans un contexte donné."
    },
    "relations": [
      {
        "id": "SAL-CON-000002",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "علم المكتبات والمعلومات",
          "en": "Library and Information Science",
          "fr": "Sciences de l’information et des bibliothèques"
        }
      },
      {
        "id": "SAL-CON-000004",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "علم المعلومات",
          "en": "Information Science",
          "fr": "Science de l’information"
        }
      },
      {
        "id": "SAL-CON-000007",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "المعرفة",
          "en": "Knowledge",
          "fr": "Connaissance"
        }
      },
      {
        "id": "SAL-CON-000009",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "مصدر معلومات",
          "en": "Information Resource",
          "fr": "Ressource d’information"
        }
      },
      {
        "id": "SAL-CON-000006",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "البيانات",
          "en": "Data",
          "fr": "Données"
        }
      },
      {
        "id": "SAL-CON-000008",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الوثيقة",
          "en": "Document",
          "fr": "Document"
        }
      },
      {
        "id": "SAL-CON-000010",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "احتياج معلوماتي",
          "en": "Information Need",
          "fr": "Besoin d’information"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000001",
        "title": "ISO 5127:2017 — Information and documentation — Foundation and vocabulary",
        "author": "International Organization for Standardization (ISO)",
        "year": 2017,
        "publisher": "International Organization for Standardization (ISO)",
        "identifier": "ISO 5127:2017",
        "source_type": "standard",
        "url": "https://www.iso.org/standard/59743.html",
        "page_url": "/sources/SAL-SRC-000001"
      },
      {
        "public_id": "SAL-SRC-000013",
        "title": "Online Dictionary for Library and Information Science (ODLIS)",
        "author": "Joan M. Reitz",
        "year": 2004,
        "publisher": "Libraries Unlimited",
        "identifier": null,
        "source_type": "book",
        "url": "https://products.abc-clio.com/ODLIS/odlis_about.aspx",
        "page_url": "/sources/SAL-SRC-000013"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000007",
    "concept_class": "field",
    "scope": "foundations",
    "labels": {
      "ar": "المعرفة",
      "en": "Knowledge",
      "fr": "Connaissance"
    },
    "definitions": {
      "ar": "فهم يتكون من المعلومات والخبرة والتفسير ويساعد على الحكم واتخاذ القرار.",
      "en": "Understanding formed from information, experience, and interpretation that supports judgment and decision-making.",
      "fr": "Compréhension issue de l’information, de l’expérience et de l’interprétation, qui soutient le jugement et la décision."
    },
    "relations": [
      {
        "id": "SAL-CON-000005",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "المعلومات",
          "en": "Information",
          "fr": "Information"
        }
      },
      {
        "id": "SAL-CON-000015",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "تنظيم المعرفة",
          "en": "Knowledge Organization",
          "fr": "Organisation des connaissances"
        }
      },
      {
        "id": "SAL-CON-000016",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "إدارة المعرفة",
          "en": "Knowledge Management",
          "fr": "Gestion des connaissances"
        }
      },
      {
        "id": "SAL-CON-000013",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "استخدام المعلومات",
          "en": "Information Use",
          "fr": "Utilisation de l’information"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000001",
        "title": "ISO 5127:2017 — Information and documentation — Foundation and vocabulary",
        "author": "International Organization for Standardization (ISO)",
        "year": 2017,
        "publisher": "International Organization for Standardization (ISO)",
        "identifier": "ISO 5127:2017",
        "source_type": "standard",
        "url": "https://www.iso.org/standard/59743.html",
        "page_url": "/sources/SAL-SRC-000001"
      },
      {
        "public_id": "SAL-SRC-000013",
        "title": "Online Dictionary for Library and Information Science (ODLIS)",
        "author": "Joan M. Reitz",
        "year": 2004,
        "publisher": "Libraries Unlimited",
        "identifier": null,
        "source_type": "book",
        "url": "https://products.abc-clio.com/ODLIS/odlis_about.aspx",
        "page_url": "/sources/SAL-SRC-000013"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000010",
    "concept_class": "field",
    "scope": "foundations",
    "labels": {
      "ar": "احتياج معلوماتي",
      "en": "Information Need",
      "fr": "Besoin d’information"
    },
    "definitions": {
      "ar": "فجوة معرفية أو سؤال يحتاج الفرد إلى معلومات لمعالجته.",
      "en": "A perceived knowledge gap or question for which a person needs information.",
      "fr": "Lacune de connaissance ou question pour laquelle une personne a besoin d’information."
    },
    "relations": [
      {
        "id": "SAL-CON-000005",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "المعلومات",
          "en": "Information",
          "fr": "Information"
        }
      },
      {
        "id": "SAL-CON-000033",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "المقابلة المرجعية",
          "en": "Reference Interview",
          "fr": "Entretien de référence"
        }
      },
      {
        "id": "SAL-CON-000011",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "السلوك المعلوماتي",
          "en": "Information Behavior",
          "fr": "Comportement informationnel"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000001",
        "title": "ISO 5127:2017 — Information and documentation — Foundation and vocabulary",
        "author": "International Organization for Standardization (ISO)",
        "year": 2017,
        "publisher": "International Organization for Standardization (ISO)",
        "identifier": "ISO 5127:2017",
        "source_type": "standard",
        "url": "https://www.iso.org/standard/59743.html",
        "page_url": "/sources/SAL-SRC-000001"
      },
      {
        "public_id": "SAL-SRC-000013",
        "title": "Online Dictionary for Library and Information Science (ODLIS)",
        "author": "Joan M. Reitz",
        "year": 2004,
        "publisher": "Libraries Unlimited",
        "identifier": null,
        "source_type": "book",
        "url": "https://products.abc-clio.com/ODLIS/odlis_about.aspx",
        "page_url": "/sources/SAL-SRC-000013"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000011",
    "concept_class": "field",
    "scope": "foundations",
    "labels": {
      "ar": "السلوك المعلوماتي",
      "en": "Information Behavior",
      "fr": "Comportement informationnel"
    },
    "definitions": {
      "ar": "الأفعال التي يقوم بها الأفراد عند إدراك المعلومات والبحث عنها والحصول عليها واستخدامها.",
      "en": "The actions people undertake in recognizing, seeking, obtaining, and using information.",
      "fr": "Actions entreprises par les personnes pour reconnaître, rechercher, obtenir et utiliser l’information."
    },
    "relations": [
      {
        "id": "SAL-CON-000004",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "علم المعلومات",
          "en": "Information Science",
          "fr": "Science de l’information"
        }
      },
      {
        "id": "SAL-CON-000010",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "احتياج معلوماتي",
          "en": "Information Need",
          "fr": "Besoin d’information"
        }
      },
      {
        "id": "SAL-CON-000012",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "البحث عن المعلومات",
          "en": "Information Seeking",
          "fr": "Quête d’information"
        }
      },
      {
        "id": "SAL-CON-000013",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "استخدام المعلومات",
          "en": "Information Use",
          "fr": "Utilisation de l’information"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000001",
        "title": "ISO 5127:2017 — Information and documentation — Foundation and vocabulary",
        "author": "International Organization for Standardization (ISO)",
        "year": 2017,
        "publisher": "International Organization for Standardization (ISO)",
        "identifier": "ISO 5127:2017",
        "source_type": "standard",
        "url": "https://www.iso.org/standard/59743.html",
        "page_url": "/sources/SAL-SRC-000001"
      },
      {
        "public_id": "SAL-SRC-000013",
        "title": "Online Dictionary for Library and Information Science (ODLIS)",
        "author": "Joan M. Reitz",
        "year": 2004,
        "publisher": "Libraries Unlimited",
        "identifier": null,
        "source_type": "book",
        "url": "https://products.abc-clio.com/ODLIS/odlis_about.aspx",
        "page_url": "/sources/SAL-SRC-000013"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000015",
    "concept_class": "field",
    "scope": "foundations",
    "labels": {
      "ar": "تنظيم المعرفة",
      "en": "Knowledge Organization",
      "fr": "Organisation des connaissances"
    },
    "definitions": {
      "ar": "وصف المفاهيم والعلاقات بينها وترتيبها لتيسير اكتشاف المعرفة واسترجاعها.",
      "en": "Representation of concepts and their relationships to support knowledge discovery and retrieval.",
      "fr": "Représentation des concepts et de leurs relations afin de faciliter la découverte et la recherche des connaissances."
    },
    "relations": [
      {
        "id": "SAL-CON-000007",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "المعرفة",
          "en": "Knowledge",
          "fr": "Connaissance"
        }
      },
      {
        "id": "SAL-CON-000004",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "علم المعلومات",
          "en": "Information Science",
          "fr": "Science de l’information"
        }
      },
      {
        "id": "SAL-CON-000112",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "أنطولوجيا",
          "en": "Ontology",
          "fr": "Ontologie"
        }
      },
      {
        "id": "SAL-CON-000093",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "التصنيف",
          "en": "Classification",
          "fr": "Classification"
        }
      },
      {
        "id": "SAL-CON-000101",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "التكشيف",
          "en": "Indexing",
          "fr": "Indexation"
        }
      },
      {
        "id": "SAL-CON-000107",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الاستخلاص",
          "en": "Abstracting",
          "fr": "Élaboration de résumés"
        }
      },
      {
        "id": "SAL-CON-000109",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "لغة مقيدة",
          "en": "Controlled Vocabulary",
          "fr": "Vocabulaire contrôlé"
        }
      },
      {
        "id": "SAL-CON-000113",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "مخطط مفاهيمي",
          "en": "Concept Scheme",
          "fr": "Schéma de concepts"
        }
      },
      {
        "id": "SAL-CON-000123",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الويب الدلالي",
          "en": "Semantic Web",
          "fr": "Web sémantique"
        }
      },
      {
        "id": "SAL-CON-000377",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "هندسة المعلومات",
          "en": "Information Architecture",
          "fr": "Architecture de l’information"
        }
      },
      {
        "id": "SAL-CON-000662",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "مطابقة المفردات المضبوطة",
          "en": "Controlled Vocabulary Mapping",
          "fr": "Correspondance de vocabulaires contrôlés"
        }
      },
      {
        "id": "SAL-CON-000663",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "حوكمة المفردات",
          "en": "Vocabulary Governance",
          "fr": "Gouvernance des vocabulaires"
        }
      },
      {
        "id": "SAL-CON-000722",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "دراسات المعلومات النقدية",
          "en": "Critical Information Studies",
          "fr": "Études critiques de l’information"
        }
      },
      {
        "id": "SAL-CON-000743",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "إنهاء الاستعمار المعرفي في تنظيم المعرفة",
          "en": "Decolonizing Knowledge Organization",
          "fr": "Décoloniser l’organisation des savoirs"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000001",
        "title": "ISO 5127:2017 — Information and documentation — Foundation and vocabulary",
        "author": "International Organization for Standardization (ISO)",
        "year": 2017,
        "publisher": "International Organization for Standardization (ISO)",
        "identifier": "ISO 5127:2017",
        "source_type": "standard",
        "url": "https://www.iso.org/standard/59743.html",
        "page_url": "/sources/SAL-SRC-000001"
      },
      {
        "public_id": "SAL-SRC-000013",
        "title": "Online Dictionary for Library and Information Science (ODLIS)",
        "author": "Joan M. Reitz",
        "year": 2004,
        "publisher": "Libraries Unlimited",
        "identifier": null,
        "source_type": "book",
        "url": "https://products.abc-clio.com/ODLIS/odlis_about.aspx",
        "page_url": "/sources/SAL-SRC-000013"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000016",
    "concept_class": "field",
    "scope": "foundations",
    "labels": {
      "ar": "إدارة المعرفة",
      "en": "Knowledge Management",
      "fr": "Gestion des connaissances"
    },
    "definitions": {
      "ar": "عمليات إنشاء المعرفة ومشاركتها وتنظيمها وتطبيقها داخل مؤسسة أو مجتمع.",
      "en": "Processes for creating, sharing, organizing, and applying knowledge within an organization or community.",
      "fr": "Processus de création, de partage, d’organisation et d’application des connaissances au sein d’une organisation ou d’une communauté."
    },
    "relations": [
      {
        "id": "SAL-CON-000007",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "المعرفة",
          "en": "Knowledge",
          "fr": "Connaissance"
        }
      },
      {
        "id": "SAL-CON-000014",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "إدارة المعلومات",
          "en": "Information Management",
          "fr": "Gestion de l’information"
        }
      },
      {
        "id": "SAL-CON-000269",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الثقافة التنظيمية",
          "en": "Organizational Culture",
          "fr": "Culture organisationnelle"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000001",
        "title": "ISO 5127:2017 — Information and documentation — Foundation and vocabulary",
        "author": "International Organization for Standardization (ISO)",
        "year": 2017,
        "publisher": "International Organization for Standardization (ISO)",
        "identifier": "ISO 5127:2017",
        "source_type": "standard",
        "url": "https://www.iso.org/standard/59743.html",
        "page_url": "/sources/SAL-SRC-000001"
      },
      {
        "public_id": "SAL-SRC-000013",
        "title": "Online Dictionary for Library and Information Science (ODLIS)",
        "author": "Joan M. Reitz",
        "year": 2004,
        "publisher": "Libraries Unlimited",
        "identifier": null,
        "source_type": "book",
        "url": "https://products.abc-clio.com/ODLIS/odlis_about.aspx",
        "page_url": "/sources/SAL-SRC-000013"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000021",
    "concept_class": "field",
    "scope": "foundations",
    "labels": {
      "ar": "الثقافة المعلوماتية",
      "en": "Information Literacy",
      "fr": "Culture informationnelle"
    },
    "definitions": {
      "ar": "القدرة على تحديد الحاجة للمعلومات والبحث عنها وتقييمها واستخدامها بفاعلية وأخلاقية.",
      "en": "The ability to recognize an information need and find, evaluate, and use information effectively and ethically.",
      "fr": "Capacité à reconnaître un besoin d’information, à rechercher, évaluer et utiliser l’information efficacement et éthiquement."
    },
    "relations": [
      {
        "id": "SAL-CON-000004",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "علم المعلومات",
          "en": "Information Science",
          "fr": "Science de l’information"
        }
      },
      {
        "id": "SAL-CON-000013",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "استخدام المعلومات",
          "en": "Information Use",
          "fr": "Utilisation de l’information"
        }
      },
      {
        "id": "SAL-CON-000343",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "مشاع التعلم",
          "en": "Learning Commons",
          "fr": "Espace commun d’apprentissage"
        }
      },
      {
        "id": "SAL-CON-000384",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "تعليم المستفيدين",
          "en": "User Education",
          "fr": "Formation des usagers"
        }
      },
      {
        "id": "SAL-CON-000385",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "التعليم الببليوجرافي",
          "en": "Bibliographic Instruction",
          "fr": "Formation bibliographique"
        }
      },
      {
        "id": "SAL-CON-000549",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "حوكمة الذكاء الاصطناعي",
          "en": "AI Governance",
          "fr": "Gouvernance de l’IA"
        }
      },
      {
        "id": "SAL-CON-000722",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "دراسات المعلومات النقدية",
          "en": "Critical Information Studies",
          "fr": "Études critiques de l’information"
        }
      },
      {
        "id": "SAL-CON-000723",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "محو الأمية المعلوماتية النقدي",
          "en": "Critical Information Literacy",
          "fr": "Littératie informationnelle critique"
        }
      },
      {
        "id": "SAL-CON-000724",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الثقافة المعلوماتية للبيانات",
          "en": "Data Literacy",
          "fr": "Littératie des données"
        }
      },
      {
        "id": "SAL-CON-000725",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الثقافة المعرفية للذكاء الاصطناعي",
          "en": "AI Literacy",
          "fr": "Littératie en IA"
        }
      },
      {
        "id": "SAL-CON-000726",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الثقافة الخوارزمية",
          "en": "Algorithmic Literacy",
          "fr": "Littératie algorithmique"
        }
      },
      {
        "id": "SAL-CON-000727",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الثقافة الإعلامية والمعلوماتية",
          "en": "Media and Information Literacy",
          "fr": "Éducation aux médias et à l’information"
        }
      },
      {
        "id": "SAL-CON-000729",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الثقافة الأرشيفية",
          "en": "Archival Literacy",
          "fr": "Littératie archivistique"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000001",
        "title": "ISO 5127:2017 — Information and documentation — Foundation and vocabulary",
        "author": "International Organization for Standardization (ISO)",
        "year": 2017,
        "publisher": "International Organization for Standardization (ISO)",
        "identifier": "ISO 5127:2017",
        "source_type": "standard",
        "url": "https://www.iso.org/standard/59743.html",
        "page_url": "/sources/SAL-SRC-000001"
      },
      {
        "public_id": "SAL-SRC-000013",
        "title": "Online Dictionary for Library and Information Science (ODLIS)",
        "author": "Joan M. Reitz",
        "year": 2004,
        "publisher": "Libraries Unlimited",
        "identifier": null,
        "source_type": "book",
        "url": "https://products.abc-clio.com/ODLIS/odlis_about.aspx",
        "page_url": "/sources/SAL-SRC-000013"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000022",
    "concept_class": "field",
    "scope": "libraries",
    "labels": {
      "ar": "المكتبة",
      "en": "Library",
      "fr": "Bibliothèque"
    },
    "definitions": {
      "ar": "مؤسسة أو خدمة تجمع موارد المعلومات وتنظمها وتحفظها وتتيحها وتخدم المستفيدين.",
      "en": "An institution or service that collects, organizes, preserves, and provides access to information resources and user services.",
      "fr": "Institution ou service qui collecte, organise, conserve et rend accessibles des ressources d’information et propose des services aux usagers."
    },
    "relations": [
      {
        "id": "SAL-CON-000019",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "أمين مكتبة",
          "en": "Librarian",
          "fr": "Bibliothécaire"
        }
      },
      {
        "id": "SAL-CON-000003",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "علم المكتبات",
          "en": "Library Science",
          "fr": "Bibliothéconomie"
        }
      },
      {
        "id": "SAL-CON-000031",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "خدمة مكتبية",
          "en": "Library Service",
          "fr": "Service de bibliothèque"
        }
      },
      {
        "id": "SAL-CON-000023",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "المكتبة العامة",
          "en": "Public Library",
          "fr": "Bibliothèque publique"
        }
      },
      {
        "id": "SAL-CON-000024",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "المكتبة الأكاديمية",
          "en": "Academic Library",
          "fr": "Bibliothèque académique"
        }
      },
      {
        "id": "SAL-CON-000026",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "مكتبة مدرسية",
          "en": "School Library",
          "fr": "Bibliothèque scolaire"
        }
      },
      {
        "id": "SAL-CON-000027",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "المكتبة الوطنية",
          "en": "National Library",
          "fr": "Bibliothèque nationale"
        }
      },
      {
        "id": "SAL-CON-000028",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "المكتبة المتخصصة",
          "en": "Special Library",
          "fr": "Bibliothèque spécialisée"
        }
      },
      {
        "id": "SAL-CON-000030",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "المكتبة الرقمية",
          "en": "Digital Library",
          "fr": "Bibliothèque numérique"
        }
      },
      {
        "id": "SAL-CON-000036",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "شبكة مكتبات",
          "en": "Library Network",
          "fr": "Réseau de bibliothèques"
        }
      },
      {
        "id": "SAL-CON-000038",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "المجموعة المكتبية",
          "en": "Library Collection",
          "fr": "Collection de bibliothèque"
        }
      },
      {
        "id": "SAL-CON-000089",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "الفهرس",
          "en": "Library Catalogue",
          "fr": "Catalogue de bibliothèque"
        }
      },
      {
        "id": "SAL-CON-000342",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "مشاع المعلومات",
          "en": "Information Commons",
          "fr": "Espace commun d’information"
        }
      },
      {
        "id": "SAL-CON-000345",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "المكتبة المتنقلة",
          "en": "Mobile Library",
          "fr": "Bibliothèque mobile"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000001",
        "title": "ISO 5127:2017 — Information and documentation — Foundation and vocabulary",
        "author": "International Organization for Standardization (ISO)",
        "year": 2017,
        "publisher": "International Organization for Standardization (ISO)",
        "identifier": "ISO 5127:2017",
        "source_type": "standard",
        "url": "https://www.iso.org/standard/59743.html",
        "page_url": "/sources/SAL-SRC-000001"
      },
      {
        "public_id": "SAL-SRC-000004",
        "title": "UNESCO Thesaurus",
        "author": "UNESCO",
        "year": null,
        "publisher": "UNESCO",
        "identifier": null,
        "source_type": "dataset",
        "url": "https://vocabularies.unesco.org/en/en",
        "page_url": "/sources/SAL-SRC-000004"
      },
      {
        "public_id": "SAL-SRC-000013",
        "title": "Online Dictionary for Library and Information Science (ODLIS)",
        "author": "Joan M. Reitz",
        "year": 2004,
        "publisher": "Libraries Unlimited",
        "identifier": null,
        "source_type": "book",
        "url": "https://products.abc-clio.com/ODLIS/odlis_about.aspx",
        "page_url": "/sources/SAL-SRC-000013"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000023",
    "concept_class": "field",
    "scope": "libraries",
    "labels": {
      "ar": "المكتبة العامة",
      "en": "Public Library",
      "fr": "Bibliothèque publique"
    },
    "definitions": {
      "ar": "مكتبة تخدم المجتمع المحلي عموماً وتوفر موارد وخدمات متنوعة.",
      "en": "A library serving the general local community with diverse resources and services.",
      "fr": "Bibliothèque desservant l’ensemble de la communauté locale et offrant des ressources et services diversifiés."
    },
    "relations": [
      {
        "id": "SAL-CON-000022",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "المكتبة",
          "en": "Library",
          "fr": "Bibliothèque"
        }
      },
      {
        "id": "SAL-CON-000029",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "مكتبة مجتمعية",
          "en": "Community Library",
          "fr": "Bibliothèque communautaire"
        }
      },
      {
        "id": "SAL-CON-000031",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "خدمة مكتبية",
          "en": "Library Service",
          "fr": "Service de bibliothèque"
        }
      },
      {
        "id": "SAL-CON-000345",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "المكتبة المتنقلة",
          "en": "Mobile Library",
          "fr": "Bibliothèque mobile"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000001",
        "title": "ISO 5127:2017 — Information and documentation — Foundation and vocabulary",
        "author": "International Organization for Standardization (ISO)",
        "year": 2017,
        "publisher": "International Organization for Standardization (ISO)",
        "identifier": "ISO 5127:2017",
        "source_type": "standard",
        "url": "https://www.iso.org/standard/59743.html",
        "page_url": "/sources/SAL-SRC-000001"
      },
      {
        "public_id": "SAL-SRC-000004",
        "title": "UNESCO Thesaurus",
        "author": "UNESCO",
        "year": null,
        "publisher": "UNESCO",
        "identifier": null,
        "source_type": "dataset",
        "url": "https://vocabularies.unesco.org/en/en",
        "page_url": "/sources/SAL-SRC-000004"
      },
      {
        "public_id": "SAL-SRC-000013",
        "title": "Online Dictionary for Library and Information Science (ODLIS)",
        "author": "Joan M. Reitz",
        "year": 2004,
        "publisher": "Libraries Unlimited",
        "identifier": null,
        "source_type": "book",
        "url": "https://products.abc-clio.com/ODLIS/odlis_about.aspx",
        "page_url": "/sources/SAL-SRC-000013"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000024",
    "concept_class": "field",
    "scope": "libraries",
    "labels": {
      "ar": "المكتبة الأكاديمية",
      "en": "Academic Library",
      "fr": "Bibliothèque académique"
    },
    "definitions": {
      "ar": "مكتبة تساند التعليم والبحث داخل مؤسسة للتعليم العالي.",
      "en": "A library supporting teaching and research within a higher education institution.",
      "fr": "Bibliothèque qui soutient l’enseignement et la recherche dans un établissement d’enseignement supérieur."
    },
    "relations": [
      {
        "id": "SAL-CON-000022",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "المكتبة",
          "en": "Library",
          "fr": "Bibliothèque"
        }
      },
      {
        "id": "SAL-CON-000025",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "مكتبة جامعية",
          "en": "University Library",
          "fr": "Bibliothèque universitaire"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000001",
        "title": "ISO 5127:2017 — Information and documentation — Foundation and vocabulary",
        "author": "International Organization for Standardization (ISO)",
        "year": 2017,
        "publisher": "International Organization for Standardization (ISO)",
        "identifier": "ISO 5127:2017",
        "source_type": "standard",
        "url": "https://www.iso.org/standard/59743.html",
        "page_url": "/sources/SAL-SRC-000001"
      },
      {
        "public_id": "SAL-SRC-000004",
        "title": "UNESCO Thesaurus",
        "author": "UNESCO",
        "year": null,
        "publisher": "UNESCO",
        "identifier": null,
        "source_type": "dataset",
        "url": "https://vocabularies.unesco.org/en/en",
        "page_url": "/sources/SAL-SRC-000004"
      },
      {
        "public_id": "SAL-SRC-000013",
        "title": "Online Dictionary for Library and Information Science (ODLIS)",
        "author": "Joan M. Reitz",
        "year": 2004,
        "publisher": "Libraries Unlimited",
        "identifier": null,
        "source_type": "book",
        "url": "https://products.abc-clio.com/ODLIS/odlis_about.aspx",
        "page_url": "/sources/SAL-SRC-000013"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000027",
    "concept_class": "field",
    "scope": "libraries",
    "labels": {
      "ar": "المكتبة الوطنية",
      "en": "National Library",
      "fr": "Bibliothèque nationale"
    },
    "definitions": {
      "ar": "مؤسسة وطنية تجمع التراث المنشور للدولة وتحفظه وتوثقه وفق اختصاصها.",
      "en": "A national institution that collects, preserves, and documents a country’s published heritage within its remit.",
      "fr": "Institution nationale qui collecte, conserve et documente le patrimoine édité d’un pays dans le cadre de ses missions."
    },
    "relations": [
      {
        "id": "SAL-CON-000022",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "المكتبة",
          "en": "Library",
          "fr": "Bibliothèque"
        }
      },
      {
        "id": "SAL-CON-000044",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الإيداع القانوني",
          "en": "Legal Deposit",
          "fr": "Dépôt légal"
        }
      },
      {
        "id": "SAL-CON-000057",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الببليوجرافيا الوطنية",
          "en": "National Bibliography",
          "fr": "Bibliographie nationale"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000001",
        "title": "ISO 5127:2017 — Information and documentation — Foundation and vocabulary",
        "author": "International Organization for Standardization (ISO)",
        "year": 2017,
        "publisher": "International Organization for Standardization (ISO)",
        "identifier": "ISO 5127:2017",
        "source_type": "standard",
        "url": "https://www.iso.org/standard/59743.html",
        "page_url": "/sources/SAL-SRC-000001"
      },
      {
        "public_id": "SAL-SRC-000004",
        "title": "UNESCO Thesaurus",
        "author": "UNESCO",
        "year": null,
        "publisher": "UNESCO",
        "identifier": null,
        "source_type": "dataset",
        "url": "https://vocabularies.unesco.org/en/en",
        "page_url": "/sources/SAL-SRC-000004"
      },
      {
        "public_id": "SAL-SRC-000013",
        "title": "Online Dictionary for Library and Information Science (ODLIS)",
        "author": "Joan M. Reitz",
        "year": 2004,
        "publisher": "Libraries Unlimited",
        "identifier": null,
        "source_type": "book",
        "url": "https://products.abc-clio.com/ODLIS/odlis_about.aspx",
        "page_url": "/sources/SAL-SRC-000013"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000028",
    "concept_class": "field",
    "scope": "libraries",
    "labels": {
      "ar": "المكتبة المتخصصة",
      "en": "Special Library",
      "fr": "Bibliothèque spécialisée"
    },
    "definitions": {
      "ar": "مكتبة تركز على مجال معرفي أو نشاط مؤسسي محدد وتخدم فئة متخصصة.",
      "en": "A library focused on a specific subject or organizational activity and serving specialized users.",
      "fr": "Bibliothèque centrée sur un domaine ou une activité particulière et desservant un public spécialisé."
    },
    "relations": [
      {
        "id": "SAL-CON-000022",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "المكتبة",
          "en": "Library",
          "fr": "Bibliothèque"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000001",
        "title": "ISO 5127:2017 — Information and documentation — Foundation and vocabulary",
        "author": "International Organization for Standardization (ISO)",
        "year": 2017,
        "publisher": "International Organization for Standardization (ISO)",
        "identifier": "ISO 5127:2017",
        "source_type": "standard",
        "url": "https://www.iso.org/standard/59743.html",
        "page_url": "/sources/SAL-SRC-000001"
      },
      {
        "public_id": "SAL-SRC-000004",
        "title": "UNESCO Thesaurus",
        "author": "UNESCO",
        "year": null,
        "publisher": "UNESCO",
        "identifier": null,
        "source_type": "dataset",
        "url": "https://vocabularies.unesco.org/en/en",
        "page_url": "/sources/SAL-SRC-000004"
      },
      {
        "public_id": "SAL-SRC-000013",
        "title": "Online Dictionary for Library and Information Science (ODLIS)",
        "author": "Joan M. Reitz",
        "year": 2004,
        "publisher": "Libraries Unlimited",
        "identifier": null,
        "source_type": "book",
        "url": "https://products.abc-clio.com/ODLIS/odlis_about.aspx",
        "page_url": "/sources/SAL-SRC-000013"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000059",
    "concept_class": "process",
    "scope": "cataloguing",
    "labels": {
      "ar": "الفهرسة",
      "en": "Cataloguing",
      "fr": "Catalogage"
    },
    "definitions": {
      "ar": "عملية إنشاء التسجيلات الببليوجرافية وضبط نقاط الإتاحة وربطها بموارد المعلومات.",
      "en": "The process of creating bibliographic records, controlling access points, and linking them to information resources.",
      "fr": "Processus de création des notices bibliographiques, de contrôle des points d’accès et de leur association aux ressources d’information."
    },
    "relations": [
      {
        "id": "SAL-CON-000002",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "علم المكتبات والمعلومات",
          "en": "Library and Information Science",
          "fr": "Sciences de l’information et des bibliothèques"
        }
      },
      {
        "id": "SAL-CON-000060",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "الفهرسة الوصفية",
          "en": "Descriptive Cataloguing",
          "fr": "Catalogage descriptif"
        }
      },
      {
        "id": "SAL-CON-000061",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "الفهرسة الموضوعية",
          "en": "Subject Cataloguing",
          "fr": "Catalogage matière"
        }
      },
      {
        "id": "SAL-CON-000092",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "ميكنة المكتبات",
          "en": "Library Automation",
          "fr": "Informatisation des bibliothèques"
        }
      },
      {
        "id": "SAL-CON-000093",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "التصنيف",
          "en": "Classification",
          "fr": "Classification"
        }
      },
      {
        "id": "SAL-CON-000155",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "البيانات الوصفية",
          "en": "Metadata",
          "fr": "Métadonnées"
        }
      },
      {
        "id": "SAL-CON-000156",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "وصف الموارد",
          "en": "Resource Description",
          "fr": "Description des ressources"
        }
      },
      {
        "id": "SAL-CON-000301",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الفهرسة أثناء النشر",
          "en": "Cataloguing-in-Publication (CIP)",
          "fr": "Catalogage avant publication (CIP)"
        }
      },
      {
        "id": "SAL-CON-000307",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "التحليل الموضوعي",
          "en": "Subject Analysis",
          "fr": "Analyse documentaire du sujet"
        }
      },
      {
        "id": "SAL-CON-000356",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الرقم الدولي الموحد للدوريات",
          "en": "International Standard Serial Number (ISSN)",
          "fr": "Numéro international normalisé des publications en série (ISSN)"
        }
      },
      {
        "id": "SAL-CON-000357",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الرقم الدولي الموحد للكتاب",
          "en": "International Standard Book Number (ISBN)",
          "fr": "Numéro international normalisé du livre (ISBN)"
        }
      },
      {
        "id": "SAL-CON-000063",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "التسجيل الببليوجرافي",
          "en": "Bibliographic Record",
          "fr": "Notice bibliographique"
        }
      },
      {
        "id": "SAL-CON-000064",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "الضبط الاستنادي",
          "en": "Authority Control",
          "fr": "Contrôle d’autorité"
        }
      },
      {
        "id": "SAL-CON-000067",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "مدخل إتاحة",
          "en": "Access Point",
          "fr": "Point d’accès"
        }
      },
      {
        "id": "SAL-CON-000070",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "وصف الموارد وإتاحتها",
          "en": "Resource Description and Access (RDA)",
          "fr": "Ressources : description et accès (RDA)"
        }
      },
      {
        "id": "SAL-CON-000071",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "نموذج مكتبة مرجعي (LRM)",
          "en": "IFLA Library Reference Model (LRM)",
          "fr": "Modèle de référence de l’IFLA pour les bibliothèques (LRM)"
        }
      },
      {
        "id": "SAL-CON-000072",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "المتطلبات الوظيفية للتسجيلات الببليوجرافية",
          "en": "Functional Requirements for Bibliographic Records (FRBR)",
          "fr": "Spécifications fonctionnelles des notices bibliographiques (FRBR)"
        }
      },
      {
        "id": "SAL-CON-000080",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "مساهم",
          "en": "Contributor",
          "fr": "Contributeur"
        }
      },
      {
        "id": "SAL-CON-000089",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الفهرس",
          "en": "Library Catalogue",
          "fr": "Catalogue de bibliothèque"
        }
      },
      {
        "id": "SAL-CON-000196",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الضبط الببليوجرافي",
          "en": "Bibliographic Control",
          "fr": "Contrôle bibliographique"
        }
      },
      {
        "id": "SAL-CON-000298",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "مرفق خدمات ببليوجرافية",
          "en": "Bibliographic Utility",
          "fr": "Service bibliographique partagé"
        }
      },
      {
        "id": "SAL-CON-000299",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "قواعد الفهرسة",
          "en": "Cataloguing Code",
          "fr": "Code de catalogage"
        }
      },
      {
        "id": "SAL-CON-000755",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الفهرسة النقدية",
          "en": "Critical Cataloguing",
          "fr": "Catalogage critique"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000005",
        "title": "MARC 21 Standards",
        "author": "Library of Congress Network Development and MARC Standards Office",
        "year": null,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/marc/",
        "page_url": "/sources/SAL-SRC-000005"
      },
      {
        "public_id": "SAL-SRC-000006",
        "title": "MARC 21 Format for Bibliographic Data",
        "author": "Library of Congress Network Development and MARC Standards Office",
        "year": 1999,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/marc/bibliographic/",
        "page_url": "/sources/SAL-SRC-000006"
      },
      {
        "public_id": "SAL-SRC-000007",
        "title": "International Standard Bibliographic Description (ISBD)",
        "author": "IFLA ISBD Review Group",
        "year": 2011,
        "publisher": "International Federation of Library Associations and Institutions (IFLA)",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.ifla.org/g/isbd-rg/international-standard-bibliographic-description/",
        "page_url": "/sources/SAL-SRC-000007"
      },
      {
        "public_id": "SAL-SRC-000008",
        "title": "IFLA Library Reference Model",
        "author": null,
        "year": null,
        "publisher": null,
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.ifla.org/publications/node/11412/",
        "page_url": "/sources/SAL-SRC-000008"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000060",
    "concept_class": "process",
    "scope": "cataloguing",
    "labels": {
      "ar": "الفهرسة الوصفية",
      "en": "Descriptive Cataloguing",
      "fr": "Catalogage descriptif"
    },
    "definitions": {
      "ar": "تسجيل الخصائص المادية والببليوجرافية لمورد المعلومات وفق قواعد وصف محددة.",
      "en": "Recording the physical and bibliographic characteristics of a resource according to defined description rules.",
      "fr": "Enregistrement des caractéristiques matérielles et bibliographiques d’une ressource selon des règles de description définies."
    },
    "relations": [
      {
        "id": "SAL-CON-000059",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "الفهرسة",
          "en": "Cataloguing",
          "fr": "Catalogage"
        }
      },
      {
        "id": "SAL-CON-000069",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الوصف الببليوجرافي الدولي الموحد",
          "en": "International Standard Bibliographic Description (ISBD)",
          "fr": "Description bibliographique internationale normalisée (ISBD)"
        }
      },
      {
        "id": "SAL-CON-000070",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "وصف الموارد وإتاحتها",
          "en": "Resource Description and Access (RDA)",
          "fr": "Ressources : description et accès (RDA)"
        }
      },
      {
        "id": "SAL-CON-000062",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "الوصف الببليوجرافي",
          "en": "Bibliographic Description",
          "fr": "Description bibliographique"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000005",
        "title": "MARC 21 Standards",
        "author": "Library of Congress Network Development and MARC Standards Office",
        "year": null,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/marc/",
        "page_url": "/sources/SAL-SRC-000005"
      },
      {
        "public_id": "SAL-SRC-000006",
        "title": "MARC 21 Format for Bibliographic Data",
        "author": "Library of Congress Network Development and MARC Standards Office",
        "year": 1999,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/marc/bibliographic/",
        "page_url": "/sources/SAL-SRC-000006"
      },
      {
        "public_id": "SAL-SRC-000007",
        "title": "International Standard Bibliographic Description (ISBD)",
        "author": "IFLA ISBD Review Group",
        "year": 2011,
        "publisher": "International Federation of Library Associations and Institutions (IFLA)",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.ifla.org/g/isbd-rg/international-standard-bibliographic-description/",
        "page_url": "/sources/SAL-SRC-000007"
      },
      {
        "public_id": "SAL-SRC-000008",
        "title": "IFLA Library Reference Model",
        "author": null,
        "year": null,
        "publisher": null,
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.ifla.org/publications/node/11412/",
        "page_url": "/sources/SAL-SRC-000008"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000061",
    "concept_class": "process",
    "scope": "cataloguing",
    "labels": {
      "ar": "الفهرسة الموضوعية",
      "en": "Subject Cataloguing",
      "fr": "Catalogage matière"
    },
    "definitions": {
      "ar": "تحديد موضوعات المورد والتعبير عنها بمداخل أو رؤوس موضوعات مضبوطة.",
      "en": "Identifying a resource’s subjects and representing them through controlled access points or subject headings.",
      "fr": "Identification des sujets d’une ressource et représentation au moyen de points d’accès contrôlés ou de vedettes-matière."
    },
    "relations": [
      {
        "id": "SAL-CON-000059",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "الفهرسة",
          "en": "Cataloguing",
          "fr": "Catalogage"
        }
      },
      {
        "id": "SAL-CON-000119",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "رأس موضوع",
          "en": "Subject Heading",
          "fr": "Vedette-matière"
        }
      },
      {
        "id": "SAL-CON-000093",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "التصنيف",
          "en": "Classification",
          "fr": "Classification"
        }
      },
      {
        "id": "SAL-CON-000109",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "لغة مقيدة",
          "en": "Controlled Vocabulary",
          "fr": "Vocabulaire contrôlé"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000005",
        "title": "MARC 21 Standards",
        "author": "Library of Congress Network Development and MARC Standards Office",
        "year": null,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/marc/",
        "page_url": "/sources/SAL-SRC-000005"
      },
      {
        "public_id": "SAL-SRC-000006",
        "title": "MARC 21 Format for Bibliographic Data",
        "author": "Library of Congress Network Development and MARC Standards Office",
        "year": 1999,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/marc/bibliographic/",
        "page_url": "/sources/SAL-SRC-000006"
      },
      {
        "public_id": "SAL-SRC-000007",
        "title": "International Standard Bibliographic Description (ISBD)",
        "author": "IFLA ISBD Review Group",
        "year": 2011,
        "publisher": "International Federation of Library Associations and Institutions (IFLA)",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.ifla.org/g/isbd-rg/international-standard-bibliographic-description/",
        "page_url": "/sources/SAL-SRC-000007"
      },
      {
        "public_id": "SAL-SRC-000008",
        "title": "IFLA Library Reference Model",
        "author": null,
        "year": null,
        "publisher": null,
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.ifla.org/publications/node/11412/",
        "page_url": "/sources/SAL-SRC-000008"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000062",
    "concept_class": "process",
    "scope": "cataloguing",
    "labels": {
      "ar": "الوصف الببليوجرافي",
      "en": "Bibliographic Description",
      "fr": "Description bibliographique"
    },
    "definitions": {
      "ar": "الوصف الببليوجرافي هو تسجيل بيانات الكتاب من صفحة العنوان وفق قواعد معيارية.",
      "en": "A set of elements describing a resource so that it can be identified and distinguished from other resources.",
      "fr": "Ensemble d’éléments décrivant une ressource afin de l’identifier et de la distinguer d’autres ressources."
    },
    "relations": [
      {
        "id": "SAL-CON-000060",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "الفهرسة الوصفية",
          "en": "Descriptive Cataloguing",
          "fr": "Catalogage descriptif"
        }
      },
      {
        "id": "SAL-CON-000069",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "الوصف الببليوجرافي الدولي الموحد",
          "en": "International Standard Bibliographic Description (ISBD)",
          "fr": "Description bibliographique internationale normalisée (ISBD)"
        }
      },
      {
        "id": "SAL-CON-000070",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "وصف الموارد وإتاحتها",
          "en": "Resource Description and Access (RDA)",
          "fr": "Ressources : description et accès (RDA)"
        }
      },
      {
        "id": "SAL-CON-000082",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "طبعة",
          "en": "Edition",
          "fr": "Édition"
        }
      },
      {
        "id": "SAL-CON-000155",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "البيانات الوصفية",
          "en": "Metadata",
          "fr": "Métadonnées"
        }
      },
      {
        "id": "SAL-CON-000156",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "وصف الموارد",
          "en": "Resource Description",
          "fr": "Description des ressources"
        }
      },
      {
        "id": "SAL-CON-000157",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "بيانات وصفية تعريفية",
          "en": "Descriptive Metadata",
          "fr": "Métadonnées descriptives"
        }
      },
      {
        "id": "SAL-CON-000299",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "قواعد الفهرسة",
          "en": "Cataloguing Code",
          "fr": "Code de catalogage"
        }
      },
      {
        "id": "SAL-CON-000349",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "مخطط وصف كائنات البيانات الوصفية",
          "en": "Metadata Object Description Schema (MODS)",
          "fr": "Schéma de description des objets de métadonnées (MODS)"
        }
      },
      {
        "id": "SAL-CON-000301",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الفهرسة أثناء النشر",
          "en": "Cataloguing-in-Publication (CIP)",
          "fr": "Catalogage avant publication (CIP)"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000005",
        "title": "MARC 21 Standards",
        "author": "Library of Congress Network Development and MARC Standards Office",
        "year": null,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/marc/",
        "page_url": "/sources/SAL-SRC-000005"
      },
      {
        "public_id": "SAL-SRC-000006",
        "title": "MARC 21 Format for Bibliographic Data",
        "author": "Library of Congress Network Development and MARC Standards Office",
        "year": 1999,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/marc/bibliographic/",
        "page_url": "/sources/SAL-SRC-000006"
      },
      {
        "public_id": "SAL-SRC-000007",
        "title": "International Standard Bibliographic Description (ISBD)",
        "author": "IFLA ISBD Review Group",
        "year": 2011,
        "publisher": "International Federation of Library Associations and Institutions (IFLA)",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.ifla.org/g/isbd-rg/international-standard-bibliographic-description/",
        "page_url": "/sources/SAL-SRC-000007"
      },
      {
        "public_id": "SAL-SRC-000008",
        "title": "IFLA Library Reference Model",
        "author": null,
        "year": null,
        "publisher": null,
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.ifla.org/publications/node/11412/",
        "page_url": "/sources/SAL-SRC-000008"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000064",
    "concept_class": "process",
    "scope": "cataloguing",
    "labels": {
      "ar": "الضبط الاستنادي",
      "en": "Authority Control",
      "fr": "Contrôle d’autorité"
    },
    "definitions": {
      "ar": "توحيد الأسماء والعناوين والموضوعات وصيغها لضمان الاتساق في التسجيلات والاسترجاع.",
      "en": "Standardizing names, titles, subjects, and their forms to ensure consistency in records and retrieval.",
      "fr": "Normalisation des noms, titres, sujets et de leurs formes afin d’assurer la cohérence des notices et de la recherche."
    },
    "relations": [
      {
        "id": "SAL-CON-000059",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "الفهرسة",
          "en": "Cataloguing",
          "fr": "Catalogage"
        }
      },
      {
        "id": "SAL-CON-000063",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "التسجيل الببليوجرافي",
          "en": "Bibliographic Record",
          "fr": "Notice bibliographique"
        }
      },
      {
        "id": "SAL-CON-000065",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "تسجيل استنادي",
          "en": "Authority Record",
          "fr": "Notice d’autorité"
        }
      },
      {
        "id": "SAL-CON-000066",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "مدخل إتاحة معتمد",
          "en": "Authorized Access Point",
          "fr": "Point d’accès autorisé"
        }
      },
      {
        "id": "SAL-CON-000068",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "اسم مغاير",
          "en": "Variant Name",
          "fr": "Nom variante"
        }
      },
      {
        "id": "SAL-CON-000115",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "لاواصفة",
          "en": "Non-descriptor",
          "fr": "Non-descripteur"
        }
      },
      {
        "id": "SAL-CON-000284",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "التعرف على الكيانات المسماة",
          "en": "Named Entity Recognition (NER)",
          "fr": "Reconnaissance d’entités nommées"
        }
      },
      {
        "id": "SAL-CON-000358",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "المعرّف الدولي الموحد للأسماء",
          "en": "International Standard Name Identifier (ISNI)",
          "fr": "Identifiant international normalisé des noms (ISNI)"
        }
      },
      {
        "id": "SAL-CON-000350",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "مخطط وصف البيانات الاستنادية",
          "en": "Metadata Authority Description Schema (MADS)",
          "fr": "Schéma de description des données d’autorité (MADS)"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000005",
        "title": "MARC 21 Standards",
        "author": "Library of Congress Network Development and MARC Standards Office",
        "year": null,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/marc/",
        "page_url": "/sources/SAL-SRC-000005"
      },
      {
        "public_id": "SAL-SRC-000006",
        "title": "MARC 21 Format for Bibliographic Data",
        "author": "Library of Congress Network Development and MARC Standards Office",
        "year": 1999,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/marc/bibliographic/",
        "page_url": "/sources/SAL-SRC-000006"
      },
      {
        "public_id": "SAL-SRC-000007",
        "title": "International Standard Bibliographic Description (ISBD)",
        "author": "IFLA ISBD Review Group",
        "year": 2011,
        "publisher": "International Federation of Library Associations and Institutions (IFLA)",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.ifla.org/g/isbd-rg/international-standard-bibliographic-description/",
        "page_url": "/sources/SAL-SRC-000007"
      },
      {
        "public_id": "SAL-SRC-000008",
        "title": "IFLA Library Reference Model",
        "author": null,
        "year": null,
        "publisher": null,
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.ifla.org/publications/node/11412/",
        "page_url": "/sources/SAL-SRC-000008"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000069",
    "concept_class": "process",
    "scope": "cataloguing",
    "labels": {
      "ar": "الوصف الببليوجرافي الدولي الموحد",
      "en": "International Standard Bibliographic Description (ISBD)",
      "fr": "Description bibliographique internationale normalisée (ISBD)"
    },
    "definitions": {
      "ar": "معيار دولي يحدد عناصر الوصف الببليوجرافي وترتيبها وعلامات الترقيم المستخدمة لعرضها.",
      "en": "An international standard specifying bibliographic description elements, their order, and the punctuation used to present them.",
      "fr": "Norme internationale qui définit les éléments de la description bibliographique, leur ordre et la ponctuation utilisée pour les présenter."
    },
    "relations": [
      {
        "id": "SAL-CON-000060",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الفهرسة الوصفية",
          "en": "Descriptive Cataloguing",
          "fr": "Catalogage descriptif"
        }
      },
      {
        "id": "SAL-CON-000062",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "الوصف الببليوجرافي",
          "en": "Bibliographic Description",
          "fr": "Description bibliographique"
        }
      },
      {
        "id": "SAL-CON-000070",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "وصف الموارد وإتاحتها",
          "en": "Resource Description and Access (RDA)",
          "fr": "Ressources : description et accès (RDA)"
        }
      },
      {
        "id": "SAL-CON-000071",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "نموذج مكتبة مرجعي (LRM)",
          "en": "IFLA Library Reference Model (LRM)",
          "fr": "Modèle de référence de l’IFLA pour les bibliothèques (LRM)"
        }
      },
      {
        "id": "SAL-CON-000299",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "قواعد الفهرسة",
          "en": "Cataloguing Code",
          "fr": "Code de catalogage"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000007",
        "title": "International Standard Bibliographic Description (ISBD)",
        "author": "IFLA ISBD Review Group",
        "year": 2011,
        "publisher": "International Federation of Library Associations and Institutions (IFLA)",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.ifla.org/g/isbd-rg/international-standard-bibliographic-description/",
        "page_url": "/sources/SAL-SRC-000007"
      },
      {
        "public_id": "SAL-SRC-000008",
        "title": "IFLA Library Reference Model",
        "author": null,
        "year": null,
        "publisher": null,
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.ifla.org/publications/node/11412/",
        "page_url": "/sources/SAL-SRC-000008"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000070",
    "concept_class": "process",
    "scope": "cataloguing",
    "labels": {
      "ar": "وصف الموارد وإتاحتها",
      "en": "Resource Description and Access (RDA)",
      "fr": "Ressources : description et accès (RDA)"
    },
    "definitions": {
      "ar": "إطار معياري لتوجيه وصف الموارد وإتاحة البيانات المرتبطة بها في بيئات ببليوجرافية متغيرة.",
      "en": "A standard framework guiding resource description and access to related data in changing bibliographic environments.",
      "fr": "Cadre normatif guidant la description des ressources et l’accès aux données associées dans des environnements bibliographiques évolutifs."
    },
    "relations": [
      {
        "id": "SAL-CON-000060",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الفهرسة الوصفية",
          "en": "Descriptive Cataloguing",
          "fr": "Catalogage descriptif"
        }
      },
      {
        "id": "SAL-CON-000062",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الوصف الببليوجرافي",
          "en": "Bibliographic Description",
          "fr": "Description bibliographique"
        }
      },
      {
        "id": "SAL-CON-000069",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الوصف الببليوجرافي الدولي الموحد",
          "en": "International Standard Bibliographic Description (ISBD)",
          "fr": "Description bibliographique internationale normalisée (ISBD)"
        }
      },
      {
        "id": "SAL-CON-000059",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الفهرسة",
          "en": "Cataloguing",
          "fr": "Catalogage"
        }
      },
      {
        "id": "SAL-CON-000071",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "نموذج مكتبة مرجعي (LRM)",
          "en": "IFLA Library Reference Model (LRM)",
          "fr": "Modèle de référence de l’IFLA pour les bibliothèques (LRM)"
        }
      },
      {
        "id": "SAL-CON-000299",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "قواعد الفهرسة",
          "en": "Cataloguing Code",
          "fr": "Code de catalogage"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000007",
        "title": "International Standard Bibliographic Description (ISBD)",
        "author": "IFLA ISBD Review Group",
        "year": 2011,
        "publisher": "International Federation of Library Associations and Institutions (IFLA)",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.ifla.org/g/isbd-rg/international-standard-bibliographic-description/",
        "page_url": "/sources/SAL-SRC-000007"
      },
      {
        "public_id": "SAL-SRC-000008",
        "title": "IFLA Library Reference Model",
        "author": null,
        "year": null,
        "publisher": null,
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.ifla.org/publications/node/11412/",
        "page_url": "/sources/SAL-SRC-000008"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000071",
    "concept_class": "process",
    "scope": "cataloguing",
    "labels": {
      "ar": "نموذج مكتبة مرجعي (LRM)",
      "en": "IFLA Library Reference Model (LRM)",
      "fr": "Modèle de référence de l’IFLA pour les bibliothèques (LRM)"
    },
    "definitions": {
      "ar": "نموذج مفاهيمي عالي المستوى يصف الكيانات والعلاقات اللازمة لفهم البيانات الببليوجرافية.",
      "en": "A high-level conceptual model describing entities and relationships needed to understand bibliographic data.",
      "fr": "Modèle conceptuel de haut niveau décrivant les entités et relations nécessaires à la compréhension des données bibliographiques."
    },
    "relations": [
      {
        "id": "SAL-CON-000059",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الفهرسة",
          "en": "Cataloguing",
          "fr": "Catalogage"
        }
      },
      {
        "id": "SAL-CON-000069",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الوصف الببليوجرافي الدولي الموحد",
          "en": "International Standard Bibliographic Description (ISBD)",
          "fr": "Description bibliographique internationale normalisée (ISBD)"
        }
      },
      {
        "id": "SAL-CON-000070",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "وصف الموارد وإتاحتها",
          "en": "Resource Description and Access (RDA)",
          "fr": "Ressources : description et accès (RDA)"
        }
      },
      {
        "id": "SAL-CON-000073",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "العمل",
          "en": "Work",
          "fr": "Œuvre"
        }
      },
      {
        "id": "SAL-CON-000075",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "التجسيد",
          "en": "Manifestation",
          "fr": "Manifestation"
        }
      },
      {
        "id": "SAL-CON-000076",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "المفردة / النسخة",
          "en": "Item",
          "fr": "Item"
        }
      },
      {
        "id": "SAL-CON-000074",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "التعبير",
          "en": "Expression",
          "fr": "Expression"
        }
      },
      {
        "id": "SAL-CON-000077",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "شخص",
          "en": "Person",
          "fr": "Personne"
        }
      },
      {
        "id": "SAL-CON-000078",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "هيئة",
          "en": "Corporate Body",
          "fr": "Collectivité"
        }
      },
      {
        "id": "SAL-CON-000079",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "مُنشئ",
          "en": "Creator",
          "fr": "Créateur"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000007",
        "title": "International Standard Bibliographic Description (ISBD)",
        "author": "IFLA ISBD Review Group",
        "year": 2011,
        "publisher": "International Federation of Library Associations and Institutions (IFLA)",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.ifla.org/g/isbd-rg/international-standard-bibliographic-description/",
        "page_url": "/sources/SAL-SRC-000007"
      },
      {
        "public_id": "SAL-SRC-000008",
        "title": "IFLA Library Reference Model",
        "author": null,
        "year": null,
        "publisher": null,
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.ifla.org/publications/node/11412/",
        "page_url": "/sources/SAL-SRC-000008"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000073",
    "concept_class": "process",
    "scope": "cataloguing",
    "labels": {
      "ar": "العمل",
      "en": "Work",
      "fr": "Œuvre"
    },
    "definitions": {
      "ar": "الفكرة أو المحتوى الفكري المميز الذي يمثل أساس الإبداعات والتعبيرات المختلفة.",
      "en": "The distinct intellectual or artistic creation underlying its various expressions.",
      "fr": "Création intellectuelle ou artistique distincte qui constitue le fondement de ses différentes expressions."
    },
    "relations": [
      {
        "id": "SAL-CON-000071",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "نموذج مكتبة مرجعي (LRM)",
          "en": "IFLA Library Reference Model (LRM)",
          "fr": "Modèle de référence de l’IFLA pour les bibliothèques (LRM)"
        }
      },
      {
        "id": "SAL-CON-000072",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "المتطلبات الوظيفية للتسجيلات الببليوجرافية",
          "en": "Functional Requirements for Bibliographic Records (FRBR)",
          "fr": "Spécifications fonctionnelles des notices bibliographiques (FRBR)"
        }
      },
      {
        "id": "SAL-CON-000074",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "التعبير",
          "en": "Expression",
          "fr": "Expression"
        }
      },
      {
        "id": "SAL-CON-000079",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "مُنشئ",
          "en": "Creator",
          "fr": "Créateur"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000005",
        "title": "MARC 21 Standards",
        "author": "Library of Congress Network Development and MARC Standards Office",
        "year": null,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/marc/",
        "page_url": "/sources/SAL-SRC-000005"
      },
      {
        "public_id": "SAL-SRC-000006",
        "title": "MARC 21 Format for Bibliographic Data",
        "author": "Library of Congress Network Development and MARC Standards Office",
        "year": 1999,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/marc/bibliographic/",
        "page_url": "/sources/SAL-SRC-000006"
      },
      {
        "public_id": "SAL-SRC-000007",
        "title": "International Standard Bibliographic Description (ISBD)",
        "author": "IFLA ISBD Review Group",
        "year": 2011,
        "publisher": "International Federation of Library Associations and Institutions (IFLA)",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.ifla.org/g/isbd-rg/international-standard-bibliographic-description/",
        "page_url": "/sources/SAL-SRC-000007"
      },
      {
        "public_id": "SAL-SRC-000008",
        "title": "IFLA Library Reference Model",
        "author": null,
        "year": null,
        "publisher": null,
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.ifla.org/publications/node/11412/",
        "page_url": "/sources/SAL-SRC-000008"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000075",
    "concept_class": "process",
    "scope": "cataloguing",
    "labels": {
      "ar": "التجسيد",
      "en": "Manifestation",
      "fr": "Manifestation"
    },
    "definitions": {
      "ar": "الشكل المادي أو الرقمي الذي يتجسد فيه تعبير معين ويصدر كوحدة.",
      "en": "The physical or digital form in which an expression is embodied and issued as a unit.",
      "fr": "Forme physique ou numérique dans laquelle une expression est matérialisée et publiée comme une unité."
    },
    "relations": [
      {
        "id": "SAL-CON-000071",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "نموذج مكتبة مرجعي (LRM)",
          "en": "IFLA Library Reference Model (LRM)",
          "fr": "Modèle de référence de l’IFLA pour les bibliothèques (LRM)"
        }
      },
      {
        "id": "SAL-CON-000072",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "المتطلبات الوظيفية للتسجيلات الببليوجرافية",
          "en": "Functional Requirements for Bibliographic Records (FRBR)",
          "fr": "Spécifications fonctionnelles des notices bibliographiques (FRBR)"
        }
      },
      {
        "id": "SAL-CON-000074",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "التعبير",
          "en": "Expression",
          "fr": "Expression"
        }
      },
      {
        "id": "SAL-CON-000081",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "ناشر",
          "en": "Publisher",
          "fr": "Éditeur"
        }
      },
      {
        "id": "SAL-CON-000076",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "المفردة / النسخة",
          "en": "Item",
          "fr": "Item"
        }
      },
      {
        "id": "SAL-CON-000082",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "طبعة",
          "en": "Edition",
          "fr": "Édition"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000005",
        "title": "MARC 21 Standards",
        "author": "Library of Congress Network Development and MARC Standards Office",
        "year": null,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/marc/",
        "page_url": "/sources/SAL-SRC-000005"
      },
      {
        "public_id": "SAL-SRC-000006",
        "title": "MARC 21 Format for Bibliographic Data",
        "author": "Library of Congress Network Development and MARC Standards Office",
        "year": 1999,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/marc/bibliographic/",
        "page_url": "/sources/SAL-SRC-000006"
      },
      {
        "public_id": "SAL-SRC-000007",
        "title": "International Standard Bibliographic Description (ISBD)",
        "author": "IFLA ISBD Review Group",
        "year": 2011,
        "publisher": "International Federation of Library Associations and Institutions (IFLA)",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.ifla.org/g/isbd-rg/international-standard-bibliographic-description/",
        "page_url": "/sources/SAL-SRC-000007"
      },
      {
        "public_id": "SAL-SRC-000008",
        "title": "IFLA Library Reference Model",
        "author": null,
        "year": null,
        "publisher": null,
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.ifla.org/publications/node/11412/",
        "page_url": "/sources/SAL-SRC-000008"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000083",
    "concept_class": "process",
    "scope": "cataloguing",
    "labels": {
      "ar": "مارك 21",
      "en": "MARC 21",
      "fr": "MARC 21"
    },
    "definitions": {
      "ar": "معايير لترميز وتبادل البيانات الببليوجرافية والاستنادية وبيانات المقتنيات بصيغ مقروءة آلياً.",
      "en": "Standards for encoding and exchanging bibliographic, authority, and holdings data in machine-readable form.",
      "fr": "Normes de codage et d’échange des données bibliographiques, d’autorité et d’exemplaires sous une forme lisible par machine."
    },
    "relations": [
      {
        "id": "SAL-CON-000063",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "التسجيل الببليوجرافي",
          "en": "Bibliographic Record",
          "fr": "Notice bibliographique"
        }
      },
      {
        "id": "SAL-CON-000085",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "حقل فرعي",
          "en": "Subfield",
          "fr": "Sous-zone"
        }
      },
      {
        "id": "SAL-CON-000088",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "يونيمارك",
          "en": "UNIMARC",
          "fr": "UNIMARC"
        }
      },
      {
        "id": "SAL-CON-000197",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "مارك 21 بصيغة XML",
          "en": "MARCXML",
          "fr": "MARCXML"
        }
      },
      {
        "id": "SAL-CON-000349",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "مخطط وصف كائنات البيانات الوصفية",
          "en": "Metadata Object Description Schema (MODS)",
          "fr": "Schéma de description des objets de métadonnées (MODS)"
        }
      },
      {
        "id": "SAL-CON-000084",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "حقل مارك",
          "en": "MARC Field",
          "fr": "Zone MARC"
        }
      },
      {
        "id": "SAL-CON-000086",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "مؤشر مارك",
          "en": "MARC Indicator",
          "fr": "Indicateur MARC"
        }
      },
      {
        "id": "SAL-CON-000087",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "قائد التسجيل",
          "en": "Leader",
          "fr": "Guide"
        }
      },
      {
        "id": "SAL-CON-000091",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "نظام المكتبات المتكامل",
          "en": "Integrated Library System (ILS)",
          "fr": "Système intégré de gestion de bibliothèque (SIGB)"
        }
      },
      {
        "id": "SAL-CON-000183",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "التشغيل البيني",
          "en": "Interoperability",
          "fr": "Interopérabilité"
        }
      },
      {
        "id": "SAL-CON-000300",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "إطار ببليو",
          "en": "BIBFRAME",
          "fr": "BIBFRAME"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000005",
        "title": "MARC 21 Standards",
        "author": "Library of Congress Network Development and MARC Standards Office",
        "year": null,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/marc/",
        "page_url": "/sources/SAL-SRC-000005"
      },
      {
        "public_id": "SAL-SRC-000006",
        "title": "MARC 21 Format for Bibliographic Data",
        "author": "Library of Congress Network Development and MARC Standards Office",
        "year": 1999,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/marc/bibliographic/",
        "page_url": "/sources/SAL-SRC-000006"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000084",
    "concept_class": "process",
    "scope": "cataloguing",
    "labels": {
      "ar": "حقل مارك",
      "en": "MARC Field",
      "fr": "Zone MARC"
    },
    "definitions": {
      "ar": "وحدة بيانات في تسجيل مارك تحدد بوسم وتضم محتوى ذا وظيفة معينة.",
      "en": "A data unit in a MARC record identified by a tag and containing content serving a particular function.",
      "fr": "Unité de données d’une notice MARC identifiée par une étiquette et contenant un contenu ayant une fonction déterminée."
    },
    "relations": [
      {
        "id": "SAL-CON-000083",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "مارك 21",
          "en": "MARC 21",
          "fr": "MARC 21"
        }
      },
      {
        "id": "SAL-CON-000085",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "حقل فرعي",
          "en": "Subfield",
          "fr": "Sous-zone"
        }
      },
      {
        "id": "SAL-CON-000086",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "مؤشر مارك",
          "en": "MARC Indicator",
          "fr": "Indicateur MARC"
        }
      },
      {
        "id": "SAL-CON-000087",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "قائد التسجيل",
          "en": "Leader",
          "fr": "Guide"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000005",
        "title": "MARC 21 Standards",
        "author": "Library of Congress Network Development and MARC Standards Office",
        "year": null,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/marc/",
        "page_url": "/sources/SAL-SRC-000005"
      },
      {
        "public_id": "SAL-SRC-000006",
        "title": "MARC 21 Format for Bibliographic Data",
        "author": "Library of Congress Network Development and MARC Standards Office",
        "year": 1999,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/marc/bibliographic/",
        "page_url": "/sources/SAL-SRC-000006"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000085",
    "concept_class": "process",
    "scope": "cataloguing",
    "labels": {
      "ar": "حقل فرعي",
      "en": "Subfield",
      "fr": "Sous-zone"
    },
    "definitions": {
      "ar": "جزء داخل حقل مارك يميز عنصراً بيانياً فرعياً بواسطة رمز.",
      "en": "A part of a MARC field identifying a specific data element by a code.",
      "fr": "Partie d’une zone MARC identifiant un élément de données particulier au moyen d’un code."
    },
    "relations": [
      {
        "id": "SAL-CON-000083",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "مارك 21",
          "en": "MARC 21",
          "fr": "MARC 21"
        }
      },
      {
        "id": "SAL-CON-000084",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "حقل مارك",
          "en": "MARC Field",
          "fr": "Zone MARC"
        }
      },
      {
        "id": "SAL-CON-000086",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "مؤشر مارك",
          "en": "MARC Indicator",
          "fr": "Indicateur MARC"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000005",
        "title": "MARC 21 Standards",
        "author": "Library of Congress Network Development and MARC Standards Office",
        "year": null,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/marc/",
        "page_url": "/sources/SAL-SRC-000005"
      },
      {
        "public_id": "SAL-SRC-000006",
        "title": "MARC 21 Format for Bibliographic Data",
        "author": "Library of Congress Network Development and MARC Standards Office",
        "year": 1999,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/marc/bibliographic/",
        "page_url": "/sources/SAL-SRC-000006"
      },
      {
        "public_id": "SAL-SRC-000007",
        "title": "International Standard Bibliographic Description (ISBD)",
        "author": "IFLA ISBD Review Group",
        "year": 2011,
        "publisher": "International Federation of Library Associations and Institutions (IFLA)",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.ifla.org/g/isbd-rg/international-standard-bibliographic-description/",
        "page_url": "/sources/SAL-SRC-000007"
      },
      {
        "public_id": "SAL-SRC-000008",
        "title": "IFLA Library Reference Model",
        "author": null,
        "year": null,
        "publisher": null,
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.ifla.org/publications/node/11412/",
        "page_url": "/sources/SAL-SRC-000008"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000086",
    "concept_class": "process",
    "scope": "cataloguing",
    "labels": {
      "ar": "مؤشر مارك",
      "en": "MARC Indicator",
      "fr": "Indicateur MARC"
    },
    "definitions": {
      "ar": "موضع رمزي في بداية بعض حقول مارك يحدد طريقة تفسير الحقل أو معالجته.",
      "en": "A coded position at the beginning of certain MARC fields specifying how the field is interpreted or processed.",
      "fr": "Position codée au début de certaines zones MARC précisant la manière dont la zone est interprétée ou traitée."
    },
    "relations": [
      {
        "id": "SAL-CON-000083",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "مارك 21",
          "en": "MARC 21",
          "fr": "MARC 21"
        }
      },
      {
        "id": "SAL-CON-000084",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "حقل مارك",
          "en": "MARC Field",
          "fr": "Zone MARC"
        }
      },
      {
        "id": "SAL-CON-000085",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "حقل فرعي",
          "en": "Subfield",
          "fr": "Sous-zone"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000005",
        "title": "MARC 21 Standards",
        "author": "Library of Congress Network Development and MARC Standards Office",
        "year": null,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/marc/",
        "page_url": "/sources/SAL-SRC-000005"
      },
      {
        "public_id": "SAL-SRC-000006",
        "title": "MARC 21 Format for Bibliographic Data",
        "author": "Library of Congress Network Development and MARC Standards Office",
        "year": 1999,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/marc/bibliographic/",
        "page_url": "/sources/SAL-SRC-000006"
      },
      {
        "public_id": "SAL-SRC-000007",
        "title": "International Standard Bibliographic Description (ISBD)",
        "author": "IFLA ISBD Review Group",
        "year": 2011,
        "publisher": "International Federation of Library Associations and Institutions (IFLA)",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.ifla.org/g/isbd-rg/international-standard-bibliographic-description/",
        "page_url": "/sources/SAL-SRC-000007"
      },
      {
        "public_id": "SAL-SRC-000008",
        "title": "IFLA Library Reference Model",
        "author": null,
        "year": null,
        "publisher": null,
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.ifla.org/publications/node/11412/",
        "page_url": "/sources/SAL-SRC-000008"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000093",
    "concept_class": "field",
    "scope": "organization",
    "labels": {
      "ar": "التصنيف",
      "en": "Classification",
      "fr": "Classification"
    },
    "definitions": {
      "ar": "تجميع الموضوعات أو الموارد في فئات وفق خصائص أو مبادئ محددة.",
      "en": "Grouping subjects or resources into classes according to defined characteristics or principles.",
      "fr": "Regroupement de sujets ou ressources en classes selon des caractéristiques ou principes définis."
    },
    "relations": [
      {
        "id": "SAL-CON-000059",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الفهرسة",
          "en": "Cataloguing",
          "fr": "Catalogage"
        }
      },
      {
        "id": "SAL-CON-000015",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "تنظيم المعرفة",
          "en": "Knowledge Organization",
          "fr": "Organisation des connaissances"
        }
      },
      {
        "id": "SAL-CON-000061",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الفهرسة الموضوعية",
          "en": "Subject Cataloguing",
          "fr": "Catalogage matière"
        }
      },
      {
        "id": "SAL-CON-000094",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "خطة تصنيف",
          "en": "Classification Scheme",
          "fr": "Plan de classification"
        }
      },
      {
        "id": "SAL-CON-000095",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "تصنيف ديوي العشري",
          "en": "Dewey Decimal Classification (DDC)",
          "fr": "Classification décimale de Dewey (CDD)"
        }
      },
      {
        "id": "SAL-CON-000096",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "تصنيف مكتبة الكونجرس",
          "en": "Library of Congress Classification (LCC)",
          "fr": "Classification de la Library of Congress (LCC)"
        }
      },
      {
        "id": "SAL-CON-000097",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "التصنيف العشري العالمي",
          "en": "Universal Decimal Classification (UDC)",
          "fr": "Classification décimale universelle (CDU)"
        }
      },
      {
        "id": "SAL-CON-000101",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "التكشيف",
          "en": "Indexing",
          "fr": "Indexation"
        }
      },
      {
        "id": "SAL-CON-000110",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "مكنز",
          "en": "Thesaurus",
          "fr": "Thésaurus"
        }
      },
      {
        "id": "SAL-CON-000111",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "تصنيف موضوعي هرمي",
          "en": "Taxonomy",
          "fr": "Taxonomie"
        }
      },
      {
        "id": "SAL-CON-000306",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الجداول التصنيفية",
          "en": "Classification Schedule",
          "fr": "Table de classification"
        }
      },
      {
        "id": "SAL-CON-000307",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "التحليل الموضوعي",
          "en": "Subject Analysis",
          "fr": "Analyse documentaire du sujet"
        }
      },
      {
        "id": "SAL-CON-000098",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "التحليل الوجهي",
          "en": "Facet Analysis",
          "fr": "Analyse par facettes"
        }
      },
      {
        "id": "SAL-CON-000302",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "رقم الاستدعاء",
          "en": "Call Number",
          "fr": "Cote"
        }
      },
      {
        "id": "SAL-CON-000303",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "رقم التصنيف",
          "en": "Class Number",
          "fr": "Indice de classification"
        }
      },
      {
        "id": "SAL-CON-000380",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "التكشيف المتسلسل",
          "en": "Chain Indexing",
          "fr": "Indexation en chaîne"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000002",
        "title": "SKOS Reference",
        "author": "World Wide Web Consortium (W3C)",
        "year": 2009,
        "publisher": "World Wide Web Consortium (W3C)",
        "identifier": "http://www.w3.org/TR/2009/REC-skos-reference-20090818/",
        "source_type": "standard",
        "url": "https://www.w3.org/TR/skos-reference/",
        "page_url": "/sources/SAL-SRC-000002"
      },
      {
        "public_id": "SAL-SRC-000003",
        "title": "SKOS Primer",
        "author": "World Wide Web Consortium (W3C)",
        "year": 2009,
        "publisher": "World Wide Web Consortium (W3C)",
        "identifier": "http://www.w3.org/TR/2009/NOTE-skos-primer-20090818/",
        "source_type": "report",
        "url": "https://www.w3.org/TR/skos-primer/",
        "page_url": "/sources/SAL-SRC-000003"
      },
      {
        "public_id": "SAL-SRC-000004",
        "title": "UNESCO Thesaurus",
        "author": "UNESCO",
        "year": null,
        "publisher": "UNESCO",
        "identifier": null,
        "source_type": "dataset",
        "url": "https://vocabularies.unesco.org/en/en",
        "page_url": "/sources/SAL-SRC-000004"
      },
      {
        "public_id": "SAL-SRC-000010",
        "title": "BnF Vocabularies",
        "author": "Bibliothèque nationale de France (BnF)",
        "year": null,
        "publisher": "Bibliothèque nationale de France (BnF)",
        "identifier": null,
        "source_type": "dataset",
        "url": "https://data.bnf.fr/en/vocabulary",
        "page_url": "/sources/SAL-SRC-000010"
      },
      {
        "public_id": "SAL-SRC-000011",
        "title": "RAMEAU — Subject indexing reference",
        "author": "Bibliothèque nationale de France (BnF)",
        "year": null,
        "publisher": "Bibliothèque nationale de France (BnF)",
        "identifier": null,
        "source_type": "dataset",
        "url": "https://www.bnf.fr/fr/indexation-sujet-les-referentiels-utilises-par-la-bnf",
        "page_url": "/sources/SAL-SRC-000011"
      },
      {
        "public_id": "SAL-SRC-000012",
        "title": "Library of Congress Classification",
        "author": "Library of Congress",
        "year": null,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/aba/cataloging/classification/",
        "page_url": "/sources/SAL-SRC-000012"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000094",
    "concept_class": "field",
    "scope": "organization",
    "labels": {
      "ar": "خطة تصنيف",
      "en": "Classification Scheme",
      "fr": "Plan de classification"
    },
    "definitions": {
      "ar": "نظام منظم للفئات والعلاقات والرموز يستخدم لترتيب موضوعات المعرفة.",
      "en": "An organized system of classes, relationships, and notation used to arrange subjects or knowledge resources.",
      "fr": "Système organisé de classes, relations et notations utilisé pour ordonner les sujets ou ressources de connaissance."
    },
    "relations": [
      {
        "id": "SAL-CON-000093",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "التصنيف",
          "en": "Classification",
          "fr": "Classification"
        }
      },
      {
        "id": "SAL-CON-000095",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "تصنيف ديوي العشري",
          "en": "Dewey Decimal Classification (DDC)",
          "fr": "Classification décimale de Dewey (CDD)"
        }
      },
      {
        "id": "SAL-CON-000096",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "تصنيف مكتبة الكونجرس",
          "en": "Library of Congress Classification (LCC)",
          "fr": "Classification de la Library of Congress (LCC)"
        }
      },
      {
        "id": "SAL-CON-000097",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "التصنيف العشري العالمي",
          "en": "Universal Decimal Classification (UDC)",
          "fr": "Classification décimale universelle (CDU)"
        }
      },
      {
        "id": "SAL-CON-000099",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الترميز التصنيفي",
          "en": "Notation",
          "fr": "Notation"
        }
      },
      {
        "id": "SAL-CON-000306",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الجداول التصنيفية",
          "en": "Classification Schedule",
          "fr": "Table de classification"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000002",
        "title": "SKOS Reference",
        "author": "World Wide Web Consortium (W3C)",
        "year": 2009,
        "publisher": "World Wide Web Consortium (W3C)",
        "identifier": "http://www.w3.org/TR/2009/REC-skos-reference-20090818/",
        "source_type": "standard",
        "url": "https://www.w3.org/TR/skos-reference/",
        "page_url": "/sources/SAL-SRC-000002"
      },
      {
        "public_id": "SAL-SRC-000003",
        "title": "SKOS Primer",
        "author": "World Wide Web Consortium (W3C)",
        "year": 2009,
        "publisher": "World Wide Web Consortium (W3C)",
        "identifier": "http://www.w3.org/TR/2009/NOTE-skos-primer-20090818/",
        "source_type": "report",
        "url": "https://www.w3.org/TR/skos-primer/",
        "page_url": "/sources/SAL-SRC-000003"
      },
      {
        "public_id": "SAL-SRC-000004",
        "title": "UNESCO Thesaurus",
        "author": "UNESCO",
        "year": null,
        "publisher": "UNESCO",
        "identifier": null,
        "source_type": "dataset",
        "url": "https://vocabularies.unesco.org/en/en",
        "page_url": "/sources/SAL-SRC-000004"
      },
      {
        "public_id": "SAL-SRC-000010",
        "title": "BnF Vocabularies",
        "author": "Bibliothèque nationale de France (BnF)",
        "year": null,
        "publisher": "Bibliothèque nationale de France (BnF)",
        "identifier": null,
        "source_type": "dataset",
        "url": "https://data.bnf.fr/en/vocabulary",
        "page_url": "/sources/SAL-SRC-000010"
      },
      {
        "public_id": "SAL-SRC-000011",
        "title": "RAMEAU — Subject indexing reference",
        "author": "Bibliothèque nationale de France (BnF)",
        "year": null,
        "publisher": "Bibliothèque nationale de France (BnF)",
        "identifier": null,
        "source_type": "dataset",
        "url": "https://www.bnf.fr/fr/indexation-sujet-les-referentiels-utilises-par-la-bnf",
        "page_url": "/sources/SAL-SRC-000011"
      },
      {
        "public_id": "SAL-SRC-000012",
        "title": "Library of Congress Classification",
        "author": "Library of Congress",
        "year": null,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/aba/cataloging/classification/",
        "page_url": "/sources/SAL-SRC-000012"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000095",
    "concept_class": "field",
    "scope": "organization",
    "labels": {
      "ar": "تصنيف ديوي العشري",
      "en": "Dewey Decimal Classification (DDC)",
      "fr": "Classification décimale de Dewey (CDD)"
    },
    "definitions": {
      "ar": "نظام تصنيف مكتبي هرمي يقسم المعرفة إلى عشرة أقسام رئيسية ويستخدم التدوين العشري للتعبير عن الموضوعات.",
      "en": "A hierarchical library classification system dividing knowledge into ten main classes and using decimal notation to express subjects.",
      "fr": "Système de classification bibliographique hiérarchique répartissant les connaissances en dix classes principales et utilisant la notation décimale."
    },
    "relations": [
      {
        "id": "SAL-CON-000093",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "التصنيف",
          "en": "Classification",
          "fr": "Classification"
        }
      },
      {
        "id": "SAL-CON-000094",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "خطة تصنيف",
          "en": "Classification Scheme",
          "fr": "Plan de classification"
        }
      },
      {
        "id": "SAL-CON-000096",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "تصنيف مكتبة الكونجرس",
          "en": "Library of Congress Classification (LCC)",
          "fr": "Classification de la Library of Congress (LCC)"
        }
      },
      {
        "id": "SAL-CON-000097",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "التصنيف العشري العالمي",
          "en": "Universal Decimal Classification (UDC)",
          "fr": "Classification décimale universelle (CDU)"
        }
      },
      {
        "id": "SAL-CON-000099",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الترميز التصنيفي",
          "en": "Notation",
          "fr": "Notation"
        }
      },
      {
        "id": "SAL-CON-000303",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "رقم التصنيف",
          "en": "Class Number",
          "fr": "Indice de classification"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000026",
        "title": "Dewey Decimal Classification",
        "author": "OCLC",
        "year": null,
        "publisher": "OCLC",
        "identifier": null,
        "source_type": "standard",
        "url": "https://entities.oclc.org/worldcat/ddc/",
        "page_url": "/sources/SAL-SRC-000026"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000096",
    "concept_class": "field",
    "scope": "organization",
    "labels": {
      "ar": "تصنيف مكتبة الكونجرس",
      "en": "Library of Congress Classification (LCC)",
      "fr": "Classification de la Library of Congress (LCC)"
    },
    "definitions": {
      "ar": "نظام تصنيف واسع الاستخدام في المكتبات البحثية يعتمد حروفاً وأرقاماً لتقسيم المعرفة.",
      "en": "A classification system widely used in research libraries, employing letters and numbers to organize knowledge.",
      "fr": "Système de classification largement utilisé dans les bibliothèques de recherche, employant lettres et chiffres pour organiser le savoir."
    },
    "relations": [
      {
        "id": "SAL-CON-000093",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "التصنيف",
          "en": "Classification",
          "fr": "Classification"
        }
      },
      {
        "id": "SAL-CON-000094",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "خطة تصنيف",
          "en": "Classification Scheme",
          "fr": "Plan de classification"
        }
      },
      {
        "id": "SAL-CON-000095",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "تصنيف ديوي العشري",
          "en": "Dewey Decimal Classification (DDC)",
          "fr": "Classification décimale de Dewey (CDD)"
        }
      },
      {
        "id": "SAL-CON-000097",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "التصنيف العشري العالمي",
          "en": "Universal Decimal Classification (UDC)",
          "fr": "Classification décimale universelle (CDU)"
        }
      },
      {
        "id": "SAL-CON-000302",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "رقم الاستدعاء",
          "en": "Call Number",
          "fr": "Cote"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000002",
        "title": "SKOS Reference",
        "author": "World Wide Web Consortium (W3C)",
        "year": 2009,
        "publisher": "World Wide Web Consortium (W3C)",
        "identifier": "http://www.w3.org/TR/2009/REC-skos-reference-20090818/",
        "source_type": "standard",
        "url": "https://www.w3.org/TR/skos-reference/",
        "page_url": "/sources/SAL-SRC-000002"
      },
      {
        "public_id": "SAL-SRC-000003",
        "title": "SKOS Primer",
        "author": "World Wide Web Consortium (W3C)",
        "year": 2009,
        "publisher": "World Wide Web Consortium (W3C)",
        "identifier": "http://www.w3.org/TR/2009/NOTE-skos-primer-20090818/",
        "source_type": "report",
        "url": "https://www.w3.org/TR/skos-primer/",
        "page_url": "/sources/SAL-SRC-000003"
      },
      {
        "public_id": "SAL-SRC-000004",
        "title": "UNESCO Thesaurus",
        "author": "UNESCO",
        "year": null,
        "publisher": "UNESCO",
        "identifier": null,
        "source_type": "dataset",
        "url": "https://vocabularies.unesco.org/en/en",
        "page_url": "/sources/SAL-SRC-000004"
      },
      {
        "public_id": "SAL-SRC-000010",
        "title": "BnF Vocabularies",
        "author": "Bibliothèque nationale de France (BnF)",
        "year": null,
        "publisher": "Bibliothèque nationale de France (BnF)",
        "identifier": null,
        "source_type": "dataset",
        "url": "https://data.bnf.fr/en/vocabulary",
        "page_url": "/sources/SAL-SRC-000010"
      },
      {
        "public_id": "SAL-SRC-000011",
        "title": "RAMEAU — Subject indexing reference",
        "author": "Bibliothèque nationale de France (BnF)",
        "year": null,
        "publisher": "Bibliothèque nationale de France (BnF)",
        "identifier": null,
        "source_type": "dataset",
        "url": "https://www.bnf.fr/fr/indexation-sujet-les-referentiels-utilises-par-la-bnf",
        "page_url": "/sources/SAL-SRC-000011"
      },
      {
        "public_id": "SAL-SRC-000012",
        "title": "Library of Congress Classification",
        "author": "Library of Congress",
        "year": null,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/aba/cataloging/classification/",
        "page_url": "/sources/SAL-SRC-000012"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000125",
    "concept_class": "field",
    "scope": "organization",
    "labels": {
      "ar": "إطار وصف الموارد",
      "en": "Resource Description Framework (RDF)",
      "fr": "Resource Description Framework (RDF)"
    },
    "definitions": {
      "ar": "نموذج معياري لتمثيل المعلومات على الويب في صورة بيانات مترابطة من عبارات ثلاثية.",
      "en": "A standard model for representing information on the Web as linked data in triple statements.",
      "fr": "Modèle normalisé représentant l’information sur le Web sous forme de données liées organisées en triplets."
    },
    "relations": [
      {
        "id": "SAL-CON-000112",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "أنطولوجيا",
          "en": "Ontology",
          "fr": "Ontologie"
        }
      },
      {
        "id": "SAL-CON-000124",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "البيانات المترابطة",
          "en": "Linked Data",
          "fr": "Données liées"
        }
      },
      {
        "id": "SAL-CON-000122",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "نظام تنظيم المعرفة البسيط",
          "en": "Simple Knowledge Organization System (SKOS)",
          "fr": "Système simple d’organisation des connaissances (SKOS)"
        }
      },
      {
        "id": "SAL-CON-000123",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الويب الدلالي",
          "en": "Semantic Web",
          "fr": "Web sémantique"
        }
      },
      {
        "id": "SAL-CON-000126",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "معرّف المورد الموحد",
          "en": "Uniform Resource Identifier (URI)",
          "fr": "Identifiant uniforme de ressource (URI)"
        }
      },
      {
        "id": "SAL-CON-000163",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "مصطلحات دبلن كور للبيانات الوصفية",
          "en": "DCMI Metadata Terms",
          "fr": "Termes de métadonnées du DCMI"
        }
      },
      {
        "id": "SAL-CON-000300",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "إطار ببليو",
          "en": "BIBFRAME",
          "fr": "BIBFRAME"
        }
      },
      {
        "id": "SAL-CON-000396",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "البيانات المفتوحة المترابطة",
          "en": "Linked Open Data",
          "fr": "Données ouvertes liées"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000002",
        "title": "SKOS Reference",
        "author": "World Wide Web Consortium (W3C)",
        "year": 2009,
        "publisher": "World Wide Web Consortium (W3C)",
        "identifier": "http://www.w3.org/TR/2009/REC-skos-reference-20090818/",
        "source_type": "standard",
        "url": "https://www.w3.org/TR/skos-reference/",
        "page_url": "/sources/SAL-SRC-000002"
      },
      {
        "public_id": "SAL-SRC-000003",
        "title": "SKOS Primer",
        "author": "World Wide Web Consortium (W3C)",
        "year": 2009,
        "publisher": "World Wide Web Consortium (W3C)",
        "identifier": "http://www.w3.org/TR/2009/NOTE-skos-primer-20090818/",
        "source_type": "report",
        "url": "https://www.w3.org/TR/skos-primer/",
        "page_url": "/sources/SAL-SRC-000003"
      },
      {
        "public_id": "SAL-SRC-000004",
        "title": "UNESCO Thesaurus",
        "author": "UNESCO",
        "year": null,
        "publisher": "UNESCO",
        "identifier": null,
        "source_type": "dataset",
        "url": "https://vocabularies.unesco.org/en/en",
        "page_url": "/sources/SAL-SRC-000004"
      },
      {
        "public_id": "SAL-SRC-000010",
        "title": "BnF Vocabularies",
        "author": "Bibliothèque nationale de France (BnF)",
        "year": null,
        "publisher": "Bibliothèque nationale de France (BnF)",
        "identifier": null,
        "source_type": "dataset",
        "url": "https://data.bnf.fr/en/vocabulary",
        "page_url": "/sources/SAL-SRC-000010"
      },
      {
        "public_id": "SAL-SRC-000011",
        "title": "RAMEAU — Subject indexing reference",
        "author": "Bibliothèque nationale de France (BnF)",
        "year": null,
        "publisher": "Bibliothèque nationale de France (BnF)",
        "identifier": null,
        "source_type": "dataset",
        "url": "https://www.bnf.fr/fr/indexation-sujet-les-referentiels-utilises-par-la-bnf",
        "page_url": "/sources/SAL-SRC-000011"
      },
      {
        "public_id": "SAL-SRC-000012",
        "title": "Library of Congress Classification",
        "author": "Library of Congress",
        "year": null,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/aba/cataloging/classification/",
        "page_url": "/sources/SAL-SRC-000012"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000155",
    "concept_class": "field",
    "scope": "digital",
    "labels": {
      "ar": "البيانات الوصفية",
      "en": "Metadata",
      "fr": "Métadonnées"
    },
    "definitions": {
      "ar": "بيانات تصف مورداً أو كياناً أو سياقاً وتدعم التعرف عليه وإدارته واكتشافه واستخدامه.",
      "en": "Data describing a resource, entity, or context and supporting its identification, management, discovery, and use.",
      "fr": "Données décrivant une ressource, une entité ou un contexte et facilitant son identification, sa gestion, sa découverte et son utilisation."
    },
    "relations": [
      {
        "id": "SAL-CON-000006",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "البيانات",
          "en": "Data",
          "fr": "Données"
        }
      },
      {
        "id": "SAL-CON-000030",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "المكتبة الرقمية",
          "en": "Digital Library",
          "fr": "Bibliothèque numérique"
        }
      },
      {
        "id": "SAL-CON-000059",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الفهرسة",
          "en": "Cataloguing",
          "fr": "Catalogage"
        }
      },
      {
        "id": "SAL-CON-000062",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الوصف الببليوجرافي",
          "en": "Bibliographic Description",
          "fr": "Description bibliographique"
        }
      },
      {
        "id": "SAL-CON-000126",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "معرّف المورد الموحد",
          "en": "Uniform Resource Identifier (URI)",
          "fr": "Identifiant uniforme de ressource (URI)"
        }
      },
      {
        "id": "SAL-CON-000158",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "بيانات وصفية بنيوية",
          "en": "Structural Metadata",
          "fr": "Métadonnées structurelles"
        }
      },
      {
        "id": "SAL-CON-000297",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "تقنيات المكتبات",
          "en": "Library Technology",
          "fr": "Technologies des bibliothèques"
        }
      },
      {
        "id": "SAL-CON-000333",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "بروتوكول حصاد البيانات الوصفية",
          "en": "Open Archives Initiative Protocol for Metadata Harvesting (OAI-PMH)",
          "fr": "Protocole OAI-PMH"
        }
      },
      {
        "id": "SAL-CON-000335",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "قاموس بيانات الحفظ PREMIS",
          "en": "PREMIS Data Dictionary",
          "fr": "Dictionnaire de données PREMIS"
        }
      },
      {
        "id": "SAL-CON-000352",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "البيانات الوصفية التقنية للصور الرقمية",
          "en": "NISO Metadata for Images in XML (MIX)",
          "fr": "Métadonnées NISO pour les images en XML (MIX)"
        }
      },
      {
        "id": "SAL-CON-000371",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "إدارة بيانات البحث",
          "en": "Research Data Management",
          "fr": "Gestion des données de recherche"
        }
      },
      {
        "id": "SAL-CON-000394",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "خريطة تحويل البيانات الوصفية",
          "en": "Metadata Crosswalk",
          "fr": "Table de correspondance des métadonnées"
        }
      },
      {
        "id": "SAL-CON-000395",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "مواءمة المخططات",
          "en": "Schema Mapping",
          "fr": "Mise en correspondance des schémas"
        }
      },
      {
        "id": "SAL-CON-000156",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "وصف الموارد",
          "en": "Resource Description",
          "fr": "Description des ressources"
        }
      },
      {
        "id": "SAL-CON-000157",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "بيانات وصفية تعريفية",
          "en": "Descriptive Metadata",
          "fr": "Métadonnées descriptives"
        }
      },
      {
        "id": "SAL-CON-000159",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "بيانات وصفية إدارية",
          "en": "Administrative Metadata",
          "fr": "Métadonnées administratives"
        }
      },
      {
        "id": "SAL-CON-000163",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "مصطلحات دبلن كور للبيانات الوصفية",
          "en": "DCMI Metadata Terms",
          "fr": "Termes de métadonnées du DCMI"
        }
      },
      {
        "id": "SAL-CON-000168",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "كائن رقمي",
          "en": "Digital Object",
          "fr": "Objet numérique"
        }
      },
      {
        "id": "SAL-CON-000183",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "التشغيل البيني",
          "en": "Interoperability",
          "fr": "Interopérabilité"
        }
      },
      {
        "id": "SAL-CON-000211",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الوصف الأرشيفي",
          "en": "Archival Description",
          "fr": "Description archivistique"
        }
      },
      {
        "id": "SAL-CON-000212",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "المعيار الدولي العام للوصف الأرشيفي",
          "en": "General International Standard Archival Description (ISAD(G))",
          "fr": "Norme générale et internationale de description archivistique (ISAD(G))"
        }
      },
      {
        "id": "SAL-CON-000217",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الحفظ الرقمي",
          "en": "Digital Preservation",
          "fr": "Préservation numérique"
        }
      },
      {
        "id": "SAL-CON-000326",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "المعرّف الدائم",
          "en": "Persistent Identifier",
          "fr": "Identifiant pérenne"
        }
      },
      {
        "id": "SAL-CON-000334",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "معيار ترميز ونقل البيانات الوصفية",
          "en": "Metadata Encoding and Transmission Standard (METS)",
          "fr": "Standard d’encodage et de transmission des métadonnées (METS)"
        }
      },
      {
        "id": "SAL-CON-000341",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "إطار التشغيل البيني الدولي للصور",
          "en": "International Image Interoperability Framework (IIIF)",
          "fr": "Cadre international d’interopérabilité des images (IIIF)"
        }
      },
      {
        "id": "SAL-CON-000349",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "مخطط وصف كائنات البيانات الوصفية",
          "en": "Metadata Object Description Schema (MODS)",
          "fr": "Schéma de description des objets de métadonnées (MODS)"
        }
      },
      {
        "id": "SAL-CON-000350",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "مخطط وصف البيانات الاستنادية",
          "en": "Metadata Authority Description Schema (MADS)",
          "fr": "Schéma de description des données d’autorité (MADS)"
        }
      },
      {
        "id": "SAL-CON-000372",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "تنسيق بيانات البحث وصيانتها",
          "en": "Data Curation",
          "fr": "Gestion et curation des données"
        }
      },
      {
        "id": "SAL-CON-000375",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "مبادئ البيانات القابلة للعثور عليها والوصول إليها والتشغيل البيني وإعادة الاستخدام",
          "en": "FAIR Data Principles",
          "fr": "Principes FAIR pour les données"
        }
      },
      {
        "id": "SAL-CON-000377",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "هندسة المعلومات",
          "en": "Information Architecture",
          "fr": "Architecture de l’information"
        }
      },
      {
        "id": "SAL-CON-000397",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الرؤية الحاسوبية",
          "en": "Computer Vision",
          "fr": "Vision par ordinateur"
        }
      },
      {
        "id": "SAL-CON-000458",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "بيانات EXIF الوصفية",
          "en": "EXIF Metadata",
          "fr": "Métadonnées EXIF"
        }
      },
      {
        "id": "SAL-CON-000612",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "قاموس البيانات",
          "en": "Data Dictionary",
          "fr": "Dictionnaire de données"
        }
      },
      {
        "id": "SAL-CON-000614",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "سجل الميتاداتا",
          "en": "Metadata Registry",
          "fr": "Registre de métadonnées"
        }
      },
      {
        "id": "SAL-CON-000615",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "ملف تطبيق الميتاداتا",
          "en": "Metadata Application Profile",
          "fr": "Profil d’application de métadonnées"
        }
      },
      {
        "id": "SAL-CON-000739",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الميتاداتا الشاملة",
          "en": "Inclusive Metadata",
          "fr": "Métadonnées inclusives"
        }
      },
      {
        "id": "SAL-CON-000812",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "ميتاداتا المخرجات البحثية",
          "en": "Research Output Metadata",
          "fr": "Métadonnées des productions de recherche"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000009",
        "title": "DCMI Metadata Terms",
        "author": "Dublin Core Metadata Initiative",
        "year": 2020,
        "publisher": "Dublin Core Metadata Initiative",
        "identifier": "http://dublincore.org/specifications/dublin-core/dcmi-terms/2020-01-20/",
        "source_type": "standard",
        "url": "https://www.dublincore.org/specifications/dublin-core/dcmi-terms/",
        "page_url": "/sources/SAL-SRC-000009"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000157",
    "concept_class": "field",
    "scope": "digital",
    "labels": {
      "ar": "بيانات وصفية تعريفية",
      "en": "Descriptive Metadata",
      "fr": "Métadonnées descriptives"
    },
    "definitions": {
      "ar": "بيانات تصف هوية المورد ومحتواه وموضوعه بما يساعد على اكتشافه وتمييزه.",
      "en": "Metadata describing a resource’s identity, content, and subject to support discovery and identification.",
      "fr": "Métadonnées décrivant l’identité, le contenu et le sujet d’une ressource afin d’en faciliter la découverte et l’identification."
    },
    "relations": [
      {
        "id": "SAL-CON-000062",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الوصف الببليوجرافي",
          "en": "Bibliographic Description",
          "fr": "Description bibliographique"
        }
      },
      {
        "id": "SAL-CON-000155",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "البيانات الوصفية",
          "en": "Metadata",
          "fr": "Métadonnées"
        }
      },
      {
        "id": "SAL-CON-000162",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "دبلن كور",
          "en": "Dublin Core",
          "fr": "Dublin Core"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000009",
        "title": "DCMI Metadata Terms",
        "author": "Dublin Core Metadata Initiative",
        "year": 2020,
        "publisher": "Dublin Core Metadata Initiative",
        "identifier": "http://dublincore.org/specifications/dublin-core/dcmi-terms/2020-01-20/",
        "source_type": "standard",
        "url": "https://www.dublincore.org/specifications/dublin-core/dcmi-terms/",
        "page_url": "/sources/SAL-SRC-000009"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000158",
    "concept_class": "field",
    "scope": "digital",
    "labels": {
      "ar": "بيانات وصفية بنيوية",
      "en": "Structural Metadata",
      "fr": "Métadonnées structurelles"
    },
    "definitions": {
      "ar": "بيانات توضح كيفية ارتباط أجزاء الكائن الرقمي أو ترتيبها معاً.",
      "en": "Metadata showing how the parts of a digital object are related or arranged.",
      "fr": "Métadonnées indiquant comment les parties d’un objet numérique sont liées ou organisées."
    },
    "relations": [
      {
        "id": "SAL-CON-000155",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "البيانات الوصفية",
          "en": "Metadata",
          "fr": "Métadonnées"
        }
      },
      {
        "id": "SAL-CON-000168",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "كائن رقمي",
          "en": "Digital Object",
          "fr": "Objet numérique"
        }
      },
      {
        "id": "SAL-CON-000217",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الحفظ الرقمي",
          "en": "Digital Preservation",
          "fr": "Préservation numérique"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000009",
        "title": "DCMI Metadata Terms",
        "author": "Dublin Core Metadata Initiative",
        "year": 2020,
        "publisher": "Dublin Core Metadata Initiative",
        "identifier": "http://dublincore.org/specifications/dublin-core/dcmi-terms/2020-01-20/",
        "source_type": "standard",
        "url": "https://www.dublincore.org/specifications/dublin-core/dcmi-terms/",
        "page_url": "/sources/SAL-SRC-000009"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000161",
    "concept_class": "field",
    "scope": "digital",
    "labels": {
      "ar": "بيانات وصفية للحفظ",
      "en": "Preservation Metadata",
      "fr": "Métadonnées de préservation"
    },
    "definitions": {
      "ar": "بيانات توثق إجراءات الحفظ والتغيرات والتحقق من سلامة الكائن الرقمي واستمرار الوصول إليه.",
      "en": "Metadata documenting preservation actions, changes, fixity checks, and continued accessibility of a digital object.",
      "fr": "Métadonnées documentant les actions de préservation, transformations, contrôles d’intégrité et maintien de l’accessibilité d’un objet numérique."
    },
    "relations": [
      {
        "id": "SAL-CON-000159",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "بيانات وصفية إدارية",
          "en": "Administrative Metadata",
          "fr": "Métadonnées administratives"
        }
      },
      {
        "id": "SAL-CON-000217",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الحفظ الرقمي",
          "en": "Digital Preservation",
          "fr": "Préservation numérique"
        }
      },
      {
        "id": "SAL-CON-000218",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "ثبات البيانات",
          "en": "Fixity",
          "fr": "Fixité des données"
        }
      },
      {
        "id": "SAL-CON-000334",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "معيار ترميز ونقل البيانات الوصفية",
          "en": "Metadata Encoding and Transmission Standard (METS)",
          "fr": "Standard d’encodage et de transmission des métadonnées (METS)"
        }
      },
      {
        "id": "SAL-CON-000335",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "قاموس بيانات الحفظ PREMIS",
          "en": "PREMIS Data Dictionary",
          "fr": "Dictionnaire de données PREMIS"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000009",
        "title": "DCMI Metadata Terms",
        "author": "Dublin Core Metadata Initiative",
        "year": 2020,
        "publisher": "Dublin Core Metadata Initiative",
        "identifier": "http://dublincore.org/specifications/dublin-core/dcmi-terms/2020-01-20/",
        "source_type": "standard",
        "url": "https://www.dublincore.org/specifications/dublin-core/dcmi-terms/",
        "page_url": "/sources/SAL-SRC-000009"
      },
      {
        "public_id": "SAL-SRC-000005",
        "title": "MARC 21 Standards",
        "author": "Library of Congress Network Development and MARC Standards Office",
        "year": null,
        "publisher": "Library of Congress",
        "identifier": null,
        "source_type": "standard",
        "url": "https://www.loc.gov/marc/",
        "page_url": "/sources/SAL-SRC-000005"
      },
      {
        "public_id": "SAL-SRC-000002",
        "title": "SKOS Reference",
        "author": "World Wide Web Consortium (W3C)",
        "year": 2009,
        "publisher": "World Wide Web Consortium (W3C)",
        "identifier": "http://www.w3.org/TR/2009/REC-skos-reference-20090818/",
        "source_type": "standard",
        "url": "https://www.w3.org/TR/skos-reference/",
        "page_url": "/sources/SAL-SRC-000002"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000134",
    "concept_class": "process",
    "scope": "reference-research",
    "labels": {
      "ar": "البحث العلمي",
      "en": "Research",
      "fr": "Recherche"
    },
    "definitions": {
      "ar": "عملية منظمة لجمع الأدلة وتحليلها والإجابة عن سؤال أو اختبار فرضية وفق منهج معلن.",
      "en": "A systematic process of collecting and analyzing evidence to answer a question or test a hypothesis using a stated method.",
      "fr": "Processus systématique de collecte et d’analyse de données visant à répondre à une question ou tester une hypothèse selon une méthode explicite."
    },
    "relations": [
      {
        "id": "SAL-CON-000002",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "علم المكتبات والمعلومات",
          "en": "Library and Information Science",
          "fr": "Sciences de l’information et des bibliothèques"
        }
      },
      {
        "id": "SAL-CON-000053",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "مصنف",
          "en": "Monograph",
          "fr": "Monographie"
        }
      },
      {
        "id": "SAL-CON-000108",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "المستخلص",
          "en": "Abstract",
          "fr": "Résumé"
        }
      },
      {
        "id": "SAL-CON-000135",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "منهجية البحث",
          "en": "Research Methodology",
          "fr": "Méthodologie de recherche"
        }
      },
      {
        "id": "SAL-CON-000221",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الاتصال العلمي",
          "en": "Scholarly Communication",
          "fr": "Communication scientifique"
        }
      },
      {
        "id": "SAL-CON-000371",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "إدارة بيانات البحث",
          "en": "Research Data Management",
          "fr": "Gestion des données de recherche"
        }
      },
      {
        "id": "SAL-CON-000139",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الاستبانة",
          "en": "Questionnaire",
          "fr": "Questionnaire"
        }
      },
      {
        "id": "SAL-CON-000141",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "مراجعة الأدبيات",
          "en": "Literature Review",
          "fr": "Revue de la littérature"
        }
      },
      {
        "id": "SAL-CON-000143",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "التحليل التلوي",
          "en": "Meta-analysis",
          "fr": "Méta-analyse"
        }
      },
      {
        "id": "SAL-CON-000154",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "قائمة المراجع",
          "en": "Reference List",
          "fr": "Liste de références"
        }
      },
      {
        "id": "SAL-CON-000192",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "تقرير",
          "en": "Report",
          "fr": "Rapport"
        }
      },
      {
        "id": "SAL-CON-000194",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "أطروحة",
          "en": "Dissertation",
          "fr": "Mémoire / thèse"
        }
      },
      {
        "id": "SAL-CON-000222",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "تحكيم الأقران",
          "en": "Peer Review",
          "fr": "Évaluation par les pairs"
        }
      },
      {
        "id": "SAL-CON-000328",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "معرّف الباحث المفتوح",
          "en": "ORCID iD",
          "fr": "Identifiant ORCID"
        }
      },
      {
        "id": "SAL-CON-000373",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "خطة إدارة البيانات",
          "en": "Data Management Plan (DMP)",
          "fr": "Plan de gestion des données (PGD)"
        }
      },
      {
        "id": "SAL-CON-000625",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "البرمجيات البحثية",
          "en": "Research Software",
          "fr": "Logiciels de recherche"
        }
      },
      {
        "id": "SAL-CON-000774",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "العلم المفتوح",
          "en": "Open Science",
          "fr": "Science ouverte"
        }
      },
      {
        "id": "SAL-CON-000786",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "النزاهة البحثية",
          "en": "Research Integrity",
          "fr": "Intégrité de la recherche"
        }
      },
      {
        "id": "SAL-CON-000792",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "تقييم البحث العلمي",
          "en": "Research Assessment",
          "fr": "Évaluation de la recherche"
        }
      },
      {
        "id": "SAL-CON-000804",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "البحث التشاركي",
          "en": "Participatory Research",
          "fr": "Recherche participative"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000001",
        "title": "ISO 5127:2017 — Information and documentation — Foundation and vocabulary",
        "author": "International Organization for Standardization (ISO)",
        "year": 2017,
        "publisher": "International Organization for Standardization (ISO)",
        "identifier": "ISO 5127:2017",
        "source_type": "standard",
        "url": "https://www.iso.org/standard/59743.html",
        "page_url": "/sources/SAL-SRC-000001"
      },
      {
        "public_id": "SAL-SRC-000013",
        "title": "Online Dictionary for Library and Information Science (ODLIS)",
        "author": "Joan M. Reitz",
        "year": 2004,
        "publisher": "Libraries Unlimited",
        "identifier": null,
        "source_type": "book",
        "url": "https://products.abc-clio.com/ODLIS/odlis_about.aspx",
        "page_url": "/sources/SAL-SRC-000013"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000142",
    "concept_class": "process",
    "scope": "reference-research",
    "labels": {
      "ar": "مراجعة منهجية",
      "en": "Systematic Review",
      "fr": "Revue systématique"
    },
    "definitions": {
      "ar": "مراجعة تجيب عن سؤال محدد ببحث شامل ومعايير معلنة لاختيار الدراسات وتقييمها وتركيب نتائجها.",
      "en": "A review addressing a focused question through comprehensive searching and explicit criteria for selecting, appraising, and synthesizing studies.",
      "fr": "Revue répondant à une question ciblée au moyen d’une recherche exhaustive et de critères explicites de sélection, d’évaluation et de synthèse."
    },
    "relations": [
      {
        "id": "SAL-CON-000135",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "منهجية البحث",
          "en": "Research Methodology",
          "fr": "Méthodologie de recherche"
        }
      },
      {
        "id": "SAL-CON-000141",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "مراجعة الأدبيات",
          "en": "Literature Review",
          "fr": "Revue de la littérature"
        }
      },
      {
        "id": "SAL-CON-000143",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "التحليل التلوي",
          "en": "Meta-analysis",
          "fr": "Méta-analyse"
        }
      },
      {
        "id": "SAL-CON-000318",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "تتبع الاستشهادات",
          "en": "Citation Chasing",
          "fr": "Recherche par citations"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000001",
        "title": "ISO 5127:2017 — Information and documentation — Foundation and vocabulary",
        "author": "International Organization for Standardization (ISO)",
        "year": 2017,
        "publisher": "International Organization for Standardization (ISO)",
        "identifier": "ISO 5127:2017",
        "source_type": "standard",
        "url": "https://www.iso.org/standard/59743.html",
        "page_url": "/sources/SAL-SRC-000001"
      },
      {
        "public_id": "SAL-SRC-000013",
        "title": "Online Dictionary for Library and Information Science (ODLIS)",
        "author": "Joan M. Reitz",
        "year": 2004,
        "publisher": "Libraries Unlimited",
        "identifier": null,
        "source_type": "book",
        "url": "https://products.abc-clio.com/ODLIS/odlis_about.aspx",
        "page_url": "/sources/SAL-SRC-000013"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000147",
    "concept_class": "process",
    "scope": "reference-research",
    "labels": {
      "ar": "استرجاع المعلومات",
      "en": "Information Retrieval",
      "fr": "Recherche d’information"
    },
    "definitions": {
      "ar": "تحديد الموارد ذات الصلة باستفسار المستخدم واسترجاعها من مجموعة معلومات.",
      "en": "Identifying and retrieving resources relevant to a user’s query from an information collection.",
      "fr": "Identification et récupération, dans un corpus, des ressources pertinentes pour la requête d’un utilisateur."
    },
    "relations": [
      {
        "id": "SAL-CON-000089",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الفهرس",
          "en": "Library Catalogue",
          "fr": "Catalogue de bibliothèque"
        }
      },
      {
        "id": "SAL-CON-000107",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الاستخلاص",
          "en": "Abstracting",
          "fr": "Élaboration de résumés"
        }
      },
      {
        "id": "SAL-CON-000138",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "المسح",
          "en": "Survey",
          "fr": "Enquête"
        }
      },
      {
        "id": "SAL-CON-000140",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "المقابلة",
          "en": "Interview",
          "fr": "Entretien"
        }
      },
      {
        "id": "SAL-CON-000145",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "معامل بولياني",
          "en": "Boolean Operator",
          "fr": "Opérateur booléen"
        }
      },
      {
        "id": "SAL-CON-000146",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "البحث في قواعد البيانات",
          "en": "Database Searching",
          "fr": "Recherche dans les bases de données"
        }
      },
      {
        "id": "SAL-CON-000004",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "علم المعلومات",
          "en": "Information Science",
          "fr": "Science de l’information"
        }
      },
      {
        "id": "SAL-CON-000012",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "البحث عن المعلومات",
          "en": "Information Seeking",
          "fr": "Quête d’information"
        }
      },
      {
        "id": "SAL-CON-000090",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الفهرس المتاح للجمهور على الخط",
          "en": "Online Public Access Catalogue (OPAC)",
          "fr": "Catalogue d’accès public en ligne (OPAC)"
        }
      },
      {
        "id": "SAL-CON-000148",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "محرك بحث",
          "en": "Search Engine",
          "fr": "Moteur de recherche"
        }
      },
      {
        "id": "SAL-CON-000149",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "استعلام بحث",
          "en": "Search Query",
          "fr": "Requête de recherche"
        }
      },
      {
        "id": "SAL-CON-000150",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "ترتيب النتائج حسب الصلة",
          "en": "Relevance Ranking",
          "fr": "Classement par pertinence"
        }
      },
      {
        "id": "SAL-CON-000151",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "الدقة",
          "en": "Precision",
          "fr": "Précision"
        }
      },
      {
        "id": "SAL-CON-000152",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "الاستدعاء",
          "en": "Recall",
          "fr": "Rappel"
        }
      },
      {
        "id": "SAL-CON-000285",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "استخراج الجذر الصرفي",
          "en": "Stemming",
          "fr": "Racinisation"
        }
      },
      {
        "id": "SAL-CON-000286",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الإرجاع إلى الصيغة المعجمية",
          "en": "Lemmatization",
          "fr": "Lemmatisation"
        }
      },
      {
        "id": "SAL-CON-000379",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "التكشيف اللاحق التنسيق",
          "en": "Post-coordinate Indexing",
          "fr": "Indexation postcoordonnée"
        }
      },
      {
        "id": "SAL-CON-000491",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "الاسترجاع المتناثر",
          "en": "Sparse Retrieval",
          "fr": "Recherche creuse"
        }
      },
      {
        "id": "SAL-CON-000648",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "استرجاع المعلومات العصبي",
          "en": "Neural Information Retrieval",
          "fr": "Recherche d’information neuronale"
        }
      },
      {
        "id": "SAL-CON-000649",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "البحث المتجهي",
          "en": "Vector Search",
          "fr": "Recherche vectorielle"
        }
      },
      {
        "id": "SAL-CON-000652",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "استرجاع المعلومات متعدد اللغات",
          "en": "Multilingual Information Retrieval",
          "fr": "Recherche d’information multilingue"
        }
      },
      {
        "id": "SAL-CON-000164",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "قاعدة بيانات",
          "en": "Database",
          "fr": "Base de données"
        }
      },
      {
        "id": "SAL-CON-000175",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "طبقة اكتشاف",
          "en": "Discovery Layer",
          "fr": "Couche de découverte"
        }
      },
      {
        "id": "SAL-CON-000181",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "البحث في النص الكامل",
          "en": "Full-text Search",
          "fr": "Recherche en texte intégral"
        }
      },
      {
        "id": "SAL-CON-000309",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "توسيع الاستعلام",
          "en": "Query Expansion",
          "fr": "Expansion de requête"
        }
      },
      {
        "id": "SAL-CON-000310",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "التغذية الراجعة للملاءمة",
          "en": "Relevance Feedback",
          "fr": "Rétroaction sur la pertinence"
        }
      },
      {
        "id": "SAL-CON-000314",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "كلمة مستبعدة",
          "en": "Stop Word",
          "fr": "Mot vide"
        }
      },
      {
        "id": "SAL-CON-000353",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "لغة الاستعلام السياقية",
          "en": "Contextual Query Language (CQL)",
          "fr": "Langage de requête contextuel (CQL)"
        }
      },
      {
        "id": "SAL-CON-000397",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الرؤية الحاسوبية",
          "en": "Computer Vision",
          "fr": "Vision par ordinateur"
        }
      },
      {
        "id": "SAL-CON-000485",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "إعادة صياغة الاستعلام",
          "en": "Query Rewriting",
          "fr": "Reformulation de requête"
        }
      },
      {
        "id": "SAL-CON-000490",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "الاسترجاع الكثيف",
          "en": "Dense Retrieval",
          "fr": "Recherche dense"
        }
      },
      {
        "id": "SAL-CON-000492",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "إعادة ترتيب نتائج الاسترجاع",
          "en": "Reranking",
          "fr": "Reclassement des résultats"
        }
      },
      {
        "id": "SAL-CON-000495",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "البحث الحواري",
          "en": "Conversational Search",
          "fr": "Recherche conversationnelle"
        }
      },
      {
        "id": "SAL-CON-000650",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "البحث الهجين",
          "en": "Hybrid Search",
          "fr": "Recherche hybride"
        }
      },
      {
        "id": "SAL-CON-000651",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "استرجاع المعلومات عابر اللغات",
          "en": "Cross-Language Information Retrieval",
          "fr": "Recherche d’information interlingue"
        }
      },
      {
        "id": "SAL-CON-000653",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الاسترجاع عابر الوسائط",
          "en": "Cross-Modal Retrieval",
          "fr": "Recherche intermodale"
        }
      },
      {
        "id": "SAL-CON-000654",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "فهم الاستعلام",
          "en": "Query Understanding",
          "fr": "Compréhension de requête"
        }
      },
      {
        "id": "SAL-CON-000656",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "ربط الكيانات",
          "en": "Entity Linking",
          "fr": "Liaison d’entités"
        }
      },
      {
        "id": "SAL-CON-000664",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "ملاءمة نتائج البحث",
          "en": "Search Relevance",
          "fr": "Pertinence des résultats de recherche"
        }
      },
      {
        "id": "SAL-CON-000665",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "التعلم من أجل الترتيب",
          "en": "Learning to Rank",
          "fr": "Apprentissage du classement"
        }
      },
      {
        "id": "SAL-CON-000672",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "البحث بلا نتائج",
          "en": "Zero-Result Search",
          "fr": "Recherche sans résultat"
        }
      },
      {
        "id": "SAL-CON-000673",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "إعادة صياغة الاستعلام البحثي",
          "en": "Query Reformulation",
          "fr": "Reformulation de requête de recherche"
        }
      },
      {
        "id": "SAL-CON-000674",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "تحليلات البحث",
          "en": "Search Analytics",
          "fr": "Analyse des recherches"
        }
      },
      {
        "id": "SAL-CON-000675",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "البحث الاتحادي",
          "en": "Federated Search",
          "fr": "Recherche fédérée"
        }
      },
      {
        "id": "SAL-CON-000677",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "واجهة برمجة تطبيقات البحث",
          "en": "Search API",
          "fr": "API de recherche"
        }
      },
      {
        "id": "SAL-CON-000679",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "نظام الإجابة عن الأسئلة",
          "en": "Question Answering System",
          "fr": "Système de questions-réponses"
        }
      },
      {
        "id": "SAL-CON-000680",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "استرجاع المقاطع النصية",
          "en": "Passage Retrieval",
          "fr": "Recherche de passages"
        }
      },
      {
        "id": "SAL-CON-000681",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "مقتطف نتيجة البحث",
          "en": "Search Snippet",
          "fr": "Extrait de résultat de recherche"
        }
      },
      {
        "id": "SAL-CON-000844",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "البحث الصوتي",
          "en": "Voice Search",
          "fr": "Recherche vocale"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000001",
        "title": "ISO 5127:2017 — Information and documentation — Foundation and vocabulary",
        "author": "International Organization for Standardization (ISO)",
        "year": 2017,
        "publisher": "International Organization for Standardization (ISO)",
        "identifier": "ISO 5127:2017",
        "source_type": "standard",
        "url": "https://www.iso.org/standard/59743.html",
        "page_url": "/sources/SAL-SRC-000001"
      },
      {
        "public_id": "SAL-SRC-000013",
        "title": "Online Dictionary for Library and Information Science (ODLIS)",
        "author": "Joan M. Reitz",
        "year": 2004,
        "publisher": "Libraries Unlimited",
        "identifier": null,
        "source_type": "book",
        "url": "https://products.abc-clio.com/ODLIS/odlis_about.aspx",
        "page_url": "/sources/SAL-SRC-000013"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000148",
    "concept_class": "process",
    "scope": "reference-research",
    "labels": {
      "ar": "محرك بحث",
      "en": "Search Engine",
      "fr": "Moteur de recherche"
    },
    "definitions": {
      "ar": "نظام يكتشف المحتوى ويفهرسه ويتيح البحث فيه وترتيب نتائجه.",
      "en": "A system that discovers and indexes content and enables searching and ranking of results.",
      "fr": "Système qui découvre et indexe des contenus et permet leur interrogation et le classement des résultats."
    },
    "relations": [
      {
        "id": "SAL-CON-000147",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "استرجاع المعلومات",
          "en": "Information Retrieval",
          "fr": "Recherche d’information"
        }
      },
      {
        "id": "SAL-CON-000149",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "استعلام بحث",
          "en": "Search Query",
          "fr": "Requête de recherche"
        }
      },
      {
        "id": "SAL-CON-000150",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "ترتيب النتائج حسب الصلة",
          "en": "Relevance Ranking",
          "fr": "Classement par pertinence"
        }
      },
      {
        "id": "SAL-CON-000181",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "البحث في النص الكامل",
          "en": "Full-text Search",
          "fr": "Recherche en texte intégral"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000001",
        "title": "ISO 5127:2017 — Information and documentation — Foundation and vocabulary",
        "author": "International Organization for Standardization (ISO)",
        "year": 2017,
        "publisher": "International Organization for Standardization (ISO)",
        "identifier": "ISO 5127:2017",
        "source_type": "standard",
        "url": "https://www.iso.org/standard/59743.html",
        "page_url": "/sources/SAL-SRC-000001"
      },
      {
        "public_id": "SAL-SRC-000013",
        "title": "Online Dictionary for Library and Information Science (ODLIS)",
        "author": "Joan M. Reitz",
        "year": 2004,
        "publisher": "Libraries Unlimited",
        "identifier": null,
        "source_type": "book",
        "url": "https://products.abc-clio.com/ODLIS/odlis_about.aspx",
        "page_url": "/sources/SAL-SRC-000013"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000480",
    "concept_class": "tool",
    "scope": "ai-systems",
    "labels": {
      "ar": "التوليد المعزز بالاسترجاع",
      "en": "Retrieval-Augmented Generation",
      "fr": "Génération augmentée par récupération"
    },
    "definitions": {
      "ar": "نهج يزوّد النموذج بمعلومات مسترجعة من مصادر خارجية وقت الإجابة لدعم الاستجابة بالسياق والأدلة.",
      "en": "An approach that supplies a model with information retrieved from external sources at answer time to ground its response in context and evidence.",
      "fr": "Approche qui fournit au modèle des informations récupérées depuis des sources externes au moment de la réponse afin de l’ancrer dans un contexte et des éléments probants."
    },
    "relations": [
      {
        "id": "SAL-CON-000467",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "نموذج لغوي كبير",
          "en": "Large Language Model",
          "fr": "Grand modèle de langage"
        }
      },
      {
        "id": "SAL-CON-000488",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "قاعدة بيانات متجهية",
          "en": "Vector Database",
          "fr": "Base de données vectorielle"
        }
      },
      {
        "id": "SAL-CON-000496",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "إسناد الإجابة إلى المصادر",
          "en": "Source Grounding",
          "fr": "Ancrage dans les sources"
        }
      },
      {
        "id": "SAL-CON-000481",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "التوليد المعزز بالاسترجاع عبر الرسوم المعرفية",
          "en": "GraphRAG",
          "fr": "GraphRAG"
        }
      },
      {
        "id": "SAL-CON-000482",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "التوليد المعزز بالاسترجاع متعدد الوسائط",
          "en": "Multimodal RAG",
          "fr": "RAG multimodal"
        }
      },
      {
        "id": "SAL-CON-000483",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "التوليد المعزز بالاسترجاع الوكيلي",
          "en": "Agentic RAG",
          "fr": "RAG agentique"
        }
      },
      {
        "id": "SAL-CON-000484",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "التوليد المعزز بالاسترجاع الهجين",
          "en": "Hybrid RAG",
          "fr": "RAG hybride"
        }
      },
      {
        "id": "SAL-CON-000486",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "التقسيم الدلالي للنصوص",
          "en": "Semantic Chunking",
          "fr": "Segmentation sémantique en segments"
        }
      },
      {
        "id": "SAL-CON-000487",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "نموذج التمثيل المتجهي",
          "en": "Embedding Model",
          "fr": "Modèle d’embedding"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000029",
        "title": "The Language of Trustworthy AI: An In-Depth Glossary of Terms (NIST AI 100-3)",
        "author": "Daniel Atherton et al.",
        "year": 2023,
        "publisher": "National Institute of Standards and Technology (NIST)",
        "identifier": "10.6028/NIST.AI.100-3",
        "source_type": "report",
        "url": "https://www.nist.gov/publications/language-trustworthy-ai-depth-glossary-terms",
        "page_url": "/sources/SAL-SRC-000029"
      },
      {
        "public_id": "SAL-SRC-000030",
        "title": "Artificial Intelligence Risk Management Framework: Generative Artificial Intelligence Profile (NIST AI 600-1)",
        "author": "Chloe Autio et al.",
        "year": 2024,
        "publisher": "National Institute of Standards and Technology (NIST)",
        "identifier": "10.6028/NIST.AI.600-1",
        "source_type": "report",
        "url": "https://www.nist.gov/publications/artificial-intelligence-risk-management-framework-generative-artificial-intelligence",
        "page_url": "/sources/SAL-SRC-000030"
      },
      {
        "public_id": "SAL-SRC-000033",
        "title": "Glossary — Independent International Scientific Panel on AI",
        "author": "Independent International Scientific Panel on AI",
        "year": null,
        "publisher": "Independent International Scientific Panel on AI",
        "identifier": null,
        "source_type": "website",
        "url": "https://www.un.org/independent-international-scientific-panel-ai/en/glossary",
        "page_url": "/sources/SAL-SRC-000033"
      },
      {
        "public_id": "SAL-SRC-000035",
        "title": "Generative AI Glossary",
        "author": "Google Cloud",
        "year": null,
        "publisher": "Google",
        "identifier": null,
        "source_type": "website",
        "url": "https://docs.cloud.google.com/docs/ai-ml/generative-ai/glossary",
        "page_url": "/sources/SAL-SRC-000035"
      },
      {
        "public_id": "SAL-SRC-000036",
        "title": "Machine Learning Glossary",
        "author": "Google",
        "year": null,
        "publisher": "Google",
        "identifier": null,
        "source_type": "website",
        "url": "https://developers.google.com/machine-learning/glossary/",
        "page_url": "/sources/SAL-SRC-000036"
      },
      {
        "public_id": "SAL-SRC-000046",
        "title": "Entry Point for Libraries and AI: Internet Manifesto Annex I",
        "author": null,
        "year": null,
        "publisher": null,
        "identifier": null,
        "source_type": "report",
        "url": "https://www.ifla.org/g/ai/entry-point/",
        "page_url": "/sources/SAL-SRC-000046"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000199",
    "concept_class": "field",
    "scope": "archives",
    "labels": {
      "ar": "الأرشيف",
      "en": "Archives",
      "fr": "Archives"
    },
    "definitions": {
      "ar": "مجموعة السجلات الناتجة عن أنشطة أشخاص أو هيئات أو الجهة المسؤولة عن حفظها وإتاحتها.",
      "en": "Records created by persons or organizations, or the institution responsible for preserving and providing access to them.",
      "fr": "Documents produits par des personnes ou organismes, ou institution responsable de leur conservation et de leur communication."
    },
    "relations": [
      {
        "id": "SAL-CON-000002",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "علم المكتبات والمعلومات",
          "en": "Library and Information Science",
          "fr": "Sciences de l’information et des bibliothèques"
        }
      },
      {
        "id": "SAL-CON-000020",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "أخصائي أرشيف",
          "en": "Archivist",
          "fr": "Archiviste"
        }
      },
      {
        "id": "SAL-CON-000203",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "إدارة السجلات",
          "en": "Records Management",
          "fr": "Gestion des documents d’activité"
        }
      },
      {
        "id": "SAL-CON-000210",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "أداة إيجاد",
          "en": "Finding Aid",
          "fr": "Instrument de recherche"
        }
      },
      {
        "id": "SAL-CON-000212",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "المعيار الدولي العام للوصف الأرشيفي",
          "en": "General International Standard Archival Description (ISAD(G))",
          "fr": "Norme générale et internationale de description archivistique (ISAD(G))"
        }
      },
      {
        "id": "SAL-CON-000213",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الحفظ",
          "en": "Preservation",
          "fr": "Préservation"
        }
      },
      {
        "id": "SAL-CON-000217",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الحفظ الرقمي",
          "en": "Digital Preservation",
          "fr": "Préservation numérique"
        }
      },
      {
        "id": "SAL-CON-000200",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "سجل أرشيفي",
          "en": "Archival Record",
          "fr": "Document d’archives"
        }
      },
      {
        "id": "SAL-CON-000201",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "رصيد أرشيفي",
          "en": "Archival Fonds",
          "fr": "Fonds d’archives"
        }
      },
      {
        "id": "SAL-CON-000206",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "التقييم الأرشيفي",
          "en": "Archival Appraisal",
          "fr": "Évaluation archivistique"
        }
      },
      {
        "id": "SAL-CON-000207",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الترتيب الأرشيفي",
          "en": "Archival Arrangement",
          "fr": "Classement archivistique"
        }
      },
      {
        "id": "SAL-CON-000209",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "مبدأ المنشأ",
          "en": "Provenance",
          "fr": "Principe de provenance"
        }
      },
      {
        "id": "SAL-CON-000211",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الوصف الأرشيفي",
          "en": "Archival Description",
          "fr": "Description archivistique"
        }
      },
      {
        "id": "SAL-CON-000685",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "السجلات المولودة رقميًا",
          "en": "Born-Digital Records",
          "fr": "Documents nés numériques"
        }
      },
      {
        "id": "SAL-CON-000686",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "السجلات المرقمنة",
          "en": "Digitized Records",
          "fr": "Documents numérisés"
        }
      },
      {
        "id": "SAL-CON-000744",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الأرشيفات من منظور إنهاء الاستعمار",
          "en": "Decolonial Archives",
          "fr": "Archives décoloniales"
        }
      },
      {
        "id": "SAL-CON-000747",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "أرشيفات المجتمع المحلي",
          "en": "Community Archives",
          "fr": "Archives communautaires"
        }
      },
      {
        "id": "SAL-CON-000749",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الأرشيفات ما بعد الحيازة",
          "en": "Post-Custodial Archives",
          "fr": "Archives post-custodiales"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000001",
        "title": "ISO 5127:2017 — Information and documentation — Foundation and vocabulary",
        "author": "International Organization for Standardization (ISO)",
        "year": 2017,
        "publisher": "International Organization for Standardization (ISO)",
        "identifier": "ISO 5127:2017",
        "source_type": "standard",
        "url": "https://www.iso.org/standard/59743.html",
        "page_url": "/sources/SAL-SRC-000001"
      },
      {
        "public_id": "SAL-SRC-000009",
        "title": "DCMI Metadata Terms",
        "author": "Dublin Core Metadata Initiative",
        "year": 2020,
        "publisher": "Dublin Core Metadata Initiative",
        "identifier": "http://dublincore.org/specifications/dublin-core/dcmi-terms/2020-01-20/",
        "source_type": "standard",
        "url": "https://www.dublincore.org/specifications/dublin-core/dcmi-terms/",
        "page_url": "/sources/SAL-SRC-000009"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000200",
    "concept_class": "field",
    "scope": "archives",
    "labels": {
      "ar": "سجل أرشيفي",
      "en": "Archival Record",
      "fr": "Document d’archives"
    },
    "definitions": {
      "ar": "وثيقة أو سجل حُفظ لقيمته المستمرة بوصفه دليلاً أو مصدراً للمعلومات.",
      "en": "A document or record retained for its continuing value as evidence or information.",
      "fr": "Document conservé pour sa valeur durable en tant que preuve ou source d’information."
    },
    "relations": [
      {
        "id": "SAL-CON-000008",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الوثيقة",
          "en": "Document",
          "fr": "Document"
        }
      },
      {
        "id": "SAL-CON-000049",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "مخطوط",
          "en": "Manuscript",
          "fr": "Manuscrit"
        }
      },
      {
        "id": "SAL-CON-000199",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "الأرشيف",
          "en": "Archives",
          "fr": "Archives"
        }
      },
      {
        "id": "SAL-CON-000202",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "سجل",
          "en": "Record",
          "fr": "Document d’activité"
        }
      },
      {
        "id": "SAL-CON-000209",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "مبدأ المنشأ",
          "en": "Provenance",
          "fr": "Principe de provenance"
        }
      },
      {
        "id": "SAL-CON-000213",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الحفظ",
          "en": "Preservation",
          "fr": "Préservation"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000001",
        "title": "ISO 5127:2017 — Information and documentation — Foundation and vocabulary",
        "author": "International Organization for Standardization (ISO)",
        "year": 2017,
        "publisher": "International Organization for Standardization (ISO)",
        "identifier": "ISO 5127:2017",
        "source_type": "standard",
        "url": "https://www.iso.org/standard/59743.html",
        "page_url": "/sources/SAL-SRC-000001"
      },
      {
        "public_id": "SAL-SRC-000009",
        "title": "DCMI Metadata Terms",
        "author": "Dublin Core Metadata Initiative",
        "year": 2020,
        "publisher": "Dublin Core Metadata Initiative",
        "identifier": "http://dublincore.org/specifications/dublin-core/dcmi-terms/2020-01-20/",
        "source_type": "standard",
        "url": "https://www.dublincore.org/specifications/dublin-core/dcmi-terms/",
        "page_url": "/sources/SAL-SRC-000009"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000211",
    "concept_class": "field",
    "scope": "archives",
    "labels": {
      "ar": "الوصف الأرشيفي",
      "en": "Archival Description",
      "fr": "Description archivistique"
    },
    "definitions": {
      "ar": "تمثيل معلومات عن سياق السجلات ومحتواها وبنيتها لتسهيل التعرف عليها والوصول إليها.",
      "en": "Representation of information about records’ context, content, and structure to support identification and access.",
      "fr": "Représentation d’informations sur le contexte, le contenu et la structure des documents afin de faciliter leur identification et leur accès."
    },
    "relations": [
      {
        "id": "SAL-CON-000210",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "أداة إيجاد",
          "en": "Finding Aid",
          "fr": "Instrument de recherche"
        }
      },
      {
        "id": "SAL-CON-000155",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "البيانات الوصفية",
          "en": "Metadata",
          "fr": "Métadonnées"
        }
      },
      {
        "id": "SAL-CON-000199",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الأرشيف",
          "en": "Archives",
          "fr": "Archives"
        }
      },
      {
        "id": "SAL-CON-000207",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الترتيب الأرشيفي",
          "en": "Archival Arrangement",
          "fr": "Classement archivistique"
        }
      },
      {
        "id": "SAL-CON-000212",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "المعيار الدولي العام للوصف الأرشيفي",
          "en": "General International Standard Archival Description (ISAD(G))",
          "fr": "Norme générale et internationale de description archivistique (ISAD(G))"
        }
      },
      {
        "id": "SAL-CON-000348",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "وصف الأرشيف المشفر",
          "en": "Encoded Archival Description (EAD)",
          "fr": "Description archivistique encodée (EAD)"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000001",
        "title": "ISO 5127:2017 — Information and documentation — Foundation and vocabulary",
        "author": "International Organization for Standardization (ISO)",
        "year": 2017,
        "publisher": "International Organization for Standardization (ISO)",
        "identifier": "ISO 5127:2017",
        "source_type": "standard",
        "url": "https://www.iso.org/standard/59743.html",
        "page_url": "/sources/SAL-SRC-000001"
      },
      {
        "public_id": "SAL-SRC-000009",
        "title": "DCMI Metadata Terms",
        "author": "Dublin Core Metadata Initiative",
        "year": 2020,
        "publisher": "Dublin Core Metadata Initiative",
        "identifier": "http://dublincore.org/specifications/dublin-core/dcmi-terms/2020-01-20/",
        "source_type": "standard",
        "url": "https://www.dublincore.org/specifications/dublin-core/dcmi-terms/",
        "page_url": "/sources/SAL-SRC-000009"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000212",
    "concept_class": "field",
    "scope": "archives",
    "labels": {
      "ar": "المعيار الدولي العام للوصف الأرشيفي",
      "en": "General International Standard Archival Description (ISAD(G))",
      "fr": "Norme générale et internationale de description archivistique (ISAD(G))"
    },
    "definitions": {
      "ar": "معيار إرشادي لوصف الأرشيف يحدد عناصر الوصف وقواعدها العامة.",
      "en": "A guideline standard for archival description defining descriptive elements and general rules.",
      "fr": "Norme directrice de description archivistique définissant les éléments descriptifs et les règles générales."
    },
    "relations": [
      {
        "id": "SAL-CON-000199",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الأرشيف",
          "en": "Archives",
          "fr": "Archives"
        }
      },
      {
        "id": "SAL-CON-000211",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "الوصف الأرشيفي",
          "en": "Archival Description",
          "fr": "Description archivistique"
        }
      },
      {
        "id": "SAL-CON-000155",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "البيانات الوصفية",
          "en": "Metadata",
          "fr": "Métadonnées"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000001",
        "title": "ISO 5127:2017 — Information and documentation — Foundation and vocabulary",
        "author": "International Organization for Standardization (ISO)",
        "year": 2017,
        "publisher": "International Organization for Standardization (ISO)",
        "identifier": "ISO 5127:2017",
        "source_type": "standard",
        "url": "https://www.iso.org/standard/59743.html",
        "page_url": "/sources/SAL-SRC-000001"
      },
      {
        "public_id": "SAL-SRC-000009",
        "title": "DCMI Metadata Terms",
        "author": "Dublin Core Metadata Initiative",
        "year": 2020,
        "publisher": "Dublin Core Metadata Initiative",
        "identifier": "http://dublincore.org/specifications/dublin-core/dcmi-terms/2020-01-20/",
        "source_type": "standard",
        "url": "https://www.dublincore.org/specifications/dublin-core/dcmi-terms/",
        "page_url": "/sources/SAL-SRC-000009"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000233",
    "concept_class": "process",
    "scope": "publishing",
    "labels": {
      "ar": "حق المؤلف",
      "en": "Copyright",
      "fr": "Droit d’auteur"
    },
    "definitions": {
      "ar": "حقوق قانونية تمنح أصحاب المصنفات سيطرة محددة على استخدام أعمالهم واستغلالها.",
      "en": "Legal rights granting creators defined control over the use and exploitation of their works.",
      "fr": "Droits juridiques accordant aux créateurs un contrôle déterminé sur l’utilisation et l’exploitation de leurs œuvres."
    },
    "relations": [
      {
        "id": "SAL-CON-000159",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "بيانات وصفية إدارية",
          "en": "Administrative Metadata",
          "fr": "Métadonnées administratives"
        }
      },
      {
        "id": "SAL-CON-000017",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "أخلاقيات المعلومات",
          "en": "Information Ethics",
          "fr": "Éthique de l’information"
        }
      },
      {
        "id": "SAL-CON-000223",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الوصول الحر",
          "en": "Open Access",
          "fr": "Libre accès"
        }
      },
      {
        "id": "SAL-CON-000227",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "فترة حظر الإتاحة",
          "en": "Embargo",
          "fr": "Période d’embargo"
        }
      },
      {
        "id": "SAL-CON-000228",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الإيداع الذاتي",
          "en": "Self-archiving",
          "fr": "Auto-archivage"
        }
      },
      {
        "id": "SAL-CON-000234",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "الملكية الفكرية",
          "en": "Intellectual Property",
          "fr": "Propriété intellectuelle"
        }
      },
      {
        "id": "SAL-CON-000235",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "ترخيص",
          "en": "Licence",
          "fr": "Licence"
        }
      },
      {
        "id": "SAL-CON-000236",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "المشاع الإبداعي",
          "en": "Creative Commons",
          "fr": "Creative Commons"
        }
      },
      {
        "id": "SAL-CON-000237",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "الملك العام",
          "en": "Public Domain",
          "fr": "Domaine public"
        }
      },
      {
        "id": "SAL-CON-000376",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "إدارة الحقوق الرقمية",
          "en": "Digital Rights Management (DRM)",
          "fr": "Gestion des droits numériques (DRM)"
        }
      },
      {
        "id": "SAL-CON-000393",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "توصيل الوثائق",
          "en": "Document Delivery",
          "fr": "Fourniture de documents"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000001",
        "title": "ISO 5127:2017 — Information and documentation — Foundation and vocabulary",
        "author": "International Organization for Standardization (ISO)",
        "year": 2017,
        "publisher": "International Organization for Standardization (ISO)",
        "identifier": "ISO 5127:2017",
        "source_type": "standard",
        "url": "https://www.iso.org/standard/59743.html",
        "page_url": "/sources/SAL-SRC-000001"
      },
      {
        "public_id": "SAL-SRC-000013",
        "title": "Online Dictionary for Library and Information Science (ODLIS)",
        "author": "Joan M. Reitz",
        "year": 2004,
        "publisher": "Libraries Unlimited",
        "identifier": null,
        "source_type": "book",
        "url": "https://products.abc-clio.com/ODLIS/odlis_about.aspx",
        "page_url": "/sources/SAL-SRC-000013"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000279",
    "concept_class": "field",
    "scope": "emerging",
    "labels": {
      "ar": "الذكاء الاصطناعي",
      "en": "Artificial Intelligence (AI)",
      "fr": "Intelligence artificielle (IA)"
    },
    "definitions": {
      "ar": "مجال يطور أنظمة تنفذ مهاماً تتطلب قدرات مثل الاستدلال أو التنبؤ أو فهم اللغة أو التعلم.",
      "en": "A field developing systems that perform tasks requiring capabilities such as reasoning, prediction, language understanding, or learning.",
      "fr": "Domaine développant des systèmes réalisant des tâches nécessitant raisonnement, prédiction, compréhension du langage ou apprentissage."
    },
    "relations": [
      {
        "id": "SAL-CON-000002",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "علم المكتبات والمعلومات",
          "en": "Library and Information Science",
          "fr": "Sciences de l’information et des bibliothèques"
        }
      },
      {
        "id": "SAL-CON-000280",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "تعلم الآلة",
          "en": "Machine Learning",
          "fr": "Apprentissage automatique"
        }
      },
      {
        "id": "SAL-CON-000281",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "معالجة اللغات الطبيعية",
          "en": "Natural Language Processing (NLP)",
          "fr": "Traitement automatique du langage naturel (TALN)"
        }
      },
      {
        "id": "SAL-CON-000397",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الرؤية الحاسوبية",
          "en": "Computer Vision",
          "fr": "Vision par ordinateur"
        }
      },
      {
        "id": "SAL-CON-000467",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "نموذج لغوي كبير",
          "en": "Large Language Model",
          "fr": "Grand modèle de langage"
        }
      },
      {
        "id": "SAL-CON-000469",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "النموذج التأسيسي",
          "en": "Foundation Model",
          "fr": "Modèle de fondation"
        }
      },
      {
        "id": "SAL-CON-000471",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الذكاء الاصطناعي متعدد الوسائط",
          "en": "Multimodal AI",
          "fr": "IA multimodale"
        }
      },
      {
        "id": "SAL-CON-000472",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "نموذج الانتشار",
          "en": "Diffusion Model",
          "fr": "Modèle de diffusion"
        }
      },
      {
        "id": "SAL-CON-000478",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "هندسة الموجّهات",
          "en": "Prompt Engineering",
          "fr": "Ingénierie des prompts"
        }
      },
      {
        "id": "SAL-CON-000501",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "وكيل الذكاء الاصطناعي",
          "en": "AI Agent",
          "fr": "Agent d’intelligence artificielle"
        }
      },
      {
        "id": "SAL-CON-000509",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "مساعد الذكاء الاصطناعي",
          "en": "AI Assistant",
          "fr": "Assistant d’IA"
        }
      },
      {
        "id": "SAL-CON-000515",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "ضبط النموذج على التعليمات",
          "en": "Instruction Tuning",
          "fr": "Ajustement par instructions"
        }
      },
      {
        "id": "SAL-CON-000516",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "التكييف منخفض الرتبة",
          "en": "Low-Rank Adaptation",
          "fr": "Adaptation de faible rang"
        }
      },
      {
        "id": "SAL-CON-000517",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الضبط الدقيق الكفء من حيث المعاملات",
          "en": "Parameter-Efficient Fine-Tuning",
          "fr": "Ajustement fin économe en paramètres"
        }
      },
      {
        "id": "SAL-CON-000528",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "بطاقة توثيق مجموعة البيانات",
          "en": "Dataset Datasheet",
          "fr": "Fiche descriptive de jeu de données"
        }
      },
      {
        "id": "SAL-CON-000546",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الذكاء الاصطناعي العام",
          "en": "Artificial General Intelligence",
          "fr": "Intelligence artificielle générale"
        }
      },
      {
        "id": "SAL-CON-000547",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الذكاء الاصطناعي الجدير بالثقة",
          "en": "Trustworthy AI",
          "fr": "IA digne de confiance"
        }
      },
      {
        "id": "SAL-CON-000548",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الذكاء الاصطناعي المسؤول",
          "en": "Responsible AI",
          "fr": "IA responsable"
        }
      },
      {
        "id": "SAL-CON-000575",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الإشراف على المحتوى باستخدام الذكاء الاصطناعي",
          "en": "AI Content Moderation",
          "fr": "Modération de contenu par IA"
        }
      },
      {
        "id": "SAL-CON-000595",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "ضمان موثوقية أنظمة الذكاء الاصطناعي",
          "en": "AI Assurance",
          "fr": "Assurance de l’IA"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000002",
        "title": "SKOS Reference",
        "author": "World Wide Web Consortium (W3C)",
        "year": 2009,
        "publisher": "World Wide Web Consortium (W3C)",
        "identifier": "http://www.w3.org/TR/2009/REC-skos-reference-20090818/",
        "source_type": "standard",
        "url": "https://www.w3.org/TR/skos-reference/",
        "page_url": "/sources/SAL-SRC-000002"
      },
      {
        "public_id": "SAL-SRC-000009",
        "title": "DCMI Metadata Terms",
        "author": "Dublin Core Metadata Initiative",
        "year": 2020,
        "publisher": "Dublin Core Metadata Initiative",
        "identifier": "http://dublincore.org/specifications/dublin-core/dcmi-terms/2020-01-20/",
        "source_type": "standard",
        "url": "https://www.dublincore.org/specifications/dublin-core/dcmi-terms/",
        "page_url": "/sources/SAL-SRC-000009"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  },
  {
    "id": "SAL-CON-000501",
    "concept_class": "tool",
    "scope": "ai-systems",
    "labels": {
      "ar": "وكيل الذكاء الاصطناعي",
      "en": "AI Agent",
      "fr": "Agent d’intelligence artificielle"
    },
    "definitions": {
      "ar": "نظام يستخدم نموذجًا وأدوات وسياقًا لتنفيذ خطوات نحو هدف مع قدر من اتخاذ القرار أثناء التنفيذ.",
      "en": "A system that uses a model, tools, and context to perform steps toward a goal with some decision-making during execution.",
      "fr": "Système utilisant un modèle, des outils et un contexte pour effectuer des étapes vers un objectif avec une certaine capacité de décision en cours d’exécution."
    },
    "relations": [
      {
        "id": "SAL-CON-000279",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "الذكاء الاصطناعي",
          "en": "Artificial Intelligence (AI)",
          "fr": "Intelligence artificielle (IA)"
        }
      },
      {
        "id": "SAL-CON-000499",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "استدعاء الأدوات",
          "en": "Tool Calling",
          "fr": "Appel d’outils"
        }
      },
      {
        "id": "SAL-CON-000504",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "نظام متعدد الوكلاء",
          "en": "Multi-Agent System",
          "fr": "Système multi-agents"
        }
      },
      {
        "id": "SAL-CON-000511",
        "types": [
          "related"
        ],
        "titles": {
          "ar": "بروتوكول سياق النموذج",
          "en": "Model Context Protocol",
          "fr": "Model Context Protocol"
        }
      },
      {
        "id": "SAL-CON-000502",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "الذكاء الاصطناعي الوكيلي",
          "en": "Agentic AI",
          "fr": "IA agentique"
        }
      },
      {
        "id": "SAL-CON-000503",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "تنسيق عمل الوكلاء",
          "en": "Agent Orchestration",
          "fr": "Orchestration d’agents"
        }
      },
      {
        "id": "SAL-CON-000505",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "ذاكرة الوكيل",
          "en": "Agent Memory",
          "fr": "Mémoire d’agent"
        }
      },
      {
        "id": "SAL-CON-000506",
        "types": [
          "broader",
          "related"
        ],
        "titles": {
          "ar": "تخطيط الوكيل",
          "en": "Agent Planning",
          "fr": "Planification d’agent"
        }
      },
      {
        "id": "SAL-CON-000507",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "أتمتة سير العمل بالذكاء الاصطناعي",
          "en": "AI Workflow Automation",
          "fr": "Automatisation des flux de travail par l’IA"
        }
      },
      {
        "id": "SAL-CON-000508",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "التعاون بين الإنسان والوكيل",
          "en": "Human-Agent Collaboration",
          "fr": "Collaboration humain-agent"
        }
      },
      {
        "id": "SAL-CON-000541",
        "types": [
          "broader"
        ],
        "titles": {
          "ar": "توجيه الطلبات بين النماذج",
          "en": "Model Routing",
          "fr": "Routage entre modèles"
        }
      }
    ],
    "sources": [
      {
        "public_id": "SAL-SRC-000029",
        "title": "The Language of Trustworthy AI: An In-Depth Glossary of Terms (NIST AI 100-3)",
        "author": "Daniel Atherton et al.",
        "year": 2023,
        "publisher": "National Institute of Standards and Technology (NIST)",
        "identifier": "10.6028/NIST.AI.100-3",
        "source_type": "report",
        "url": "https://www.nist.gov/publications/language-trustworthy-ai-depth-glossary-terms",
        "page_url": "/sources/SAL-SRC-000029"
      },
      {
        "public_id": "SAL-SRC-000030",
        "title": "Artificial Intelligence Risk Management Framework: Generative Artificial Intelligence Profile (NIST AI 600-1)",
        "author": "Chloe Autio et al.",
        "year": 2024,
        "publisher": "National Institute of Standards and Technology (NIST)",
        "identifier": "10.6028/NIST.AI.600-1",
        "source_type": "report",
        "url": "https://www.nist.gov/publications/artificial-intelligence-risk-management-framework-generative-artificial-intelligence",
        "page_url": "/sources/SAL-SRC-000030"
      },
      {
        "public_id": "SAL-SRC-000033",
        "title": "Glossary — Independent International Scientific Panel on AI",
        "author": "Independent International Scientific Panel on AI",
        "year": null,
        "publisher": "Independent International Scientific Panel on AI",
        "identifier": null,
        "source_type": "website",
        "url": "https://www.un.org/independent-international-scientific-panel-ai/en/glossary",
        "page_url": "/sources/SAL-SRC-000033"
      },
      {
        "public_id": "SAL-SRC-000035",
        "title": "Generative AI Glossary",
        "author": "Google Cloud",
        "year": null,
        "publisher": "Google",
        "identifier": null,
        "source_type": "website",
        "url": "https://docs.cloud.google.com/docs/ai-ml/generative-ai/glossary",
        "page_url": "/sources/SAL-SRC-000035"
      },
      {
        "public_id": "SAL-SRC-000036",
        "title": "Machine Learning Glossary",
        "author": "Google",
        "year": null,
        "publisher": "Google",
        "identifier": null,
        "source_type": "website",
        "url": "https://developers.google.com/machine-learning/glossary/",
        "page_url": "/sources/SAL-SRC-000036"
      },
      {
        "public_id": "SAL-SRC-000046",
        "title": "Entry Point for Libraries and AI: Internet Manifesto Annex I",
        "author": null,
        "year": null,
        "publisher": null,
        "identifier": null,
        "source_type": "report",
        "url": "https://www.ifla.org/g/ai/entry-point/",
        "page_url": "/sources/SAL-SRC-000046"
      }
    ],
    "updated_at": "2026-12-14T17:44:36.000Z"
  }
];
