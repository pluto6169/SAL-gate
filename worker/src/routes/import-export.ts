import { normalizeArabic } from "../lib/arabic";
import { parseCsv, toCsv } from "../lib/csv";
import { apiError, json } from "../lib/responses";
import type { Env } from "../types";

const MAX_ROWS = 1000;
const MAX_BYTES = 5 * 1024 * 1024;
const LANGS = new Set(["ar", "en", "fr"]);
const CLASSES = new Set(["field", "process", "tool", "data", "principle"]);
const SOURCE_TYPES = new Set([
  "book",
  "journal_article",
  "report",
  "standard",
  "thesis",
  "website",
  "dataset",
  "other"
]);
const MAX_LABEL = 500;
const MAX_TEXT = 5000;
const MAX_TAG = 80;
const MAX_TITLE = 300;

const IMPORT_AGENT = "استيراد المحتوى";

const CSV_COLUMNS = [
  "preferred_label",
  "alternative_labels",
  "definition",
  "scope_note",
  "page_title",
  "scope",
  "concept_class",
  "lang",
  "tags",
  "source_title",
  "source_year",
  "source_type",
  "source_author",
  "source_license",
  "source_identifier",
  "source_url",
  "source_locator"
] as const;

interface RowInput {
  preferred_label?: string;
  alternative_labels?: string[];
  definition?: string;
  scope_note?: string;
  page_title?: string;
  scope?: string;
  concept_class?: string;
  lang?: string;
  tags?: string[];
  agent?: string;
  source?: {
    title?: string;
    year?: number | string;
    source_type?: string;
    author?: string;
    license?: string;
    identifier?: string;
    url?: string;
    locator?: string;
  };
}

export interface RowError {
  row: number;
  message: string;
}

interface PreparedRow {
  row: number;
  publicId: string;
  slug: string;
  pageTitle: string;
  scope: string;
  conceptClass: string;
  lang: string;
  preferredLabel: string;
  alternativeLabels: string[];
  definition: string;
  scopeNote: string | null;
  tags: string[];
  agentName: string;
  source: {
    publicId: string;
    title: string;
    year: number | null;
    sourceType: string;
    author: string | null;
    licenseId: number | null;
    identifier: string | null;
    url: string | null;
    locator: string;
  } | null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function splitList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => text(item)).filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split("|")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

function toRowInput(raw: Record<string, unknown>): RowInput {
  const sourceRaw = raw.source;
  const nested =
    sourceRaw && typeof sourceRaw === "object" && !Array.isArray(sourceRaw)
      ? (sourceRaw as Record<string, unknown>)
      : null;
  const flat = {
    title: text(raw.source_title),
    year: text(raw.source_year),
    source_type: text(raw.source_type),
    author: text(raw.source_author),
    license: text(raw.source_license),
    identifier: text(raw.source_identifier),
    url: text(raw.source_url),
    locator: text(raw.source_locator)
  };
  const source = nested ?? (flat.title ? flat : null);

  return {
    preferred_label: text(raw.preferred_label),
    alternative_labels: splitList(raw.alternative_labels),
    definition: text(raw.definition),
    scope_note: text(raw.scope_note) || undefined,
    page_title: text(raw.page_title) || undefined,
    scope: text(raw.scope) || undefined,
    concept_class: text(raw.concept_class) || undefined,
    lang: text(raw.lang) || undefined,
    tags: splitList(raw.tags),
    agent: text(raw.agent) || undefined,
    source: source
      ? {
          title: text(source.title) || undefined,
          year: text(source.year) || undefined,
          source_type: text(source.source_type) || undefined,
          author: text(source.author) || undefined,
          license: text(source.license) || undefined,
          identifier: text(source.identifier) || undefined,
          url: text(source.url) || undefined,
          locator: text(source.locator) || undefined
        }
      : undefined
  };
}

