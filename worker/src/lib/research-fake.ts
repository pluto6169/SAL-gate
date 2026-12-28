// Local-only fake external API responses for the Research tests.
// Active only when RESEARCH_FAKE is set (worker/.dev.vars, gitignored) AND
// ENVIRONMENT is not "production". Never set RESEARCH_FAKE in production:
// the real public free APIs (OpenAlex, Crossref, OpenLibrary, id.loc.gov
// LCSH, Wikidata) must be called there. The fake mimics the real JSON shapes
// of each endpoint so the real transform/cache code runs unchanged, and it
// makes no network request at all.
//
// Test hooks in the topic string (local fake only):
//   * "outage"            -> every provider answers HTTP 503
//   * "lcsherr"           -> LCSH + Wikidata answer HTTP 503 (partial failure)
//   * a known topic key   -> fixed fixture rows ("information retrieval",
//                            "cataloguing", "metadata", "digital preservation")
//   * anything else       -> valid empty payloads (empty-state tests)

export type ResearchFetch = (url: string, init?: RequestInit) => Promise<Response>;

interface FakeFixture {
  openalex: unknown;
  crossref: unknown;
  openlibrary: unknown;
  lcsh: unknown;
  wikidata: unknown;
  doaj: unknown;
  loc: unknown;
}

const emptyLoc = () => ["atom:feed", {}, ["opensearch:totalResults", {}, "0"]];

const paper = (title: string, authors: string[], year: number, venue: string, doi: string | null, id: string, type = "article") => ({
  id: `https://openalex.org/${id}`,
  display_name: title,
  publication_year: year,
  doi,
  type,
  authorships: authors.map((name) => ({ author: { display_name: name } })),
  primary_location: { source: { display_name: venue } },
});

const crossrefPaper = (title: string, authors: Array<[string, string]>, year: number, venue: string, doi: string) => ({
  DOI: doi,
  title: [title],
  author: authors.map(([given, family]) => ({ given, family })),
  issued: { "date-parts": [[year]] },
  "container-title": [venue],
  type: "journal-article",
  URL: `https://doi.org/${doi}`,
});

