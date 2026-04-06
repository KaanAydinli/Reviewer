"""
Tests for PaperParser._build_tree and _inline_inputs.

These tests focus exclusively on the tree-building step — verifying that
\input / \include directives are resolved and inlined correctly, including
recursive (deeply nested) cases.

Sub-parsers (_parse_metadata, _parse_sections, _parse_references) are NOT
called here — we test _build_tree directly.
"""

from pathlib import Path

import pytest
from backend.app.paper_analysis.models.enums import CommandType
from backend.app.paper_analysis.models.latex_object import (
    LatexCommand,
    LatexEnvironment,
    LatexObject,
    LatexText,
)
from backend.app.paper_analysis.models.project import OverleafProject, ProjectFile
from backend.app.paper_analysis.models.enums import ProjectFileType
from backend.app.paper_analysis.parser.paper_parser import PaperParser
from backend.app.paper_analysis.parser.project_loader import OverleafProjectLoader

FIXTURES = Path(__file__).parent.parent / "fixtures"


# ------------------------------------------------------------------ helpers

def load_project(fixture: str, main_file: str = "main.tex") -> OverleafProject:
    result = OverleafProjectLoader().load(FIXTURES / fixture, main_file)
    assert result.success, f"Fixture '{fixture}' failed to load: {result.issues}"
    return result.project


def all_nodes(nodes: list[LatexObject]) -> list[LatexObject]:
    """Flatten the tree into a single list for easy searching."""
    result = []
    for n in nodes:
        result.append(n)
        if isinstance(n, LatexEnvironment):
            result.extend(all_nodes(n.children))
    return result


def command_names(nodes: list[LatexObject]) -> list[str]:
    return [n.name for n in all_nodes(nodes) if isinstance(n, LatexCommand)]


@pytest.fixture
def parser() -> PaperParser:
    return PaperParser()


# ------------------------------------------------------------------ tests

def test_single_file_tree_has_no_input_nodes(parser: PaperParser) -> None:
    """
    A single-file paper with no \\input commands should produce a tree
    with no LatexCommand nodes named 'input' — nothing to inline.

    Fixture: minimal_paper/main.tex
    Expected: \\documentclass, \\title, \\author, \\date, document ENV,
              no 'input' command anywhere in the tree.
    """
    project = load_project("minimal_paper")
    tree = parser._build_tree(project)

    assert len(tree) > 0
    assert "input" not in command_names(tree)
    assert "include" not in command_names(tree)


def test_single_file_tree_top_level_structure(parser: PaperParser) -> None:
    """
    Top-level nodes of a single-file paper must include the preamble
    commands and the document environment.

    Fixture: minimal_paper/main.tex
    Expected top-level:
      CMD \\documentclass
      CMD \\title
      CMD \\author
      CMD \\date
      ENV [document]
    """
    project = load_project("minimal_paper")
    tree = parser._build_tree(project)

    top_level_names = [
        n.name if isinstance(n, LatexCommand) else f"[{n.name}]"
        for n in tree
        if isinstance(n, (LatexCommand, LatexEnvironment))
    ]
    assert "documentclass" in top_level_names
    assert "title" in top_level_names
    assert "[document]" in top_level_names


def test_multi_file_input_commands_are_inlined(parser: PaperParser) -> None:
    """
    \\input{sections/introduction} and \\input{sections/related_work} must
    be replaced with the content of those files — no 'input' nodes remain.

    Fixture: multi_file_paper/main.tex
    Expected: \\section{Introduction} and \\section{Related Work} appear
              in the tree without any LatexCommand named 'input'.
    """
    project = load_project("multi_file_paper")
    tree = parser._build_tree(project)

    # no \input with actual file args should remain — only arg-less ones
    # (the abstract text uses "\input directives" as prose, which parses with no args)
    flat = all_nodes(tree)
    unresolved = [
        n for n in flat
        if isinstance(n, LatexCommand) and n.name == "input" and n.args
    ]
    assert unresolved == []

    sections = [
        n for n in flat
        if isinstance(n, LatexCommand) and n.name == "section"
    ]
    section_titles = [n.args[0] for n in sections if n.args]
    assert "Introduction" in section_titles
    assert "Conclusion" in section_titles


