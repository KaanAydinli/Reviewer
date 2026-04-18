"""
Tests for ReviewAnnotator.

Covers:
  - _extract_preamble / _extract_body    : document splitting
  - _extract_documentclass               : documentclass line detection
  - _extract_packages                    : usepackage parsing
  - _annotate_preamble                   : % CHANGED comment injection
  - _inject_changes_package              : usepackage[draft]{changes} injection
  - _split_paragraphs / _normalize       : paragraph splitting and normalization
  - _wrap_replaced                       : replaced{}{} formatting
  - _annotate_body                       : paragraph-level diff and annotation
  - annotate()                           : full end-to-end output
"""
from __future__ import annotations

import pytest

from backend.app.paper_analysis.paper_converter.review_annotator import ReviewAnnotator


# ------------------------------------------------------------------ _extract_preamble / _extract_body

def test_extract_preamble_stops_at_begin_document(annotator: ReviewAnnotator) -> None:
    tex = "\\documentclass{article}\n\\usepackage{amsmath}\n\\begin{document}\nbody\n\\end{document}"
    preamble = annotator._extract_preamble(tex)
    assert "\\documentclass" in preamble
    assert "\\begin{document}" not in preamble
    assert "body" not in preamble


def test_extract_body_returns_content_between_markers(annotator: ReviewAnnotator) -> None:
    tex = "\\documentclass{article}\n\\begin{document}\nThis is body text.\n\\end{document}"
    body = annotator._extract_body(tex)
    assert "This is body text." in body
    assert "\\documentclass" not in body
    assert "\\end{document}" not in body


def test_extract_preamble_no_begin_document_returns_full(annotator: ReviewAnnotator) -> None:
    tex = "\\documentclass{article}\n\\usepackage{amsmath}"
    assert "\\documentclass" in annotator._extract_preamble(tex)


def test_extract_body_no_markers_returns_full(annotator: ReviewAnnotator) -> None:
    tex = "some content without markers"
    assert "some content" in annotator._extract_body(tex)


# ------------------------------------------------------------------ _extract_documentclass

def test_extract_documentclass_with_options(annotator: ReviewAnnotator) -> None:
    preamble = "\\documentclass[conference]{IEEEtran}\n\\usepackage{cite}"
    assert annotator._extract_documentclass(preamble) == "\\documentclass[conference]{IEEEtran}"


def test_extract_documentclass_without_options(annotator: ReviewAnnotator) -> None:
    assert annotator._extract_documentclass("\\documentclass{article}") == "\\documentclass{article}"


def test_extract_documentclass_none_when_missing(annotator: ReviewAnnotator) -> None:
    assert annotator._extract_documentclass("\\usepackage{amsmath}") is None


# ------------------------------------------------------------------ _extract_packages

def test_extract_packages_basic(annotator: ReviewAnnotator) -> None:
    preamble = "\\usepackage{graphicx}\n\\usepackage{amsmath}"
    assert annotator._extract_packages(preamble) == {"graphicx", "amsmath"}


def test_extract_packages_with_options(annotator: ReviewAnnotator) -> None:
    pkgs = annotator._extract_packages("\\usepackage[utf8]{inputenc}\n\\usepackage[T1]{fontenc}")
    assert {"inputenc", "fontenc"}.issubset(pkgs)


def test_extract_packages_empty_preamble(annotator: ReviewAnnotator) -> None:
    assert annotator._extract_packages("\\documentclass{article}") == set()


# ------------------------------------------------------------------ _annotate_preamble

def test_annotate_preamble_documentclass_change(annotator: ReviewAnnotator) -> None:
    original = "\\documentclass[sigconf]{acmart}\n\\usepackage{graphicx}"
    converted = "\\documentclass[conference]{IEEEtran}\n\\usepackage{graphicx}"
    result = annotator._annotate_preamble(converted, original)
    assert "% CHANGED:" in result
    assert "acmart" in result
    assert "IEEEtran" in result


