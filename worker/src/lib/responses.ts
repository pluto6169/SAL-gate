export const MAX_BODY_BYTES = 16 * 1024;

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers
    }
  });
}

export function apiError(
  status: number,
  code: string,
  message: string,
  details?: unknown
): Response {
  const error: Record<string, unknown> = { code, message };
  if (details !== undefined) error.details = details;
  return json({ error }, status);
}

export type JsonBodyResult =
  | { ok: true; value: Record<string, unknown> }
  | { ok: false; response: Response };

export async function readJson(request: Request): Promise<JsonBodyResult> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return {
      ok: false,
      response: apiError(413, "payload_too_large", `Body must be at most ${MAX_BODY_BYTES} bytes.`)
    };
  }

  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) {
    return {
      ok: false,
      response: apiError(413, "payload_too_large", `Body must be at most ${MAX_BODY_BYTES} bytes.`)
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, response: apiError(400, "invalid_json", "Body must be valid JSON.") };
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, response: apiError(400, "invalid_json", "Body must be a JSON object.") };
  }

  return { ok: true, value: parsed as Record<string, unknown> };
}
