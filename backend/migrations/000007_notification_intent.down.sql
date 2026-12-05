DROP INDEX IF EXISTS notifications_retry_idx;
ALTER TABLE notifications DROP COLUMN IF EXISTS delivery_intent;
