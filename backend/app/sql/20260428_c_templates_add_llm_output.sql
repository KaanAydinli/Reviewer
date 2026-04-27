ALTER TABLE templates
  ADD COLUMN IF NOT EXISTS detected_bib_style       VARCHAR(100),
  ADD COLUMN IF NOT EXISTS detected_bib_style_confidence DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS unresolvable              TEXT[];
