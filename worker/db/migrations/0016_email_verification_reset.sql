-- SAL Gate — email verification and password reset tokens
-- Migration: 0016_email_verification_reset
--
-- Additive only: no existing rows or tables from 0006/0015 are changed.
-- Tokens are stored as SHA-256 hashes, never as plain text. Each token has
-- an expiry, an optional used_at timestamp, and a creation timestamp.

PRAGMA foreign_keys = ON;

CREATE TABLE email_tokens (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    purpose TEXT NOT NULL CHECK (purpose IN ('verify', 'reset')),
    token_hash TEXT NOT NULL UNIQUE CHECK (length(token_hash) = 64),
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_email_tokens_user_purpose ON email_tokens (user_id, purpose, created_at);
CREATE INDEX idx_email_tokens_expiry ON email_tokens (expires_at);

-- Shared request limit for verification and reset emails, keyed by IP + email.
CREATE TABLE email_request_attempts (
    id INTEGER PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('verify', 'reset')),
    ip TEXT NOT NULL CHECK (length(ip) > 0 AND length(ip) <= 100),
    email_normalized TEXT NOT NULL CHECK (length(email_normalized) > 0 AND length(email_normalized) <= 254),
    attempted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_email_request_attempts_key_time
    ON email_request_attempts (kind, ip, email_normalized, attempted_at);
CREATE INDEX idx_email_request_attempts_email_time
    ON email_request_attempts (kind, email_normalized, attempted_at);
