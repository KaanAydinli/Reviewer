-- Paper analysis schema
-- Run this in Supabase SQL Editor to create all tables.
-- Safe to run on a fresh project.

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
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL NOT NULL,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    UNIQUE (email)
);

CREATE TABLE IF NOT EXISTS bibliography_names (
    id BIGSERIAL NOT NULL,
    citation_style_id BIGINT NOT NULL,
    name VARCHAR(100) NOT NULL,
    PRIMARY KEY (id),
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
    last_synced_at TIMESTAMP WITHOUT TIME ZONE,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    UNIQUE (slug),
    FOREIGN KEY(created_by) REFERENCES labs (id)
);

CREATE TABLE IF NOT EXISTS venues (
    id BIGSERIAL NOT NULL,
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(100) NOT NULL,
    description TEXT,
    template_id BIGINT NOT NULL,
    is_system BOOLEAN NOT NULL DEFAULT FALSE,
    created_by BIGINT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    UNIQUE (slug),
    FOREIGN KEY(created_by) REFERENCES labs (id),
    FOREIGN KEY(template_id) REFERENCES templates (id)
);

CREATE TABLE IF NOT EXISTS format_specs (
    id BIGSERIAL NOT NULL,
    venue_id BIGINT NOT NULL,
    template_id BIGINT NOT NULL,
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
    word_count_target VARCHAR(20) NOT NULL DEFAULT 'BODY',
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
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    FOREIGN KEY(template_id) REFERENCES templates (id),
    FOREIGN KEY(venue_id) REFERENCES venues (id)
);

CREATE TABLE IF NOT EXISTS reference_specs (
    id BIGSERIAL NOT NULL,
    venue_id BIGINT NOT NULL,
    citation_ordering VARCHAR(20) NOT NULL DEFAULT 'NONE',
    verify_via_crossref BOOLEAN NOT NULL DEFAULT FALSE,
    description TEXT,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    FOREIGN KEY(venue_id) REFERENCES venues (id)
);

CREATE TABLE IF NOT EXISTS reference_spec_accepted_styles (
    reference_spec_id BIGINT NOT NULL,
    citation_style_id BIGINT NOT NULL,
    PRIMARY KEY (reference_spec_id, citation_style_id),
    FOREIGN KEY(citation_style_id) REFERENCES citation_styles (id),
    FOREIGN KEY(reference_spec_id) REFERENCES reference_specs (id)
);

CREATE TABLE IF NOT EXISTS main_papers (
    id BIGSERIAL NOT NULL,
    title VARCHAR(255) NOT NULL,
    created_by BIGINT NOT NULL,
    lab_id BIGINT NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    FOREIGN KEY(created_by) REFERENCES users (id),
    FOREIGN KEY(lab_id) REFERENCES labs (id)
);

CREATE TABLE IF NOT EXISTS main_paper_authors (
    main_paper_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    PRIMARY KEY (main_paper_id, user_id),
    FOREIGN KEY(main_paper_id) REFERENCES main_papers (id),
    FOREIGN KEY(user_id) REFERENCES users (id)
);

CREATE TABLE IF NOT EXISTS main_paper_reviewers (
    main_paper_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    PRIMARY KEY (main_paper_id, user_id),
    FOREIGN KEY(main_paper_id) REFERENCES main_papers (id),
    FOREIGN KEY(user_id) REFERENCES users (id)
);

CREATE TABLE IF NOT EXISTS papers (
    id BIGSERIAL NOT NULL,
    main_paper_id BIGINT NOT NULL,
    venue_id BIGINT NOT NULL,
    lab_id BIGINT NOT NULL,
    overleaf_url TEXT NOT NULL,
    title VARCHAR(255),
    abstract TEXT,
    word_count INTEGER,
    page_count INTEGER,
    citation_style VARCHAR(100),
    is_converted BOOLEAN NOT NULL DEFAULT FALSE,
    deadline TIMESTAMP WITHOUT TIME ZONE,
    status VARCHAR(50) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id),
    FOREIGN KEY(lab_id) REFERENCES labs (id),
    FOREIGN KEY(main_paper_id) REFERENCES main_papers (id),
    FOREIGN KEY(venue_id) REFERENCES venues (id)
);

CREATE TABLE IF NOT EXISTS analysis_runs (
    id BIGSERIAL NOT NULL,
    paper_id BIGINT NOT NULL,
    triggered_by BIGINT NOT NULL,
    triggered_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMP WITHOUT TIME ZONE,
    status VARCHAR(50) NOT NULL DEFAULT 'pending',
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
    triggered_by BIGINT NOT NULL,
    triggered_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMP WITHOUT TIME ZONE,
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
