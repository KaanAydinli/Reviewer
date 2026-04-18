"""
Tests for PaperConverter.

Covers:
  - _make_temp_project      : OverleafProject structure from raw .tex string
  - _build_error_string     : error string composition from checker reports + similarity
  - convert()               : orchestration — success paths, retry logic, failure path,
                              attempt history forwarded to LLM
"""
from __future__ import annotations

from unittest.mock import MagicMock, call, patch

import pytest

from backend.app.paper_analysis.models.enums import ProjectFileType, Severity
from backend.app.paper_analysis.models.reports import FormatReport, ReferenceReport, Violation
from backend.app.paper_analysis.paper_converter.constants import SIMILARITY_THRESHOLD
from backend.app.paper_analysis.paper_converter.models import ConversionAttempt
from backend.app.paper_analysis.paper_converter.paper_converter import PaperConverter


# ------------------------------------------------------------------ helpers

def _passing_format_report() -> FormatReport:
    return FormatReport(is_compliant=True, violations=[])


def _failing_format_report(message: str = "documentclass must be IEEEtran") -> FormatReport:
    return FormatReport(
        is_compliant=False,
        violations=[Violation(message=message, severity=Severity.ERROR)],
    )


def _passing_reference_report() -> ReferenceReport:
    return ReferenceReport(is_compliant=True, violations=[])


def _failing_reference_report(message: str = "citation style must be IEEEtran") -> ReferenceReport:
    return ReferenceReport(
        is_compliant=False,
        violations=[Violation(message=message, severity=Severity.WARNING)],
    )


PATCH_BASE = "backend.app.paper_analysis.paper_converter.paper_converter"


# ------------------------------------------------------------------ _make_temp_project

def test_make_temp_project_main_tex_file_content() -> None:
    project = PaperConverter()._make_temp_project("\\documentclass{article}")
    assert project.main_tex_file.content == "\\documentclass{article}"


def test_make_temp_project_file_type_is_main_tex() -> None:
    project = PaperConverter()._make_temp_project("some tex")
    assert project.main_tex_file.type == ProjectFileType.MAIN_TEX


def test_make_temp_project_file_name() -> None:
    project = PaperConverter()._make_temp_project("some tex")
    assert project.main_tex_file.name == "main.tex"


def test_make_temp_project_no_extra_files() -> None:
    project = PaperConverter()._make_temp_project("some tex")
    assert project.project_files == []


# ------------------------------------------------------------------ _build_error_string

def test_build_error_string_empty_when_all_pass() -> None:
    result = PaperConverter._build_error_string(
        _passing_format_report(),
        _passing_reference_report(),
        similarity_score=0.95,
        similarity_threshold=SIMILARITY_THRESHOLD,
    )
    assert result == ""


def test_build_error_string_format_violation_included() -> None:
    result = PaperConverter._build_error_string(
        _failing_format_report("documentclass must be IEEEtran"),
        _passing_reference_report(),
        similarity_score=0.95,
        similarity_threshold=SIMILARITY_THRESHOLD,
    )
    assert "FORMAT VIOLATIONS" in result
    assert "documentclass must be IEEEtran" in result


def test_build_error_string_reference_violation_included() -> None:
    result = PaperConverter._build_error_string(
        _passing_format_report(),
        _failing_reference_report("citation style must be IEEEtran"),
        similarity_score=0.95,
        similarity_threshold=SIMILARITY_THRESHOLD,
    )
    assert "REFERENCE VIOLATIONS" in result
    assert "citation style must be IEEEtran" in result


def test_build_error_string_similarity_below_threshold() -> None:
    result = PaperConverter._build_error_string(
        _passing_format_report(),
        _passing_reference_report(),
        similarity_score=0.40,
        similarity_threshold=SIMILARITY_THRESHOLD,
    )
    assert "CONTENT SIMILARITY TOO LOW" in result
    assert "0.40" in result


def test_build_error_string_similarity_at_threshold_passes() -> None:
    result = PaperConverter._build_error_string(
        _passing_format_report(),
        _passing_reference_report(),
        similarity_score=SIMILARITY_THRESHOLD,
        similarity_threshold=SIMILARITY_THRESHOLD,
    )
    assert result == ""


def test_build_error_string_all_three_failures() -> None:
    result = PaperConverter._build_error_string(
        _failing_format_report(),
        _failing_reference_report(),
        similarity_score=0.20,
        similarity_threshold=SIMILARITY_THRESHOLD,
    )
    assert "FORMAT VIOLATIONS" in result
    assert "REFERENCE VIOLATIONS" in result
    assert "CONTENT SIMILARITY TOO LOW" in result


