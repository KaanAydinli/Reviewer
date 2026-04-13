from __future__ import annotations

from backend.app.paper_analysis.format_checker.format_checker import FormatChecker
from backend.app.paper_analysis.models.metadata import PaperMetadata
from backend.app.paper_analysis.models.paper import Paper
from backend.app.paper_analysis.models.paper_format import PaperFormat
from backend.app.paper_analysis.models.parsed_field import ParsedField
from backend.app.paper_analysis.models.profiles import VenueProfile
from backend.app.paper_analysis.models.section import Section
from backend.app.paper_analysis.models.specs import CitationStyle, FormatSpec, ReferenceSpec


def make_section(title: str, *, order: int = 0) -> Section:
    return Section(
        id=f"s-{order}-{title}",
        title=ParsedField(value=title, confidence=1.0),
        order=order,
    )


def make_compliant_paper() -> Paper:
    return Paper(
        id="p1",
        source_project_name="test",
        metadata=PaperMetadata(
            page_count=ParsedField(value=6, confidence=1.0),
            front_matter_word_count=ParsedField(value=100, confidence=1.0),
            front_matter_footnote_word_count=ParsedField(value=0, confidence=1.0),
            body_word_count=ParsedField(value=4200, confidence=1.0),
            body_footnote_word_count=ParsedField(value=0, confidence=1.0),
            abstract_word_count=ParsedField(value=300, confidence=1.0),
            abstract_footnote_word_count=ParsedField(value=0, confidence=1.0),
            references_word_count=ParsedField(value=0, confidence=1.0),
            references_footnote_word_count=ParsedField(value=0, confidence=1.0),
            appendix_word_count=ParsedField(value=0, confidence=1.0),
            appendix_footnote_word_count=ParsedField(value=0, confidence=1.0),
            footnote_word_count=ParsedField(value=0, confidence=1.0),
            word_count=ParsedField(value=4600, confidence=1.0),
            citation_style=ParsedField(value="IEEEtran", confidence=1.0),
        ),
        sections=ParsedField(
            value=[
                make_section("Abstract", order=0),
                make_section("Introduction", order=1),
                make_section("Conclusion", order=2),
            ],
            confidence=1.0,
        ),
        paper_format=PaperFormat(
            document_class=ParsedField(value="IEEEtran", confidence=1.0),
            class_options=ParsedField(value=["conference"], confidence=1.0),
            packages=ParsedField(value=["graphicx"], confidence=1.0),
        ),
    )


def make_compliant_venue() -> VenueProfile:
    return VenueProfile(
        id="test",
        format_spec=FormatSpec(
            id="f",
            style_id="generic",
            required_document_class="IEEEtran",
            required_class_options=["conference"],
            allowed_class_options=["conference"],
            required_packages=["graphicx"],
            required_font_size_pt=10,
            required_column_count=2,
            required_paper_size="letterpaper",
            max_pages=8,
            max_words=5000,
            required_sections=["abstract", "introduction", "conclusion"],
            section_order=["abstract", "introduction", "conclusion"],
        ),
        reference_spec=ReferenceSpec(
            id="r",
            accepted_styles=[
                CitationStyle(id="ieee", name="IEEE", bibliography_names=["IEEEtran"])
            ],
        ),
    )


def test_run_check_returns_compliant_report_for_clean_paper() -> None:
    checker = FormatChecker()
    paper = make_compliant_paper()
    venue = make_compliant_venue()

    report = checker.run_check(paper, venue)

    assert report.is_compliant is True
    assert report.total_rules_checked == 7
    assert report.passed_rules_count == 7
    assert report.failed_rules_count == 0
    assert report.violations == []
    assert report.summary == "7/7 rules passed — compliant."


def test_run_check_marks_warning_only_report_as_non_compliant() -> None:
    checker = FormatChecker()
    paper = make_compliant_paper()
    venue = make_compliant_venue()

    paper.paper_format.class_options = ParsedField(
        value=["conference", "draftcls"],
        confidence=1.0,
    )

    report = checker.run_check(paper, venue)

    assert report.is_compliant is False
    assert report.total_rules_checked == 7
    assert report.passed_rules_count == 7
    assert report.failed_rules_count == 0
    assert len(report.violations) == 1
    assert report.violations[0].message == (
        "Document class option 'draftcls' is not explicitly allowed by the venue."
    )
    assert report.summary == "7/7 rules passed — non-compliant."


def test_run_check_counts_error_rule_as_failed() -> None:
    checker = FormatChecker()
    paper = make_compliant_paper()
    venue = make_compliant_venue()

    paper.paper_format.document_class = ParsedField(value="article", confidence=1.0)

    report = checker.run_check(paper, venue)

    assert report.is_compliant is False
    assert report.total_rules_checked == 7
    assert report.passed_rules_count == 6
    assert report.failed_rules_count == 1
    assert any(
        violation.message == "Document class 'article' does not match required 'IEEEtran'."
        for violation in report.violations
    )
    assert report.summary == "6/7 rules passed — non-compliant."
