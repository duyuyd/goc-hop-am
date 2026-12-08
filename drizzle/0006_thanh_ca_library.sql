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
CREATE TRIGGER IF NOT EXISTS hymns_search_insert
AFTER INSERT ON hymns
BEGIN
  UPDATE hymns SET search_vector = lower(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(COALESCE(NEW.title,'') || ' ' || COALESCE((SELECT name FROM hymn_authors WHERE id=NEW.author_id),'') || ' ' || COALESCE((SELECT name FROM hymn_topics WHERE id=NEW.topic_id),'') || ' ' || COALESCE(NEW.lyrics,'') || ' ' || COALESCE(NEW.chords,''), 'á', 'a'), 'Á', 'a'), 'à', 'a'), 'À', 'a'), 'ả', 'a'), 'Ả', 'a'), 'ã', 'a'), 'Ã', 'a'), 'ạ', 'a'), 'Ạ', 'a'), 'ă', 'a'), 'Ă', 'a'), 'ắ', 'a'), 'Ắ', 'a'), 'ằ', 'a'), 'Ằ', 'a'), 'ẳ', 'a'), 'Ẳ', 'a'), 'ẵ', 'a'), 'Ẵ', 'a'), 'ặ', 'a'), 'Ặ', 'a'), 'â', 'a'), 'Â', 'a'), 'ấ', 'a'), 'Ấ', 'a'), 'ầ', 'a'), 'Ầ', 'a'), 'ẩ', 'a'), 'Ẩ', 'a'), 'ẫ', 'a'), 'Ẫ', 'a'), 'ậ', 'a'), 'Ậ', 'a'), 'é', 'e'), 'É', 'e'), 'è', 'e'), 'È', 'e'), 'ẻ', 'e'), 'Ẻ', 'e'), 'ẽ', 'e'), 'Ẽ', 'e'), 'ẹ', 'e'), 'Ẹ', 'e'), 'ê', 'e'), 'Ê', 'e'), 'ế', 'e'), 'Ế', 'e'), 'ề', 'e'), 'Ề', 'e'), 'ể', 'e'), 'Ể', 'e'), 'ễ', 'e'), 'Ễ', 'e'), 'ệ', 'e'), 'Ệ', 'e'), 'í', 'i'), 'Í', 'i'), 'ì', 'i'), 'Ì', 'i'), 'ỉ', 'i'), 'Ỉ', 'i'), 'ĩ', 'i'), 'Ĩ', 'i'), 'ị', 'i'), 'Ị', 'i'), 'ó', 'o'), 'Ó', 'o'), 'ò', 'o'), 'Ò', 'o'), 'ỏ', 'o'), 'Ỏ', 'o'), 'õ', 'o'), 'Õ', 'o'), 'ọ', 'o'), 'Ọ', 'o'), 'ô', 'o'), 'Ô', 'o'), 'ố', 'o'), 'Ố', 'o'), 'ồ', 'o'), 'Ồ', 'o'), 'ổ', 'o'), 'Ổ', 'o'), 'ỗ', 'o'), 'Ỗ', 'o'), 'ộ', 'o'), 'Ộ', 'o'), 'ơ', 'o'), 'Ơ', 'o'), 'ớ', 'o'), 'Ớ', 'o'), 'ờ', 'o'), 'Ờ', 'o'), 'ở', 'o'), 'Ở', 'o'), 'ỡ', 'o'), 'Ỡ', 'o'), 'ợ', 'o'), 'Ợ', 'o'), 'ú', 'u'), 'Ú', 'u'), 'ù', 'u'), 'Ù', 'u'), 'ủ', 'u'), 'Ủ', 'u'), 'ũ', 'u'), 'Ũ', 'u'), 'ụ', 'u'), 'Ụ', 'u'), 'ư', 'u'), 'Ư', 'u'), 'ứ', 'u'), 'Ứ', 'u'), 'ừ', 'u'), 'Ừ', 'u'), 'ử', 'u'), 'Ử', 'u'), 'ữ', 'u'), 'Ữ', 'u'), 'ự', 'u'), 'Ự', 'u'), 'ý', 'y'), 'Ý', 'y'), 'ỳ', 'y'), 'Ỳ', 'y'), 'ỷ', 'y'), 'Ỷ', 'y'), 'ỹ', 'y'), 'Ỹ', 'y'), 'ỵ', 'y'), 'Ỵ', 'y'), 'đ', 'd'), 'Đ', 'd')) WHERE id = NEW.id;
  INSERT INTO hymns_fts(rowid, title, search_vector)
    SELECT rowid, title, search_vector FROM hymns WHERE id = NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS hymns_search_update
