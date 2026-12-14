import { apiError } from "./responses";
import type { Env } from "../types";

function safeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let index = 0; index < left.length; index += 1) {
    diff |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return diff === 0;
}

export function requireOwner(request: Request, env: Env): Response | null {
  if (!env.OWNER_TOKEN) {
    return apiError(
      503,
      "admin_disabled",
      "Admin routes are disabled because OWNER_TOKEN is not set."
    );
  }

  const header = request.headers.get("authorization") ?? "";
  const [scheme, token] = header.split(" ");
  if (!scheme || scheme.toLowerCase() !== "bearer" || !token) {
    return apiError(401, "unauthorized", "Send an Authorization: Bearer <token> header.");
  }
  if (!safeEqual(token, env.OWNER_TOKEN)) {
    return apiError(401, "unauthorized", "The bearer token is not valid.");
  }
  return null;
}
