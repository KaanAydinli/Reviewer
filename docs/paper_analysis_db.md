# Paper Analysis — Database Schema

---

## templates

| Field | Type | Notes |
|---|---|---|
| `id` | BIGINT (PK, auto-increment) | |
| `name` | VARCHAR(255) | Human-readable name (e.g. "IEEE Conference") |
| `slug` | VARCHAR(100) UNIQUE | Short key (e.g. `ieee_conference`) |
| `git_url` | TEXT | Overleaf/GitHub clone URL |
| `local_path` | TEXT, nullable | Disk path of persistent clone (system templates only) |
| `is_system` | BOOLEAN | True = pre-seeded global template |
| `created_by` | BIGINT, nullable (FK → labs.id) | Null for system templates |
| `last_synced_at` | TIMESTAMP, nullable | Last time local clone was refreshed |
| `created_at` | TIMESTAMP | |

---

## venues

| Field | Type | Notes |
|---|---|---|
| `id` | BIGINT (PK, auto-increment) | |
| `name` | VARCHAR(255) | Human-readable name (e.g. "IEEE CVPR 2025") |
| `slug` | VARCHAR(100) UNIQUE | Short key (e.g. `ieee_cvpr_2025`) |
| `description` | TEXT, nullable | |
| `template_id` | BIGINT (FK → templates.id) | |
| `format_spec_id` | BIGINT (FK → format_specs.id) | |
| `reference_spec_id` | BIGINT (FK → reference_specs.id) | |
| `is_system` | BOOLEAN | True = pre-seeded global venue |
| `created_by` | BIGINT, nullable (FK → labs.id) | Null for system venues |
| `is_active` | BOOLEAN | False = venue disabled/archived |
| `created_at` | TIMESTAMP | |

---

## format_specs

| Field | Type | Notes |
|---|---|---|
| `id` | BIGINT (PK, auto-increment) | |
| `venue_id` | BIGINT (FK → venues.id) | |
| `template_id` | BIGINT (FK → templates.id) | |
| `required_document_class` | VARCHAR(100), nullable | |
| `required_class_options` | TEXT[], nullable | |
| `forbidden_class_options` | TEXT[], nullable | |
| `allowed_class_options` | TEXT[], nullable | |
| `required_packages` | TEXT[], nullable | |
| `forbidden_packages` | TEXT[], nullable | |
| `required_font_size_pt` | INTEGER, nullable | |
| `required_column_count` | INTEGER, nullable | |
| `required_paper_size` | VARCHAR(50), nullable | |
| `min_pages` | INTEGER, default 0 | |
| `max_pages` | INTEGER, nullable | |
| `min_words` | INTEGER, default 0 | |
| `max_words` | INTEGER, nullable | |
| `word_count_target` | VARCHAR(20), default 'BODY' | |
| `include_references_in_word_count` | BOOLEAN, default false | |
| `include_appendices_in_word_count` | BOOLEAN, default false | |
| `include_footnotes_in_word_count` | BOOLEAN, default true | |
| `title_required` | BOOLEAN, default true | |
| `min_authors` | INTEGER, default 1 | |
| `required_sections` | TEXT[], nullable | |
| `section_order` | TEXT[], nullable | |
| `allow_geometry_override` | BOOLEAN, default true | |
| `allow_margin_setlength` | BOOLEAN, default true | |
| `allow_line_spacing_override` | BOOLEAN, default true | |
| `allow_negative_vspace` | BOOLEAN, default true | |
| `allow_fontsize_override` | BOOLEAN, default true | |
| `llm_inferred` | TEXT[], nullable | Fields filled by LLM (from SpecDraft) |
| `llm_notes` | TEXT[], nullable | LLM explanation notes and discrepancy warnings |
| `created_at` | TIMESTAMP | |

---

## citation_styles

| Field | Type | Notes |
|---|---|---|
| `id` | BIGINT (PK, auto-increment) | |
| `name` | VARCHAR(100) | Human-readable (e.g. "IEEE") |
| `slug` | VARCHAR(100) UNIQUE | Short key (e.g. `ieee`) |

