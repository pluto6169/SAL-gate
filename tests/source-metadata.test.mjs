import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const MIGRATION = readFileSync(
  new URL("../worker/db/migrations/0021_source_metadata.sql", import.meta.url),
  "utf8"
);

const ALLOWED_TYPES = new Set([
  "book", "journal_article", "report", "standard", "thesis", "website", "dataset", "other"
]);

test("0021 creates agents with sequential SAL-AGT ids and normalized names, without duplicates", () => {
  const inserts = MIGRATION.match(/INSERT INTO agents[\s\S]*?;/g) ?? [];
  assert.ok(inserts.length >= 30, `expected verified agents, got ${inserts.length}`);
  for (const sql of inserts) {
    assert.match(sql, /SELECT 'SAL-AGT-' \|\| printf\('%06d'/);
    assert.match(sql, /WHERE NOT EXISTS \(SELECT 1 FROM agents WHERE display_name =/);
    assert.doesNotMatch(sql, /display_name_normalized,?\)\s*\n?\s*SELECT[^;]*'[A-Z][^']*'\s*\n?FROM agents/,
      "display_name_normalized must be lower-case");
  }
});

test("0021 updates sources by public_id only, with valid years and source types", () => {
  const updates = MIGRATION.match(/UPDATE sources[\s\S]*?;/g) ?? [];
  assert.equal(updates.length, 54, "one statement per published source");
  const ids = new Set();
  for (const sql of updates) {
    const id = sql.match(/WHERE public_id = '(SAL-SRC-\d{6})';/);
    assert.ok(id, `public_id WHERE missing: ${sql.slice(0, 80)}`);
    assert.ok(!ids.has(id[1]), `duplicate public_id ${id[1]}`);
    ids.add(id[1]);
    const setClause = sql.slice(0, sql.indexOf(" WHERE "));
    assert.doesNotMatch(setClause, /\bpublic_id\s*=/);
    const year = sql.match(/\byear = (\d+)/);
    if (year) assert.ok(Number(year[1]) >= 1400 && Number(year[1]) <= 2200);
    const type = sql.match(/source_type = '([a-z_]+)'/);
    if (type) assert.ok(ALLOWED_TYPES.has(type[1]), type[1]);
  }
});
