-- SAL Gate - zero-result search log for Gap Radar
-- Migration: 0025_search_zero_logs
--
-- Privacy: only the normalized query text and a counter are stored.
-- No IP address, user id, session id, email or other personal data is kept.
-- The Worker strips email/URL/phone-like tokens before writing a row.

PRAGMA foreign_keys = ON;

CREATE TABLE search_zero_logs (
    id INTEGER PRIMARY KEY,
    query_normalized TEXT NOT NULL CHECK (length(trim(query_normalized)) > 0),
    query_display TEXT NOT NULL CHECK (length(trim(query_display)) > 0),
    lang TEXT NOT NULL DEFAULT 'und' CHECK (lang IN ('ar', 'en', 'fr', 'und')),
    zero_count INTEGER NOT NULL DEFAULT 1 CHECK (zero_count >= 1),
    first_seen TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    last_seen TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (query_normalized, lang)
);

CREATE INDEX idx_search_zero_logs_count ON search_zero_logs (zero_count DESC, last_seen DESC);
