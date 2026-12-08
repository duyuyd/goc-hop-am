-- Additive Catholic hymn library. Existing songs/community_songs remain untouched.
-- D1 is SQLite: search_vector stores Vietnamese-normalized text and FTS5 provides indexed search.
CREATE TABLE IF NOT EXISTS hymn_authors (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS hymn_topics (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS hymns (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  lyrics TEXT NOT NULL DEFAULT '',
  chords TEXT NOT NULL DEFAULT '',
  pdf_url TEXT,
  youtube_url TEXT,
  author_id TEXT REFERENCES hymn_authors(id) ON DELETE SET NULL,
  topic_id TEXT REFERENCES hymn_topics(id) ON DELETE SET NULL,
  search_vector TEXT NOT NULL DEFAULT '',
  source_name TEXT NOT NULL,
  source_url TEXT NOT NULL UNIQUE,
  rights_status TEXT NOT NULL DEFAULT 'metadata-reference-only',
  rights_note TEXT NOT NULL DEFAULT '',
  review_state TEXT NOT NULL DEFAULT 'metadata-only',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS hymns_title_idx ON hymns(title);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS hymns_author_idx ON hymns(author_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS hymns_topic_idx ON hymns(topic_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS hymns_updated_at_idx ON hymns(updated_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS hymn_versions (
  id TEXT PRIMARY KEY NOT NULL,
  hymn_id TEXT NOT NULL REFERENCES hymns(id) ON DELETE CASCADE,
  version_slug TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  musical_key TEXT,
  lyrics TEXT NOT NULL DEFAULT '',
  chords TEXT NOT NULL DEFAULT '',
  pdf_url TEXT,
  source_url TEXT,
  source_name TEXT NOT NULL DEFAULT '',
  rights_status TEXT NOT NULL DEFAULT 'permission-required',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(hymn_id, version_slug)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS hymn_versions_hymn_idx ON hymn_versions(hymn_id);
--> statement-breakpoint
CREATE VIRTUAL TABLE IF NOT EXISTS hymns_fts USING fts5(
  title,
  search_vector,
  tokenize = 'unicode61 remove_diacritics 2'
);
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS hymns_fts_insert
AFTER INSERT ON hymns
BEGIN
  INSERT INTO hymns_fts(rowid, title, search_vector)
  VALUES (NEW.rowid, NEW.title, NEW.search_vector);
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS hymns_fts_update
AFTER UPDATE OF title, search_vector ON hymns
BEGIN
  DELETE FROM hymns_fts WHERE rowid = OLD.rowid;
  INSERT INTO hymns_fts(rowid, title, search_vector)
  VALUES (NEW.rowid, NEW.title, NEW.search_vector);
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS hymns_search_delete
AFTER DELETE ON hymns
BEGIN
  DELETE FROM hymns_fts WHERE rowid = OLD.rowid;
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS hymn_authors_refresh_search
AFTER UPDATE OF name ON hymn_authors
BEGIN
  UPDATE hymns SET title = title WHERE author_id = NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS hymn_topics_refresh_search
AFTER UPDATE OF name ON hymn_topics
BEGIN
  UPDATE hymns SET title = title WHERE topic_id = NEW.id;
END;
