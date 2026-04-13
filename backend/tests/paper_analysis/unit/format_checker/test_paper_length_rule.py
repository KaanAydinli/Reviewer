from __future__ import annotations

import pytest

from backend.app.paper_analysis.format_checker.rules.paper_length_rule import (
    PaperLengthRule,
)
from backend.app.paper_analysis.models.enums import Severity, WordCountTarget
from backend.app.paper_analysis.models.metadata import PaperMetadata
from backend.app.paper_analysis.models.paper import Paper
from backend.app.paper_analysis.models.parsed_field import ParsedField
from backend.app.paper_analysis.models.profiles import VenueProfile
from backend.app.paper_analysis.models.rules import CheckContext
from backend.app.paper_analysis.models.specs import FormatSpec, ReferenceSpec


def make_venue(
    *,
    min_pages: int | None = None,
    max_pages: int | None = None,
    min_words: int | None = None,
    max_words: int | None = None,
    word_count_target: WordCountTarget = WordCountTarget.BODY_PLUS_ABSTRACT,
    include_references_in_word_count: bool = False,
    include_appendices_in_word_count: bool = False,
    include_footnotes_in_word_count: bool = True,
) -> VenueProfile:
    return VenueProfile(
        id="test",
        format_spec=FormatSpec(
            id="f",
            style_id="generic",
            min_pages=min_pages,
            max_pages=max_pages,
            min_words=min_words,
            max_words=max_words,
            word_count_target=word_count_target,
            include_references_in_word_count=include_references_in_word_count,
            include_appendices_in_word_count=include_appendices_in_word_count,
            include_footnotes_in_word_count=include_footnotes_in_word_count,
        ),
        reference_spec=ReferenceSpec(id="r"),
    )


def make_paper(
    *,
    page_count: int | None = None,
    front_matter_word_count: int | None = 0,
    body_word_count: int | None = 0,
    abstract_word_count: int | None = 0,
    references_word_count: int | None = 0,
    appendix_word_count: int | None = 0,
    front_matter_footnote_word_count: int | None = 0,
    body_footnote_word_count: int | None = 0,
    abstract_footnote_word_count: int | None = 0,
    references_footnote_word_count: int | None = 0,
    appendix_footnote_word_count: int | None = 0,
    word_count: int | None = None,
) -> Paper:
    total_word_count = word_count
    if total_word_count is None:
        component_values = [
            front_matter_word_count,
            body_word_count,
            abstract_word_count,
            references_word_count,
            appendix_word_count,
            front_matter_footnote_word_count,
            body_footnote_word_count,
            abstract_footnote_word_count,
            references_footnote_word_count,
            appendix_footnote_word_count,
        ]
        total_word_count = None if any(value is None for value in component_values) else sum(component_values)

    return Paper(
        id="p1",
        source_project_name="test",
        metadata=PaperMetadata(
            page_count=ParsedField(
                value=page_count,
                confidence=1.0 if page_count is not None else 0.0,
            ),
            front_matter_word_count=ParsedField(
                value=front_matter_word_count,
                confidence=1.0 if front_matter_word_count is not None else 0.0,
            ),
            front_matter_footnote_word_count=ParsedField(
                value=front_matter_footnote_word_count,
                confidence=1.0 if front_matter_footnote_word_count is not None else 0.0,
            ),
            body_word_count=ParsedField(
                value=body_word_count,
                confidence=1.0 if body_word_count is not None else 0.0,
            ),
            body_footnote_word_count=ParsedField(
                value=body_footnote_word_count,
                confidence=1.0 if body_footnote_word_count is not None else 0.0,
            ),
            word_count=ParsedField(
                value=total_word_count,
                confidence=1.0 if total_word_count is not None else 0.0,
            ),
            abstract_word_count=ParsedField(
                value=abstract_word_count,
                confidence=1.0 if abstract_word_count is not None else 0.0,
            ),
            abstract_footnote_word_count=ParsedField(
                value=abstract_footnote_word_count,
                confidence=1.0 if abstract_footnote_word_count is not None else 0.0,
            ),
            references_word_count=ParsedField(
                value=references_word_count,
                confidence=1.0 if references_word_count is not None else 0.0,
            ),
            references_footnote_word_count=ParsedField(
                value=references_footnote_word_count,
                confidence=1.0 if references_footnote_word_count is not None else 0.0,
            ),
            appendix_word_count=ParsedField(
                value=appendix_word_count,
                confidence=1.0 if appendix_word_count is not None else 0.0,
            ),
            appendix_footnote_word_count=ParsedField(
                value=appendix_footnote_word_count,
                confidence=1.0 if appendix_footnote_word_count is not None else 0.0,
            ),
            footnote_word_count=ParsedField(
                value=None
                if any(
                    value is None
                    for value in [
                        front_matter_footnote_word_count,
                        body_footnote_word_count,
                        abstract_footnote_word_count,
                        references_footnote_word_count,
                        appendix_footnote_word_count,
                    ]
                )
                else (
                    (front_matter_footnote_word_count or 0)
                    + (body_footnote_word_count or 0)
                    + (abstract_footnote_word_count or 0)
                    + (references_footnote_word_count or 0)
                    + (appendix_footnote_word_count or 0)
                ),
                confidence=1.0,
            ),
        ),
    )


