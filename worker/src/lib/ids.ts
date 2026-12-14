export async function nextConceptPublicId(db: D1Database): Promise<string> {
  const row = await db
    .prepare(
      "SELECT COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) AS n FROM concepts"
    )
    .first<{ n: number }>();
  const next = Number(row?.n ?? 0) + 1;
  if (next > 999999) throw new Error("concept public id space exhausted");
  return `SAL-CON-${String(next).padStart(6, "0")}`;
}

export async function nextAgentPublicId(db: D1Database): Promise<string> {
  const row = await db
    .prepare(
      "SELECT COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) AS n FROM agents"
    )
    .first<{ n: number }>();
  const next = Number(row?.n ?? 0) + 1;
  if (next > 999999) throw new Error("agent public id space exhausted");
  return `SAL-AGT-${String(next).padStart(6, "0")}`;
}
