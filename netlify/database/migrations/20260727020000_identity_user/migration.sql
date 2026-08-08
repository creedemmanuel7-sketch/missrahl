ALTER TABLE conversations ADD COLUMN IF NOT EXISTS identity_user_id text;
CREATE UNIQUE INDEX IF NOT EXISTS conversations_identity_user_uidx
  ON conversations (identity_user_id)
  WHERE identity_user_id IS NOT NULL;
