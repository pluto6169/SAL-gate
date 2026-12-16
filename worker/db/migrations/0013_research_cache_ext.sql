-- SAL Gate — Research cache extension for Arabic / bibliographic sources
-- Migration: 0013_research_cache_ext
--
-- ADDITIVE ONLY. Never touches existing rows, tables or data. The original
-- 0012 research_cache table has a CHECK constraint that lists only the first
-- five providers; this companion table stores the newer providers (DOAJ and
-- Library of Congress catalog records) with the same 7-day cache shape.

CREATE TABLE IF NOT EXISTS research_cache_ext (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cache_key TEXT NOT NULL UNIQUE,
  provider TEXT NOT NULL,
  query TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_research_cache_ext_provider ON research_cache_ext (provider);
CREATE INDEX IF NOT EXISTS idx_research_cache_ext_expires ON research_cache_ext (expires_at);
