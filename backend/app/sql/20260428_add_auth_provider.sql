-- Add auth_provider to distinguish between Google and Local accounts
ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_provider TEXT DEFAULT 'local';

-- Update existing users to 'local' (though some might be google, we'll fix that on next login)
UPDATE users SET auth_provider = 'local' WHERE auth_provider IS NULL;
