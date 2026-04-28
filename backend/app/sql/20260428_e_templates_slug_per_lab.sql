-- Drop global unique constraint on templates.slug (slugs are now auto-generated, no uniqueness enforced)
ALTER TABLE templates DROP CONSTRAINT IF EXISTS templates_slug_key;
DROP INDEX IF EXISTS templates_slug_system_unique;
DROP INDEX IF EXISTS templates_slug_lab_unique;
