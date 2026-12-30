// Collaboration helpers for the research editor: share permissions, expiry,
// hashed share tokens, comment limits and the clear conflict snapshot name.
// Pure and small: no library, no AI, no public sharing.

export type SharePermission = "read" | "comment" | "edit";
export const SHARE_PERMISSIONS: SharePermission[] = ["read", "comment", "edit"];
export const SHARE_MAX_PER_OWNER = 50;
export const COMMENT_BODY_MAX = 2000;
export const COMMENT_QUOTE_MAX = 500;
export const SHARE_TOKEN_RE = /^[A-Za-z0-9_-]{32,120}$/;
export const CONFLICT_SNAPSHOT_MAX = 80;

export function isSharePermission(value: unknown): value is SharePermission {
  return value === "read" || value === "comment" || value === "edit";
}

export function canEditShared(permission: SharePermission): boolean {
  return permission === "edit";
}

export function canCommentShared(permission: SharePermission): boolean {
  return permission === "comment" || permission === "edit";
}

export function canExportShared(permission: SharePermission): boolean {
  return permission === "edit";
}

export function shareIsActive(
  row: { revoked_at?: string | null; expires_at?: string | null },
  nowIso: string
): boolean {
  if (row.revoked_at) return false;
  if (row.expires_at && row.expires_at <= nowIso) return false;
  return true;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

// Accepts a date (YYYY-MM-DD, end of that UTC day) or an ISO datetime.
// Returns null for "no expiry"; undefined when the value is invalid or past.
export function normalizeShareExpiry(value: unknown, nowMs: number = Date.now()): { ok: true; value: string | null } | { ok: false; code: "invalid_expiry" | "expiry_past" } {
  if (value === null || value === undefined || value === "") return { ok: true, value: null };
  if (typeof value !== "string") return { ok: false, code: "invalid_expiry" };
  const raw = value.trim();
  let iso = "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const date = new Date(`${raw}T23:59:59.999Z`);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== raw) return { ok: false, code: "invalid_expiry" };
    iso = date.toISOString();
  } else {
    const date = new Date(raw);
    if (!Number.isFinite(date.getTime()) || !/^\d{4}-\d{2}-\d{2}T/.test(raw)) return { ok: false, code: "invalid_expiry" };
    iso = date.toISOString();
  }
  if (Date.parse(iso) <= nowMs) return { ok: false, code: "expiry_past" };
  return { ok: true, value: iso };
}

export function randomShareToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function hashShareToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function cleanCommentBody(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\r\n?/g, "\n")
    .trim()
    .slice(0, COMMENT_BODY_MAX);
}

export function cleanCommentQuote(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, COMMENT_QUOTE_MAX);
}

export function sanitizeCommentAnchor(value: unknown): { start: number; end: number } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const start = Math.round(Number(raw.start));
  const end = Math.round(Number(raw.end));
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start || end > 1000000) return null;
  return { start: Math.min(start, 1000000), end: Math.min(end, 1000000) };
}

export function conflictSnapshotName(lang: "ar" | "en" | "fr", authorName: string): string {
  const name = String(authorName || "").replace(/\s+/g, " ").trim().slice(0, 40);
  const text = lang === "en"
    ? `Shared edit conflict — ${name || "Collaborator"}`
    : lang === "fr"
      ? `Conflit d’édition partagée — ${name || "Collaborateur"}`
      : `تعارض تحرير مشترك — ${name || "متعاون"}`;
  return text.slice(0, CONFLICT_SNAPSHOT_MAX);
}

export function draftSignature(draft: {
  title?: string;
  docLang?: string;
  citationStyle?: string;
  html?: string;
  sources?: unknown;
  analyses?: unknown;
}): string {
  return JSON.stringify({
    title: typeof draft.title === "string" ? draft.title : "",
    docLang: draft.docLang === "en" || draft.docLang === "fr" ? draft.docLang : "ar",
    citationStyle: draft.citationStyle || "apa",
    html: typeof draft.html === "string" ? draft.html : "",
    sources: Array.isArray(draft.sources) ? draft.sources : [],
    analyses: draft.analyses || null
  });
}

export function sharePermissionLabel(lang: "ar" | "en" | "fr", permission: SharePermission): string {
  if (lang === "en") return permission === "read" ? "Read" : permission === "comment" ? "Comment" : "Edit";
  if (lang === "fr") return permission === "read" ? "Lecture" : permission === "comment" ? "Commenter" : "Modifier";
  return permission === "read" ? "قراءة" : permission === "comment" ? "تعليق" : "تعديل";
}

export function shareExpiryValid(expiresAt: string | null, nowMs: number = Date.now()): boolean {
  return !expiresAt || Date.parse(expiresAt) > nowMs;
}
