-- Research workspace inside Hypatia: saved projects (with research memory and
-- reproducibility log in data_json) and a D1 cache for the additional verified
-- sources (OpenAIRE, QSpace, UST Yemen, Toubkal, NDLTD, Internet Archive,
-- theses.fr). Additive only; existing tables and accounts are untouched.
CREATE TABLE IF NOT EXISTS research_projects (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  data_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_research_projects_user ON research_projects(user_id, updated_at);

CREATE TABLE IF NOT EXISTS research_sources_cache (
  cache_key TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  query TEXT NOT NULL,
  items_json TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