function csvToObjects(rows: string[][]): { objects: Array<Record<string, unknown>>; errors: RowError[] } {
  const [headerRow, ...dataRows] = rows;
  if (!headerRow) return { objects: [], errors: [] };

  const headers = headerRow.map((item) => item.trim());
  const known = new Set<string>(CSV_COLUMNS);
  const unknown = headers.filter((header) => header && !known.has(header));
  if (unknown.length) {
    return {
      objects: [],
      errors: [{ row: 1, message: `عمود غير معروف: ${unknown.join(", ")}` }]
    };
  }
  if (!headers.includes("preferred_label") || !headers.includes("definition")) {
    return {
      objects: [],
      errors: [
        {
          row: 1,
          message: "الملف يحتاج العمودين preferred_label وdefinition في الصف الأول."
        }
      ]
    };
  }

  const objects = dataRows.map((cells) => {
    const object: Record<string, unknown> = {};
    headers.forEach((header, index) => {
      if (!header) return;
      object[header] = cells[index] ?? "";
    });
    return object;
  });

  return { objects, errors: [] };
}

async function readPayload(
  request: Request
): Promise<
  | { rows: Array<Record<string, unknown>>; errors: RowError[]; rowOffset: number }
  | { response: Response }
> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_BYTES) {
    return {
      response: apiError(413, "payload_too_large", "حد حجم ملف الاستيراد 5 ميجابايت.")
    };
  }

  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > MAX_BYTES) {
    return {
      response: apiError(413, "payload_too_large", "حد حجم ملف الاستيراد 5 ميجابايت.")
    };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return { response: apiError(400, "empty_import", "الملف فارغ. أضف صفوفًا ثم أعد المحاولة.") };
  }

  const contentType = request.headers.get("content-type") ?? "";
  const looksJson = contentType.includes("application/json") || /^[[{]/.test(trimmed);

  if (looksJson) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return { response: apiError(400, "invalid_json", "ملف JSON غير صالح.") };
    }

    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === "object"
        ? ((parsed as Record<string, unknown>).concepts ??
          (parsed as Record<string, unknown>).rows)
        : null;

    if (!Array.isArray(list)) {
      return {
        response: apiError(
          400,
          "invalid_import",
          "يجب أن يكون ملف JSON مصفوفة مفاهيم أو كائنًا يحتوي على concepts."
        )
      };
    }

    const objects: Array<Record<string, unknown>> = [];
    for (const item of list) {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        return {
          response: apiError(400, "invalid_import", "يجب أن يكون كل عنصر في الملف كائنًا.")
        };
      }
      objects.push(item as Record<string, unknown>);
    }
    return { rows: objects, errors: [], rowOffset: 0 };
  }

  let parsed: string[][];
  try {
    parsed = parseCsv(raw);
  } catch {
    return { response: apiError(400, "invalid_csv", "ملف CSV غير صالح: تحقق من علامات الاقتباس.") };
  }

  const { objects, errors } = csvToObjects(parsed);
  return { rows: objects, errors, rowOffset: 1 };
}

