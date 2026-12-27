CREATE TABLE IF NOT EXISTS study_sources (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('document', 'video')),
  sha256 TEXT NOT NULL,
  title TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'en-IN',
  meta_json TEXT NOT NULL,
  chunks_json TEXT NOT NULL,
  vectors_b64 TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(owner, sha256)
);
CREATE INDEX IF NOT EXISTS study_sources_owner ON study_sources(owner, updated_at DESC);
