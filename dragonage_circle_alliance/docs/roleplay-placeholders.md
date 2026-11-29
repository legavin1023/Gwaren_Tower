# Removing deleted message placeholders

In administrator mode, a deleted roleplay message has a `삭제 표시 제거` action. It only removes the visible placeholder from conversations; the original database row, replies and history remain for integrity and authorized recovery. It also works for a deleted free-thread root without removing its replies or conversation link.

The API `POST /api/roleplay/messages/:id/hide-placeholder` requires an active admin/superadmin session, normal Origin/write-limit checks, access to the scene, a deleted message and the current X-Revision. Ordinary owners cannot remove placeholders and admins cannot use this to bypass private-scene membership. Changes are sent through the existing real-time feed. Clients retain the row as a hidden tombstone so reconnect/incremental sync can remove stale placeholders safely.

Apply the additive migration `0007_roleplay_placeholder.sql` before deploying the Worker and Pages. It adds one nullable field and does not remove existing records. Backup/export/restore include this field; older backups and history records default it to null on restore. No Apps Script update or new secret is required.
