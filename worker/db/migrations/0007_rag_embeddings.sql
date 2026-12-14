-- SAL Gate — RAG embedding index (Workers AI bge-m3)
-- Migration: 0007_rag_embeddings
--
-- D1 has no vector index, so each approved+published chunk (preferred label
-- or definition statement of a published concept) stores its bge-m3 vector
-- (1024 dims) here as float32 BLOB + JSON backup. Retrieval loads at most
-- ~200 candidate rows (from FTS first) and computes cosine in the Worker.
-- Rows are derived data: the index import/export rebuilds them without
-- calling the model again.

PRAGMA foreign_keys = ON;

CREATE TABLE rag_chunks (
    id INTEGER PRIMARY KEY,
    concept_id INTEGER NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
    chunk_kind TEXT NOT NULL CHECK (chunk_kind IN ('label', 'definition')),
    source_id INTEGER NOT NULL,
    lang TEXT NOT NULL CHECK (lang IN ('ar', 'en', 'fr')),
    text TEXT NOT NULL CHECK (length(trim(text)) > 0 AND length(text) <= 5000),
    model TEXT NOT NULL DEFAULT '@cf/baai/bge-m3',
    dims INTEGER NOT NULL CHECK (dims > 0),
    vector BLOB,
    vector_json TEXT,
    content_hash TEXT NOT NULL,
    indexed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (chunk_kind, source_id, model)
);

CREATE INDEX idx_rag_chunks_concept ON rag_chunks (concept_id);
CREATE INDEX idx_rag_chunks_lang ON rag_chunks (lang);
CREATE INDEX idx_rag_chunks_hash ON rag_chunks (content_hash);
