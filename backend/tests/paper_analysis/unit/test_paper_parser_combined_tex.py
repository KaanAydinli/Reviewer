"""
Tests for PaperParser._build_combined_tex / _inline_tex.

Verifies that the combined .tex string produced by the parser is:
  - 100% identical to main.tex when there are no \\input directives
  - correctly inlines \\input / \\include files (single-level and nested)
  - preserves all non-\\input lines verbatim: comments, blank lines, whitespace
  - silently skips \\input references to missing files
"""
from __future__ import annotations

from pathlib import Path

import pytest

from backend.app.paper_analysis.models.enums import ProjectFileType
from backend.app.paper_analysis.models.project import OverleafProject, ProjectFile
from backend.app.paper_analysis.parser.paper_parser import PaperParser
from backend.app.paper_analysis.parser.project_loader import OverleafProjectLoader

FIXTURES = Path(__file__).parent.parent / "fixtures"


# ------------------------------------------------------------------ helpers

def load_project(fixture: str, main_file: str = "main.tex") -> OverleafProject:
    result = OverleafProjectLoader().load(FIXTURES / fixture, main_file)
    assert result.success, f"Fixture '{fixture}' failed to load: {result.issues}"
    return result.project


def combined_tex(fixture: str) -> str:
    project = load_project(fixture)
    return PaperParser()._build_combined_tex(project)


def make_project(*files: tuple[str, str], main: str = "main.tex") -> OverleafProject:
    """Build a minimal OverleafProject from (name, content) pairs."""
    project_files = [
        ProjectFile(
            name=name,
            path=name,
            content=content,
            type=ProjectFileType.TEX,
        )
        for name, content in files
    ]
    main_file = next(f for f in project_files if f.name == main)
    return OverleafProject(
        name="test",
        main_tex_file=main_file,
        project_files=project_files,
    )


# ------------------------------------------------------------------ single-file: 100% identical

def test_single_file_combined_tex_is_identical_to_main_tex() -> None:
    """
    When the project is a single .tex file with no \\input directives,
    combined_tex must be byte-for-byte identical to the raw file content.
    """
    project = load_project("minimal_paper")
    result = PaperParser()._build_combined_tex(project)
    assert result == project.main_tex_file.content


def test_single_file_with_comments_combined_tex_is_identical_to_main_tex() -> None:
    """
    Comments, inline comments, and commented-out blocks must be preserved
    exactly as they appear in the source — combined_tex must still be identical.
    """
    project = load_project("heavy_comments")
    result = PaperParser()._build_combined_tex(project)
    assert result == project.main_tex_file.content


# ------------------------------------------------------------------ multi-file: inlining

def test_multi_file_input_lines_are_replaced() -> None:
    """
    \\input{...} lines must not appear in combined_tex — they should be
    replaced by the content of the referenced files.
    """
    result = combined_tex("multi_file_paper")
    assert r"\input{sections/introduction}" not in result
    assert r"\input{sections/related_work}" not in result


def test_multi_file_included_content_appears_in_combined_tex() -> None:
    """
    Content from \\input-ed files must appear in the combined output.
    """
    result = combined_tex("multi_file_paper")
    assert "This is the introduction in a separate file." in result
    assert "This is the related work section in a separate file." in result


def test_multi_file_non_input_lines_are_preserved_verbatim() -> None:
    """
    Lines that are NOT \\input directives must be identical in the output.
    This covers the preamble, section commands, and the bibliography block.
    """
    project = load_project("multi_file_paper")
    result = PaperParser()._build_combined_tex(project)

    non_input_lines = [
        line for line in project.main_tex_file.content.splitlines()
        if not line.strip().startswith(r"\input")
    ]
    for line in non_input_lines:
        assert line in result, f"Expected line not found in combined_tex: {line!r}"


def test_multi_file_input_content_appears_in_correct_order() -> None:
    """
    The introduction content must appear before the related work content,
    matching the \\input order in main.tex.
    """
    result = combined_tex("multi_file_paper")
    intro_pos = result.index("introduction in a separate file")
    related_pos = result.index("related work section in a separate file")
    assert intro_pos < related_pos


# ------------------------------------------------------------------ deeply nested inlining

def test_deeply_nested_inputs_are_fully_resolved() -> None:
    """
    \\input chains (main → body → details) must be fully resolved.
    Leaf-level content must appear in the final combined_tex.
    """
    result = combined_tex("deeply_nested")
    assert "This is a deeply nested section, two levels below main.tex." in result


def test_deeply_nested_no_input_directives_remain() -> None:
    """
    After full resolution, no \\input directives should remain in combined_tex.
    """
    result = combined_tex("deeply_nested")
    assert r"\input{chapters/body}" not in result
    assert r"\input{sections/details}" not in result


def test_deeply_nested_all_levels_of_content_present() -> None:
    """
    Content from each level of nesting must appear in the combined output.
    """
    result = combined_tex("deeply_nested")
    assert "This is the body chapter" in result          # level 1 (body.tex)
    assert "This is a deeply nested section" in result   # level 2 (details.tex)


# ------------------------------------------------------------------ missing file: silent skip

def test_missing_input_file_is_silently_skipped() -> None:
    """
    If \\input references a file that doesn't exist in the project,
    that line is dropped and the rest of the document is unaffected.
    """
    project = make_project(
        ("main.tex", "before\n\\input{missing_file}\nafter\n"),
    )
    result = PaperParser()._build_combined_tex(project)
    assert "before" in result
    assert "after" in result
    assert r"\input{missing_file}" not in result


# ------------------------------------------------------------------ edge cases

def test_empty_main_tex_produces_empty_combined_tex() -> None:
    project = make_project(("main.tex", ""))
    result = PaperParser()._build_combined_tex(project)
    assert result == ""


def test_inline_input_on_line_with_surrounding_content_is_not_inlined() -> None:
    """
    An \\input command that shares a line with other content (e.g. text before
    or after it) must NOT be inlined — only standalone \\input lines are replaced.
    This prevents accidental inlining of \\input used inside arguments.
    """
    content = "See~\\input{intro} for details.\n"
    project = make_project(
        ("main.tex", content),
        ("intro.tex", "the introduction"),
    )
    result = PaperParser()._build_combined_tex(project)
    assert result == content


def test_blank_lines_are_preserved() -> None:
    """
    Blank lines between content blocks must be preserved exactly.
    """
    content = "line one\n\n\nline two\n"
    project = make_project(("main.tex", content))
    result = PaperParser()._build_combined_tex(project)
    assert result == content


def test_include_directive_is_inlined_same_as_input() -> None:
    """
    \\include{...} must be treated identically to \\input{...}.
    """
    project = make_project(
        ("main.tex", "before\n\\include{chapter}\nafter\n"),
        ("chapter.tex", "chapter content\n"),
    )
    result = PaperParser()._build_combined_tex(project)
    assert "chapter content" in result
    assert r"\include{chapter}" not in result
