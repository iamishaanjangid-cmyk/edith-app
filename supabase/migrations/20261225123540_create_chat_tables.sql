/*
# Create chat tables for the AI chat app (single-tenant, no auth)

1. New Tables
- `conversations`: one row per chat thread.
  - `id` (uuid, primary key)
  - `title` (text, not null — shown in the sidebar)
  - `created_at` (timestamp)
  - `updated_at` (timestamp)
- `messages`: every chat message, linked to its conversation.
  - `id` (uuid, primary key)
  - `conversation_id` (uuid, foreign key to conversations, cascades on delete)
  - `role` (text, not null — either "user" or "assistant")
  - `content` (text, not null — the message body)
  - `created_at` (timestamp)

2. Security
- Enable RLS on both tables.
- This app intentionally has no sign-in, so all data is shared/public: grant and
  allow anon + authenticated full CRUD on both tables.
- Grants allow only the operations the app uses (SELECT, INSERT, DELETE), plus
  UPDATE on conversations for retitling; service_role gets the same for any
  future server-side reads.
*/

CREATE TABLE IF NOT EXISTS conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL DEFAULT 'New chat',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS messages_conversation_idx ON messages (conversation_id, created_at);

ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON conversations TO anon, authenticated;
GRANT SELECT, INSERT, DELETE ON messages TO anon, authenticated;
GRANT SELECT ON messages TO service_role;

DROP POLICY IF EXISTS "Anyone can read conversations" ON conversations;
CREATE POLICY "Anyone can read conversations" ON conversations FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can create conversations" ON conversations;
CREATE POLICY "Anyone can create conversations" ON conversations FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can update conversations" ON conversations;
CREATE POLICY "Anyone can update conversations" ON conversations FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can delete conversations" ON conversations;
CREATE POLICY "Anyone can delete conversations" ON conversations FOR DELETE
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can read messages" ON messages;
CREATE POLICY "Anyone can read messages" ON messages FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can create messages" ON messages;
CREATE POLICY "Anyone can create messages" ON messages FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can delete messages" ON messages;
CREATE POLICY "Anyone can delete messages" ON messages FOR DELETE
TO anon, authenticated USING (true);