---

## bibliography_names

| Field | Type | Notes |
|---|---|---|
| `id` | BIGINT (PK, auto-increment) | |
| `citation_style_id` | BIGINT (FK → citation_styles.id) | |
| `name` | VARCHAR(100) | e.g. `IEEEtran`, `IEEEtranS` |

---

## reference_specs

| Field | Type | Notes |
|---|---|---|
| `id` | BIGINT (PK, auto-increment) | |
| `venue_id` | BIGINT (FK → venues.id) | |
| `citation_ordering` | VARCHAR(20), default 'NONE' | NONE, NUMBERED, AUTHOR_YEAR |
| `verify_via_crossref` | BOOLEAN, default false | |
| `description` | TEXT, nullable | |
| `created_at` | TIMESTAMP | |

---

## reference_spec_accepted_styles

| Field | Type | Notes |
|---|---|---|
| `reference_spec_id` | BIGINT (FK → reference_specs.id) | |
| `citation_style_id` | BIGINT (FK → citation_styles.id) | |

---

## main_papers

| Field | Type | Notes |
|---|---|---|
| `id` | BIGINT (PK, auto-increment) | |
| `title` | VARCHAR(255) | |
| `created_by` | BIGINT (FK → users.id) | |
| `lab_id` | BIGINT (FK → labs.id) | |
| `created_at` | TIMESTAMP | |

---

## main_paper_authors

| Field | Type | Notes |
|---|---|---|
| `main_paper_id` | BIGINT (FK → main_papers.id) | |
| `user_id` | BIGINT (FK → users.id) | |

---

## main_paper_reviewers

| Field | Type | Notes |
|---|---|---|
| `main_paper_id` | BIGINT (FK → main_papers.id) | |
| `user_id` | BIGINT (FK → users.id) | |

---

## papers

| Field | Type | Notes |
|---|---|---|
| `id` | BIGINT (PK, auto-increment) | |
| `main_paper_id` | BIGINT (FK → main_papers.id) | |
| `venue_id` | BIGINT (FK → venues.id) | |
| `lab_id` | BIGINT (FK → labs.id) | |
| `overleaf_url` | TEXT | |
| `title` | VARCHAR(255), nullable | |
| `abstract` | TEXT, nullable | |
| `word_count` | INTEGER, nullable | |
| `page_count` | INTEGER, nullable | |
| `citation_style` | VARCHAR(100), nullable | |
| `is_converted` | BOOLEAN, default false | |
| `deadline` | TIMESTAMP, nullable | |
| `status` | VARCHAR(50) | e.g. pending, analyzed, converted |
| `created_at` | TIMESTAMP | |

---

## analysis_runs

| Field | Type | Notes |
|---|---|---|
| `id` | BIGINT (PK, auto-increment) | |
| `paper_id` | BIGINT (FK → papers.id) | |
| `triggered_by` | BIGINT (FK → users.id) | |
| `triggered_at` | TIMESTAMP | |
| `completed_at` | TIMESTAMP, nullable | |
| `status` | VARCHAR(50) | pending, running, done, failed |
| `format_report` | JSONB, nullable | Full FormatReport output |
| `reference_report` | JSONB, nullable | Full ReferenceReport output |

---

## conversion_jobs

| Field | Type | Notes |
|---|---|---|
| `id` | BIGINT (PK, auto-increment) | |
| `paper_id` | BIGINT (FK → papers.id) | Source paper |
| `output_paper_id` | BIGINT, nullable (FK → papers.id) | Resulting converted paper |
| `triggered_by` | BIGINT (FK → users.id) | |
| `triggered_at` | TIMESTAMP | |
| `completed_at` | TIMESTAMP, nullable | |
| `status` | VARCHAR(50) | pending, running, done, failed |
| `output_mode` | VARCHAR(20) | download, new_project, same_project |
| `output_url` | TEXT, nullable | Overleaf link or download URL |
| `output_tex` | TEXT, nullable | Converted LaTeX content |
| `result_json` | JSONB, nullable | Full ConversionResult output |
