-- Research ideation (Workers AI, max 3 calls per project) cache and provider
-- cooldown (OpenAlex 429). Additive only; existing tables are untouched.
CREATE TABLE IF NOT EXISTS research_ai_cache (
  cache_key TEXT PRIMARY KEY,
  step TEXT NOT NULL,
  prompt_version TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS research_provider_cooldown (
  provider TEXT PRIMARY KEY,
  cooldown_until TEXT NOT NULL,
  reason TEXT,
  updated_at TEXT NOT NULL
);
