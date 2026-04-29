-- Add missing profile fields to the users table
ALTER TABLE users ADD COLUMN IF NOT EXISTS institution TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS research_area TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS language TEXT DEFAULT 'English';
ALTER TABLE users ADD COLUMN IF NOT EXISTS region TEXT DEFAULT 'GMT+3 (Istanbul)';

-- Ensure display_name exists (it should, but just in case)
ALTER TABLE users ADD COLUMN IF NOT EXISTS display_name TEXT;
