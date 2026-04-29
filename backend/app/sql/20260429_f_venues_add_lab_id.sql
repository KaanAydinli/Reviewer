-- Add lab_id to venues so we can scope venues to a lab (NULL = system-wide)
ALTER TABLE venues ADD COLUMN IF NOT EXISTS lab_id VARCHAR(50) REFERENCES lab_management_labs(id);
