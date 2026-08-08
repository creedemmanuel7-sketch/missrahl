-- Drop demo planets table from Netlify Database init
DROP TABLE IF EXISTS "planets";

CREATE TABLE IF NOT EXISTS "conversations" (
  "id" text PRIMARY KEY NOT NULL,
  "friend_name" text DEFAULT 'Amie' NOT NULL,
  "access_code" text NOT NULL UNIQUE,
  "serie" text,
  "city" text,
  "budget" text,
  "docs_count" integer DEFAULT 0 NOT NULL,
  "stated_choice" text,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "messages" (
  "id" serial PRIMARY KEY NOT NULL,
  "conversation_id" text NOT NULL,
  "role" text NOT NULL,
  "content" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "advice_notes" (
  "id" serial PRIMARY KEY NOT NULL,
  "conversation_id" text NOT NULL,
  "content" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

ALTER TABLE "messages"
  ADD CONSTRAINT "messages_conversation_id_conversations_id_fk"
  FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id")
  ON DELETE cascade ON UPDATE no action;

ALTER TABLE "advice_notes"
  ADD CONSTRAINT "advice_notes_conversation_id_conversations_id_fk"
  FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id")
  ON DELETE cascade ON UPDATE no action;