const FIXTURES: Record<string, Partial<FakeFixture>> = {
  "information retrieval": {
    openalex: {
      results: [
        paper("Modern Information Retrieval: Test Fixture", ["Ricardo Baeza-Yates", "Berthier Ribeiro-Neto"], 1999, "ACM Press", "https://doi.org/10.1145/ar.000001", "W1000000001", "book"),
        paper("Neural Models for Information Retrieval: Test Fixture", ["Lin Liu", "Jiafeng Guo"], 2021, "ACM Transactions on Information Systems", "https://doi.org/10.1145/ar.000002", "W1000000002"),
        paper("Evaluation in Information Retrieval: Test Fixture", ["Ellen Voorhees"], 2019, "Foundations and Trends in Information Retrieval", "https://doi.org/10.1145/ar.000003", "W1000000003"),
        paper("Doctoral Thesis on Information Retrieval: Test Fixture", ["A. Researcher"], 2022, "University Test", "https://doi.org/10.1145/ar.000006", "W1000000004", "dissertation"),
      ],
    },
    crossref: {
      message: {
        items: [
          crossrefPaper("Information Retrieval Systems: A Crossref Fixture", [["Gerard", "Salton"]], 1983, "Journal of Documentation", "10.1108/ar.000004"),
          crossrefPaper("Cross-Language Information Retrieval: A Crossref Fixture", [["Jian-Yun", "Nie"]], 2010, "Information Processing & Management", "10.1016/ar.000005"),
        ],
      },
    },
    openlibrary: {
      docs: [
        { key: "/works/OL1000001W", title: "Introduction to Information Retrieval: Test Fixture", author_name: ["Christopher D. Manning", "Prabhakar Raghavan"], first_publish_year: 2008 },
        { key: "/works/OL1000002W", title: "Information Retrieval: A Book Fixture", author_name: ["C. J. van Rijsbergen"], first_publish_year: 1979 },
      ],
    },
    lcsh: [
      "information retrieval",
      ["Information retrieval", "Information retrieval--Automation"],
      ["1 result", "1 result"],
      ["http://id.loc.gov/authorities/subjects/sh85066148", "http://id.loc.gov/authorities/subjects/sh2014002814"],
    ],
    wikidata: {
      search: [
        { id: "Q816826", label: "information retrieval", description: "activity of obtaining information resources relevant to an information need", concepturi: "http://www.wikidata.org/entity/Q816826" },
        { id: "Q1130626", label: "information retrieval query language", description: "query language used to query information retrieval systems", concepturi: "http://www.wikidata.org/entity/Q1130626" },
      ],
    },
  },
  cataloguing: {
    openalex: {
      results: [
        paper("Cataloguing and Classification: Test Fixture", ["Lois Mai Chan"], 2007, "Library Trends", "https://doi.org/10.1145/cat.000001", "W2000000001"),
      ],
    },
    crossref: {
      message: {
        items: [
          crossrefPaper("Cooperative Cataloguing: A Crossref Fixture", [["Michael", "Gorman"]], 2003, "Cataloging & Classification Quarterly", "10.1300/cat.000002"),
        ],
      },
    },
    openlibrary: {
      docs: [
        { key: "/works/OL2000001W", title: "Cataloguing Handbook: Test Fixture", author_name: ["J. McRee Elrod"], first_publish_year: 1991 },
      ],
    },
    lcsh: [
      "cataloguing",
      ["Cataloging", "Descriptive cataloging"],
      ["1 result", "1 result"],
      ["http://id.loc.gov/authorities/subjects/sh85020816", "http://id.loc.gov/authorities/subjects/sh85037127"],
    ],
    wikidata: {
      search: [
        { id: "Q1048694", label: "cataloging", description: "process of creating catalog records", concepturi: "http://www.wikidata.org/entity/Q1048694" },
      ],
    },
  },
  metadata: {
    openalex: {
      results: [
        paper("Metadata for Digital Resources: Test Fixture", ["Jenn Riley"], 2017, "Library Resources & Technical Services", "https://doi.org/10.1145/meta.000001", "W3000000001"),
      ],
    },
    crossref: {
      message: {
        items: [
          crossrefPaper("Metadata Standards in Libraries: A Crossref Fixture", [["Murtha", "Baca"]], 2016, "Cataloging & Classification Quarterly", "10.1080/meta.000002"),
        ],
      },
    },
    openlibrary: {
      docs: [
        { key: "/works/OL3000001W", title: "Metadata Basics: Test Fixture", author_name: ["Steven J. Miller"], first_publish_year: 2011 },
      ],
    },
    lcsh: [
      "metadata",
      ["Metadata", "Metadata--Standards"],
      ["1 result", "1 result"],
      ["http://id.loc.gov/authorities/subjects/sh96000740", "http://id.loc.gov/authorities/subjects/sh2004002327"],
    ],
    wikidata: {
      search: [
        { id: "Q220659", label: "metadata", description: "data about data", concepturi: "http://www.wikidata.org/entity/Q220659" },
      ],
    },
  },
  "digital preservation": {
    openalex: {
      results: [
        paper("Digital Preservation Planning: Test Fixture", ["Marilyn Deegan"], 2018, "International Journal of Digital Curation", "https://doi.org/10.1145/dp.000001", "W4000000001"),
      ],
    },
    crossref: {
      message: {
        items: [
          crossrefPaper("Digital Preservation Policy: A Crossref Fixture", [["David", "Rosenthal"]], 2015, "International Journal of Digital Curation", "10.2218/dp.000002"),
        ],
      },
    },
    openlibrary: {
      docs: [
        { key: "/works/OL4000001W", title: "Digital Preservation Handbook: Test Fixture", author_name: ["Digital Preservation Coalition"], first_publish_year: 2015 },
      ],
    },
    lcsh: [
      "digital preservation",
      ["Digital preservation"],
      ["1 result"],
      ["http://id.loc.gov/authorities/subjects/sh2006001117"],
    ],
    wikidata: {
      search: [
        { id: "Q1156898", label: "digital preservation", description: "formal endeavor to ensure that digital information remains accessible", concepturi: "http://www.wikidata.org/entity/Q1156898" },
      ],
    },
  },
  "المكتبات": {
    doaj: {
      results: [
        {
          id: "doajfixture01",
          bibjson: {
            title: "تقنيات معالجة اللغة الطبيعية في المكتبات: دراسة تجريبية",
            author: [{ name: "أحمد محمد عبد الله" }],
            year: "2024",
            journal: { title: "المجلة العربية لعلوم المكتبات والمعلومات", language: ["AR", "EN"] },
            identifier: [{ type: "doi", id: "10.1234/sal.fixture.2024" }],
            keywords: ["معالجة اللغة الطبيعية", "المكتبات", "الذكاء الاصطناعي"],
            subject: [{ term: "Library science" }],
            link: [{ type: "fulltext", url: "https://example.test/doaj-fulltext" }],
          },
        },
        {
          id: "doajfixture02",
          bibjson: {
            title: "التكشيف الآلي والاستخلاص في المكتبات الرقمية",
            author: [{ name: "سارة علي حسن" }],
            year: "2023",
            journal: { title: "دراسات عربية في المكتبات", language: ["AR"] },
            identifier: [{ type: "doi", id: "10.1234/sal.fixture.2023" }],
            keywords: ["التكشيف", "الاستخلاص", "المكتبات الرقمية"],
            subject: [{ term: "Indexing" }],
          },
        },
        {
          id: "doajfixture03",
          bibjson: {
            title: "الاستخلاص الكيميائي للزيوت العطرية",
            author: [{ name: "خالد محمود" }],
            year: "2019",
            identifier: [{ type: "doi", id: "10.1234/sal.fixture.2019" }],
            keywords: ["كيمياء"],
          },
        },
      ],
    },
    loc: [
      "atom:feed",
      {},
      [
        "atom:entry",
        {},
        ["atom:title", {}, "Maktabat ... المكتبات الرقمية في العالم العربي, 2020"],
        ["atom:link", { rel: "alternate", href: "http://id.loc.gov/resources/instances/990001" }],
        ["atom:id", {}, "info:lc/resources/instances/990001"],
        ["dcterms:created", {}, "2020-01-01T00:00:00-04:00"],
      ],
      [
        "atom:entry",
        {},
        ["atom:title", {}, "تقنيات الفهرسة والتكشيف في المكتبات العربية, 2022"],
        ["atom:link", { rel: "alternate", href: "http://id.loc.gov/resources/instances/990002" }],
        ["atom:id", {}, "info:lc/resources/instances/990002"],
        ["dcterms:created", {}, "2022-01-01T00:00:00-04:00"],
      ],
    ],
    openlibrary: {
      docs: [
        { key: "/works/OL9000001W", title: "المكتبات العربية الرقمية: دليل عملي", author_name: ["ليلى حسن"], first_publish_year: 2022 },
        { key: "/works/OL9000002W", title: "معالجة اللغة الطبيعية للتراث العربي", author_name: ["يوسف كمال"], first_publish_year: 2025 },
      ],
    },
    lcsh: ["المكتبات", [], [], []],
    wikidata: {
      search: [
        {
          id: "Q28564",
          label: "مكتبة",
          description: "مؤسسة تجمع الكتب",
          display: { label: { value: "مكتبة", language: "ar" }, description: { value: "مؤسسة تجمع الكتب", language: "ar" } },
        },
        {
          id: "Q999001",
          label: "Library science - المكتبات",
          description: "study of libraries and information",
          lang: "en",
          display: { label: { value: "Library science - المكتبات", language: "en" }, description: { value: "study of libraries and information", language: "en" } },
        },
      ],
    },
  },
};

function topicFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const doajMatch = /^\/api\/search\/articles\/(.+)$/.exec(parsed.pathname);
    if (doajMatch) {
      try {
        return decodeURIComponent(doajMatch[1] ?? "").toLowerCase();
      } catch {
        return doajMatch[1]!.toLowerCase();
      }
    }
    return (parsed.searchParams.get("search") ?? parsed.searchParams.get("query") ?? parsed.searchParams.get("q") ?? "").toLowerCase();
  } catch {
    return "";
  }
}

function providerFromUrl(url: string): keyof FakeFixture | null {
  if (url.includes("api.openalex.org/works")) return "openalex";
  if (url.includes("api.crossref.org/works")) return "crossref";
  if (url.includes("openlibrary.org/search.json")) return "openlibrary";
  if (url.includes("doaj.org/api/search/articles")) return "doaj";
  if (url.includes("id.loc.gov/search")) return "loc";
  if (url.includes("id.loc.gov/authorities/subjects/suggest")) return "lcsh";
  if (url.includes("www.wikidata.org/w/api.php")) return "wikidata";
  return null;
}

function emptyFor(provider: keyof FakeFixture, topic: string): unknown {
  switch (provider) {
    case "openalex": return { results: [] };
    case "crossref": return { message: { items: [] } };
    case "openlibrary": return { docs: [] };
    case "lcsh": return [topic, [], [], []];
    case "wikidata": return { search: [] };
    case "doaj": return { results: [] };
    case "loc": return emptyLoc();
  }
}

