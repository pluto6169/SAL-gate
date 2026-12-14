import { json } from "./lib/responses";
import { handleHealth } from "./routes/health";
import type { Env } from "./types";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (!url.pathname.startsWith("/api/")) {
      return json(
        {
          error: "not_found",
          hint: "Static pages are served by Cloudflare Pages."
        },
        404
      );
    }

    if (url.pathname === "/api/health" || url.pathname === "/api/health/db") {
      if (request.method !== "GET") {
        return json({ error: "method_not_allowed" }, 405);
      }
      return handleHealth(env, url);
    }

    return json({ error: "not_found" }, 404);
  }
} satisfies ExportedHandler<Env>;