def test_build_error_string_skips_info_violations() -> None:
    report = FormatReport(
        is_compliant=True,
        violations=[Violation(message="info only", severity=Severity.INFO)],
    )
    result = PaperConverter._build_error_string(
        report,
        _passing_reference_report(),
        similarity_score=0.95,
        similarity_threshold=SIMILARITY_THRESHOLD,
    )
    assert result == ""


# ------------------------------------------------------------------ convert() — success

@patch(f"{PATCH_BASE}.ReviewAnnotator")
@patch(f"{PATCH_BASE}.SimilarityChecker")
@patch(f"{PATCH_BASE}.ReferenceChecker")
@patch(f"{PATCH_BASE}.FormatChecker")
@patch(f"{PATCH_BASE}.PaperParser")
@patch(f"{PATCH_BASE}.LLMRewriter")
def test_convert_success_on_first_attempt(
    MockRewriter, MockParser, MockFormat, MockReference, MockSimilarity, MockAnnotator,
    minimal_parse_result, venue,
) -> None:
    MockRewriter.return_value.rewrite.return_value = "\\documentclass{IEEEtran}"
    MockParser.return_value.parse.return_value = minimal_parse_result
    MockFormat.return_value.run_check.return_value = _passing_format_report()
    MockReference.return_value.run_check.return_value = _passing_reference_report()
    MockSimilarity.return_value.check.return_value = 0.95
    MockAnnotator.return_value.annotate.return_value = "review tex"

    result = PaperConverter().convert(minimal_parse_result, venue, venue, "template")

    assert result.success is True
    assert result.attempts == 1
    assert result.converted_tex == "\\documentclass{IEEEtran}"
    assert result.review_tex == "review tex"
    assert result.similarity_score == 0.95
    assert result.errors == []


@patch(f"{PATCH_BASE}.ReviewAnnotator")
@patch(f"{PATCH_BASE}.SimilarityChecker")
@patch(f"{PATCH_BASE}.ReferenceChecker")
@patch(f"{PATCH_BASE}.FormatChecker")
@patch(f"{PATCH_BASE}.PaperParser")
@patch(f"{PATCH_BASE}.LLMRewriter")
def test_convert_success_on_second_attempt(
    MockRewriter, MockParser, MockFormat, MockReference, MockSimilarity, MockAnnotator,
    minimal_parse_result, venue,
) -> None:
    MockRewriter.return_value.rewrite.return_value = "converted"
    MockParser.return_value.parse.return_value = minimal_parse_result
    MockFormat.return_value.run_check.side_effect = [
        _failing_format_report(),
        _passing_format_report(),
    ]
    MockReference.return_value.run_check.return_value = _passing_reference_report()
    MockSimilarity.return_value.check.return_value = 0.95
    MockAnnotator.return_value.annotate.return_value = "review"

    result = PaperConverter().convert(minimal_parse_result, venue, venue, "template")

    assert result.success is True
    assert result.attempts == 2


# ------------------------------------------------------------------ convert() — retry forwarding

@patch(f"{PATCH_BASE}.ReviewAnnotator")
@patch(f"{PATCH_BASE}.SimilarityChecker")
@patch(f"{PATCH_BASE}.ReferenceChecker")
@patch(f"{PATCH_BASE}.FormatChecker")
@patch(f"{PATCH_BASE}.PaperParser")
@patch(f"{PATCH_BASE}.LLMRewriter")
def test_convert_passes_attempt_history_to_rewriter(
    MockRewriter, MockParser, MockFormat, MockReference, MockSimilarity, MockAnnotator,
    minimal_parse_result, venue,
) -> None:
    MockRewriter.return_value.rewrite.return_value = "converted"
    MockParser.return_value.parse.return_value = minimal_parse_result
    MockFormat.return_value.run_check.side_effect = [
        _failing_format_report("bad class"),
        _passing_format_report(),
    ]
    MockReference.return_value.run_check.return_value = _passing_reference_report()
    MockSimilarity.return_value.check.return_value = 0.95
    MockAnnotator.return_value.annotate.return_value = "review"

    PaperConverter().convert(minimal_parse_result, venue, venue, "template")

    calls = MockRewriter.return_value.rewrite.call_args_list
    # First call: no prior attempts
    assert calls[0] == call(minimal_parse_result.combined_tex, "template", [])
    # Second call: one prior attempt containing the error
    second_attempts = calls[1][0][2]
    assert len(second_attempts) == 1
    assert isinstance(second_attempts[0], ConversionAttempt)
    assert "bad class" in second_attempts[0].error


