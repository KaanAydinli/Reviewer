"""
Tests for LLMRewriter.

Covers:
  - _compute_max_output_tokens : budget logic, ValueError on oversized prompt
  - _needs_chunking             : threshold comparison
  - _extract_preamble           : splits at \\begin{document}
  - _split_into_sections        : \\section boundary parsing, starred sections
  - _build_skeleton             : first-sentence extraction per section
  - _call_llm                   : fence extraction, error cases
  - rewrite()                   : dispatches to single-pass vs chunked
"""
from __future__ import annotations

from unittest.mock import MagicMock, patch

import pytest

from backend.app.paper_analysis.paper_converter.constants import (
    CHUNKED_MODE_TOKEN_THRESHOLD,
    MODEL_CONTEXT_WINDOW,
    MODEL_MAX_OUTPUT_TOKENS_EXTENDED,
    OUTPUT_TOKEN_SAFETY_MARGIN,
)
from backend.app.paper_analysis.paper_converter.llm_rewriter import LLMRewriter
from backend.app.paper_analysis.paper_converter.models import ConversionAttempt


# ------------------------------------------------------------------ fixtures

@pytest.fixture
def mock_client():
    client = MagicMock()
    client.count_tokens.return_value = 100
    client.complete.return_value = "```latex\n\\documentclass{article}\n```"
    return client


@pytest.fixture
def rewriter(mock_client) -> LLMRewriter:
    return LLMRewriter(client=mock_client)


# ------------------------------------------------------------------ _compute_max_output_tokens

def test_compute_max_output_tokens_normal_case(rewriter: LLMRewriter) -> None:
    # available = 200_000 - 1_000 - 512 = 198_488
    # capped    = min(5_000 + 512, 64_000) = 5_512
    # result    = min(198_488, 5_512) = 5_512
    result = rewriter._compute_max_output_tokens(
        prompt_tokens=1_000,
        expected_output_tokens=5_000,
    )
    assert result == 5_512


def test_compute_max_output_tokens_capped_by_extended_limit(rewriter: LLMRewriter) -> None:
    # expected output very large → capped at MODEL_MAX_OUTPUT_TOKENS_EXTENDED
    result = rewriter._compute_max_output_tokens(
        prompt_tokens=1_000,
        expected_output_tokens=MODEL_MAX_OUTPUT_TOKENS_EXTENDED + 10_000,
    )
    assert result == MODEL_MAX_OUTPUT_TOKENS_EXTENDED


def test_compute_max_output_tokens_capped_by_available(rewriter: LLMRewriter) -> None:
    # available = 200_000 - 190_000 - 512 = 9_488
    # capped    = min(70_000 + 512, 64_000) = 64_000
    # result    = min(9_488, 64_000) = 9_488
    result = rewriter._compute_max_output_tokens(
        prompt_tokens=190_000,
        expected_output_tokens=70_000,
    )
    assert result == 9_488


def test_compute_max_output_tokens_raises_when_prompt_exceeds_context(
    rewriter: LLMRewriter,
) -> None:
    with pytest.raises(ValueError, match="context window"):
        rewriter._compute_max_output_tokens(
            prompt_tokens=MODEL_CONTEXT_WINDOW,
            expected_output_tokens=100,
        )


def test_compute_max_output_tokens_raises_when_prompt_over_context(
    rewriter: LLMRewriter,
) -> None:
    with pytest.raises(ValueError):
        rewriter._compute_max_output_tokens(
            prompt_tokens=MODEL_CONTEXT_WINDOW + 1,
            expected_output_tokens=100,
        )


def test_compute_max_output_tokens_includes_safety_margin(rewriter: LLMRewriter) -> None:
    # Safety margin must be added to expected output tokens in the capped value
    result = rewriter._compute_max_output_tokens(
        prompt_tokens=1_000,
        expected_output_tokens=1_000,
    )
    assert result == 1_000 + OUTPUT_TOKEN_SAFETY_MARGIN


# ------------------------------------------------------------------ _needs_chunking

def test_needs_chunking_false_when_below_threshold(
    rewriter: LLMRewriter, mock_client
) -> None:
    mock_client.count_tokens.return_value = CHUNKED_MODE_TOKEN_THRESHOLD - 1
    assert rewriter._needs_chunking("some tex") is False


def test_needs_chunking_true_when_above_threshold(
    rewriter: LLMRewriter, mock_client
) -> None:
    mock_client.count_tokens.return_value = CHUNKED_MODE_TOKEN_THRESHOLD + 1
    assert rewriter._needs_chunking("some tex") is True


def test_needs_chunking_false_at_exact_threshold(
    rewriter: LLMRewriter, mock_client
) -> None:
    mock_client.count_tokens.return_value = CHUNKED_MODE_TOKEN_THRESHOLD
    assert rewriter._needs_chunking("some tex") is False


