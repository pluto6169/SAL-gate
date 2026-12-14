import { json } from "../lib/responses";
import type { Env } from "../types";

export async function handleHealth(env: Env, url: URL): Promise<Response> {
  if (url.pathname === "/api/health") {
    return json({
      status: "ok",
      service: "sal-gate-api",
      environment: env.ENVIRONMENT ?? "unknown",
      time: new Date().toISOString()
    });
  }

  if (url.pathname === "/api/health/db") {
    try {
      const row = await env.DB.prepare("SELECT 1 AS ok").first<{ ok: number }>();
      if (row?.ok !== 1) {
        return json({ status: "error", database: "d1" }, 503);
      }
      return json({ status: "ok", database: "d1" });
    } catch (error) {
      return json(
        {
          status: "error",
          database: "d1",
          message: error instanceof Error ? error.message : "unknown error"
        },
        503
      );
    }
  }

  return json({ error: "not_found" }, 404);
}
