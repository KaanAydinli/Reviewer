-- Paper analysis schema
-- Run this in Supabase SQL Editor to create all tables.
-- Safe to run on a fresh project.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS citation_styles (
    id BIGSERIAL NOT NULL,
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(100) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE (slug)
);

CREATE TABLE IF NOT EXISTS labs (
    id BIGSERIAL NOT NULL,
    name VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS users (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    UNIQUE (email)
);

CREATE TABLE IF NOT EXISTS bibliography_names (
    id BIGSERIAL NOT NULL,
    citation_style_id BIGINT NOT NULL,
    name VARCHAR(100) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE (citation_style_id, name),
    FOREIGN KEY(citation_style_id) REFERENCES citation_styles (id)
);

CREATE TABLE IF NOT EXISTS templates (
    id BIGSERIAL NOT NULL,
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(100) NOT NULL,
    git_url TEXT NOT NULL,
    local_path TEXT,
    is_system BOOLEAN NOT NULL DEFAULT FALSE,
    created_by BIGINT,
    last_synced_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    UNIQUE (slug),
    FOREIGN KEY(created_by) REFERENCES labs (id)
);

CREATE TABLE IF NOT EXISTS format_specs (
    id BIGSERIAL NOT NULL,
    source_template_id BIGINT,
    required_document_class VARCHAR(100),
    required_class_options TEXT[],
    forbidden_class_options TEXT[],
    allowed_class_options TEXT[],
    required_packages TEXT[],
    forbidden_packages TEXT[],
    required_font_size_pt INTEGER,
    required_column_count INTEGER,
    required_paper_size VARCHAR(50),
    min_pages INTEGER NOT NULL DEFAULT 0,
    max_pages INTEGER,
    min_words INTEGER NOT NULL DEFAULT 0,
    max_words INTEGER,
    word_count_target VARCHAR(20) NOT NULL DEFAULT 'BODY' CHECK (word_count_target IN ('BODY', 'BODY_PLUS_ABSTRACT', 'FULL_TEXT')),
    include_references_in_word_count BOOLEAN NOT NULL DEFAULT FALSE,
    include_appendices_in_word_count BOOLEAN NOT NULL DEFAULT FALSE,
    include_footnotes_in_word_count BOOLEAN NOT NULL DEFAULT TRUE,
    title_required BOOLEAN NOT NULL DEFAULT TRUE,
    min_authors INTEGER NOT NULL DEFAULT 1,
    required_sections TEXT[],
    section_order TEXT[],
    allow_geometry_override BOOLEAN NOT NULL DEFAULT TRUE,
    allow_margin_setlength BOOLEAN NOT NULL DEFAULT TRUE,
    allow_line_spacing_override BOOLEAN NOT NULL DEFAULT TRUE,
    allow_negative_vspace BOOLEAN NOT NULL DEFAULT TRUE,
    allow_fontsize_override BOOLEAN NOT NULL DEFAULT TRUE,
    llm_inferred TEXT[],
    llm_notes TEXT[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    FOREIGN KEY(source_template_id) REFERENCES templates (id)
);

CREATE TABLE IF NOT EXISTS reference_specs (
    id BIGSERIAL NOT NULL,
    citation_ordering VARCHAR(20) NOT NULL DEFAULT 'NONE' CHECK (citation_ordering IN ('NONE', 'NUMBERED', 'AUTHOR_YEAR')),
    verify_via_crossref BOOLEAN NOT NULL DEFAULT FALSE,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS venues (
    id BIGSERIAL NOT NULL,
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(100) NOT NULL,
    description TEXT,
    template_id BIGINT,
    format_spec_id BIGINT,
    reference_spec_id BIGINT,
    is_system BOOLEAN NOT NULL DEFAULT FALSE,
    created_by BIGINT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    UNIQUE (slug),
    FOREIGN KEY(created_by) REFERENCES labs (id),
    FOREIGN KEY(template_id) REFERENCES templates (id),
    FOREIGN KEY(format_spec_id) REFERENCES format_specs (id),
    FOREIGN KEY(reference_spec_id) REFERENCES reference_specs (id)
);

CREATE TABLE IF NOT EXISTS reference_spec_accepted_styles (
    reference_spec_id BIGINT NOT NULL,
    citation_style_id BIGINT NOT NULL,
    PRIMARY KEY (reference_spec_id, citation_style_id),
    FOREIGN KEY(citation_style_id) REFERENCES citation_styles (id),
    FOREIGN KEY(reference_spec_id) REFERENCES reference_specs (id)
);

CREATE TABLE IF NOT EXISTS main_papers (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    created_by UUID NOT NULL,
    lab_id BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    FOREIGN KEY(created_by) REFERENCES users (id),
    FOREIGN KEY(lab_id) REFERENCES labs (id)
);

CREATE TABLE IF NOT EXISTS main_paper_authors (
    main_paper_id UUID NOT NULL,
    user_id UUID NOT NULL,
    PRIMARY KEY (main_paper_id, user_id),
    FOREIGN KEY(main_paper_id) REFERENCES main_papers (id),
    FOREIGN KEY(user_id) REFERENCES users (id)
);

CREATE TABLE IF NOT EXISTS papers (
    id BIGSERIAL NOT NULL,
    main_paper_id UUID NOT NULL,
    venue_id BIGINT NOT NULL,
    lab_id BIGINT NOT NULL,
    overleaf_url TEXT NOT NULL,
    title VARCHAR(255),
    abstract TEXT,
    word_count INTEGER,
    page_count INTEGER,
    citation_style VARCHAR(100),
    is_converted BOOLEAN NOT NULL DEFAULT FALSE,
    deadline TIMESTAMPTZ,
    status VARCHAR(50) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    FOREIGN KEY(lab_id) REFERENCES labs (id),
    FOREIGN KEY(main_paper_id) REFERENCES main_papers (id),
    FOREIGN KEY(venue_id) REFERENCES venues (id)
);

CREATE TABLE IF NOT EXISTS analysis_runs (
    id BIGSERIAL NOT NULL,
    paper_id BIGINT NOT NULL,
    triggered_by UUID NOT NULL,
    triggered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    status VARCHAR(50) NOT NULL DEFAULT 'pending',
    check_type VARCHAR(20) NOT NULL DEFAULT 'both' CHECK (check_type IN ('format', 'reference', 'both')),
    format_report JSONB,
    reference_report JSONB,
    PRIMARY KEY (id),
    FOREIGN KEY(paper_id) REFERENCES papers (id),
    FOREIGN KEY(triggered_by) REFERENCES users (id)
);

CREATE TABLE IF NOT EXISTS conversion_jobs (
    id BIGSERIAL NOT NULL,
    paper_id BIGINT NOT NULL,
    output_paper_id BIGINT,
    triggered_by UUID NOT NULL,
    triggered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    status VARCHAR(50) NOT NULL DEFAULT 'pending',
    output_mode VARCHAR(20),
    output_url TEXT,
    output_tex TEXT,
    result_json JSONB,
    PRIMARY KEY (id),
    FOREIGN KEY(output_paper_id) REFERENCES papers (id),
    FOREIGN KEY(paper_id) REFERENCES papers (id),
    FOREIGN KEY(triggered_by) REFERENCES users (id)
);

CREATE TABLE IF NOT EXISTS review_invitations (
    id BIGSERIAL NOT NULL,
    main_paper_id UUID NOT NULL,
    reviewer_id UUID NOT NULL,
    invited_by UUID NOT NULL,
    deadline DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'withdrawn')),
    invited_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    responded_at TIMESTAMPTZ,
    PRIMARY KEY (id),
    FOREIGN KEY(main_paper_id) REFERENCES main_papers (id),
    FOREIGN KEY(reviewer_id) REFERENCES users (id),
    FOREIGN KEY(invited_by) REFERENCES users (id)
);

CREATE TABLE IF NOT EXISTS main_paper_reviewers (
    main_paper_id UUID NOT NULL,
    user_id UUID NOT NULL,
    invitation_id BIGINT NOT NULL,
    PRIMARY KEY (main_paper_id, user_id),
    FOREIGN KEY(main_paper_id) REFERENCES main_papers (id),
    FOREIGN KEY(user_id) REFERENCES users (id),
    FOREIGN KEY(invitation_id) REFERENCES review_invitations (id)
);

CREATE TABLE IF NOT EXISTS reviewer_requests (
    id BIGSERIAL NOT NULL,
    invitation_id BIGINT NOT NULL,
    type VARCHAR(20) NOT NULL CHECK (type IN ('decline', 'reschedule', 'withdraw')),
    reason TEXT NOT NULL,
    requested_date DATE,
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ,
    PRIMARY KEY (id),
    FOREIGN KEY(invitation_id) REFERENCES review_invitations (id)
);

CREATE TABLE IF NOT EXISTS pipeline_templates (
    id BIGSERIAL NOT NULL,
    name VARCHAR(255) NOT NULL,
    is_system BOOLEAN NOT NULL DEFAULT FALSE,
    created_by BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    FOREIGN KEY(created_by) REFERENCES labs (id)
);

CREATE TABLE IF NOT EXISTS pipeline_template_steps (
    id BIGSERIAL NOT NULL,
    pipeline_template_id BIGINT NOT NULL,
    step_type VARCHAR(30) NOT NULL CHECK (step_type IN ('draft', 'waiting_review', 'in_review', 'ai_review', 'format_check', 'reference_check', 'review_done', 'done')),
    position INTEGER NOT NULL,
    label VARCHAR(255),
    is_required BOOLEAN NOT NULL DEFAULT FALSE,
    allow_skip BOOLEAN NOT NULL DEFAULT FALSE,
    allow_reorder BOOLEAN NOT NULL DEFAULT FALSE,
    requires_confirmation_on_repeat BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (id),
    FOREIGN KEY(pipeline_template_id) REFERENCES pipeline_templates (id)
);

CREATE TABLE IF NOT EXISTS main_paper_pipelines (
    id BIGSERIAL NOT NULL,
    main_paper_id UUID NOT NULL,
    template_id BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    UNIQUE (main_paper_id),
    FOREIGN KEY(main_paper_id) REFERENCES main_papers (id),
    FOREIGN KEY(template_id) REFERENCES pipeline_templates (id)
);

CREATE TABLE IF NOT EXISTS main_paper_pipeline_steps (
    id BIGSERIAL NOT NULL,
    pipeline_id BIGINT NOT NULL,
    step_type VARCHAR(30) NOT NULL CHECK (step_type IN ('draft', 'waiting_review', 'in_review', 'ai_review', 'format_check', 'reference_check', 'review_done', 'done')),
    position INTEGER NOT NULL,
    label VARCHAR(255),
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'skipped')),
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    PRIMARY KEY (id),
    FOREIGN KEY(pipeline_id) REFERENCES main_paper_pipelines (id)
);