def test_annotate_preamble_removed_package(annotator: ReviewAnnotator) -> None:
    original = "\\documentclass{article}\n\\usepackage{acmart}\n\\usepackage{graphicx}"
    converted = "\\documentclass{article}\n\\usepackage{graphicx}"
    result = annotator._annotate_preamble(converted, original)
    assert "removed" in result
    assert "acmart" in result


def test_annotate_preamble_added_package(annotator: ReviewAnnotator) -> None:
    original = "\\documentclass{article}\n\\usepackage{graphicx}"
    converted = "\\documentclass{article}\n\\usepackage{graphicx}\n\\usepackage{cite}"
    result = annotator._annotate_preamble(converted, original)
    assert "added" in result
    assert "cite" in result


def test_annotate_preamble_no_changes_no_comments(annotator: ReviewAnnotator) -> None:
    preamble = "\\documentclass{article}\n\\usepackage{graphicx}"
    assert "% CHANGED" not in annotator._annotate_preamble(preamble, preamble)


def test_annotate_preamble_preserves_converted_content(annotator: ReviewAnnotator) -> None:
    original = "\\documentclass[sigconf]{acmart}"
    converted = "\\documentclass[conference]{IEEEtran}\n\\usepackage{cite}"
    result = annotator._annotate_preamble(converted, original)
    assert "\\documentclass[conference]{IEEEtran}" in result
    assert "\\usepackage{cite}" in result


# ------------------------------------------------------------------ _inject_changes_package

def test_inject_changes_package_added(annotator: ReviewAnnotator) -> None:
    result = annotator._inject_changes_package("\\documentclass{article}\n\\usepackage{graphicx}")
    assert "\\usepackage[draft]{changes}" in result


def test_inject_changes_package_not_duplicated(annotator: ReviewAnnotator) -> None:
    preamble = "\\documentclass{article}\n\\usepackage[draft]{changes}"
    assert annotator._inject_changes_package(preamble).count("changes") == 1


def test_inject_changes_package_at_end(annotator: ReviewAnnotator) -> None:
    result = annotator._inject_changes_package("\\documentclass{article}")
    assert "changes" in result.strip().splitlines()[-1]


# ------------------------------------------------------------------ _split_paragraphs / _normalize

def test_split_paragraphs_basic(annotator: ReviewAnnotator) -> None:
    paras = annotator._split_paragraphs("First paragraph.\n\nSecond paragraph.")
    assert paras == ["First paragraph.", "Second paragraph."]


def test_split_paragraphs_multiple_blank_lines(annotator: ReviewAnnotator) -> None:
    assert len(annotator._split_paragraphs("First.\n\n\n\nSecond.")) == 2


def test_split_paragraphs_strips_whitespace(annotator: ReviewAnnotator) -> None:
    paras = annotator._split_paragraphs("  First.  \n\n  Second.  ")
    assert paras[0] == "First."


def test_split_paragraphs_empty_string(annotator: ReviewAnnotator) -> None:
    assert annotator._split_paragraphs("") == []


def test_normalize_collapses_whitespace(annotator: ReviewAnnotator) -> None:
    assert annotator._normalize("  hello   world  ") == "hello world"


def test_normalize_collapses_newlines(annotator: ReviewAnnotator) -> None:
    assert annotator._normalize("hello\nworld\n\nfoo") == "hello world foo"


def test_normalize_makes_whitespace_variants_equal(annotator: ReviewAnnotator) -> None:
    assert annotator._normalize("This  is   a   test.") == annotator._normalize("This is a test.")


# ------------------------------------------------------------------ _wrap_replaced

def test_wrap_replaced_contains_both_texts(annotator: ReviewAnnotator) -> None:
    result = annotator._wrap_replaced("new text", "old text")
    assert "new text" in result
    assert "old text" in result
    assert "\\replaced" in result


def test_wrap_replaced_empty_converted_placeholder(annotator: ReviewAnnotator) -> None:
    assert "~" in annotator._wrap_replaced("", "old text")


def test_wrap_replaced_empty_original_placeholder(annotator: ReviewAnnotator) -> None:
    assert "~" in annotator._wrap_replaced("new text", "")


