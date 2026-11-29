-- Preserve all affection records while expanding the score range.
CREATE TABLE affection_signed(id TEXT PRIMARY KEY,source_id TEXT NOT NULL REFERENCES characters(id),target_id TEXT NOT NULL REFERENCES characters(id),value INTEGER NOT NULL CHECK(value BETWEEN -100 AND 100 AND value%5=0),note TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,updated_at TEXT NOT NULL,deleted_at TEXT,revision INTEGER NOT NULL DEFAULT 1,UNIQUE(source_id,target_id),CHECK(source_id<>target_id));
INSERT INTO affection_signed SELECT * FROM affection;
DROP TABLE affection;
ALTER TABLE affection_signed RENAME TO affection;