export function fakeResearchFetch(url: string): Promise<Response> {
  const provider = providerFromUrl(url);
  const topic = topicFromUrl(url);
  if (!provider) {
    return Promise.resolve(new Response(JSON.stringify({ error: "unknown fake provider" }), { status: 404, headers: { "content-type": "application/json" } }));
  }
  // Direct DOI lookup used by the research editor (/api/write/crossref).
  // Only the write test prefix gets metadata; everything else is empty so
  // the editor must keep unconfirmed fields empty.
  if (provider === "crossref") {
    const doiMatch = /\/works\/([^/?#]+)\/?$/.exec(url);
    if (doiMatch) {
      let doi = "";
      try { doi = decodeURIComponent(doiMatch[1] ?? ""); } catch { doi = doiMatch[1] ?? ""; }
      if (/^10\.5555\/write\./.test(doi)) {
        const partial = doi === "10.5555/write.partial";
        if (!partial && doi !== "10.5555/write.000001") {
          return Promise.resolve(new Response(JSON.stringify({ message: { DOI: doi } }), { status: 200, headers: { "content-type": "application/json" } }));
        }
        const payload = partial
          ? { message: { DOI: doi, title: ["Unconfirmed Author Study: Test Fixture"] } }
          : {
            message: {
              DOI: doi,
              title: ["Metadata Workflows in Academic Libraries: Test Fixture"],
              author: [{ given: "Mona", family: "Hassan" }, { given: "Omar", family: "Saleh" }],
              issued: { "date-parts": [[2023]] },
              publisher: "Library Press",
              "container-title": ["Journal of Library Systems"],
              page: "15-32",
              type: "journal-article",
              URL: `https://doi.org/${doi}`
            }
          };
        return Promise.resolve(new Response(JSON.stringify(payload), { status: 200, headers: { "content-type": "application/json" } }));
      }
      return Promise.resolve(new Response(JSON.stringify({ message: { DOI: doi } }), { status: 200, headers: { "content-type": "application/json" } }));
    }
  }
  if (topic.includes("outage")) {
    return Promise.resolve(new Response(JSON.stringify({ error: "fake upstream outage" }), { status: 503, headers: { "content-type": "application/json" } }));
  }
  if (topic.includes("lcsherr") && (provider === "lcsh" || provider === "wikidata")) {
    return Promise.resolve(new Response(JSON.stringify({ error: "fake authority outage" }), { status: 503, headers: { "content-type": "application/json" } }));
  }
  const key = Object.keys(FIXTURES).find((k) => topic.includes(k));
  const fixture = key ? FIXTURES[key]![provider] : undefined;
  const payload = fixture !== undefined ? fixture : emptyFor(provider, topic);
  return Promise.resolve(new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "content-type": "application/json" }
  }));
}

export function resolveResearchFetcher(env: { RESEARCH_FAKE?: string; ENVIRONMENT?: string }): ResearchFetch {
  if (env.RESEARCH_FAKE && env.ENVIRONMENT !== "production") return fakeResearchFetch;
  return (url, init) => fetch(url, init);
}
