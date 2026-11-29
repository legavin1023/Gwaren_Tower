-- Remove the visible tombstone without breaking thread/parent references or audit history.
ALTER TABLE rp_messages ADD COLUMN placeholder_removed_at TEXT;
