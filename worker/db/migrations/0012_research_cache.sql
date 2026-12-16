-- SAL Gate — Research external-source cache
-- Migration: 0012_research_cache
--
-- ADDITIVE ONLY. Never touches existing rows, tables or data.
-- One row per external provider + normalized topic. Each payload is already
-- transformed into the small JSON shape the /research page renders, stored
-- with fetched_at / expires_at (default TTL = 7 days, set by the Worker) so
-- visits are served from our own D1 database and the free public APIs
-- (OpenAlex, Crossref, OpenLibrary, id.loc.gov LCSH, Wikidata) are not
-- called on every page view. No OCLC and no Dewey endpoints exist here.

CREATE TABLE IF NOT EXISTS research_cache (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cache_key TEXT NOT NULL UNIQUE,
  provider TEXT NOT NULL CHECK (provider IN ('openalex', 'crossref', 'openlibrary', 'lcsh', 'wikidata')),
  query TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_research_cache_provider ON research_cache (provider);
CREATE INDEX IF NOT EXISTS idx_research_cache_expires ON research_cache (expires_at);