@patch(f"{PATCH_BASE}.ReviewAnnotator")
@patch(f"{PATCH_BASE}.SimilarityChecker")
@patch(f"{PATCH_BASE}.ReferenceChecker")
@patch(f"{PATCH_BASE}.FormatChecker")
@patch(f"{PATCH_BASE}.PaperParser")
@patch(f"{PATCH_BASE}.LLMRewriter")
def test_convert_similarity_failure_triggers_retry(
    MockRewriter, MockParser, MockFormat, MockReference, MockSimilarity, MockAnnotator,
    minimal_parse_result, venue,
) -> None:
    MockRewriter.return_value.rewrite.return_value = "converted"
    MockParser.return_value.parse.return_value = minimal_parse_result
    MockFormat.return_value.run_check.return_value = _passing_format_report()
    MockReference.return_value.run_check.return_value = _passing_reference_report()
    MockSimilarity.return_value.check.side_effect = [0.20, 0.95]
    MockAnnotator.return_value.annotate.return_value = "review"

    result = PaperConverter().convert(minimal_parse_result, venue, venue, "template")

    assert result.success is True
    assert result.attempts == 2
    second_attempt_error = MockRewriter.return_value.rewrite.call_args_list[1][0][2][0].error
    assert "CONTENT SIMILARITY TOO LOW" in second_attempt_error


# ------------------------------------------------------------------ convert() — failure

@patch(f"{PATCH_BASE}.ReviewAnnotator")
@patch(f"{PATCH_BASE}.SimilarityChecker")
@patch(f"{PATCH_BASE}.ReferenceChecker")
@patch(f"{PATCH_BASE}.FormatChecker")
@patch(f"{PATCH_BASE}.PaperParser")
@patch(f"{PATCH_BASE}.LLMRewriter")
def test_convert_fails_after_max_retries(
    MockRewriter, MockParser, MockFormat, MockReference, MockSimilarity, MockAnnotator,
    minimal_parse_result, venue,
) -> None:
    MockRewriter.return_value.rewrite.return_value = "bad converted"
    MockParser.return_value.parse.return_value = minimal_parse_result
    MockFormat.return_value.run_check.return_value = _failing_format_report()
    MockReference.return_value.run_check.return_value = _passing_reference_report()
    MockSimilarity.return_value.check.return_value = 0.95

    result = PaperConverter().convert(
        minimal_parse_result, venue, venue, "template", max_retries=3
    )

    assert result.success is False
    assert result.attempts == 3
    assert result.converted_tex == ""
    assert result.review_tex == ""
    assert len(result.errors) == 3


@patch(f"{PATCH_BASE}.ReviewAnnotator")
@patch(f"{PATCH_BASE}.SimilarityChecker")
@patch(f"{PATCH_BASE}.ReferenceChecker")
@patch(f"{PATCH_BASE}.FormatChecker")
@patch(f"{PATCH_BASE}.PaperParser")
@patch(f"{PATCH_BASE}.LLMRewriter")
def test_convert_failed_result_has_zero_similarity(
    MockRewriter, MockParser, MockFormat, MockReference, MockSimilarity, MockAnnotator,
    minimal_parse_result, venue,
) -> None:
    MockRewriter.return_value.rewrite.return_value = "bad"
    MockParser.return_value.parse.return_value = minimal_parse_result
    MockFormat.return_value.run_check.return_value = _failing_format_report()
    MockReference.return_value.run_check.return_value = _passing_reference_report()
    MockSimilarity.return_value.check.return_value = 0.5

    result = PaperConverter().convert(
        minimal_parse_result, venue, venue, "template", max_retries=1
    )

    assert result.similarity_score == 0.0


@patch(f"{PATCH_BASE}.ReviewAnnotator")
@patch(f"{PATCH_BASE}.SimilarityChecker")
@patch(f"{PATCH_BASE}.ReferenceChecker")
@patch(f"{PATCH_BASE}.FormatChecker")
@patch(f"{PATCH_BASE}.PaperParser")
@patch(f"{PATCH_BASE}.LLMRewriter")
def test_convert_annotator_not_called_on_failure(
    MockRewriter, MockParser, MockFormat, MockReference, MockSimilarity, MockAnnotator,
    minimal_parse_result, venue,
) -> None:
    MockRewriter.return_value.rewrite.return_value = "bad"
    MockParser.return_value.parse.return_value = minimal_parse_result
    MockFormat.return_value.run_check.return_value = _failing_format_report()
    MockReference.return_value.run_check.return_value = _passing_reference_report()
    MockSimilarity.return_value.check.return_value = 0.95

    PaperConverter().convert(minimal_parse_result, venue, venue, "template", max_retries=2)

    MockAnnotator.return_value.annotate.assert_not_called()


