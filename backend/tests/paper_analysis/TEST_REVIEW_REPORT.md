# Paper Analysis Test And Fixture Review

Date: 2026-04-13

## Scope

Reviewed the `backend/tests/paper_analysis` suite, including:

- unit tests
- integration tests
- manual CrossRef smoke scripts
- fixture inventory under `backend/tests/paper_analysis/fixtures`

Validation run:

```bash
PYTHONPATH=. pytest backend/tests/paper_analysis/unit backend/tests/paper_analysis/integration -q
```

Observed result:

- 425 passed
- 1 skipped

Important note:

- This issue was fixed after the initial review by updating [backend/tests/conftest.py](/Users/demirkandemir/Desktop/Team13/backend/tests/conftest.py:1) to add both the repo root and backend root to `sys.path`.

## Overall Assessment

The suite is broad and fast. It covers parser layers, reference checking rules, format checking rules, fixture-driven integrations, and a guarded real-LaTeX page-count path.

The main issues are not widespread correctness failures in the existing assertions. The bigger risks are:

- test execution friction caused by import-path setup
- drift between fixture documentation and actual tested behavior
- a small number of dead or undocumented fixtures
- some integration assertions that are too coarse to pin exact rule behavior

## Findings

### 1. Collection was broken from the default repo-root pytest invocation

Severity: Resolved

Evidence:

- the original `backend/tests/conftest.py` only added `/.../backend` to `sys.path`, which supports `app...` imports but not `backend.app...`
- after updating [backend/tests/conftest.py](/Users/demirkandemir/Desktop/Team13/backend/tests/conftest.py:1), plain `pytest backend/tests/paper_analysis -q` passed from repo root

Impact:

- previously, local developers and CI could get a false red before any tests actually ran
- that failure mode is now removed for this suite

Resolution:

- keep [backend/tests/conftest.py](/Users/demirkandemir/Desktop/Team13/backend/tests/conftest.py:1) as the single import-path normalizer for backend tests
- avoid reintroducing assumptions that only one of `app...` or `backend.app...` import styles exists

### 2. `FIXTURES.md` contradicts the actual loader test expectations

Severity: Medium

Evidence:

- [backend/tests/paper_analysis/fixtures/FIXTURES.md](/Users/demirkandemir/Desktop/Team13/backend/tests/paper_analysis/fixtures/FIXTURES.md:21) says `no_main_tex` should return `success=False`
- [backend/tests/paper_analysis/unit/test_project_loader.py](/Users/demirkandemir/Desktop/Team13/backend/tests/paper_analysis/unit/test_project_loader.py:71) expects `success is True` with a warning
- [backend/tests/paper_analysis/fixtures/FIXTURES.md](/Users/demirkandemir/Desktop/Team13/backend/tests/paper_analysis/fixtures/FIXTURES.md:25) says `multiple_main_tex` should warn, return candidates, and pick `main.tex` by convention
- [backend/tests/paper_analysis/unit/test_project_loader.py](/Users/demirkandemir/Desktop/Team13/backend/tests/paper_analysis/unit/test_project_loader.py:65) expects `success is False` when auto-detecting among multiple mains

Impact:

- the fixture reference document cannot currently be trusted as the behavioral contract
- future contributors can update code or tests toward the wrong target

Recommendation:

- update `FIXTURES.md` to match the tested behavior, or adjust the tests if the documented behavior is the intended one
- treat fixture docs as executable-contract documentation, not a loose note

### 3. There were dead or undocumented fixtures in the tree

Severity: Resolved

Evidence:

- `bib_edge_fields` is now a real `.bib` fixture with parser coverage
- `raw_inline_references` now has explicit negative-path parser coverage
- `rc_bibitem_structured` now has reference-checker integration coverage
- all three are now documented in [backend/tests/paper_analysis/fixtures/FIXTURES.md](/Users/demirkandemir/Desktop/Team13/backend/tests/paper_analysis/fixtures/FIXTURES.md:1)

Impact:

- the fixture corpus is now more honest and easier to maintain
- these cases now contribute actual regression value instead of acting as placeholders

Resolution:

- keep the new tests aligned with the documented purpose of each fixture
- avoid adding placeholder fixture directories without a matching test or catalog entry

### 4. Some integration assertions are too weak to catch rule regressions precisely

Severity: Medium

Evidence:

- [backend/tests/paper_analysis/integration/test_reference_checker_integration.py](/Users/demirkandemir/Desktop/Team13/backend/tests/paper_analysis/integration/test_reference_checker_integration.py:110) only checks `len(errors) >= 1` for `rc_bibitem_missing_key`
- [backend/tests/paper_analysis/integration/test_reference_checker_integration.py](/Users/demirkandemir/Desktop/Team13/backend/tests/paper_analysis/integration/test_reference_checker_integration.py:117) checks `len(errors) >= 3` rather than the exact missing-key set
- [backend/tests/paper_analysis/integration/test_reference_checker_integration.py](/Users/demirkandemir/Desktop/Team13/backend/tests/paper_analysis/integration/test_reference_checker_integration.py:126) and [line 138](/Users/demirkandemir/Desktop/Team13/backend/tests/paper_analysis/integration/test_reference_checker_integration.py:138) only verify non-compliance plus at least one error for ordering failures

Impact:

- the tests can stay green even if the wrong rule fires, if duplicate violations are emitted, or if message targeting drifts
- this reduces the value of the integration layer as a regression detector

Recommendation:

- assert rule identifiers when available
- assert the exact referenced citation keys or exact violation counts for fixture-driven cases
- reserve `>=` checks for intentionally non-deterministic outputs only

### 5. The only real page-count end-to-end test was skipped by default

Severity: Resolved

Evidence:

- [backend/tests/paper_analysis/unit/test_paper_parser_integration.py](/Users/demirkandemir/Desktop/Team13/backend/tests/paper_analysis/unit/test_paper_parser_integration.py:422) still gates the real LaTeX page-count path behind `PAPER_ANALYSIS_RUN_REAL_LATEX_TESTS=1`
- the canonical command is now:

```bash
PAPER_ANALYSIS_RUN_REAL_LATEX_TESTS=1 pytest backend/tests/paper_analysis/unit/test_paper_parser_integration.py -k real_multi_page_count_from_fixture -q
```

- [`.github/workflows/ci.yml`](/Users/demirkandemir/Desktop/Team13/.github/workflows/ci.yml:1) now runs that exact test path in a dedicated `paper-analysis-page-count` job on the weekly schedule and on manual workflow dispatch

Impact:

- the default suite remains fast
- the real `tectonic` plus PDF extraction path now has a periodic CI backstop

Resolution:

- keep the guard for normal local and CI runs
- use the command above for local verification when touching page-count logic
- rely on the dedicated scheduled CI job for periodic dependency-backed coverage

## Strengths

- excellent breadth across parser stages
- fixture-driven design is readable and mostly intentional
- tests are fast enough to run frequently
- rule-level coverage is strong for both reference checking and format checking
- multi-file and nested project structures are covered
- many parsing edge cases are represented, including comments, nested braces, optional bibitem labels, citation variants, and metadata fallbacks

## Recommended Next Steps

1. Keep the dedicated page-count CI job healthy if the LaTeX toolchain or Ubuntu package availability changes.
