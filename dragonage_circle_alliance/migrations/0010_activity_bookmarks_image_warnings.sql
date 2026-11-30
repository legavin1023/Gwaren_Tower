CREATE TABLE bookmarks (
 id TEXT PRIMARY KEY, member_id TEXT NOT NULL REFERENCES members(id),
 target_type TEXT NOT NULL CHECK(target_type IN ('post','message','scene')), target_id TEXT NOT NULL,
 created_at TEXT NOT NULL, UNIQUE(member_id,target_type,target_id)
);
CREATE INDEX idx_bookmarks_member_date ON bookmarks(member_id,created_at,id);
ALTER TABLE media ADD COLUMN warning TEXT NOT NULL DEFAULT 'normal' CHECK(warning IN ('normal','spoiler','sensitive'));
ALTER TABLE media ADD COLUMN warning_text TEXT NOT NULL DEFAULT '';
ALTER TABLE rp_messages ADD COLUMN attachment_warnings TEXT NOT NULL DEFAULT '{}';
ALTER TABLE rp_scenes ADD COLUMN image_warning TEXT NOT NULL DEFAULT 'normal' CHECK(image_warning IN ('normal','spoiler','sensitive'));
ALTER TABLE rp_scenes ADD COLUMN image_warning_text TEXT NOT NULL DEFAULT '';
CREATE INDEX idx_history_relationship_activity ON history(table_name,created_at,id);
