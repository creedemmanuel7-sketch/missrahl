ALTER TABLE conversations ADD COLUMN IF NOT EXISTS pin_lookup text;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS session_token text;
DROP INDEX IF EXISTS conversations_code_name_uidx;
CREATE UNIQUE INDEX IF NOT EXISTS conversations_pin_lookup_uidx
  ON conversations (pin_lookup)
  WHERE pin_lookup IS NOT NULL;
