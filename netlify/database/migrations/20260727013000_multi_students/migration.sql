ALTER TABLE conversations DROP CONSTRAINT IF EXISTS conversations_access_code_key;
CREATE UNIQUE INDEX IF NOT EXISTS conversations_code_name_uidx
  ON conversations (access_code, lower(friend_name));
