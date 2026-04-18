# Roadmap — Next Modules to Build

What's complete vs what's next, in priority order.

---

## Status Snapshot

| Module | Status |
|---|---|
| `LatexParser` | COMPLETE |
| `MetadataParser` | COMPLETE |
| `SectionParser` | COMPLETE |
| `ReferenceParser` | COMPLETE |
| `CitationParser` | COMPLETE |
| `FormatParser` | COMPLETE |
| `CrossRefEnricher` | COMPLETE |
| `LatexCompiler` | COMPLETE |
| `ReferenceChecker` + all rules | COMPLETE |
| `FormatChecker` + all 7 rules | COMPLETE |
| `TemplateSpecExtractor` | COMPLETE |

---

## Module 1 — Git / Overleaf Project Loader

**Branch:** `feature/git-project-loader`

**What:** Allow the system to fetch a LaTeX project from a Git remote (Overleaf Git sync URL or GitHub repo) instead of only from a local path or uploaded zip.

**Why now:** The frontend testUI branches depend on paper downloading being in place. This is the backend side of that.

**Inputs:** Git remote URL + optional branch name + optional auth token

**Outputs:** `OverleafProject` — same shape as what `ProjectLoader` already produces, so the rest of the pipeline is unchanged

**Key decisions to make before building:**
- Overleaf Git only, or also GitHub?
- Clone to a temp directory and delete after parsing, or keep a local cache?
- Auth: personal access token passed at request time vs stored per-user in DB?

**Files to create:**
- `parser/git_project_loader.py` — `GitProjectLoader`
- Tests against a fixture bare Git repo

---

## Module 2 — Auto Venue Generation

**Branch:** `feature/auto-venue-generation`

**What:** Given a venue name (e.g. "NeurIPS 2024"), automatically:
1. Find the official LaTeX template (from a known source or user-supplied URL)
2. Run `TemplateSpecExtractor` on it
3. Return a `SpecDraft` for a human to review and save to DB

**Why now:** `TemplateSpecExtractor` is already built — this module is the layer that drives it end-to-end and exposes it via an API endpoint.

**Inputs:** Venue name / template URL

**Outputs:** `SpecDraft` (partial `FormatSpec` + list of unresolvable fields)

**Files to create:**
- `parser/venue_template_fetcher.py` — fetches template `.tex` from a URL or known registry
- `routes/venue_routes.py` — POST `/venues/generate-spec` endpoint
- A small static registry mapping known venue names → template URLs (seeded manually, grown over time)

---

## Module 3 — API Layer (Routes)

**Branch:** `feature/api-routes`

**What:** Wire the full parse + check pipeline to FastAPI endpoints so the frontend can call it.

**Endpoints needed:**

| Method | Path | Input | Output |
|---|---|---|---|
| `POST` | `/papers/analyse` | Git URL or project zip + venue id | `FormatReport` + `ReferenceReport` |
| `POST` | `/venues/generate-spec` | Template URL | `SpecDraft` |
| `GET` | `/venues/{id}` | venue id | `VenueProfile` |
| `POST` | `/venues/{id}` | `SpecDraft` (confirmed) | saved `VenueProfile` |

**Depends on:** Modules 1 + 2 being complete

---

## Module 4 — Frontend Integration

**Branch:** `feature/frontend-paper-analysis`  (or wire into existing testUI branches)

**What:** Connect the Next.js frontend to the API layer above.

**Key pages / flows:**
- Upload paper (zip or Git URL) → select venue → run analysis → show report
- Venue admin: paste template URL → review auto-generated spec → confirm + save

**Depends on:** Module 3 (API layer) being complete and merged

---

## Order of Work

```
Module 1 (Git Loader)
      ↓
Module 2 (Auto Venue)
      ↓
Module 3 (API Routes)       ← merge testUI branches here
      ↓
Module 4 (Frontend)
```

Each module is a self-contained PR. Backend modules can be built and tested independently of the frontend.
