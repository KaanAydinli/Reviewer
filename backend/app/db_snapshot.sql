-- WARNING: This schema is for context only and is not meant to be run.
-- Table order and constraints may not be valid for execution.

CREATE TABLE public._migrations (
  filename text NOT NULL,
  checksum text NOT NULL,
  applied_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT _migrations_pkey PRIMARY KEY (filename)
);
CREATE TABLE public.admins (
  user_id uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT admins_pkey PRIMARY KEY (user_id)
);
CREATE TABLE public.analysis_runs (
  id bigint NOT NULL DEFAULT nextval('analysis_runs_id_seq'::regclass),
  paper_id bigint NOT NULL,
  triggered_by uuid NOT NULL,
  triggered_at timestamp with time zone NOT NULL DEFAULT now(),
  completed_at timestamp with time zone,
  status character varying NOT NULL DEFAULT 'pending'::character varying,
  check_type character varying NOT NULL DEFAULT 'both'::character varying CHECK (check_type::text = ANY (ARRAY['format'::character varying, 'reference'::character varying, 'both'::character varying]::text[])),
  format_report jsonb,
  reference_report jsonb,
  CONSTRAINT analysis_runs_pkey PRIMARY KEY (id),
  CONSTRAINT analysis_runs_triggered_by_fkey FOREIGN KEY (triggered_by) REFERENCES public.users(id)
);
CREATE TABLE public.bibliography_names (
  id bigint NOT NULL DEFAULT nextval('bibliography_names_id_seq'::regclass),
  citation_style_id bigint NOT NULL,
  name character varying NOT NULL,
  CONSTRAINT bibliography_names_pkey PRIMARY KEY (id),
  CONSTRAINT bibliography_names_citation_style_id_fkey FOREIGN KEY (citation_style_id) REFERENCES public.citation_styles(id)
);
CREATE TABLE public.citation_styles (
  id bigint NOT NULL DEFAULT nextval('citation_styles_id_seq'::regclass),
  name character varying NOT NULL,
  slug character varying NOT NULL UNIQUE,
  CONSTRAINT citation_styles_pkey PRIMARY KEY (id)
);
CREATE TABLE public.conversion_jobs (
  id bigint NOT NULL DEFAULT nextval('conversion_jobs_id_seq'::regclass),
  paper_id bigint NOT NULL,
  output_paper_id bigint,
  triggered_by uuid NOT NULL,
  triggered_at timestamp with time zone NOT NULL DEFAULT now(),
  completed_at timestamp with time zone,
  status character varying NOT NULL DEFAULT 'pending'::character varying,
  output_mode character varying,
  output_url text,
  output_tex text,
  result_json jsonb,
  CONSTRAINT conversion_jobs_pkey PRIMARY KEY (id),
  CONSTRAINT conversion_jobs_triggered_by_fkey FOREIGN KEY (triggered_by) REFERENCES public.users(id)
);
CREATE TABLE public.emails (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  to_email text NOT NULL,
  subject text NOT NULL,
  message text NOT NULL,
  status text CHECK (status = ANY (ARRAY['sent'::text, 'failed'::text])),
  error text,
  created_at timestamp without time zone DEFAULT now(),
  CONSTRAINT emails_pkey PRIMARY KEY (id)
);
CREATE TABLE public.format_specs (
  id bigint NOT NULL DEFAULT nextval('format_specs_id_seq'::regclass),
  source_template_id bigint,
  required_document_class character varying,
  required_class_options ARRAY,
  forbidden_class_options ARRAY,
  allowed_class_options ARRAY,
  required_packages ARRAY,
  forbidden_packages ARRAY,
  required_font_size_pt integer,
  required_column_count integer,
  required_paper_size character varying,
  min_pages integer NOT NULL DEFAULT 0,
  max_pages integer,
  min_words integer NOT NULL DEFAULT 0,
  max_words integer,
  word_count_target character varying NOT NULL DEFAULT 'BODY'::character varying CHECK (word_count_target::text = ANY (ARRAY['BODY'::character varying, 'BODY_PLUS_ABSTRACT'::character varying, 'FULL_TEXT'::character varying]::text[])),
  include_references_in_word_count boolean NOT NULL DEFAULT false,
  include_appendices_in_word_count boolean NOT NULL DEFAULT false,
  include_footnotes_in_word_count boolean NOT NULL DEFAULT true,
  title_required boolean NOT NULL DEFAULT true,
  min_authors integer NOT NULL DEFAULT 1,
  required_sections ARRAY,
  section_order ARRAY,
  allow_geometry_override boolean NOT NULL DEFAULT true,
  allow_margin_setlength boolean NOT NULL DEFAULT true,
  allow_line_spacing_override boolean NOT NULL DEFAULT true,
  allow_negative_vspace boolean NOT NULL DEFAULT true,
  allow_fontsize_override boolean NOT NULL DEFAULT true,
  llm_inferred ARRAY,
  llm_notes ARRAY,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT format_specs_pkey PRIMARY KEY (id),
  CONSTRAINT format_specs_source_template_id_fkey FOREIGN KEY (source_template_id) REFERENCES public.templates(id)
);
CREATE TABLE public.host_candidates (
  user_id uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT host_candidates_pkey PRIMARY KEY (user_id)
);
CREATE TABLE public.lab_management_labs (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL,
  definition text NOT NULL,
  host_id uuid NOT NULL,
  host_display_name text NOT NULL,
  invite_code text NOT NULL UNIQUE,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT lab_management_labs_pkey PRIMARY KEY (id),
  CONSTRAINT lab_management_labs_host_id_fkey FOREIGN KEY (host_id) REFERENCES public.users(id)
);
CREATE TABLE public.lab_management_memberships (
  user_id uuid NOT NULL,
  lab_id uuid NOT NULL,
  display_name text NOT NULL,
  joined_at timestamp with time zone DEFAULT now(),
  CONSTRAINT lab_management_memberships_pkey PRIMARY KEY (user_id, lab_id),
  CONSTRAINT lab_management_memberships_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id),
  CONSTRAINT lab_management_memberships_lab_id_fkey FOREIGN KEY (lab_id) REFERENCES public.lab_management_labs(id)
);
CREATE TABLE public.labs (
  id bigint NOT NULL DEFAULT nextval('labs_id_seq'::regclass),
  name character varying NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT labs_pkey PRIMARY KEY (id)
);
CREATE TABLE public.main_paper_authors (
  main_paper_id uuid NOT NULL,
  user_id uuid NOT NULL,
  CONSTRAINT main_paper_authors_pkey PRIMARY KEY (main_paper_id, user_id),
  CONSTRAINT main_paper_authors_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id),
  CONSTRAINT main_paper_authors_main_paper_id_fkey FOREIGN KEY (main_paper_id) REFERENCES public.main_papers(id)
);
CREATE TABLE public.main_paper_reviewers (
  main_paper_id uuid NOT NULL,
  user_id uuid NOT NULL,
  invitation_id bigint NOT NULL,
  CONSTRAINT main_paper_reviewers_pkey PRIMARY KEY (main_paper_id, user_id),
  CONSTRAINT main_paper_reviewers_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id),
  CONSTRAINT main_paper_reviewers_invitation_id_fkey FOREIGN KEY (invitation_id) REFERENCES public.review_invitations(id),
  CONSTRAINT main_paper_reviewers_main_paper_id_fkey FOREIGN KEY (main_paper_id) REFERENCES public.main_papers(id)
);
CREATE TABLE public.main_papers (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  title character varying NOT NULL,
  created_by uuid NOT NULL,
  lab_id bigint NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT main_papers_pkey PRIMARY KEY (id),
  CONSTRAINT main_papers_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id),
  CONSTRAINT main_papers_lab_id_fkey FOREIGN KEY (lab_id) REFERENCES public.labs(id)
);
CREATE TABLE public.notifications (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  type text NOT NULL,
  message text NOT NULL,
  is_read boolean DEFAULT false,
  is_important boolean DEFAULT false,
  created_at timestamp without time zone DEFAULT now(),
  CONSTRAINT notifications_pkey PRIMARY KEY (id),
  CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id)
);
CREATE TABLE public.paper_activity (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  paper_id uuid NOT NULL,
  lab_id uuid NOT NULL,
  actor_id uuid,
  event_type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT paper_activity_pkey PRIMARY KEY (id),
  CONSTRAINT paper_activity_paper_id_fkey FOREIGN KEY (paper_id) REFERENCES public.papers(id),
  CONSTRAINT paper_activity_lab_id_fkey FOREIGN KEY (lab_id) REFERENCES public.lab_management_labs(id),
  CONSTRAINT paper_activity_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.users(id)
);
CREATE TABLE public.paper_authors (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  paper_id uuid NOT NULL,
  user_id uuid NOT NULL,
  CONSTRAINT paper_authors_pkey PRIMARY KEY (id),
  CONSTRAINT paper_authors_paper_id_fkey FOREIGN KEY (paper_id) REFERENCES public.papers(id),
  CONSTRAINT paper_authors_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id)
);
CREATE TABLE public.paper_reviewer_requests (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  reviewer_id uuid NOT NULL,
  type USER-DEFINED NOT NULL,
  reason text NOT NULL,
  requested_date date,
  status USER-DEFINED NOT NULL DEFAULT 'PENDING'::reviewer_request_status,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  resolved_at timestamp with time zone,
  CONSTRAINT paper_reviewer_requests_pkey PRIMARY KEY (id),
  CONSTRAINT paper_reviewer_requests_reviewer_id_fkey FOREIGN KEY (reviewer_id) REFERENCES public.paper_reviewers(id)
);
CREATE TABLE public.paper_reviewers (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  paper_id uuid NOT NULL,
  user_id uuid NOT NULL,
  status USER-DEFINED NOT NULL DEFAULT 'PENDING'::reviewer_status,
  deadline date,
  assigned_at timestamp with time zone NOT NULL DEFAULT now(),
  completed_at timestamp with time zone,
  reason_text text,
  round integer NOT NULL DEFAULT 1,
  CONSTRAINT paper_reviewers_pkey PRIMARY KEY (id),
  CONSTRAINT paper_reviewers_paper_id_fkey FOREIGN KEY (paper_id) REFERENCES public.papers(id),
  CONSTRAINT paper_reviewers_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id)
);
CREATE TABLE public.paper_reviews_meta (
  paper_id uuid NOT NULL,
  global_deadline date,
  venue text,
  citation_checked boolean NOT NULL DEFAULT false,
  ai_review_started_at timestamp with time zone,
  ai_review_done_at timestamp with time zone,
  ai_review_error text,
  checklist_state jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT paper_reviews_meta_pkey PRIMARY KEY (paper_id),
  CONSTRAINT paper_reviews_meta_paper_id_fkey FOREIGN KEY (paper_id) REFERENCES public.papers(id)
);
CREATE TABLE public.papers (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  lab_id uuid NOT NULL,
  overleaf_url text NOT NULL,
  title text NOT NULL DEFAULT ''::text,
  status USER-DEFINED NOT NULL DEFAULT 'WAITING_FOR_REVIEW'::paper_status,
  round integer NOT NULL DEFAULT 1,
  created_by uuid NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT papers_pkey PRIMARY KEY (id),
  CONSTRAINT papers_lab_id_fkey FOREIGN KEY (lab_id) REFERENCES public.lab_management_labs(id),
  CONSTRAINT papers_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id)
);
CREATE TABLE public.reference_spec_accepted_styles (
  reference_spec_id bigint NOT NULL,
  citation_style_id bigint NOT NULL,
  CONSTRAINT reference_spec_accepted_styles_pkey PRIMARY KEY (reference_spec_id, citation_style_id),
  CONSTRAINT reference_spec_accepted_styles_citation_style_id_fkey FOREIGN KEY (citation_style_id) REFERENCES public.citation_styles(id),
  CONSTRAINT reference_spec_accepted_styles_reference_spec_id_fkey FOREIGN KEY (reference_spec_id) REFERENCES public.reference_specs(id)
);
CREATE TABLE public.reference_specs (
  id bigint NOT NULL DEFAULT nextval('reference_specs_id_seq'::regclass),
  citation_ordering character varying NOT NULL DEFAULT 'NONE'::character varying CHECK (citation_ordering::text = ANY (ARRAY['NONE'::character varying, 'NUMBERED'::character varying, 'AUTHOR_YEAR'::character varying]::text[])),
  verify_via_crossref boolean NOT NULL DEFAULT false,
  description text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT reference_specs_pkey PRIMARY KEY (id)
);
CREATE TABLE public.review_invitations (
  id bigint NOT NULL DEFAULT nextval('review_invitations_id_seq'::regclass),
  main_paper_id uuid NOT NULL,
  reviewer_id uuid NOT NULL,
  invited_by uuid NOT NULL,
  deadline date NOT NULL,
  status character varying NOT NULL DEFAULT 'pending'::character varying CHECK (status::text = ANY (ARRAY['pending'::character varying, 'accepted'::character varying, 'declined'::character varying, 'withdrawn'::character varying]::text[])),
  invited_at timestamp with time zone NOT NULL DEFAULT now(),
  responded_at timestamp with time zone,
  CONSTRAINT review_invitations_pkey PRIMARY KEY (id),
  CONSTRAINT review_invitations_reviewer_id_fkey FOREIGN KEY (reviewer_id) REFERENCES public.users(id),
  CONSTRAINT review_invitations_invited_by_fkey FOREIGN KEY (invited_by) REFERENCES public.users(id),
  CONSTRAINT review_invitations_main_paper_id_fkey FOREIGN KEY (main_paper_id) REFERENCES public.main_papers(id)
);
CREATE TABLE public.review_ratings (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  paper_id uuid NOT NULL,
  reviewer_id uuid NOT NULL,
  rater_id uuid NOT NULL,
  rating integer NOT NULL CHECK (rating >= 1 AND rating <= 5),
  reason_text text,
  round integer NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT review_ratings_pkey PRIMARY KEY (id),
  CONSTRAINT review_ratings_paper_id_fkey FOREIGN KEY (paper_id) REFERENCES public.papers(id),
  CONSTRAINT review_ratings_reviewer_id_fkey FOREIGN KEY (reviewer_id) REFERENCES public.paper_reviewers(id),
  CONSTRAINT review_ratings_rater_id_fkey FOREIGN KEY (rater_id) REFERENCES public.users(id)
);
CREATE TABLE public.reviewer_requests (
  id bigint NOT NULL DEFAULT nextval('reviewer_requests_id_seq'::regclass),
  invitation_id bigint NOT NULL,
  type character varying NOT NULL CHECK (type::text = ANY (ARRAY['decline'::character varying, 'reschedule'::character varying, 'withdraw'::character varying]::text[])),
  reason text NOT NULL,
  requested_date date,
  status character varying NOT NULL DEFAULT 'pending'::character varying CHECK (status::text = ANY (ARRAY['pending'::character varying, 'approved'::character varying, 'rejected'::character varying]::text[])),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  resolved_at timestamp with time zone,
  CONSTRAINT reviewer_requests_pkey PRIMARY KEY (id),
  CONSTRAINT reviewer_requests_invitation_id_fkey FOREIGN KEY (invitation_id) REFERENCES public.review_invitations(id)
);
CREATE TABLE public.scores (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  lab_id uuid NOT NULL,
  user_id uuid NOT NULL,
  role text NOT NULL CHECK (role = 'reviewer'::text),
  points integer NOT NULL CHECK (points >= 0),
  reason text NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT scores_pkey PRIMARY KEY (id),
  CONSTRAINT scores_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id),
  CONSTRAINT scores_lab_id_fkey FOREIGN KEY (lab_id) REFERENCES public.lab_management_labs(id)
);
CREATE TABLE public.templates (
  id bigint NOT NULL DEFAULT nextval('templates_id_seq'::regclass),
  name character varying NOT NULL,
  slug character varying NOT NULL UNIQUE,
  git_url text NOT NULL,
  local_path text,
  is_system boolean NOT NULL DEFAULT false,
  created_by bigint,
  last_synced_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT templates_pkey PRIMARY KEY (id),
  CONSTRAINT templates_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.labs(id)
);
CREATE TABLE public.user_notifications (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  message text NOT NULL,
  paper_id bigint,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  read boolean NOT NULL DEFAULT false,
  CONSTRAINT user_notifications_pkey PRIMARY KEY (id),
  CONSTRAINT user_notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id)
);
CREATE TABLE public.users (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  display_name text,
  created_at timestamp with time zone DEFAULT now(),
  auth_provider text DEFAULT 'local'::text,
  university text,
  photo_url text,
  language text DEFAULT 'English'::text,
  region text DEFAULT 'GMT+3 (Istanbul)'::text,
  CONSTRAINT users_pkey PRIMARY KEY (id)
);
CREATE TABLE public.venues (
  id bigint NOT NULL DEFAULT nextval('venues_id_seq'::regclass),
  name character varying NOT NULL,
  slug character varying NOT NULL UNIQUE,
  description text,
  template_id bigint,
  format_spec_id bigint,
  reference_spec_id bigint,
  is_system boolean NOT NULL DEFAULT false,
  created_by bigint,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT venues_pkey PRIMARY KEY (id),
  CONSTRAINT venues_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.labs(id),
  CONSTRAINT venues_template_id_fkey FOREIGN KEY (template_id) REFERENCES public.templates(id),
  CONSTRAINT venues_format_spec_id_fkey FOREIGN KEY (format_spec_id) REFERENCES public.format_specs(id),
  CONSTRAINT venues_reference_spec_id_fkey FOREIGN KEY (reference_spec_id) REFERENCES public.reference_specs(id)
);