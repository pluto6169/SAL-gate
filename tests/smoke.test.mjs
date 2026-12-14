import test from "node:test";
import assert from "node:assert/strict";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:8787";
const skip = process.env.SKIP_API_TESTS === "1";

test("GET /api/health returns ok", { skip }, async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.status, "ok");
  assert.equal(body.service, "sal-gate-api");
});

test("GET /api/health/db reports the D1 binding", { skip }, async () => {
  const response = await fetch(`${baseUrl}/api/health/db`);
  const body = await response.json();
  assert.equal(body.database, "d1");
});