# ------------------------------------------------------------------ anonymize() — success

@patch(f"{PATCH_BASE}.ReviewAnnotator")
@patch(f"{PATCH_BASE}.SimilarityChecker")
@patch(f"{PATCH_BASE}.ReferenceChecker")
@patch(f"{PATCH_BASE}.FormatChecker")
@patch(f"{PATCH_BASE}.PaperParser")
@patch(f"{PATCH_BASE}.LLMRewriter")
def test_anonymize_success_on_first_attempt(
    MockRewriter, MockParser, MockFormat, MockReference, MockSimilarity, MockAnnotator,
    minimal_parse_result, venue,
) -> None:
    MockRewriter.return_value.anonymize.return_value = "\\documentclass{IEEEtran}\\author{Anonymous}"
    MockParser.return_value.parse.return_value = minimal_parse_result
    MockFormat.return_value.run_check.return_value = _passing_format_report()
    MockReference.return_value.run_check.return_value = _passing_reference_report()
    MockSimilarity.return_value.check.return_value = 0.95
    MockAnnotator.return_value.annotate.return_value = "review tex"

    result = PaperConverter().anonymize(minimal_parse_result, venue)

    assert result.success is True
    assert result.attempts == 1
    assert result.similarity_score == 0.95
    assert result.review_tex == "review tex"
    assert result.errors == []


@patch(f"{PATCH_BASE}.ReviewAnnotator")
@patch(f"{PATCH_BASE}.SimilarityChecker")
@patch(f"{PATCH_BASE}.ReferenceChecker")
@patch(f"{PATCH_BASE}.FormatChecker")
@patch(f"{PATCH_BASE}.PaperParser")
@patch(f"{PATCH_BASE}.LLMRewriter")
def test_anonymize_uses_anonymize_not_rewrite(
    MockRewriter, MockParser, MockFormat, MockReference, MockSimilarity, MockAnnotator,
    minimal_parse_result, venue,
) -> None:
    MockRewriter.return_value.anonymize.return_value = "anon tex"
    MockParser.return_value.parse.return_value = minimal_parse_result
    MockFormat.return_value.run_check.return_value = _passing_format_report()
    MockReference.return_value.run_check.return_value = _passing_reference_report()
    MockSimilarity.return_value.check.return_value = 0.95
    MockAnnotator.return_value.annotate.return_value = "review"

    PaperConverter().anonymize(minimal_parse_result, venue)

    MockRewriter.return_value.anonymize.assert_called()
    MockRewriter.return_value.rewrite.assert_not_called()


# ------------------------------------------------------------------ anonymize() — retry

@patch(f"{PATCH_BASE}.ReviewAnnotator")
@patch(f"{PATCH_BASE}.SimilarityChecker")
@patch(f"{PATCH_BASE}.ReferenceChecker")
@patch(f"{PATCH_BASE}.FormatChecker")
@patch(f"{PATCH_BASE}.PaperParser")
@patch(f"{PATCH_BASE}.LLMRewriter")
def test_anonymize_retries_on_format_failure(
    MockRewriter, MockParser, MockFormat, MockReference, MockSimilarity, MockAnnotator,
    minimal_parse_result, venue,
) -> None:
    MockRewriter.return_value.anonymize.return_value = "anon tex"
    MockParser.return_value.parse.return_value = minimal_parse_result
    MockFormat.return_value.run_check.side_effect = [
        _failing_format_report(),
        _passing_format_report(),
    ]
    MockReference.return_value.run_check.return_value = _passing_reference_report()
    MockSimilarity.return_value.check.return_value = 0.95
    MockAnnotator.return_value.annotate.return_value = "review"

    result = PaperConverter().anonymize(minimal_parse_result, venue)

    assert result.success is True
    assert result.attempts == 2


