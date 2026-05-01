"""
Tests for SimilarityChecker.

Covers:
  - _jaccard()           : edge cases (empty sets, identical, disjoint, partial)
  - _tokenize()          : word extraction, case folding, short-word filter
  - _collect_text_nodes(): recursive tree walk, LatexText only
  - _words_from_tex()    : full tex string → word set, document env detection
  - check()              : end-to-end with real Paper objects via fixture loader
"""
from __future__ import annotations

import pytest

from backend.app.paper_analysis.models.enums import CommandType
from backend.app.paper_analysis.models.latex_object import LatexCommand, LatexEnvironment, LatexText
from backend.app.paper_analysis.paper_converter.similarity_checker import SimilarityChecker


# ------------------------------------------------------------------ _jaccard

def test_jaccard_identical_sets(checker: SimilarityChecker) -> None:
    assert checker._jaccard({"a", "b", "c"}, {"a", "b", "c"}) == 1.0


def test_jaccard_disjoint_sets(checker: SimilarityChecker) -> None:
    assert checker._jaccard({"a", "b"}, {"c", "d"}) == 0.0


def test_jaccard_partial_overlap(checker: SimilarityChecker) -> None:
    score = checker._jaccard({"a", "b", "c"}, {"b", "c", "d"})
    # intersection=2, union=4 → 0.5
    assert score == pytest.approx(0.5)


def test_jaccard_both_empty(checker: SimilarityChecker) -> None:
    assert checker._jaccard(set(), set()) == 1.0


def test_jaccard_one_empty(checker: SimilarityChecker) -> None:
    assert checker._jaccard({"a", "b"}, set()) == 0.0
    assert checker._jaccard(set(), {"a", "b"}) == 0.0


def test_jaccard_subset(checker: SimilarityChecker) -> None:
    score = checker._jaccard({"a", "b", "c"}, {"a", "b"})
    # intersection=2, union=3 → 0.667
    assert score == pytest.approx(2 / 3)


# ------------------------------------------------------------------ _tokenize

def test_tokenize_basic(checker: SimilarityChecker) -> None:
    assert checker._tokenize("Hello World") == ["hello", "world"]


def test_tokenize_filters_single_chars(checker: SimilarityChecker) -> None:
    assert "a" not in checker._tokenize("a b c hello")


def test_tokenize_strips_punctuation(checker: SimilarityChecker) -> None:
    result = checker._tokenize("Hello, world! This is a test.")
    assert "hello" in result
    assert "world" in result


def test_tokenize_case_insensitive(checker: SimilarityChecker) -> None:
    result = checker._tokenize("Hello HELLO hello")
    assert result == ["hello", "hello", "hello"]


def test_tokenize_ignores_numbers(checker: SimilarityChecker) -> None:
    result = checker._tokenize("Section 1 has 42 words")
    assert "1" not in result
    assert "42" not in result


def test_tokenize_empty_string(checker: SimilarityChecker) -> None:
    assert checker._tokenize("") == []


def test_tokenize_symbols_excluded(checker: SimilarityChecker) -> None:
    assert checker._tokenize("123 !@# $%^") == []


# ------------------------------------------------------------------ _collect_text_nodes

def test_collect_text_nodes_flat_list(checker: SimilarityChecker) -> None:
    nodes = [
        LatexText(start_line=1, end_line=1, raw_text="hello", content="hello"),
        LatexText(start_line=2, end_line=2, raw_text="world", content="world"),
    ]
    result = checker._collect_text_nodes(nodes)
    assert len(result) == 2
    assert result[0].content == "hello"


def test_collect_text_nodes_skips_commands(checker: SimilarityChecker) -> None:
    nodes = [
        LatexText(start_line=1, end_line=1, raw_text="text", content="text"),
        LatexCommand(
            start_line=2, end_line=2, raw_text="\\section",
            name="section", type=CommandType.OTHER, optional_args=[], args=["Title"],
        ),
    ]
    result = checker._collect_text_nodes(nodes)
    assert len(result) == 1
    assert result[0].content == "text"


def test_collect_text_nodes_recurses_into_environments(checker: SimilarityChecker) -> None:
    inner = LatexText(start_line=2, end_line=2, raw_text="inner text", content="inner text")
    env = LatexEnvironment(
        start_line=1, end_line=3, raw_text="\\begin{figure}",
        name="figure", children=[inner],
    )
    outer = LatexText(start_line=4, end_line=4, raw_text="outer text", content="outer text")
    result = checker._collect_text_nodes([env, outer])
    contents = [n.content for n in result]
    assert "inner text" in contents
    assert "outer text" in contents


