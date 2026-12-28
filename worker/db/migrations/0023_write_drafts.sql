-- «محرّر البحث» / Research editor drafts.
-- Private, session-only, one draft per registered user. No sharing table,
-- no public endpoint, no sitemap row and no AI/training pipeline reads it.
CREATE TABLE IF NOT EXISTS write_drafts (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT '',
    data_json TEXT NOT NULL,
    size_bytes INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
