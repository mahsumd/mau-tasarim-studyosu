-- Kuruma özel sürüm: kurumsal şablonlar (gövdeleri R2'de "ktpl/<id>.json"). Kurum profili config tablosunda ('org') durur.
CREATE TABLE IF NOT EXISTS ktpl(id TEXT PRIMARY KEY, name TEXT NOT NULL, cat TEXT, thumb TEXT, w INTEGER, h INTEGER, ts INTEGER, size INTEGER NOT NULL DEFAULT 0, sort INTEGER NOT NULL DEFAULT 0);
