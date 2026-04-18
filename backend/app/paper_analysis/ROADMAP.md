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
| `GitProjectLoader` | COMPLETE |

---

## Module 1 — Paper Converter

**Branch:** `feature/paper-converter`

**What:** Convert a user's LaTeX paper from one venue format to another (e.g. ACM → IEEE).
The converter takes the parsed `Paper` + a target `VenueProfile` and rewrites the `.tex` files
to conform to the target venue's `FormatSpec` — document class, options, packages, citation style,
section structure.

**Inputs:** `Paper` (already parsed via `GitProjectLoader`) + target `VenueProfile`

**Outputs:** `ConvertedPaper` — the rewritten `.tex` file(s)

**Delivery options (user picks one):**
- **Push to same project** — adds the converted file (e.g. `main_ieee.tex`) to the user's existing
  Overleaf project via `git push`
- **Open in Overleaf link** — hosts the converted file temporarily and generates a
  `https://www.overleaf.com/docs?snip_uri=<url>` link that opens a brand new Overleaf project

**Conversion approach:**
1. LLM receives: source `.tex` + source `VenueProfile` + target `VenueProfile`
2. LLM rewrites the paper to match the target venue
3. **Validation pass 1** — compile the LLM output with tectonic; reject and retry if it fails
4. **Validation pass 2** — second LLM reviews the conversion for correctness and consistency
5. If both pass → return `ConvertedPaper`

**Key decisions to make before building:**
- Which LLM provider? (Direct Claude API or OpenAI — NOT the port 2500 AI agent service)
- Retry strategy if tectonic compilation fails — how many attempts?
- How long to host the converted file for the "Open in Overleaf" link?

**Files to create:**
- `paper_converter/paper_converter.py` — `PaperConverter` orchestrator
- `paper_converter/llm_rewriter.py` — LLM call + prompt builder
- `paper_converter/converter_validator.py` — tectonic + second LLM validation
- `paper_converter/output_delivery.py` — `GitPusher` + `OverleafLinkGenerator`
- `paper_converter/models.py` — `ConvertedPaper`, `ConversionResult`
- Tests

---

## Module 2 — Auto Venue Spec Population

**Branch:** `feature/venue-spec-population`

**What:** Given a venue's official LaTeX template URL, use an LLM to intelligently populate
a `FormatSpec` draft — including fields that `TemplateSpecExtractor` cannot get
(required_sections, max_pages, max_words, forbidden options).

**Flow:**
1. Fetch the template `.tex` from the provided URL
2. Build a prompt: template content + `FormatSpec` field descriptions
3. LLM fills in all `FormatSpec` fields it can infer
4. Second LLM validates the output for consistency
5. Return `SpecDraft` for human review before saving to DB

**Differs from `TemplateSpecExtractor`:** Uses LLM reasoning instead of regex — can extract
intent and constraints that are not machine-readable from syntax alone.

**Files to create:**
- `venue_spec/venue_template_fetcher.py` — fetches `.tex` from URL
- `venue_spec/spec_populator.py` — LLM prompt builder + caller
- `venue_spec/spec_validator.py` — second LLM validation pass
- Tests

---

## Module 3 — API Layer (Routes)

**Branch:** `feature/api-routes`

**What:** Wire the full pipeline to FastAPI endpoints so the frontend can call it.

**Endpoints needed:**

| Method | Path | Input | Output |
|---|---|---|---|
| `POST` | `/papers/analyse` | Overleaf Git URL + venue id | `FormatReport` + `ReferenceReport` |
| `POST` | `/papers/convert` | Overleaf Git URL + target venue id | `ConversionResult` |
| `POST` | `/venues/populate-spec` | Template URL | `SpecDraft` |
| `GET` | `/venues/{id}` | venue id | `VenueProfile` |
| `POST` | `/venues/{id}` | `SpecDraft` (confirmed) | saved `VenueProfile` |

**Depends on:** Modules 1 + 2 being complete

---

## Module 4 — Frontend Integration

**Branch:** `feature/frontend-paper-analysis`

**What:** Connect the Next.js frontend to the API layer.

**Key flows:**
- Paste Overleaf Git URL → select venue → run analysis → show report
- Convert paper → pick target venue → choose delivery (push or Open in Overleaf link)
- Venue admin: paste template URL → review LLM-populated spec → confirm + save

**Depends on:** Module 3 being complete and merged

---

## Order of Work

```
Module 1 (Paper Converter)
      ↓
Module 2 (Auto Venue Spec Population)
      ↓
Module 3 (API Routes)       ← merge testUI branches here
      ↓
Module 4 (Frontend)
```

Each module is a self-contained PR. Backend modules can be built and tested independently of the frontend.
