# CLAUDE.md — LaTeX Paper Validation System

## Project Summary

This system takes an Overleaf/LaTeX project as input, parses it into a structured `Paper` object,
and automatically validates it against venue-specific formatting and citation rules.

> "We built a system that parses academic papers from LaTeX projects and automatically validates
> them against venue-specific formatting and citation rules using a modular rule engine."

---

## Architecture Overview

```
OverleafProject (Git URL)
       ↓
[Parser Layer]  →  Paper
       ↓
[Rule Engine]   →  VenueProfile (from DB)
       ↓
FormatReport + ReferenceReport  →  stored in analysis_runs (DB)
```

---

## Layer Status

| Layer | Status |
|---|---|
| Parser (`parser/`) | COMPLETE |
| Reference Checker (`reference_checker/`) | COMPLETE |
| CrossRef Enricher (`parser/crossref_enricher.py`) | COMPLETE |
| Format Checker (`format_checker/`) | COMPLETE |
| Database layer (`database/`) | COMPLETE |
| API routes (`routes.py`) | COMPLETE |
| Service layer (`services/`) | COMPLETE |

---

## Package Structure

```
backend/app/paper_analysis/
├── models/
│   ├── authors.py          PaperAuthor, ReferenceAuthor
│   ├── citation.py         Citation
│   ├── enums.py            CommandType, ProjectFileType, ReferenceType, ReferenceSource,
│   │                       RuleCategory, SectionType, Severity, WordCountTarget, CitationOrdering
│   ├── lab.py              LabProfile, LabMember
│   ├── latex_object.py     LatexObject (ABC), LatexText, LatexCommand, LatexEnvironment
│   ├── metadata.py         PaperMetadata
│   ├── paper.py            Paper
│   ├── parsed_field.py     ParsedField[T]
│   ├── parsing.py          ParseResult, ParsingIssue
│   ├── profiles.py         VenueProfile
│   ├── project.py          OverleafProject, ProjectFile, ProjectLoadResult
│   ├── reference.py        Reference, BibItem
│   ├── reports.py          CheckReport, FormatReport, ReferenceReport, RuleResult, Violation
│   ├── rules.py            Rule, FormatRule, ReferenceRule, CheckContext
│   ├── section.py          Section
│   └── specs.py            FormatSpec, CitationStyle, ReferenceSpec
├── parser/
│   ├── citation_parser.py
│   ├── crossref_enricher.py
│   ├── latex_commands.py
│   ├── latex_compiler.py
│   ├── latex_parser.py
│   ├── metadata_parser.py
│   ├── paper_parser.py     ← entry point: PaperParser.parse()
│   ├── project_loader.py
│   ├── reference_parser.py
│   ├── section_parser.py
│   └── utils.py
├── reference_checker/
│   ├── reference_checker.py
│   └── rules/
│       ├── citation_existence_rule.py
│       ├── citation_order_rule.py
│       ├── crossref_validation_rule.py
│       ├── reference_detection_rule.py
│       └── reference_list_order_rule.py
├── format_checker/
│   ├── format_checker.py
│   └── rules/
│       ├── citation_style_rule.py
│       ├── compilation_rule.py
│       ├── document_class_rule.py
│       ├── layout_rule.py
│       ├── override_rule.py
│       ├── package_rule.py
│       ├── paper_length_rule.py
│       └── section_rule.py
├── database/
│   ├── base.py
│   └── models.py           ← SQLAlchemy ORM models (source of truth for DB)
├── schema.sql              ← Supabase DDL (kept in sync with database/models.py)
├── schemas.py              ← Pydantic request/response schemas for API
└── routes.py               ← FastAPI router (IN PROGRESS)
```

---

## Domain Models — Quick Reference

| Class | Key Fields |
|---|---|
| `Paper` | id, source_project_name, metadata, sections, references, citations, tree |
| `PaperMetadata` | title, authors, page_count, word_count, abstract_word_count, appendix_word_count, citation_style |
| `Section` | id, title, type (SectionType), level, body, word_count, is_appendix, order, start_line, end_line |
| `Citation` | key, raw_text, location, pre_text, post_text |
| `Reference` | raw_text, authors, title, year, venue, pages, doi, citation_key, type, source, bib_item |
| `ParsedField<T>` | value, confidence (0.0–1.0), raw_segment |
| `VenueProfile` | format_spec, reference_spec |
| `FormatSpec` | max_pages, max_words, required_sections, word_count_target, include_* flags |
| `ReferenceSpec` | id, accepted_styles, citation_ordering, verify_via_crossref |
| `RuleResult` | rule_id, passed, violations |
| `Violation` | message, severity, location, rule_id, suggestion, start_line, end_line |

**Enums:**
- `SectionType`: ABSTRACT, INTRODUCTION, REFERENCES, OTHER
- `ReferenceSource`: BIB_FILE, BIBITEM
- `WordCountTarget`: BODY, BODY_PLUS_ABSTRACT, FULL_TEXT
- `CitationOrdering`: NONE, NUMBERED, AUTHOR_YEAR
- `Severity`: ERROR, WARNING, INFO

---

## Database Schema

Schema lives in `schema.sql`. SQLAlchemy models in `database/models.py` are the source of truth — update Python first, then sync SQL.

### Tables

