from __future__ import annotations

from unittest.mock import patch

import pytest

from backend.app.paper_analysis.models.authors import ReferenceAuthor
from backend.app.paper_analysis.models.enums import ReferenceSource, Severity
from backend.app.paper_analysis.models.parsed_field import ParsedField
from backend.app.paper_analysis.models.reference import Reference
from backend.app.paper_analysis.parser.crossref_enricher import CrossRefEnricher


# ------------------------------------------------------------------ helpers

def doi_only_bibitem(key: str, doi: str) -> Reference:
    """A \bibitem where the regex found only a DOI — all other fields are None."""
    ref = Reference(citation_key=key, source=ReferenceSource.BIBITEM)
    ref.doi = ParsedField(value=doi, confidence=0.95)
    return ref


def bibitem_with_title(key: str, doi: str) -> Reference:
    """A \bibitem where title was also extracted — enricher should skip."""
    ref = Reference(citation_key=key, source=ReferenceSource.BIBITEM)
    ref.doi = ParsedField(value=doi, confidence=0.95)
    ref.title = ParsedField(value="Some Title", confidence=0.65)
    return ref


def bib_file_ref(key: str, doi: str) -> Reference:
    """A .bib file reference — enricher should never touch these."""
    ref = Reference(citation_key=key, source=ReferenceSource.BIB_FILE)
    ref.doi = ParsedField(value=doi, confidence=1.0)
    return ref


def semantic_scholar_record(title: str, year: int, authors: list[str], venue: str) -> dict:
    return {
        "title": title,
        "year": year,
        "authors": [{"name": a} for a in authors],
        "venue": venue,
    }


def crossref_record(title: str, year: int, authors: list[dict], venue: str) -> dict:
    return {
        "title": [title],
        "published": {"date-parts": [[year]]},
        "author": authors,
        "container-title": [venue],
    }


@pytest.fixture
def enricher() -> CrossRefEnricher:
    return CrossRefEnricher()


# ================================================================== gate conditions

def test_skips_bib_file_references(enricher) -> None:
    ref = bib_file_ref("smith2020", "10.1234/abc")
    issues = enricher.enrich([ref])
    assert issues == []
    assert ref.title.value is None  # untouched


def test_skips_bibitem_with_no_doi(enricher) -> None:
    ref = Reference(citation_key="smith2020", source=ReferenceSource.BIBITEM)
    issues = enricher.enrich([ref])
    assert issues == []


def test_skips_bibitem_when_title_already_present(enricher) -> None:
    ref = bibitem_with_title("smith2020", "10.1234/abc")
    issues = enricher.enrich([ref])
    assert issues == []
    assert ref.title.value == "Some Title"  # not overwritten


def test_skips_bibitem_when_year_already_present(enricher) -> None:
    ref = doi_only_bibitem("smith2020", "10.1234/abc")
    ref.year = ParsedField(value=2020, confidence=0.7)
    issues = enricher.enrich([ref])
    assert issues == []


def test_skips_bibitem_when_authors_already_present(enricher) -> None:
    ref = doi_only_bibitem("smith2020", "10.1234/abc")
    ref.authors = ParsedField(value=[ReferenceAuthor(surname="Smith")], confidence=0.5)
    issues = enricher.enrich([ref])
    assert issues == []


# ================================================================== semantic scholar enrichment

def test_enriches_from_semantic_scholar(enricher) -> None:
    ref = doi_only_bibitem("smith2020", "10.1234/abc")
    record = semantic_scholar_record("A Great Paper", 2020, ["John Smith", "Alice Jones"], "IEEE")

    with patch.object(enricher, "_fetch_semantic_scholar", return_value=record):
        issues = enricher.enrich([ref])

    assert ref.title.value == "A Great Paper"
    assert ref.year.value == 2020
    assert len(ref.authors.value) == 2
    assert ref.authors.value[0].surname == "Smith"
    assert ref.venue.value == "IEEE"


