/*
# Add attachments to chat messages

1. Modified Tables
- `messages`: new `attachments` column (jsonb, nullable).
  - Stores an optional array of files attached to a message: user uploads
    (images, documents) and AI-generated images.
  - Each entry: { name, mime, data } where data is base64 content.

2. Security
- No policy changes. The existing table-level INSERT/SELECT grants on
  `messages` already cover the new column.
*/

ALTER TABLE messages ADD COLUMN IF NOT EXISTS attachments jsonb;