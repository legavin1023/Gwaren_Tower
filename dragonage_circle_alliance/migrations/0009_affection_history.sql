-- Member-visible history removals leave operator recovery records intact.
CREATE TABLE affection_history_hidden(id TEXT PRIMARY KEY REFERENCES history(id),member_id TEXT NOT NULL REFERENCES members(id),created_at TEXT NOT NULL);
CREATE INDEX idx_history_affection ON history(table_name,record_id,created_at,id);
