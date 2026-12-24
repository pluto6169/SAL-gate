-- «نوت» account link and Hypatia research-mode quota. Additive only;
-- workspaces stay local in localStorage for guests, and a signed-in user
-- with a confirmed email gets a server copy keyed by user id. Usage rows
-- count daily Workers AI calls per client and overall for the free quota.
CREATE TABLE IF NOT EXISTS nut_workspaces (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    data_json TEXT NOT NULL,
    schema_version INTEGER NOT NULL DEFAULT 2,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS nut_ai_usage (
    client_key TEXT NOT NULL,
    day TEXT NOT NULL,
    calls INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (client_key, day)
);

CREATE INDEX IF NOT EXISTS idx_nut_ai_usage_day ON nut_ai_usage (day);