def test_collect_text_nodes_deeply_nested(checker: SimilarityChecker) -> None:
    deep = LatexText(start_line=1, end_line=1, raw_text="deep", content="deep")
    inner_env = LatexEnvironment(
        start_line=1, end_line=1, raw_text="\\begin{inner}", name="inner", children=[deep],
    )
    outer_env = LatexEnvironment(
        start_line=1, end_line=1, raw_text="\\begin{outer}", name="outer", children=[inner_env],
    )
    result = checker._collect_text_nodes([outer_env])
    assert len(result) == 1
    assert result[0].content == "deep"


def test_collect_text_nodes_empty_list(checker: SimilarityChecker) -> None:
    assert checker._collect_text_nodes([]) == []


# ------------------------------------------------------------------ _words_from_tex

def test_words_from_tex_extracts_body_content(checker: SimilarityChecker) -> None:
    tex = r"""
\documentclass{article}
\begin{document}
This is the introduction paragraph with some words.
\end{document}
"""
    words = checker._words_from_tex(tex)
    assert "introduction" in words
    assert "paragraph" in words


def test_words_from_tex_ignores_preamble(checker: SimilarityChecker) -> None:
    tex = r"""
\documentclass{article}
\title{Preamble Title Should Not Count}
\begin{document}
Body content here.
\end{document}
"""
    words = checker._words_from_tex(tex)
    assert "preamble" not in words


def test_words_from_tex_no_document_env_falls_back(checker: SimilarityChecker) -> None:
    words = checker._words_from_tex("Some content without document environment")
    assert "content" in words


def test_words_from_tex_whitespace_insensitive(checker: SimilarityChecker) -> None:
    tex1 = r"\begin{document}" + "\nThis is text.\n" + r"\end{document}"
    tex2 = r"\begin{document}" + "\n  This   is   text.  \n" + r"\end{document}"
    assert checker._words_from_tex(tex1) == checker._words_from_tex(tex2)


def test_words_from_tex_includes_nested_environment_text(checker: SimilarityChecker) -> None:
    tex = r"""
\begin{document}
\begin{figure}
Caption text inside figure environment.
\end{figure}
\end{document}
"""
    words = checker._words_from_tex(tex)
    assert "caption" in words


# ------------------------------------------------------------------ check() end-to-end

def test_check_identical_content_scores_high(
    checker: SimilarityChecker, minimal_paper, minimal_combined_tex
) -> None:
    score = checker.check(minimal_paper, minimal_combined_tex)
    assert score >= 0.85


def test_check_completely_different_content_scores_low(
    checker: SimilarityChecker, minimal_paper
) -> None:
    unrelated = r"""
\begin{document}
Quantum entanglement describes correlations between particles
that cannot be explained by classical mechanics alone.
\end{document}
"""
    score = checker.check(minimal_paper, unrelated)
    assert score < 0.3


def test_check_empty_converted_scores_zero(
    checker: SimilarityChecker, minimal_paper
) -> None:
    score = checker.check(minimal_paper, r"\begin{document}\end{document}")
    assert score == 0.0


def test_check_score_between_zero_and_one(
    checker: SimilarityChecker, minimal_paper, minimal_combined_tex
) -> None:
    score = checker.check(minimal_paper, minimal_combined_tex)
    assert 0.0 <= score <= 1.0


def test_check_uses_paper_sections_directly(
    checker: SimilarityChecker, make_paper
) -> None:
    """
    Verifies that the original side uses Paper.sections.body nodes directly.
    Creates a Paper with a known unique word in a section body and confirms
    it appears in the similarity computation.
    """
    paper = make_paper("uniquewordxyz is present in this section body")
    converted = r"\begin{document}uniquewordxyz is present in this section body\end{document}"
    score = checker.check(paper, converted)
    assert score > 0.9


def test_check_multi_file_paper_scores_high(
    checker: SimilarityChecker, multi_file_parse_result
) -> None:
    score = checker.check(
        multi_file_parse_result.paper,
        multi_file_parse_result.combined_tex,
    )
    assert score >= 0.85