| Table | Purpose |
|---|---|
| `citation_styles` | Named citation styles (APA, IEEE, etc.) |
| `bibliography_names` | `.bib` file style names that map to a citation style |
| `labs` | Research labs |
| `users` | All users |
| `templates` | LaTeX venue templates (Git-backed) |
| `venues` | Conference/journal venues, each backed by a template |
| `format_specs` | Formatting rules for a venue (pages, fonts, sections, etc.) |
| `reference_specs` | Citation rules for a venue (ordering, accepted styles, CrossRef) |
| `reference_spec_accepted_styles` | Many-to-many: which citation styles a venue accepts |
| `main_papers` | A research work (abstract concept, venue-independent) |
| `main_paper_authors` | Authors of a main paper |
| `papers` | A specific venue submission of a main paper |
| `analysis_runs` | Parse + check runs; each has `check_type`, `format_report`, `reference_report` |
| `conversion_jobs` | Paper conversion (template rewrite) jobs |
| `review_invitations` | Host invites a reviewer to a main paper with a deadline |
| `main_paper_reviewers` | Currently active accepted reviewers (snapshot, linked to invitation) |
| `reviewer_requests` | Reviewer's decline / reschedule / withdraw requests |
| `pipeline_templates` | Reusable ordered pipeline step configs |
| `pipeline_template_steps` | Ordered steps in a template |
| `main_paper_pipelines` | One pipeline instance per main paper |
| `main_paper_pipeline_steps` | Runtime step instances with status and timestamps |
| `user_notifications` | Per-user notifications (UUID PK) |

### Key design decisions

- `paper_id` always comes from the frontend — never generated by the parser
- `analysis_runs.check_type`: `'format' | 'reference' | 'both'` — one row per trigger, not updated in place
- `review_invitations` owns the reviewer lifecycle: `pending → accepted → declined → withdrawn`
- `main_paper_reviewers` is a confirmed-only snapshot (inserted on accept, deleted on withdraw), linked via `invitation_id`
- `main_paper_pipelines.current_step` is derived — whichever step has `status = 'in_progress'`, no circular FK
- Pipeline step types: `draft`, `waiting_review`, `in_review`, `ai_review`, `format_check`, `reference_check`, `review_done`, `done`
- `papers.status` CHECK constraint deferred until pipeline routes are implemented

---

## API Design

Router prefix: `/paper-analysis`

### Analysis runs

```
POST /papers/{paper_id}/analysis/run
     body: { venue_id, run_format_check=true, run_reference_check=true }
     → triggers parse + selected checks, stores result in analysis_runs
     → returns AnalysisRunOut

POST /papers/{paper_id}/analysis/run-format-check
     body: { venue_id }
     → triggers format check only (for pipeline step automation)

POST /papers/{paper_id}/analysis/run-reference-check
     body: { venue_id }
     → triggers reference check only (for pipeline step automation)

GET  /papers/{paper_id}/analysis
     → list all runs for a paper (newest first)

GET  /papers/{paper_id}/analysis/latest
     → most recent run with full report

GET  /analysis/{run_id}
     → specific run by id

GET  /analysis/{run_id}/format-report
     → format report from a specific run

GET  /analysis/{run_id}/reference-report
     → reference report from a specific run
```

### Venues

```
GET    /venues               list all active venues
POST   /venues               create venue (with template_id)
GET    /venues/{id}          venue + format_spec + reference_spec
PUT    /venues/{id}/format-spec
PUT    /venues/{id}/reference-spec
```

### Templates

```
GET    /templates            list templates
POST   /templates            register template (name, git_url)
```

### Citation Styles

```
GET    /citation-styles               list all citation styles (with bib_names)
POST   /citation-styles               create citation style (name, slug, bib_names[])
GET    /citation-styles/{id}          get single style with bib_names
```

### Conversion jobs

```
POST /papers/{paper_id}/convert
     body: { source_venue_id, target_venue_id, target_template_id }
     → runs PaperConverter.convert(); stores review_tex + result in conversion_jobs
     → returns ConversionJobOut (output_tex included; output_url null until git push is built)

POST /papers/{paper_id}/anonymize
     body: { venue_id }
     → runs PaperConverter.anonymize(); same storage pattern
     → returns ConversionJobOut

GET  /papers/{paper_id}/conversions
     → list all conversion jobs for a paper (newest first)

GET  /conversions/{job_id}
     → specific job with output_tex, similarity_score, attempts, errors
```

---

## Parser Entry Point

```python
PaperParser.parse(paper_id, project, venue_profile, lab_profile=None) → ParseResult
```

- `paper_id`: comes from frontend (never generated here)
- `project`: `OverleafProject` — loaded via `GitProjectLoader` from Overleaf Git URL
- `venue_profile`: `VenueProfile` — loaded from DB by route handler
- Returns `ParseResult` containing `Paper` + list of `ParsingIssue`

---

## Checker Entry Points

```python
FormatChecker.check(paper, venue_profile) → FormatReport
ReferenceChecker.run_check(paper, venue_profile) → ReferenceReport
```

Both are stateless — all context passed via arguments.

---

## CrossRef Enricher

Runs inside `PaperParser` after `ReferenceParser`, gated on `venue_profile.reference_spec.verify_via_crossref = True`.

- Tries Semantic Scholar first, falls back to CrossRef
- Only fills `\bibitem` references where DOI was the only extracted field
- Never touches `.bib` file references

---

## Coding Conventions

- Python 3.12+
- `@dataclass(slots=True)` on all domain models
- `from __future__ import annotations` at top of every file
- Return `ParsedField` not raw values for anything with extraction uncertainty
- Rules must be stateless — all context via `CheckContext(paper, venue_profile)`
- Never hardcode venue/section names — read from `VenueProfile`
- Do NOT put validation logic in parsers
- Do NOT put parsing logic in rules
- `start_line` / `end_line` must be propagated through all violations for Playwright comment mapping
