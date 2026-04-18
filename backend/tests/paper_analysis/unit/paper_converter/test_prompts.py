"""
Tests for prompts.py.

Covers build_anonymization_prompt — the only prompt with meaningful
structural constraints to test (the conversion/chunked/preamble prompts
are largely passthrough string builders already exercised by rewriter tests).
"""
from __future__ import annotations

from backend.app.paper_analysis.paper_converter.models import ConversionAttempt
from backend.app.paper_analysis.paper_converter.prompts import build_anonymization_prompt

SAMPLE_TEX = (
    "\\documentclass[conference]{IEEEtran}\n"
    "\\begin{document}\n"
    "\\author{John Doe}\n"
    "\\affiliation{MIT}\n"
    "\\section{Introduction}\nSome text.\n"
    "\\end{document}"
)


# ------------------------------------------------------------------ content

def test_anonymization_prompt_contains_source_paper() -> None:
    result = build_anonymization_prompt(SAMPLE_TEX, [])
    assert SAMPLE_TEX in result


def test_anonymization_prompt_no_target_template_section() -> None:
    result = build_anonymization_prompt(SAMPLE_TEX, [])
    assert "TARGET VENUE TEMPLATE" not in result


def test_anonymization_prompt_instructs_author_replacement() -> None:
    result = build_anonymization_prompt(SAMPLE_TEX, [])
    assert "Anonymous" in result


def test_anonymization_prompt_mentions_affiliation() -> None:
    result = build_anonymization_prompt(SAMPLE_TEX, [])
    assert "affiliation" in result.lower()


def test_anonymization_prompt_mentions_email() -> None:
    result = build_anonymization_prompt(SAMPLE_TEX, [])
    assert "email" in result.lower()


def test_anonymization_prompt_instructs_preserve_content() -> None:
    result = build_anonymization_prompt(SAMPLE_TEX, [])
    # Ensure preservation of non-author content is required
    assert "Preserve" in result or "preserve" in result


def test_anonymization_prompt_has_latex_fence_instruction() -> None:
    result = build_anonymization_prompt(SAMPLE_TEX, [])
    assert "```latex" in result


# ------------------------------------------------------------------ previous attempts

def test_anonymization_prompt_no_retry_section_when_no_attempts() -> None:
    result = build_anonymization_prompt(SAMPLE_TEX, [])
    assert "PREVIOUS FAILED ATTEMPTS" not in result


def test_anonymization_prompt_includes_retry_section_when_attempts_present() -> None:
    attempts = [ConversionAttempt(attempt_number=1, output_tex="bad tex", error="author still present")]
    result = build_anonymization_prompt(SAMPLE_TEX, attempts)
    assert "PREVIOUS FAILED ATTEMPTS" in result


def test_anonymization_prompt_includes_attempt_output_on_retry() -> None:
    attempts = [ConversionAttempt(attempt_number=1, output_tex="bad tex", error="err")]
    result = build_anonymization_prompt(SAMPLE_TEX, attempts)
    assert "bad tex" in result


def test_anonymization_prompt_includes_attempt_error_on_retry() -> None:
    attempts = [ConversionAttempt(attempt_number=1, output_tex="tex", error="author still present")]
    result = build_anonymization_prompt(SAMPLE_TEX, attempts)
    assert "author still present" in result


def test_anonymization_prompt_includes_all_attempts_on_retry() -> None:
    attempts = [
        ConversionAttempt(attempt_number=1, output_tex="first", error="err1"),
        ConversionAttempt(attempt_number=2, output_tex="second", error="err2"),
    ]
    result = build_anonymization_prompt(SAMPLE_TEX, attempts)
    assert "first" in result
    assert "second" in result
    assert "err1" in result
    assert "err2" in result