def test_wrap_replaced_valid_structure(annotator: ReviewAnnotator) -> None:
    result = annotator._wrap_replaced("new", "old")
    assert result.startswith("\\replaced{")
    assert "}{" in result


# ------------------------------------------------------------------ _annotate_body

def test_annotate_body_identical_no_replaced(annotator: ReviewAnnotator) -> None:
    body = "First paragraph.\n\nSecond paragraph."
    result = annotator._annotate_body(body, body)
    assert "\\replaced" not in result
    assert "First paragraph." in result


def test_annotate_body_changed_paragraph_wrapped(annotator: ReviewAnnotator) -> None:
    original = "First paragraph.\n\nSecond paragraph."
    converted = "First paragraph.\n\nCompletely different content here."
    result = annotator._annotate_body(converted, original)
    assert "\\replaced" in result
    assert "Second paragraph." in result
    assert "Completely different content here." in result


def test_annotate_body_added_paragraph_wrapped(annotator: ReviewAnnotator) -> None:
    result = annotator._annotate_body(
        "First paragraph.\n\nNew added paragraph.",
        "First paragraph.",
    )
    assert "\\replaced" in result
    assert "New added paragraph." in result


def test_annotate_body_removed_paragraph_wrapped(annotator: ReviewAnnotator) -> None:
    result = annotator._annotate_body(
        "First paragraph.",
        "First paragraph.\n\nRemoved paragraph.",
    )
    assert "\\replaced" in result
    assert "Removed paragraph." in result


def test_annotate_body_whitespace_differences_not_flagged(annotator: ReviewAnnotator) -> None:
    result = annotator._annotate_body(
        "  This   is   a   paragraph.  ",
        "This is a paragraph.",
    )
    assert "\\replaced" not in result


def test_annotate_body_multiple_changed_paragraphs(annotator: ReviewAnnotator) -> None:
    result = annotator._annotate_body(
        "Changed one.\n\nPara two.\n\nChanged three.",
        "Para one.\n\nPara two.\n\nPara three.",
    )
    assert result.count("\\replaced") == 2


# ------------------------------------------------------------------ annotate() end-to-end

def test_annotate_contains_changes_package(
    annotator: ReviewAnnotator, acm_tex, ieee_tex
) -> None:
    assert "\\usepackage[draft]{changes}" in annotator.annotate(ieee_tex, acm_tex)


def test_annotate_contains_changed_documentclass_comment(
    annotator: ReviewAnnotator, acm_tex, ieee_tex
) -> None:
    result = annotator.annotate(ieee_tex, acm_tex)
    assert "% CHANGED" in result
    assert "IEEEtran" in result


def test_annotate_preserves_document_markers(
    annotator: ReviewAnnotator, acm_tex, ieee_tex
) -> None:
    result = annotator.annotate(ieee_tex, acm_tex)
    assert "\\begin{document}" in result
    assert "\\end{document}" in result


def test_annotate_identical_documents_no_markers(
    annotator: ReviewAnnotator, identical_tex
) -> None:
    result = annotator.annotate(identical_tex, identical_tex)
    assert "\\replaced" not in result
    assert "% CHANGED" not in result


def test_annotate_changed_body_adds_replaced(
    annotator: ReviewAnnotator, make_tex
) -> None:
    original = make_tex("\\documentclass{article}", "Original paragraph content.\n\nSecond paragraph.")
    converted = make_tex("\\documentclass{article}", "Completely rewritten paragraph.\n\nSecond paragraph.")
    assert "\\replaced" in annotator.annotate(converted, original)


def test_annotate_references_section_is_annotated(
    annotator: ReviewAnnotator, make_tex
) -> None:
    original = make_tex(
        "\\documentclass{article}",
        "Body text.\n\n\\bibliographystyle{plain}\n\\bibliography{references}",
    )
    converted = make_tex(
        "\\documentclass{article}",
        "Body text.\n\n\\bibliographystyle{IEEEtran}\n\\bibliography{references}",
    )
    assert "\\replaced" in annotator.annotate(converted, original)