AFTER UPDATE OF title, lyrics, chords, author_id, topic_id ON hymns
BEGIN
  UPDATE hymns SET search_vector = lower(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(COALESCE(NEW.title,'') || ' ' || COALESCE((SELECT name FROM hymn_authors WHERE id=NEW.author_id),'') || ' ' || COALESCE((SELECT name FROM hymn_topics WHERE id=NEW.topic_id),'') || ' ' || COALESCE(NEW.lyrics,'') || ' ' || COALESCE(NEW.chords,''), 'á', 'a'), 'Á', 'a'), 'à', 'a'), 'À', 'a'), 'ả', 'a'), 'Ả', 'a'), 'ã', 'a'), 'Ã', 'a'), 'ạ', 'a'), 'Ạ', 'a'), 'ă', 'a'), 'Ă', 'a'), 'ắ', 'a'), 'Ắ', 'a'), 'ằ', 'a'), 'Ằ', 'a'), 'ẳ', 'a'), 'Ẳ', 'a'), 'ẵ', 'a'), 'Ẵ', 'a'), 'ặ', 'a'), 'Ặ', 'a'), 'â', 'a'), 'Â', 'a'), 'ấ', 'a'), 'Ấ', 'a'), 'ầ', 'a'), 'Ầ', 'a'), 'ẩ', 'a'), 'Ẩ', 'a'), 'ẫ', 'a'), 'Ẫ', 'a'), 'ậ', 'a'), 'Ậ', 'a'), 'é', 'e'), 'É', 'e'), 'è', 'e'), 'È', 'e'), 'ẻ', 'e'), 'Ẻ', 'e'), 'ẽ', 'e'), 'Ẽ', 'e'), 'ẹ', 'e'), 'Ẹ', 'e'), 'ê', 'e'), 'Ê', 'e'), 'ế', 'e'), 'Ế', 'e'), 'ề', 'e'), 'Ề', 'e'), 'ể', 'e'), 'Ể', 'e'), 'ễ', 'e'), 'Ễ', 'e'), 'ệ', 'e'), 'Ệ', 'e'), 'í', 'i'), 'Í', 'i'), 'ì', 'i'), 'Ì', 'i'), 'ỉ', 'i'), 'Ỉ', 'i'), 'ĩ', 'i'), 'Ĩ', 'i'), 'ị', 'i'), 'Ị', 'i'), 'ó', 'o'), 'Ó', 'o'), 'ò', 'o'), 'Ò', 'o'), 'ỏ', 'o'), 'Ỏ', 'o'), 'õ', 'o'), 'Õ', 'o'), 'ọ', 'o'), 'Ọ', 'o'), 'ô', 'o'), 'Ô', 'o'), 'ố', 'o'), 'Ố', 'o'), 'ồ', 'o'), 'Ồ', 'o'), 'ổ', 'o'), 'Ổ', 'o'), 'ỗ', 'o'), 'Ỗ', 'o'), 'ộ', 'o'), 'Ộ', 'o'), 'ơ', 'o'), 'Ơ', 'o'), 'ớ', 'o'), 'Ớ', 'o'), 'ờ', 'o'), 'Ờ', 'o'), 'ở', 'o'), 'Ở', 'o'), 'ỡ', 'o'), 'Ỡ', 'o'), 'ợ', 'o'), 'Ợ', 'o'), 'ú', 'u'), 'Ú', 'u'), 'ù', 'u'), 'Ù', 'u'), 'ủ', 'u'), 'Ủ', 'u'), 'ũ', 'u'), 'Ũ', 'u'), 'ụ', 'u'), 'Ụ', 'u'), 'ư', 'u'), 'Ư', 'u'), 'ứ', 'u'), 'Ứ', 'u'), 'ừ', 'u'), 'Ừ', 'u'), 'ử', 'u'), 'Ử', 'u'), 'ữ', 'u'), 'Ữ', 'u'), 'ự', 'u'), 'Ự', 'u'), 'ý', 'y'), 'Ý', 'y'), 'ỳ', 'y'), 'Ỳ', 'y'), 'ỷ', 'y'), 'Ỷ', 'y'), 'ỹ', 'y'), 'Ỹ', 'y'), 'ỵ', 'y'), 'Ỵ', 'y'), 'đ', 'd'), 'Đ', 'd')) WHERE id = NEW.id;
  DELETE FROM hymns_fts WHERE rowid = OLD.rowid;
  INSERT INTO hymns_fts(rowid, title, search_vector)
    SELECT rowid, title, search_vector FROM hymns WHERE id = NEW.id;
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