@pytest.fixture
def rule() -> PaperLengthRule:
    return PaperLengthRule()


def test_rule_id_is_class_name(rule: PaperLengthRule) -> None:
    assert rule.rule_id == "PaperLengthRule"


def test_passes_when_counts_are_within_limits(rule: PaperLengthRule) -> None:
    venue = make_venue(min_pages=4, max_pages=8, min_words=3000, max_words=5000)
    paper = make_paper(
        page_count=6,
        front_matter_word_count=100,
        body_word_count=4700,
        abstract_word_count=200,
    )

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_error_when_page_count_exceeds_limit(rule: PaperLengthRule) -> None:
    venue = make_venue(max_pages=8)
    paper = make_paper(page_count=9)

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    assert len(result.violations) == 1
    assert result.violations[0].severity == Severity.ERROR
    assert result.violations[0].message == (
        "Detected page count '9' exceeds maximum '8'."
    )


def test_error_when_page_count_is_below_minimum(rule: PaperLengthRule) -> None:
    venue = make_venue(min_pages=4)
    paper = make_paper(page_count=3)

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    assert len(result.violations) == 1
    assert result.violations[0].severity == Severity.ERROR
    assert result.violations[0].message == (
        "Detected page count '3' is below minimum '4'."
    )


def test_error_when_word_count_exceeds_limit(rule: PaperLengthRule) -> None:
    venue = make_venue(max_words=5000)
    paper = make_paper(
        front_matter_word_count=100,
        body_word_count=4700,
        abstract_word_count=201,
    )

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    assert len(result.violations) == 1
    assert result.violations[0].severity == Severity.ERROR
    assert result.violations[0].message == (
        "Detected word count '5001' exceeds maximum '5000'."
    )


def test_error_when_word_count_is_below_minimum(rule: PaperLengthRule) -> None:
    venue = make_venue(min_words=3000)
    paper = make_paper(
        front_matter_word_count=100,
        body_word_count=2500,
        abstract_word_count=200,
    )

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    assert len(result.violations) == 1
    assert result.violations[0].severity == Severity.ERROR
    assert result.violations[0].message == (
        "Detected word count '2800' is below minimum '3000'."
    )


def test_warning_when_required_page_count_cannot_be_determined(
    rule: PaperLengthRule,
) -> None:
    venue = make_venue(min_pages=4, max_pages=8)
    paper = make_paper(page_count=None)

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert len(result.violations) == 1
    assert result.violations[0].severity == Severity.WARNING
    assert result.violations[0].message == "Required page count could not be determined."


