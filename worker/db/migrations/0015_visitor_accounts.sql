-- SAL Gate — visitor accounts foundation
-- Migration: 0015_visitor_accounts
--
-- The base users table was created in 0006. This migration adds the role
-- column (visitor by default) and an audit table for account events.
-- Existing rows keep their data and become visitors.

PRAGMA foreign_keys = ON;

ALTER TABLE users
    ADD COLUMN role TEXT NOT NULL DEFAULT 'visitor'
    CHECK (role IN ('visitor', 'editor', 'owner'));

CREATE INDEX idx_users_role ON users (role);

CREATE TABLE account_audit (
    id INTEGER PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    event_type TEXT NOT NULL
        CHECK (event_type IN ('register', 'login', 'logout', 'profile_update', 'account_delete')),
    ip TEXT CHECK (ip IS NULL OR length(ip) <= 100),
    metadata_json TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_account_audit_user_time ON account_audit (user_id, created_at);