@patch(f"{PATCH_BASE}.ReviewAnnotator")
@patch(f"{PATCH_BASE}.SimilarityChecker")
@patch(f"{PATCH_BASE}.ReferenceChecker")
@patch(f"{PATCH_BASE}.FormatChecker")
@patch(f"{PATCH_BASE}.PaperParser")
@patch(f"{PATCH_BASE}.LLMRewriter")
def test_anonymize_passes_attempt_history_to_rewriter(
    MockRewriter, MockParser, MockFormat, MockReference, MockSimilarity, MockAnnotator,
    minimal_parse_result, venue,
) -> None:
    MockRewriter.return_value.anonymize.return_value = "anon tex"
    MockParser.return_value.parse.return_value = minimal_parse_result
    MockFormat.return_value.run_check.side_effect = [
        _failing_format_report("author info remains"),
        _passing_format_report(),
    ]
    MockReference.return_value.run_check.return_value = _passing_reference_report()
    MockSimilarity.return_value.check.return_value = 0.95
    MockAnnotator.return_value.annotate.return_value = "review"

    PaperConverter().anonymize(minimal_parse_result, venue)

    calls = MockRewriter.return_value.anonymize.call_args_list
    assert calls[0] == call(minimal_parse_result.combined_tex, [])
    second_attempts = calls[1][0][1]
    assert len(second_attempts) == 1
    assert isinstance(second_attempts[0], ConversionAttempt)
    assert "author info remains" in second_attempts[0].error


@patch(f"{PATCH_BASE}.ReviewAnnotator")
@patch(f"{PATCH_BASE}.SimilarityChecker")
@patch(f"{PATCH_BASE}.ReferenceChecker")
@patch(f"{PATCH_BASE}.FormatChecker")
@patch(f"{PATCH_BASE}.PaperParser")
@patch(f"{PATCH_BASE}.LLMRewriter")
def test_anonymize_similarity_failure_triggers_retry(
    MockRewriter, MockParser, MockFormat, MockReference, MockSimilarity, MockAnnotator,
    minimal_parse_result, venue,
) -> None:
    MockRewriter.return_value.anonymize.return_value = "anon tex"
    MockParser.return_value.parse.return_value = minimal_parse_result
    MockFormat.return_value.run_check.return_value = _passing_format_report()
    MockReference.return_value.run_check.return_value = _passing_reference_report()
    MockSimilarity.return_value.check.side_effect = [0.20, 0.95]
    MockAnnotator.return_value.annotate.return_value = "review"

    result = PaperConverter().anonymize(minimal_parse_result, venue)

    assert result.success is True
    assert result.attempts == 2


# ------------------------------------------------------------------ anonymize() — failure

@patch(f"{PATCH_BASE}.ReviewAnnotator")
@patch(f"{PATCH_BASE}.SimilarityChecker")
@patch(f"{PATCH_BASE}.ReferenceChecker")
@patch(f"{PATCH_BASE}.FormatChecker")
@patch(f"{PATCH_BASE}.PaperParser")
@patch(f"{PATCH_BASE}.LLMRewriter")
def test_anonymize_fails_after_max_retries(
    MockRewriter, MockParser, MockFormat, MockReference, MockSimilarity, MockAnnotator,
    minimal_parse_result, venue,
) -> None:
    MockRewriter.return_value.anonymize.return_value = "bad anon"
    MockParser.return_value.parse.return_value = minimal_parse_result
    MockFormat.return_value.run_check.return_value = _failing_format_report()
    MockReference.return_value.run_check.return_value = _passing_reference_report()
    MockSimilarity.return_value.check.return_value = 0.95

    result = PaperConverter().anonymize(minimal_parse_result, venue, max_retries=3)

    assert result.success is False
    assert result.attempts == 3
    assert result.converted_tex == ""
    assert result.review_tex == ""
    assert len(result.errors) == 3


@patch(f"{PATCH_BASE}.ReviewAnnotator")
@patch(f"{PATCH_BASE}.SimilarityChecker")
@patch(f"{PATCH_BASE}.ReferenceChecker")
@patch(f"{PATCH_BASE}.FormatChecker")
@patch(f"{PATCH_BASE}.PaperParser")
@patch(f"{PATCH_BASE}.LLMRewriter")
def test_anonymize_annotator_not_called_on_failure(
    MockRewriter, MockParser, MockFormat, MockReference, MockSimilarity, MockAnnotator,
    minimal_parse_result, venue,
) -> None:
    MockRewriter.return_value.anonymize.return_value = "bad"
    MockParser.return_value.parse.return_value = minimal_parse_result
    MockFormat.return_value.run_check.return_value = _failing_format_report()
    MockReference.return_value.run_check.return_value = _passing_reference_report()
    MockSimilarity.return_value.check.return_value = 0.95

    PaperConverter().anonymize(minimal_parse_result, venue, max_retries=2)

    MockAnnotator.return_value.annotate.assert_not_called()