# ------------------------------------------------------------------ _extract_preamble

def test_extract_preamble_returns_content_before_begin_document(
    rewriter: LLMRewriter,
) -> None:
    tex = "\\documentclass{article}\n\\usepackage{amsmath}\n\\begin{document}\nbody\n\\end{document}"
    assert rewriter._extract_preamble(tex) == "\\documentclass{article}\n\\usepackage{amsmath}"


def test_extract_preamble_empty_when_no_begin_document(rewriter: LLMRewriter) -> None:
    assert rewriter._extract_preamble("just some text") == ""


def test_extract_preamble_empty_preamble(rewriter: LLMRewriter) -> None:
    tex = "\\begin{document}\nbody\n\\end{document}"
    assert rewriter._extract_preamble(tex) == ""


# ------------------------------------------------------------------ _split_into_sections

def test_split_into_sections_basic(rewriter: LLMRewriter) -> None:
    tex = (
        "\\documentclass{article}\n"
        "\\begin{document}\n"
        "\\section{Introduction}\nIntro text.\n"
        "\\section{Method}\nMethod text.\n"
        "\\end{document}"
    )
    sections = rewriter._split_into_sections(tex)
    assert len(sections) == 2
    assert sections[0][0] == "Introduction"
    assert "Intro text." in sections[0][1]
    assert sections[1][0] == "Method"
    assert "Method text." in sections[1][1]


def test_split_into_sections_starred(rewriter: LLMRewriter) -> None:
    tex = (
        "\\begin{document}\n"
        "\\section*{Abstract}\nAbstract text.\n"
        "\\end{document}"
    )
    sections = rewriter._split_into_sections(tex)
    assert sections[0][0] == "Abstract"


def test_split_into_sections_no_sections_returns_single_tuple(
    rewriter: LLMRewriter,
) -> None:
    tex = "\\begin{document}\nSome body text.\n\\end{document}"
    sections = rewriter._split_into_sections(tex)
    assert len(sections) == 1
    assert sections[0][0] == ""
    assert "Some body text." in sections[0][1]


def test_split_into_sections_excludes_preamble(rewriter: LLMRewriter) -> None:
    tex = (
        "\\documentclass{article}\n"
        "\\begin{document}\n"
        "\\section{Only Section}\nContent.\n"
        "\\end{document}"
    )
    sections = rewriter._split_into_sections(tex)
    for _, body in sections:
        assert "\\documentclass" not in body


def test_split_into_sections_preserves_body_content(rewriter: LLMRewriter) -> None:
    tex = (
        "\\begin{document}\n"
        "\\section{Results}\n"
        "We achieved 95\\% accuracy.\n\\begin{table}\n...\n\\end{table}\n"
        "\\end{document}"
    )
    sections = rewriter._split_into_sections(tex)
    assert "95" in sections[0][1]
    assert "\\begin{table}" in sections[0][1]


# ------------------------------------------------------------------ _build_skeleton

def test_build_skeleton_contains_section_titles(rewriter: LLMRewriter) -> None:
    sections = [("Introduction", "This is intro. More text."), ("Method", "We propose a method.")]
    skeleton = rewriter._build_skeleton(sections)
    assert "Introduction" in skeleton
    assert "Method" in skeleton


def test_build_skeleton_only_first_sentence(rewriter: LLMRewriter) -> None:
    sections = [("Results", "First sentence. Second sentence. Third sentence.")]
    skeleton = rewriter._build_skeleton(sections)
    assert "First sentence." in skeleton
    assert "Second sentence." not in skeleton


def test_build_skeleton_empty_list(rewriter: LLMRewriter) -> None:
    assert rewriter._build_skeleton([]) == ""


def test_build_skeleton_adds_ellipsis(rewriter: LLMRewriter) -> None:
    sections = [("Intro", "Some text here.")]
    assert "..." in rewriter._build_skeleton(sections)


def test_build_skeleton_multiple_sections_separated(rewriter: LLMRewriter) -> None:
    sections = [
        ("Introduction", "First sentence. Rest."),
        ("Conclusion", "We conclude. More."),
    ]
    skeleton = rewriter._build_skeleton(sections)
    assert skeleton.index("Introduction") < skeleton.index("Conclusion")


# ------------------------------------------------------------------ _call_llm

def test_call_llm_extracts_latex_fence(rewriter: LLMRewriter, mock_client) -> None:
    mock_client.complete.return_value = "Here is the output:\n```latex\n\\documentclass{IEEEtran}\n```"
    result = rewriter._call_llm("prompt", "original tex")
    assert result == "\\documentclass{IEEEtran}"


def test_call_llm_raises_on_empty_response(rewriter: LLMRewriter, mock_client) -> None:
    mock_client.complete.return_value = ""
    with pytest.raises(RuntimeError, match="empty response"):
        rewriter._call_llm("prompt", "original tex")