def test_multi_file_content_order_is_preserved(parser: PaperParser) -> None:
    """
    After inlining, nodes from \\input-ed files must appear at the position
    where the \\input command was — not at the end or beginning.

    Fixture: multi_file_paper — Introduction comes before Conclusion.
    Expected: Introduction section appears before Conclusion section in flat order.
    """
    project = load_project("multi_file_paper")
    tree = parser._build_tree(project)

    flat = all_nodes(tree)
    sections = [
        n for n in flat
        if isinstance(n, LatexCommand) and n.name == "section" and n.args
    ]
    titles = [n.args[0] for n in sections]

    assert "Introduction" in titles
    assert "Conclusion" in titles
    assert titles.index("Introduction") < titles.index("Conclusion")


def test_deeply_nested_input_resolution(parser: PaperParser) -> None:
    """
    Two-level \\input chain:
      main.tex → \\input{chapters/body}
      body.tex → \\input{sections/details}

    Both levels must be resolved — no 'input' nodes remain,
    and content from details.tex appears in the final tree.

    Fixture: deeply_nested/main.tex
    Expected: \\subsection{Details} present, no 'input' nodes.
    """
    project = load_project("deeply_nested")
    tree = parser._build_tree(project)

    flat = all_nodes(tree)
    unresolved = [
        n for n in flat
        if isinstance(n, LatexCommand) and n.name == "input" and n.args
    ]
    assert unresolved == []

    subsections = [
        n for n in flat
        if isinstance(n, LatexCommand) and n.name == "subsection" and n.args
    ]
    assert any("Details" in n.args[0] for n in subsections)


def test_deeply_nested_all_sections_present(parser: PaperParser) -> None:
    """
    After resolving the two-level chain, sections from all three files
    must appear in the tree.

    main.tex    → abstract (ENV), bibliography commands
    body.tex    → \\section{Introduction}
    details.tex → \\subsection{Details}, \\section{Conclusion}

    Expected: Introduction, Details, Conclusion all present.
    """
    project = load_project("deeply_nested")
    tree = parser._build_tree(project)

    flat = all_nodes(tree)
    section_cmds = [
        n for n in flat
        if isinstance(n, LatexCommand) and n.name in ("section", "subsection") and n.args
    ]
    titles = [n.args[0] for n in section_cmds]

    assert "Introduction" in titles
    assert "Details" in titles
    assert "Conclusion" in titles


def test_missing_input_target_is_silently_skipped(parser: PaperParser) -> None:
    """
    If an \\input points to a file that doesn't exist in the project,
    the node is silently dropped — no crash, no error, just skip.

    We construct a minimal project manually with a dangling \\input.
    Expected: tree contains no 'input' node and no crash.
    """
    main = ProjectFile(
        name="main.tex",
        path="main.tex",
        content=r"\documentclass{article}\input{ghost_file}\section{Real}",
        type=ProjectFileType.MAIN_TEX,
    )
    project = OverleafProject(main_tex_file=main, project_files=[])

    tree = parser._build_tree(project)

    assert "input" not in command_names(tree)
    flat = all_nodes(tree)
    sections = [n for n in flat if isinstance(n, LatexCommand) and n.name == "section"]
    assert len(sections) == 1
    assert sections[0].args[0] == "Real"


def test_include_command_inlined_same_as_input(parser: PaperParser) -> None:
    """
    \\include behaves the same as \\input for inlining purposes.
    The referenced file's content must replace the \\include node.

    We construct a minimal project manually.
    Expected: no 'include' node remains; sub-file content is present.
    """
    sub = ProjectFile(
        name="chapter.tex",
        path="chapter.tex",
        content=r"\section{Chapter One}",
        type=ProjectFileType.TEX,
    )
    main = ProjectFile(
        name="main.tex",
        path="main.tex",
        content=r"\documentclass{article}\include{chapter}",
        type=ProjectFileType.MAIN_TEX,
    )
    project = OverleafProject(main_tex_file=main, project_files=[sub])

    tree = parser._build_tree(project)

    assert "include" not in command_names(tree)
    flat = all_nodes(tree)
    sections = [n for n in flat if isinstance(n, LatexCommand) and n.name == "section"]
    assert len(sections) == 1
    assert sections[0].args[0] == "Chapter One"
