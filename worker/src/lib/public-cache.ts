// Worker-level cache for public pages.
//
// One module owns two things:
// 1. TTL values returned by each route. They become Cache-Control headers,
//    so browsers and the Cloudflare edge cache repeat views too.
// 2. The Cache API (caches.default) at this Worker. When a cached copy
//    exists, the Worker returns it and does not touch D1 at all.
//
// Key rules:
// - Only GET / HEAD requests use the cache.
// - Only 200 responses are stored, and never an empty page. An empty
//   200 (from a missing snapshot before the first export) must not stick
//   in the edge cache and hide real content after the snapshot lands.
//   Empty responses are detected by body prefix: the stats JSON starts
//   with {"concepts_published":0} and empty HTML carries no concept cards.
//
// reads: the number of D1 rows a route reads on a fresh (uncached) hit.
// hits save all of those reads. See docs/DESIGN_NOTES.md for the estimates.

export const TTL = {
  // Home page and product entry pages: counts and featured rows change rarely.
  home: 600,
  // Glossary, tree, lingua, schemes, tags, sources lists (~100-900 rows each).
  lists: 600,
  // A concept page: heavier body, longer life.
  concept: 3600,
  // Atlas: interactive, but the first paint is public data.
  atlas: 600,
  // /api/stats: numbers only.
  stats: 60,
  // Search APIs: short life, private (query varies).
  search: 30,
  // Sitemap / robots: very stable.
  static: 86400
} as const;

export function cacheControl(seconds: number): string {
  return `public, max-age=${seconds}, s-maxage=${seconds}, stale-while-revalidate=${seconds * 4}`;
}

function hasCookie(request: Request, name: string): boolean {
  const cookie = request.headers.get("cookie") ?? "";
  return cookie.split(";").some((part) => part.trim().startsWith(name + "="));
}

let cacheEpoch = 0;

/** Snapshot fingerprint folded into every cache key. A catalogue rebuild
 *  changes built_at, so HTML rendered from the previous snapshot can
 *  never be served again — in this isolate or any other. The in-memory
 *  epoch above only covers same-isolate bumps between rebuilds. */
let snapshotFingerprint = "";

export function setSnapshotFingerprint(value: string): void {
  snapshotFingerprint = value;
}

export function bumpPublicCacheEpoch(): void {
  cacheEpoch += 1;
}

export function publicCacheEpoch(): number {
  return cacheEpoch;
}

export function publicCacheKey(request: Request, url: URL, lang: string, theme: string): Request | null {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  if (hasCookie(request, "sal-lang") && !url.searchParams.has("lang")) return null;
  if (hasCookie(request, "sal-theme")) return null;
  // Signed-in visitors get their own header (account link + logout form);
  // never serve or store that per-user HTML in the shared public cache.
  if (hasCookie(request, "sal-session")) return null;
  // Keep `lang` in the key: an invalid lang (e.g. /glossary?lang=de) must
  // reach the route and 404, never alias onto a cached valid-language page.
  // The resolved language already segments the key via ${lang} below, and
  // the route 404s before anything is stored, so this only adds misses.
  const params = new URLSearchParams(url.searchParams);
  const query = params.toString();
  const path = url.pathname === "/" ? "/index" : url.pathname.replace(/\/$/, "");
  // Bump the version segment when the shared shell markup/CSS changes so
  // stale cached HTML from the previous deploy is never served.
  const key = new URL(`https://sal-cache.internal/v10/${snapshotFingerprint}/${cacheEpoch}${path}${lang}.${theme}${query ? "?" + query : ""}`);
  return new Request(key.toString(), { method: "GET" });
}

export async function cacheGet(request: Request, url: URL, lang: string, theme: string): Promise<Response | null> {
  const key = publicCacheKey(request, url, lang, theme);
  if (!key) return null;
  try {
    const hit = await caches.default.match(key);
    if (!hit) return null;
    const headers = new Headers(hit.headers);
    headers.set("x-sal-cache", "HIT");
    return new Response(hit.body, { status: hit.status, headers });
  } catch {
    return null;
  }
}

export async function cachePut(request: Request, url: URL, lang: string, theme: string, response: Response): Promise<Response> {
  if (response.status !== 200) return response;
  if (response.headers.has("set-cookie")) return response;
  const key = publicCacheKey(request, url, lang, theme);
  if (!key) return response;
  try {
    await caches.default.put(key, response.clone());
  } catch {
    // Cache write failed: return the fresh response anyway.
  }
  return response;
}