CREATE TABLE IF NOT EXISTS user_notifications (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    message TEXT NOT NULL,
    paper_id BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    read BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (id),
    FOREIGN KEY(paper_id) REFERENCES papers (id),
    FOREIGN KEY(user_id) REFERENCES users (id)
);

-- Migration-safe type alignment for existing installations.
DO $$
BEGIN
    DROP TABLE IF EXISTS _main_paper_uuid_map;
    CREATE TEMP TABLE _main_paper_uuid_map (
        old_id text primary key,
        new_id uuid not null
    ) ON COMMIT DROP;

    INSERT INTO _main_paper_uuid_map (old_id, new_id)
    SELECT id::text, gen_random_uuid() FROM main_papers;

    ALTER TABLE main_paper_authors DROP CONSTRAINT IF EXISTS main_paper_authors_main_paper_id_fkey;
    ALTER TABLE papers DROP CONSTRAINT IF EXISTS papers_main_paper_id_fkey;
    ALTER TABLE review_invitations DROP CONSTRAINT IF EXISTS review_invitations_main_paper_id_fkey;
    ALTER TABLE main_paper_reviewers DROP CONSTRAINT IF EXISTS main_paper_reviewers_main_paper_id_fkey;
    ALTER TABLE main_paper_pipelines DROP CONSTRAINT IF EXISTS main_paper_pipelines_main_paper_id_fkey;

    ALTER TABLE main_paper_authors ALTER COLUMN main_paper_id TYPE TEXT USING main_paper_id::text;
    UPDATE main_paper_authors a
    SET main_paper_id = m.new_id::text
    FROM _main_paper_uuid_map m
    WHERE a.main_paper_id = m.old_id;
    ALTER TABLE main_paper_authors ALTER COLUMN main_paper_id TYPE UUID USING main_paper_id::uuid;

    ALTER TABLE papers ALTER COLUMN main_paper_id TYPE TEXT USING main_paper_id::text;
    UPDATE papers p
    SET main_paper_id = m.new_id::text
    FROM _main_paper_uuid_map m
    WHERE p.main_paper_id = m.old_id;
    ALTER TABLE papers ALTER COLUMN main_paper_id TYPE UUID USING main_paper_id::uuid;

    ALTER TABLE review_invitations ALTER COLUMN main_paper_id TYPE TEXT USING main_paper_id::text;
    UPDATE review_invitations r
    SET main_paper_id = m.new_id::text
    FROM _main_paper_uuid_map m
    WHERE r.main_paper_id = m.old_id;
    ALTER TABLE review_invitations ALTER COLUMN main_paper_id TYPE UUID USING main_paper_id::uuid;

    ALTER TABLE main_paper_reviewers ALTER COLUMN main_paper_id TYPE TEXT USING main_paper_id::text;
    UPDATE main_paper_reviewers r
    SET main_paper_id = m.new_id::text
    FROM _main_paper_uuid_map m
    WHERE r.main_paper_id = m.old_id;
    ALTER TABLE main_paper_reviewers ALTER COLUMN main_paper_id TYPE UUID USING main_paper_id::uuid;

    ALTER TABLE main_paper_pipelines ALTER COLUMN main_paper_id TYPE TEXT USING main_paper_id::text;
    UPDATE main_paper_pipelines p
    SET main_paper_id = m.new_id::text
    FROM _main_paper_uuid_map m
    WHERE p.main_paper_id = m.old_id;
    ALTER TABLE main_paper_pipelines ALTER COLUMN main_paper_id TYPE UUID USING main_paper_id::uuid;

    ALTER TABLE main_papers ALTER COLUMN id TYPE TEXT USING id::text;
    UPDATE main_papers mp
    SET id = m.new_id::text
    FROM _main_paper_uuid_map m
    WHERE mp.id = m.old_id;
    ALTER TABLE main_papers ALTER COLUMN id TYPE UUID USING id::uuid;
    ALTER TABLE main_papers ALTER COLUMN id SET DEFAULT gen_random_uuid();

    ALTER TABLE main_paper_authors
        ADD CONSTRAINT main_paper_authors_main_paper_id_fkey
        FOREIGN KEY(main_paper_id) REFERENCES main_papers (id);

    ALTER TABLE papers
        ADD CONSTRAINT papers_main_paper_id_fkey
        FOREIGN KEY(main_paper_id) REFERENCES main_papers (id);

    ALTER TABLE review_invitations
        ADD CONSTRAINT review_invitations_main_paper_id_fkey
        FOREIGN KEY(main_paper_id) REFERENCES main_papers (id);

    ALTER TABLE main_paper_reviewers
        ADD CONSTRAINT main_paper_reviewers_main_paper_id_fkey
        FOREIGN KEY(main_paper_id) REFERENCES main_papers (id);

    ALTER TABLE main_paper_pipelines
        ADD CONSTRAINT main_paper_pipelines_main_paper_id_fkey
        FOREIGN KEY(main_paper_id) REFERENCES main_papers (id);
END
$$;
