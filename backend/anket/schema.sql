PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS invites (
  token_hash TEXT PRIMARY KEY CHECK(length(token_hash)=64),
  member_ref TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL CHECK(expires_at>created_at)
);
CREATE TABLE IF NOT EXISTS responses (
  request_id TEXT PRIMARY KEY,
  invite_hash TEXT UNIQUE REFERENCES invites(token_hash) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK(source IN ('web','instagram','veli')),
  edinme TEXT NOT NULL CHECK(edinme IN ('satin','odunc','mevcut','hayir')),
  okuma TEXT NOT NULL CHECK(okuma IN ('baslamadi','basladi','yari','bitiriyor','bitti')),
  destek TEXT CHECK(destek IN ('nerede','erisim','zaman','diger')),
  created_at INTEGER NOT NULL,
  CHECK((source='veli' AND invite_hash IS NOT NULL) OR (source!='veli' AND invite_hash IS NULL)),
  CHECK(destek IS NULL OR edinme='hayir' OR okuma='baslamadi')
);
CREATE INDEX IF NOT EXISTS responses_created ON responses(created_at);
CREATE TRIGGER IF NOT EXISTS anonymous_daily_cap BEFORE INSERT ON responses
WHEN NEW.invite_hash IS NULL AND NOT EXISTS(SELECT 1 FROM responses WHERE request_id=NEW.request_id)
 AND (SELECT count(*) FROM responses WHERE invite_hash IS NULL AND created_at >= (NEW.created_at/86400)*86400) >= 500
BEGIN SELECT RAISE(ABORT,'daily_capacity'); END;
