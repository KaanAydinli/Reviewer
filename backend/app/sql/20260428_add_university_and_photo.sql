-- Add university and photo_url columns to support the simplified onboarding
-- (Name, University, Photo). photo_url stores either a base64 data URL or
-- an absolute http(s) URL.
ALTER TABLE users ADD COLUMN IF NOT EXISTS university TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS photo_url TEXT;