def test_warning_when_required_word_count_cannot_be_determined(
    rule: PaperLengthRule,
) -> None:
    venue = make_venue(min_words=3000, max_words=5000)
    paper = make_paper(abstract_word_count=None)

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert len(result.violations) == 1
    assert result.violations[0].severity == Severity.WARNING
    assert result.violations[0].message == "Required word count could not be determined."


def test_skips_checks_when_limits_are_unset(rule: PaperLengthRule) -> None:
    venue = make_venue()
    paper = make_paper(page_count=100, body_word_count=100000)

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_mixed_page_and_word_results(rule: PaperLengthRule) -> None:
    venue = make_venue(max_pages=8, max_words=5000)
    paper = make_paper(page_count=9, abstract_word_count=None)

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert not result.passed
    assert [v.message for v in result.violations] == [
        "Detected page count '9' exceeds maximum '8'.",
        "Required word count could not be determined.",
    ]


def test_violations_have_correct_rule_id(rule: PaperLengthRule) -> None:
    venue = make_venue(max_pages=8, max_words=5000)
    paper = make_paper(page_count=9, body_word_count=5001)

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    for violation in result.violations:
        assert violation.rule_id == rule.rule_id


def test_body_target_excludes_abstract(rule: PaperLengthRule) -> None:
    venue = make_venue(
        max_words=5000,
        word_count_target=WordCountTarget.BODY,
    )
    paper = make_paper(
        front_matter_word_count=100,
        body_word_count=4900,
        abstract_word_count=800,
    )

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_reference_and_appendix_policy_is_applied_in_rule(rule: PaperLengthRule) -> None:
    paper = make_paper(
        front_matter_word_count=100,
        body_word_count=4700,
        abstract_word_count=100,
        references_word_count=400,
        appendix_word_count=300,
    )

    venue_without_extras = make_venue(
        max_words=5000,
        include_references_in_word_count=False,
        include_appendices_in_word_count=False,
    )
    venue_with_extras = make_venue(
        max_words=5000,
        include_references_in_word_count=True,
        include_appendices_in_word_count=True,
    )

    result_without_extras = rule.check(
        CheckContext(paper=paper, venue_profile=venue_without_extras)
    )
    result_with_extras = rule.check(
        CheckContext(paper=paper, venue_profile=venue_with_extras)
    )

    assert result_without_extras.passed
    assert not result_with_extras.passed
    assert result_with_extras.violations[0].message == (
        "Detected word count '5600' exceeds maximum '5000'."
    )


def test_footnote_policy_is_applied_in_rule(rule: PaperLengthRule) -> None:
    paper = make_paper(
        front_matter_word_count=100,
        body_word_count=4700,
        abstract_word_count=100,
        body_footnote_word_count=200,
    )

    venue_without_footnotes = make_venue(
        max_words=5000,
        include_footnotes_in_word_count=False,
    )
    venue_with_footnotes = make_venue(
        max_words=5000,
        include_footnotes_in_word_count=True,
    )

    result_without_footnotes = rule.check(
        CheckContext(paper=paper, venue_profile=venue_without_footnotes)
    )
    result_with_footnotes = rule.check(
        CheckContext(paper=paper, venue_profile=venue_with_footnotes)
    )

    assert result_without_footnotes.passed
    assert not result_with_footnotes.passed
    assert result_with_footnotes.violations[0].message == (
        "Detected word count '5100' exceeds maximum '5000'."
    )


def test_minimum_and_maximum_can_both_be_enforced(rule: PaperLengthRule) -> None:
    venue = make_venue(min_pages=4, max_pages=8, min_words=3000, max_words=5000)
    paper = make_paper(page_count=4, front_matter_word_count=100, body_word_count=2900)

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []


def test_zero_minimum_is_treated_as_unset(rule: PaperLengthRule) -> None:
    venue = make_venue(min_pages=0, min_words=0)
    paper = make_paper(page_count=None, abstract_word_count=None)

    result = rule.check(CheckContext(paper=paper, venue_profile=venue))

    assert result.passed
    assert result.violations == []
