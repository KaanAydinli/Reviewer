ALTER TABLE paper_service_paper_records
ADD COLUMN IF NOT EXISTS overleaf_invite_url TEXT;

UPDATE paper_service_paper_records
SET overleaf_invite_url = overleaf_url
WHERE overleaf_invite_url IS NULL;

ALTER TABLE paper_service_paper_records
ALTER COLUMN overleaf_invite_url SET NOT NULL;