export async function importConcepts(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "POST") {
    return apiError(405, "method_not_allowed", "Use POST.");
  }

  const payload = await readPayload(request);
  if ("response" in payload) return payload.response;

  const { rows, errors, rowOffset } = payload;
  if (!rows.length) {
    return apiError(400, "empty_import", "الملف لا يحتوي صفوفًا.");
  }
  if (rows.length > MAX_ROWS) {
    return apiError(
      400,
      "too_many_rows",
      `الحد الأقصى ${MAX_ROWS} صفًا في الطلب الواحد، ويحتوي الملف على ${rows.length}.`
    );
  }

  const dryRun = url.searchParams.get("dryRun") === "true";
  const rowErrors: RowError[] = [...errors];

  // Existing data used for duplicate checks and id allocation.
  const maxConcept = await env.DB.prepare(
    "SELECT COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) AS n FROM concepts"
  ).first<{ n: number }>();
  const maxSource = await env.DB.prepare(
    "SELECT COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) AS n FROM sources"
  ).first<{ n: number }>();
  const maxAgent = await env.DB.prepare(
    "SELECT COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) AS n FROM agents"
  ).first<{ n: number }>();

  const licenses = await env.DB.prepare("SELECT id, code FROM licenses").all<{
    id: number;
    code: string;
  }>();
  const licenseByCode = new Map(licenses.results.map((item) => [item.code, item.id]));

  const existingAgents = await env.DB.prepare(
    "SELECT id, display_name FROM agents"
  ).all<{ id: number; display_name: string }>();
  const agentNames = new Set(existingAgents.results.map((item) => item.display_name));

  let conceptNumber = Number(maxConcept?.n ?? 0);
  let sourceNumber = Number(maxSource?.n ?? 0);
  let agentNumber = Number(maxAgent?.n ?? 0);
  const newAgentNumbers = new Map<string, number>();

  const seenLabels = new Map<string, number>();
  const prepared: PreparedRow[] = [];

  for (let index = 0; index < rows.length; index += 1) {
    const rowNumber = index + 1 + rowOffset;
    const input = toRowInput(rows[index] ?? {});
    const problems: string[] = [];

    const preferredLabel = text(input.preferred_label);
    if (!preferredLabel) problems.push("التسمية المفضلة مطلوبة.");
    else if (preferredLabel.length > MAX_LABEL) {
      problems.push(`التسمية المفضلة أطول من ${MAX_LABEL} حرفًا.`);
    }

    const lang = text(input.lang) || "ar";
    if (!LANGS.has(lang)) problems.push("يجب أن تكون اللغة ar أو en أو fr.");

    const definition = text(input.definition);
    if (!definition) problems.push("التعريف مطلوب.");
    else if (definition.length > MAX_TEXT) {
      problems.push(`التعريف أطول من ${MAX_TEXT} حرف.`);
    }

    const scopeNote = text(input.scope_note) || null;
    if (scopeNote && scopeNote.length > MAX_TEXT) {
      problems.push(`ملاحظة النطاق أطول من ${MAX_TEXT} حرف.`);
    }

    const pageTitle = text(input.page_title) || preferredLabel;
    if (pageTitle.length > MAX_TITLE) problems.push(`عنوان الصفحة أطول من ${MAX_TITLE} حرف.`);

    const scope = text(input.scope) || "general";
    if (scope.length > 100) problems.push("النطاق أطول من 100 حرف.");

    const conceptClass = text(input.concept_class) || "field";
    if (!CLASSES.has(conceptClass)) {
      problems.push("يجب أن يكون التصنيف field أو process أو tool أو data أو principle.");
    }

    const alternativeLabels = (input.alternative_labels ?? []).filter(Boolean);
    if (alternativeLabels.some((label) => label.length > MAX_LABEL)) {
      problems.push(`يجب أن تكون كل تسمية بديلة ${MAX_LABEL} حرفًا أو أقل.`);
    }

    const tags = (input.tags ?? []).filter(Boolean);
    if (tags.some((tag) => tag.length > MAX_TAG)) {
      problems.push(`يجب أن يكون كل وسم ${MAX_TAG} حرفًا أو أقل.`);
    }

    let source: PreparedRow["source"] = null;
    const sourceInput = input.source;
    if (sourceInput && text(sourceInput.title)) {
      const sourceType = text(sourceInput.source_type) || "book";
      if (!SOURCE_TYPES.has(sourceType)) {
        problems.push("نوع المصدر غير معروف.");
      }
      let year: number | null = null;
      if (text(sourceInput.year)) {
        const parsed = Number(text(sourceInput.year));
        if (!Number.isInteger(parsed) || parsed < 1400 || parsed > 2200) {
          problems.push("يجب أن تكون سنة المصدر رقمًا بين 1400 و2200.");
        } else {
          year = parsed;
        }
      }
      let licenseId: number | null = null;
      const licenseCode = text(sourceInput.license);
      if (licenseCode) {
        const found = licenseByCode.get(licenseCode);
        if (!found) problems.push(`الترخيص غير موجود: ${licenseCode}`);
        else licenseId = found;
      }
      const title = text(sourceInput.title);
      if (title.length > 400) problems.push("عنوان المصدر أطول من 400 حرف.");
      source = {
        publicId: "",
        title,
        year,
        sourceType,
        author: text(sourceInput.author) || null,
        licenseId,
        identifier: text(sourceInput.identifier) || null,
        url: text(sourceInput.url) || null,
        locator: text(sourceInput.locator) || ""
      };
    } else if (sourceInput && Object.values(sourceInput).some((value) => text(value))) {
      problems.push("المصدر يحتاج source_title.");
    }

    if (!problems.length) {
      const normalized = normalizeArabic(preferredLabel);
      const key = `${lang}:${normalized}`;
      const previous = seenLabels.get(key);
      if (previous) {
        problems.push(`التسمية المفضلة مكررة داخل الملف (الصف ${previous}).`);
      } else {
        const existing = await env.DB.prepare(
          `SELECT id FROM labels
           WHERE lang = ? AND label_type = 'preferred' AND text_normalized = ?
           LIMIT 1`
        )
          .bind(lang, normalized)
          .first<{ id: number }>();
        if (existing) {
          problems.push(`التسمية المفضلة موجودة بالفعل في نفس اللغة: ${preferredLabel}`);
        } else {
          seenLabels.set(key, rowNumber);
        }
      }
    }

    const agentName = text(input.agent) || IMPORT_AGENT;
    if (agentName.length > 200) problems.push("اسم المسؤول أطول من 200 حرف.");

    if (problems.length) {
      rowErrors.push({ row: rowNumber, message: problems.join(" ") });
      continue;
    }

    conceptNumber += 1;
    const publicId = `SAL-CON-${String(conceptNumber).padStart(6, "0")}`;
    const slug = `import-${String(conceptNumber).padStart(6, "0")}`;

    if (source) {
      sourceNumber += 1;
      source.publicId = `SAL-SRC-${String(sourceNumber).padStart(6, "0")}`;
      for (const name of [source.author]) {
        if (name && !agentNames.has(name)) {
          agentNumber += 1;
          newAgentNumbers.set(name, agentNumber);
          agentNames.add(name);
        }
      }
    }
    if (!agentNames.has(agentName)) {
      agentNumber += 1;
      newAgentNumbers.set(agentName, agentNumber);
      agentNames.add(agentName);
    }

    prepared.push({
      row: rowNumber,
      publicId,
      slug,
      pageTitle,
      scope,
      conceptClass,
      lang,
      preferredLabel,
      alternativeLabels,
      definition,
      scopeNote,
      tags,
      agentName,
      source
    });
  }

  if (rowErrors.length) {
    rowErrors.sort((left, right) => left.row - right.row);
    if (dryRun) {
      return json({
        dryRun: true,
        total: rows.length,
        valid: prepared.length,
        invalid: rowErrors.length,
        errors: rowErrors
      });
    }
    return json(
      {
        error: {
          code: "import_rejected",
          message: "يحتوي الملف على أخطاء. لم تُكتب أي بيانات.",
          details: { total: rows.length, valid: prepared.length, errors: rowErrors }
        }
      },
      400
    );
  }

  if (dryRun) {
    return json({
      dryRun: true,
      total: rows.length,
      valid: prepared.length,
      invalid: 0,
      errors: [],
      preview: prepared.map((row) => ({
        row: row.row,
        public_id: row.publicId,
        page_title: row.pageTitle,
        labels: 1 + row.alternativeLabels.length,
        statements: row.scopeNote ? 2 : 1,
        tags: row.tags.length,
        source: Boolean(row.source)
      }))
    });
  }

  const statements: D1PreparedStatement[] = [];
  const now = new Date().toISOString();

  for (const [name, number] of newAgentNumbers) {
    const publicId = `SAL-AGT-${String(number).padStart(6, "0")}`;
    statements.push(
      env.DB.prepare(
        `INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
         VALUES (?, 'organization', ?, ?)`
      ).bind(publicId, name, normalizeArabic(name))
    );
  }

  for (const row of prepared) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO concepts (public_id, canonical_slug, canonical_url, page_title,
                               scope, concept_class, lifecycle_state)
         VALUES (?, ?, ?, ?, ?, ?, 'draft')`
      ).bind(row.publicId, row.slug, `/c/${row.publicId}`, row.pageTitle, row.scope, row.conceptClass)
    );

    statements.push(
      env.DB.prepare(
        `INSERT INTO labels (concept_id, lang, label_type, text, text_normalized, status)
         VALUES ((SELECT id FROM concepts WHERE public_id = ?), ?, 'preferred', ?, ?, 'pending')`
      ).bind(row.publicId, row.lang, row.preferredLabel, normalizeArabic(row.preferredLabel))
    );

    for (const label of row.alternativeLabels) {
      if (normalizeArabic(label) === normalizeArabic(row.preferredLabel)) continue;
      statements.push(
        env.DB.prepare(
          `INSERT OR IGNORE INTO labels (concept_id, lang, label_type, text, text_normalized, status)
           VALUES ((SELECT id FROM concepts WHERE public_id = ?), ?, 'alternative', ?, ?, 'pending')`
        ).bind(row.publicId, row.lang, label, normalizeArabic(label))
      );
    }

    for (const [statementType, statementText] of [
      ["definition", row.definition],
      ...(row.scopeNote ? [["scope_note", row.scopeNote]] : [])
    ] as Array<[string, string]>) {
      statements.push(
        env.DB.prepare(
          `INSERT INTO statements (concept_id, lang, statement_type, authorship_type,
                                   text, text_normalized, responsible_agent_id, status)
           VALUES ((SELECT id FROM concepts WHERE public_id = ?), ?, ?, 'original', ?, ?,
                   (SELECT id FROM agents WHERE display_name = ? ORDER BY id LIMIT 1), 'draft')`
        ).bind(
          row.publicId,
          row.lang,
          statementType,
          statementText,
          normalizeArabic(statementText),
          row.agentName
        )
      );
    }

    for (const tag of row.tags) {
      statements.push(
        env.DB.prepare(
          `INSERT INTO tags (lang, text, text_normalized, status, reuse_count)
           VALUES (?, ?, ?, 'pending', 1)
           ON CONFLICT (lang, text_normalized)
           DO UPDATE SET reuse_count = reuse_count + 1, updated_at = ?`
        ).bind(row.lang, tag, normalizeArabic(tag), now)
      );
      statements.push(
        env.DB.prepare(
          `INSERT OR IGNORE INTO concept_tags (concept_id, tag_id)
           VALUES ((SELECT id FROM concepts WHERE public_id = ?),
                   (SELECT id FROM tags WHERE lang = ? AND text_normalized = ?))`
        ).bind(row.publicId, row.lang, normalizeArabic(tag))
      );
    }

    if (row.source) {
      statements.push(
        env.DB.prepare(
          `INSERT INTO sources (public_id, title, author_agent_id, year, source_type,
                                license_id, identifier, url)
           VALUES (?, ?, (SELECT id FROM agents WHERE display_name = ? ORDER BY id LIMIT 1),
                   ?, ?, ?, ?, ?)`
        ).bind(
          row.source.publicId,
          row.source.title,
          row.source.author,
          row.source.year,
          row.source.sourceType,
          row.source.licenseId,
          row.source.identifier,
          row.source.url
        )
      );

      statements.push(
        env.DB.prepare(
          `INSERT INTO statement_evidence (statement_id, source_id, evidence_type,
                                           evidence_role, locator)
           VALUES ((SELECT id FROM statements
                    WHERE concept_id = (SELECT id FROM concepts WHERE public_id = ?)
                      AND statement_type = 'definition' LIMIT 1),
                   (SELECT id FROM sources WHERE public_id = ?),
                   'paraphrase', 'supporting_evidence', ?)`
        ).bind(row.publicId, row.source.publicId, row.source.locator)
      );
    }

    statements.push(
      env.DB.prepare(
        `INSERT INTO revisions (entity_type, entity_id, revision_no, summary, after_json)
         VALUES ('concept', (SELECT id FROM concepts WHERE public_id = ?), 1, ?, ?)`
      ).bind(
        row.publicId,
        "concept imported from file",
        JSON.stringify({
          public_id: row.publicId,
          canonical_slug: row.slug,
          page_title: row.pageTitle,
          lifecycle_state: "draft",
          imported: true
        })
      )
    );
  }

  await env.DB.batch(statements);

  return json(
    {
      dryRun: false,
      total: rows.length,
      imported: prepared.length,
      errors: [],
      items: prepared.map((row) => ({
        row: row.row,
        public_id: row.publicId,
        canonical_url: `/c/${row.publicId}`
      }))
    },
    201
  );
}


function exportFilename(format: "json" | "csv"): string {
  const date = new Date().toISOString().slice(0, 10);
  return `sal-gate-export-${date}.${format}`;
}

const EXPORT_TABLES = [
  "agents",
  "licenses",
  "concepts",
  "labels",
  "statements",
  "sources",
  "statement_evidence",
  "tags",
  "concept_tags",
  "relations",
  "relation_types",
  "rights_assessments",
  "revisions",
  "review_events"
] as const;

export async function exportData(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "GET") {
    return apiError(405, "method_not_allowed", "Use GET.");
  }

  const format = (url.searchParams.get("format") ?? "json").toLowerCase();
  if (format !== "json" && format !== "csv") {
    return apiError(400, "invalid_format", "يجب أن تكون قيمة format هي json أو csv.");
  }

  if (format === "json") {
    const tables: Record<string, unknown[]> = {};
    for (const table of EXPORT_TABLES) {
      const rows = await env.DB.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all();
      tables[table] = rows.results;
    }

    return new Response(
      JSON.stringify(
        {
          format_version: 1,
          exported_at: new Date().toISOString(),
          site: "SAL Gate",
          tables
        },
        null,
        2
      ),
      {
        status: 200,
        headers: {
          "content-type": "application/json; charset=utf-8",
          "content-disposition": `attachment; filename="${exportFilename("json")}"`,
          "cache-control": "no-store"
        }
      }
    );
  }

  const concepts = await env.DB.prepare(
    `SELECT id, public_id, page_title, scope, concept_class
     FROM concepts ORDER BY public_id`
  ).all<{
    id: number;
    public_id: string;
    page_title: string;
    scope: string;
    concept_class: string;
  }>();

  const rows: unknown[][] = [[...CSV_COLUMNS]];

  for (const concept of concepts.results) {
    const labels = await env.DB.prepare(
      `SELECT lang, label_type, text FROM labels WHERE concept_id = ? ORDER BY label_type, lang`
    )
      .bind(concept.id)
      .all<{ lang: string; label_type: string; text: string }>();

    const statements = await env.DB.prepare(
      `SELECT lang, statement_type, text FROM statements
       WHERE concept_id = ? ORDER BY statement_type`
    )
      .bind(concept.id)
      .all<{ lang: string; statement_type: string; text: string }>();

    const tags = await env.DB.prepare(
      `SELECT t.text FROM concept_tags ct JOIN tags t ON t.id = ct.tag_id
       WHERE ct.concept_id = ? ORDER BY t.text`
    )
      .bind(concept.id)
      .all<{ text: string }>();

    const source = await env.DB.prepare(
      `SELECT s.title, s.year, s.source_type, a.display_name AS author,
              l.code AS license, s.identifier, s.url, st.statement_type
       FROM statement_evidence ev
       JOIN statements st ON st.id = ev.statement_id
       JOIN sources s ON s.id = ev.source_id
       LEFT JOIN agents a ON a.id = s.author_agent_id
       LEFT JOIN licenses l ON l.id = s.license_id
       WHERE st.concept_id = ?
       ORDER BY ev.id LIMIT 1`
    )
      .bind(concept.id)
      .first<{
        title: string;
        year: number | null;
        source_type: string;
        author: string | null;
        license: string | null;
        identifier: string | null;
        url: string | null;
        statement_type: string;
      }>();

    const preferred =
      labels.results.find((label) => label.label_type === "preferred") ?? labels.results[0];
    const alternatives = labels.results.filter(
      (label) => label.label_type !== "preferred"
    );
    const definition = statements.results.find(
      (statement) => statement.statement_type === "definition"
    );
    const scopeNote = statements.results.find(
      (statement) => statement.statement_type === "scope_note"
    );

    rows.push([
      preferred?.text ?? "",
      alternatives.map((label) => label.text).join("|"),
      definition?.text ?? "",
      scopeNote?.text ?? "",
      concept.page_title,
      concept.scope,
      concept.concept_class,
      preferred?.lang ?? "ar",
      tags.results.map((tag) => tag.text).join("|"),
      source?.title ?? "",
      source?.year ?? "",
      source?.source_type ?? "",
      source?.author ?? "",
      source?.license ?? "",
      source?.identifier ?? "",
      source?.url ?? "",
      ""
    ]);
  }

  return new Response(toCsv(rows), {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${exportFilename("csv")}"`,
      "cache-control": "no-store"
    }
  });
}
