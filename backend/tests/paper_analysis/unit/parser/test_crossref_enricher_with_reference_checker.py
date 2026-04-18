"""
Verifies that enriched \bibitem references flow correctly into ReferenceChecker.

Scenario: a paper has two \bibitem entries with DOI only (no title/year/authors).
After enrichment, ReferenceListOrderRule for AUTHOR_YEAR can check surname ordering
— which it couldn't do before (no authors → skipped with WARNING).
"""
from __future__ import annotations

from unittest.mock import patch

import pytest

from backend.app.paper_analysis.models.authors import ReferenceAuthor
from backend.app.paper_analysis.models.citation import Citation
from backend.app.paper_analysis.models.enums import CitationOrdering, ReferenceSource, Severity
from backend.app.paper_analysis.models.paper import Paper
from backend.app.paper_analysis.models.parsed_field import ParsedField
from backend.app.paper_analysis.models.profiles import VenueProfile
from backend.app.paper_analysis.models.reference import Reference
from backend.app.paper_analysis.models.specs import FormatSpec, ReferenceSpec
from backend.app.paper_analysis.parser.crossref_enricher import CrossRefEnricher
from backend.app.paper_analysis.reference_checker.reference_checker import ReferenceChecker


# ------------------------------------------------------------------ helpers

def make_venue(ordering: CitationOrdering = CitationOrdering.AUTHOR_YEAR) -> VenueProfile:
    return VenueProfile(
        id="test",
        format_spec=FormatSpec(id="f", style_id="generic"),
        reference_spec=ReferenceSpec(id="r", citation_ordering=ordering),
    )


def doi_only_bibitem(key: str, doi: str) -> Reference:
    ref = Reference(citation_key=key, source=ReferenceSource.BIBITEM)
    ref.doi = ParsedField(value=doi, confidence=0.95)
    return ref


def make_paper(references: list[Reference], cited_keys: list[str]) -> Paper:
    paper = Paper(id="p1", source_project_name="test")
    paper.references = ParsedField(value=references, confidence=1.0)
    paper.citations = ParsedField(
        value=[Citation(key=k, location=i + 1) for i, k in enumerate(cited_keys)],
        confidence=1.0,
    )
    paper.metadata.citation_style = ParsedField(value="apalike", confidence=1.0)
    return paper


def ss_record(surname: str, given: str) -> dict:
    return {
        "title": f"Paper by {surname}",
        "year": 2020,
        "authors": [{"name": f"{given} {surname}"}],
        "venue": "Some Journal",
    }


# ================================================================== tests

def test_without_enrichment_author_year_warns_no_authors() -> None:
    """Before enrichment: no authors → ReferenceListOrderRule emits WARNING, not ERROR."""
    refs = [doi_only_bibitem("jones2021", "10.1/j"), doi_only_bibitem("smith2020", "10.1/s")]
    paper = make_paper(refs, ["jones2021", "smith2020"])
    venue = make_venue(CitationOrdering.AUTHOR_YEAR)

    report = ReferenceChecker().run_check(paper, venue)

    warnings = [v for v in report.violations if v.severity == Severity.WARNING]
    assert any("could not be checked" in v.message for v in warnings)
    # No ERROR for ordering since surnames are unknown
    errors = [v for v in report.violations if v.severity == Severity.ERROR]
    assert not any("alphabetical" in v.message for v in errors)


def test_after_enrichment_correct_alphabetical_order_passes() -> None:
    """After enrichment: Jones before Smith → alphabetical → compliant."""
    refs = [doi_only_bibitem("jones2021", "10.1/j"), doi_only_bibitem("smith2020", "10.1/s")]
    paper = make_paper(refs, ["jones2021", "smith2020"])
    venue = make_venue(CitationOrdering.AUTHOR_YEAR)

    # Enrich: jones2021 → Jones, smith2020 → Smith (already alphabetical)
    side_effects = [ss_record("Jones", "Alice"), ss_record("Smith", "John")]
    with patch.object(CrossRefEnricher, "_fetch_semantic_scholar", side_effect=side_effects):
        CrossRefEnricher().enrich(refs)

    report = ReferenceChecker().run_check(paper, venue)

    assert report.is_compliant
    errors = [v for v in report.violations if v.severity == Severity.ERROR]
    assert not any("alphabetical" in v.message for v in errors)


def test_after_enrichment_wrong_alphabetical_order_fails() -> None:
    """After enrichment: Smith before Jones → NOT alphabetical → ERROR."""
    # Bibliography order: smith first, jones second — wrong for AUTHOR_YEAR
    refs = [doi_only_bibitem("smith2020", "10.1/s"), doi_only_bibitem("jones2021", "10.1/j")]
    paper = make_paper(refs, ["smith2020", "jones2021"])
    venue = make_venue(CitationOrdering.AUTHOR_YEAR)

    side_effects = [ss_record("Smith", "John"), ss_record("Jones", "Alice")]
    with patch.object(CrossRefEnricher, "_fetch_semantic_scholar", side_effect=side_effects):
        CrossRefEnricher().enrich(refs)

    report = ReferenceChecker().run_check(paper, venue)

    assert not report.is_compliant
    errors = [v for v in report.violations if v.severity == Severity.ERROR]
    assert any("alphabetical" in v.message for v in errors)


def test_enrichment_issues_are_info_not_violations() -> None:
    """Enrichment ParsingIssues are separate from ReferenceReport violations."""
    refs = [doi_only_bibitem("jones2021", "10.1/j")]
    paper = make_paper(refs, ["jones2021"])
    venue = make_venue(CitationOrdering.NONE)

    side_effects = [ss_record("Jones", "Alice")]
    with patch.object(CrossRefEnricher, "_fetch_semantic_scholar", side_effect=side_effects):
        enrich_issues = CrossRefEnricher().enrich(refs)

    report = ReferenceChecker().run_check(paper, venue)

    # Enrichment issues are ParsingIssue, not Violation — they don't appear in report
    assert all(v.severity != Severity.INFO or "enriched" not in v.message
               for v in report.violations)
    # The enrichment issue IS in the parsing issues list
    assert len(enrich_issues) == 1
    assert enrich_issues[0].severity == Severity.INFO