def test_call_llm_raises_when_no_fence(rewriter: LLMRewriter, mock_client) -> None:
    mock_client.complete.return_value = "Here is some output without a fence."
    with pytest.raises(RuntimeError, match="fence"):
        rewriter._call_llm("prompt", "original tex")


def test_call_llm_raises_on_empty_fence(rewriter: LLMRewriter, mock_client) -> None:
    mock_client.complete.return_value = "```latex\n\n```"
    with pytest.raises(RuntimeError, match="empty"):
        rewriter._call_llm("prompt", "original tex")


def test_call_llm_strips_whitespace_from_extracted_tex(
    rewriter: LLMRewriter, mock_client
) -> None:
    mock_client.complete.return_value = "```latex\n\n  \\documentclass{article}  \n\n```"
    result = rewriter._call_llm("prompt", "original tex")
    assert result == "\\documentclass{article}"


def test_call_llm_uses_computed_max_tokens(rewriter: LLMRewriter, mock_client) -> None:
    mock_client.count_tokens.side_effect = [500, 1_000]  # prompt, output
    rewriter._call_llm("prompt", "original tex")
    _, kwargs = mock_client.complete.call_args
    expected_max = min(
        MODEL_CONTEXT_WINDOW - 500 - OUTPUT_TOKEN_SAFETY_MARGIN,
        1_000 + OUTPUT_TOKEN_SAFETY_MARGIN,
    )
    assert kwargs["max_tokens"] == expected_max


# ------------------------------------------------------------------ rewrite() dispatch

def test_rewrite_uses_single_pass_when_small(rewriter: LLMRewriter, mock_client) -> None:
    mock_client.count_tokens.return_value = CHUNKED_MODE_TOKEN_THRESHOLD - 1
    with patch.object(rewriter, "_single_pass", return_value="result") as mock_single:
        rewriter.rewrite("tex", "template", [])
        mock_single.assert_called_once_with("tex", "template", [])


def test_rewrite_uses_chunked_pass_when_large(rewriter: LLMRewriter, mock_client) -> None:
    mock_client.count_tokens.return_value = CHUNKED_MODE_TOKEN_THRESHOLD + 1
    with patch.object(rewriter, "_chunked_pass", return_value="result") as mock_chunked:
        rewriter.rewrite("tex", "template", [])
        mock_chunked.assert_called_once_with("tex", "template", [])


def test_rewrite_passes_previous_attempts(rewriter: LLMRewriter, mock_client) -> None:
    mock_client.count_tokens.return_value = CHUNKED_MODE_TOKEN_THRESHOLD - 1
    attempts = [ConversionAttempt(attempt_number=1, output_tex="old", error="err")]
    with patch.object(rewriter, "_single_pass", return_value="result") as mock_single:
        rewriter.rewrite("tex", "template", attempts)
        mock_single.assert_called_once_with("tex", "template", attempts)


# ------------------------------------------------------------------ anonymize()

def test_anonymize_calls_call_llm(rewriter: LLMRewriter, mock_client) -> None:
    with patch.object(rewriter, "_call_llm", return_value="anon tex") as mock_call:
        result = rewriter.anonymize("tex", [])
        mock_call.assert_called_once()
        assert result == "anon tex"


def test_anonymize_never_uses_chunked_pass(rewriter: LLMRewriter, mock_client) -> None:
    # Even when token count exceeds threshold, anonymize stays single-pass
    mock_client.count_tokens.return_value = CHUNKED_MODE_TOKEN_THRESHOLD + 9999
    with patch.object(rewriter, "_chunked_pass", return_value="chunked") as mock_chunked:
        rewriter.anonymize("tex", [])
        mock_chunked.assert_not_called()


def test_anonymize_does_not_require_target_template(rewriter: LLMRewriter) -> None:
    # anonymize() signature takes no target_template — verify it accepts just tex + attempts
    result = rewriter.anonymize("some tex", [])
    assert isinstance(result, str)


def test_anonymize_passes_previous_attempts_to_prompt(rewriter: LLMRewriter) -> None:
    attempts = [ConversionAttempt(attempt_number=1, output_tex="leaked", error="still has author")]
    with patch(
        "backend.app.paper_analysis.paper_converter.llm_rewriter.build_anonymization_prompt",
        return_value="built prompt",
    ) as mock_build:
        with patch.object(rewriter, "_call_llm", return_value="result"):
            rewriter.anonymize("tex", attempts)
            mock_build.assert_called_once_with("tex", attempts)


def test_anonymize_returns_extracted_tex(rewriter: LLMRewriter, mock_client) -> None:
    mock_client.complete.return_value = "```latex\n\\documentclass{article}\n\\author{Anonymous}\n```"
    result = rewriter.anonymize("original tex", [])
    assert result == "\\documentclass{article}\n\\author{Anonymous}"
