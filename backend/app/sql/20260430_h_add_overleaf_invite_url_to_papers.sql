ALTER TABLE papers
ADD COLUMN IF NOT EXISTS overleaf_invite_url TEXT;

UPDATE papers
SET overleaf_invite_url = overleaf_url
WHERE overleaf_invite_url IS NULL;

ALTER TABLE papers
ALTER COLUMN overleaf_invite_url SET NOT NULL;