def test_enriched_fields_have_correct_confidence(enricher) -> None:
    ref = doi_only_bibitem("smith2020", "10.1234/abc")
    record = semantic_scholar_record("A Paper", 2020, ["John Smith"], "IEEE")

    with patch.object(enricher, "_fetch_semantic_scholar", return_value=record):
        enricher.enrich([ref])

    assert ref.title.confidence == 0.85
    assert ref.year.confidence == 0.85
    assert ref.authors.confidence == 0.85
    assert ref.venue.confidence == 0.85


def test_enriched_fields_have_source_tag(enricher) -> None:
    ref = doi_only_bibitem("smith2020", "10.1234/abc")
    record = semantic_scholar_record("A Paper", 2020, ["John Smith"], "IEEE")

    with patch.object(enricher, "_fetch_semantic_scholar", return_value=record):
        enricher.enrich([ref])

    assert ref.title.raw_segment == "enriched:semantic_scholar"
    assert ref.authors.raw_segment == "enriched:semantic_scholar"


def test_info_issue_lists_filled_fields(enricher) -> None:
    ref = doi_only_bibitem("smith2020", "10.1234/abc")
    record = semantic_scholar_record("A Paper", 2020, ["John Smith"], "IEEE")

    with patch.object(enricher, "_fetch_semantic_scholar", return_value=record):
        issues = enricher.enrich([ref])

    assert len(issues) == 1
    assert issues[0].severity == Severity.INFO
    assert "title" in issues[0].message
    assert "year" in issues[0].message
    assert "authors" in issues[0].message
    assert issues[0].id == "smith2020"
    assert issues[0].source == "CrossRefEnricher"


# ================================================================== crossref fallback

def test_falls_back_to_crossref_when_semantic_scholar_fails(enricher) -> None:
    ref = doi_only_bibitem("smith2020", "10.1234/abc")
    record = crossref_record(
        "A CrossRef Paper", 2021,
        [{"family": "Brown", "given": "Bob"}],
        "Nature",
    )

    with patch.object(enricher, "_fetch_semantic_scholar", return_value=None), \
         patch.object(enricher, "_fetch_crossref", return_value=record):
        issues = enricher.enrich([ref])

    assert ref.title.value == "A CrossRef Paper"
    assert ref.year.value == 2021
    assert ref.authors.value[0].surname == "Brown"
    assert ref.venue.value == "Nature"
    assert ref.title.raw_segment == "enriched:crossref"


def test_warning_when_both_apis_fail(enricher) -> None:
    ref = doi_only_bibitem("smith2020", "10.9999/bad")

    with patch.object(enricher, "_fetch_semantic_scholar", return_value=None), \
         patch.object(enricher, "_fetch_crossref", return_value=None):
        issues = enricher.enrich([ref])

    assert len(issues) == 1
    assert issues[0].severity == Severity.WARNING
    assert "smith2020" in issues[0].message
    assert ref.title.value is None  # nothing filled


# ================================================================== multiple references

def test_enriches_multiple_doi_only_bibitems(enricher) -> None:
    refs = [
        doi_only_bibitem("r1", "10.1/a"),
        doi_only_bibitem("r2", "10.1/b"),
    ]
    records = [
        semantic_scholar_record("Paper A", 2020, ["Smith, J"], "IEEE"),
        semantic_scholar_record("Paper B", 2021, ["Jones, A"], "ACM"),
    ]

    with patch.object(enricher, "_fetch_semantic_scholar", side_effect=records):
        issues = enricher.enrich(refs)

    assert refs[0].title.value == "Paper A"
    assert refs[1].title.value == "Paper B"
    assert len(issues) == 2
    assert all(i.severity == Severity.INFO for i in issues)


def test_no_issue_emitted_when_api_returns_empty_fields(enricher) -> None:
    ref = doi_only_bibitem("smith2020", "10.1234/abc")
    # API returned a record but all fields are empty/None
    record = {"title": None, "year": None, "authors": [], "venue": None}

    with patch.object(enricher, "_fetch_semantic_scholar", return_value=record):
        issues = enricher.enrich([ref])

    assert issues == []
    assert ref.title.value is None
