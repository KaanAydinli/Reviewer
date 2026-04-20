"""
Edge-case tests for LatexParser — each test loads a fixture file.
Output is printed so you can inspect the parsed tree visually.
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
from backend.app.paper_analysis.parser.latex_parser import LatexParser

FIXTURES = Path(__file__).parent.parent / "fixtures"


# ------------------------------------------------------------------ helpers

def load(fixture: str) -> str:
    return (FIXTURES / fixture / "main.tex").read_text(encoding="utf-8")


def show(nodes: list[LatexObject], indent: int = 0) -> None:
    for n in nodes:
        prefix = "  " * indent
        if isinstance(n, LatexEnvironment):
            print(f"{prefix}ENV  [{n.name}] lines {n.start_line}-{n.end_line}")
            show(n.children, indent + 1)
        elif isinstance(n, LatexCommand):
            print(f"{prefix}CMD  \\{n.name} opt={n.optional_args} args={n.args} type={n.type.value} lines {n.start_line}-{n.end_line}")
        elif isinstance(n, LatexText):
            print(f"{prefix}TEXT {repr(n.content)} lines {n.start_line}-{n.end_line}")


def all_nodes(nodes: list[LatexObject]) -> list[LatexObject]:
    """Flatten the tree into a single list for easy searching."""
    result = []
    for n in nodes:
        result.append(n)
        if isinstance(n, LatexEnvironment):
            result.extend(all_nodes(n.children))
    return result


@pytest.fixture
def parser() -> LatexParser:
    return LatexParser()


# ------------------------------------------------------------------ tests

def test_multiline_argument(parser: LatexParser) -> None:
    """
    \author argument spans multiple lines — _extract_args must track
    brace depth across newlines and return the full content.

    Expected tree (top-level):
      CMD  \documentclass ...
      CMD  \title ...
      CMD  \author  args=['\\n  Alice Smith \\\\\\n  Bob Jones\\n'] ...
      CMD  \date ...
      ENV  [document] ...
    """
    nodes = parser.parse(load("multiline_author"))
    print("\n[test_multiline_argument]")
    show(nodes)

    flat = all_nodes(nodes)
    author = next(n for n in flat if isinstance(n, LatexCommand) and n.name == "author")
    assert len(author.args) == 1
    assert "Alice Smith" in author.args[0]
    assert "Bob Jones" in author.args[0]


def test_nested_braces_in_argument(parser: LatexParser) -> None:
    """
    Nested braces inside \author argument — depth tracking must not stop
    at the inner '}' and must capture the full value including sub-braces.

    Expected:
      CMD  \author  args=['Alice Smith {\\small Department...} \\and Bob...'] ...
    """
    nodes = parser.parse(load("nested_braces"))
    print("\n[test_nested_braces_in_argument]")
    show(nodes)

    flat = all_nodes(nodes)
    author = next(n for n in flat if isinstance(n, LatexCommand) and n.name == "author")
    assert len(author.args) == 1
    assert "Alice Smith" in author.args[0]
    assert r"\small" in author.args[0]


def test_starred_sections(parser: LatexParser) -> None:
    r"""
    Starred commands (\section*, \subsection*) must parse as a single
    command named e.g. 'section*', not split at the '*'.

    Expected (inside document env):
      CMD  \section*  args=['Preface'] type=STRUCTURAL ...
      CMD  \section   args=['Introduction'] type=STRUCTURAL ...
      CMD  \subsection*  args=['Motivation'] type=STRUCTURAL ...
    """
    nodes = parser.parse(load("starred_sections"))
    print("\n[test_starred_sections]")
    show(nodes)

    flat = all_nodes(nodes)
    names = [n.name for n in flat if isinstance(n, LatexCommand)]
    assert "section*" in names
    assert "subsection*" in names
    assert "section" in names

    preface = next(n for n in flat if isinstance(n, LatexCommand) and n.name == "section*" and n.args == ["Preface"])
    assert preface.type == CommandType.STRUCTURAL


def test_acm_style_multiple_args(parser: LatexParser) -> None:
    r"""
    ACM commands with multiple required args — each {…} becomes a
    separate entry in args.

    Expected:
      CMD  \acmConference  args=['ICML', '2024', 'Vienna, Austria'] ...
      CMD  \affiliation  args=['\n  \institution{...}\n  ...'] ...
    """
    nodes = parser.parse(load("acm_style"))
    print("\n[test_acm_style_multiple_args]")
    show(nodes)

    flat = all_nodes(nodes)
    conf = next(n for n in flat if isinstance(n, LatexCommand) and n.name == "acmConference")
    assert conf.args == ["ICML", "2024", "Vienna, Austria"]
    assert conf.type == CommandType.METADATA


def test_natbib_citation_variants(parser: LatexParser) -> None:
    r"""
    All natbib citation commands must be classified as CITATION.
    \citep with two optional args must split them correctly.

    Expected (inside document):
      CMD  \cite      type=CITATION ...
      CMD  \citet     type=CITATION ...
      CMD  \citep     type=CITATION ...
      CMD  \citep     opt=['see also', 'p.~10'] args=['brown2021'] ...
    """
    nodes = parser.parse(load("natbib_citations"))
    print("\n[test_natbib_citation_variants]")
    show(nodes)

    flat = all_nodes(nodes)
    citation_names = {n.name for n in flat if isinstance(n, LatexCommand) and n.type == CommandType.CITATION}
    assert "cite" in citation_names
    assert "citet" in citation_names
    assert "citep" in citation_names
    assert "citeauthor" in citation_names
    assert "citeyear" in citation_names

    full_citep = next(
        n for n in flat
        if isinstance(n, LatexCommand)
        and n.name == "citep"
        and n.optional_args == ["see also", "p.~10"]
    )
    assert full_citep.args == ["brown2021"]


def test_no_document_wrapper(parser: LatexParser) -> None:
    r"""
    File with no \begin{document} — parser must return nodes at the top
    level without wrapping them in a document environment.

    Expected:
      CMD  \section   args=['Introduction'] ...
      TEXT ...
      CMD  \subsection ...
      CMD  \section   args=['Related Work'] ...
    """
    nodes = parser.parse(load("no_document_env"))
    print("\n[test_no_document_wrapper]")
    show(nodes)

    flat = all_nodes(nodes)
    # no document environment at root
    assert not any(isinstance(n, LatexEnvironment) and n.name == "document" for n in nodes)
    # sections parsed correctly
    sections = [n for n in flat if isinstance(n, LatexCommand) and n.name == "section"]
    assert len(sections) == 2


def test_sibling_environments(parser: LatexParser) -> None:
    r"""
    Multiple sibling environments at the same nesting level must
    each become a separate LatexEnvironment node.

    Expected (inside document):
      ENV  [abstract] ...
      ENV  [equation]  (E = mc^2)
      ENV  [equation]  (F = ma)
      ENV  [figure] ...
      ENV  [table] ...
    """
    nodes = parser.parse(load("sibling_environments"))
    print("\n[test_sibling_environments]")
    show(nodes)

    flat = all_nodes(nodes)
    envs = [n for n in flat if isinstance(n, LatexEnvironment)]
    env_names = [e.name for e in envs]

    assert env_names.count("equation") == 2
    assert "abstract" in env_names
    assert "figure" in env_names
    assert "table" in env_names


def test_heavy_comments_skipped(parser: LatexParser) -> None:
    r"""
    Comment lines and inline comments must produce no nodes.
    The commented-out \begin{abstract} block must not appear in the tree.
    The real \begin{abstract} must appear.

    Expected:
      ENV  [abstract]  children contain 'This abstract is real.'
      (no node containing 'should not appear' or 'Ghost Section')
    """
    nodes = parser.parse(load("heavy_comments"))
    print("\n[test_heavy_comments_skipped]")
    show(nodes)

    flat = all_nodes(nodes)
    text_content = " ".join(
        n.content for n in flat if isinstance(n, LatexText)
    ).lower()

    assert "should not appear" not in text_content
    assert "ghost section" not in text_content

    abstract_env = next(n for n in flat if isinstance(n, LatexEnvironment) and n.name == "abstract")
    abstract_text = " ".join(
        n.content for n in abstract_env.children if isinstance(n, LatexText)
    )
    assert "This abstract is real" in abstract_text


def test_newline_before_argument(parser: LatexParser) -> None:
    r"""
    Whitespace (including newlines) between a command name and its
    argument must be ignored — this is valid LaTeX behaviour.

    Expected:
      CMD  \title  args=['Paper With Newline Before Args'] ...
      CMD  \author args=['Jane Doe'] ...
      CMD  \section args=['Introduction'] ...
    """
    nodes = parser.parse(load("newline_before_arg"))
    print("\n[test_newline_before_argument]")
    show(nodes)

    flat = all_nodes(nodes)
    title = next(n for n in flat if isinstance(n, LatexCommand) and n.name == "title")
    assert title.args == ["Paper With Newline Before Args"]

    author = next(n for n in flat if isinstance(n, LatexCommand) and n.name == "author")
    assert author.args == ["Jane Doe"]


def test_custom_and_unknown_commands(parser: LatexParser) -> None:
    r"""
    User-defined commands (\newcommand, \newtheorem, \myabbr, \proj)
    must parse without crashing. Unknown names fall back to OTHER.
    \newtheorem must be classified as STRUCTURAL.

    Expected:
      CMD  \newcommand   type=OTHER (not in map) ...
      CMD  \newtheorem   type=STRUCTURAL ...
    """
    nodes = parser.parse(load("custom_commands"))
    print("\n[test_custom_and_unknown_commands]")
    show(nodes)

    flat = all_nodes(nodes)

    newcommands = [n for n in flat if isinstance(n, LatexCommand) and n.name == "newcommand"]
    assert len(newcommands) >= 2
    assert all(n.type == CommandType.OTHER for n in newcommands)

    newtheorems = [n for n in flat if isinstance(n, LatexCommand) and n.name == "newtheorem"]
    assert len(newtheorems) >= 2
    assert all(n.type == CommandType.STRUCTURAL for n in newtheorems)


# ------------------------------------------------------------------ edge case fixes

def test_escaped_braces_not_counted_for_depth(parser: LatexParser) -> None:
    r"""
    \} inside an argument must NOT close it — it is an escaped literal brace,
    not a structural closing delimiter.

    Without the fix: \texttt{\}} would yield args=['\'] (closes at \})
    With the fix:    \texttt{\}} must yield args=['\}']
    """
    src = r"\texttt{\}}"
    nodes = parser.parse(src)
    print("\n[test_escaped_braces_not_counted_for_depth]")
    show(nodes)

    assert len(nodes) == 1
    cmd = nodes[0]
    assert isinstance(cmd, LatexCommand)
    assert cmd.name == "texttt"
    assert cmd.args == [r"\}"]


def test_comment_inside_argument_excluded(parser: LatexParser) -> None:
    r"""
    % comment text inside an argument must be stripped from the extracted value.

    Without the fix: args=['My Paper % working title\n']
    With the fix:    args=['My Paper ']
    """
    src = "\\title{My Paper % working title\n}"
    nodes = parser.parse(src)
    print("\n[test_comment_inside_argument_excluded]")
    show(nodes)

    assert len(nodes) == 1
    cmd = nodes[0]
    assert isinstance(cmd, LatexCommand)
    assert cmd.name == "title"
    assert "working title" not in cmd.args[0]
    assert "My Paper" in cmd.args[0]


# ------------------------------------------------------------------ line numbers

def test_single_line_command_has_correct_line_numbers(parser: LatexParser) -> None:
    """A command on line 1 gets start_line=1 and end_line=1."""
    nodes = parser.parse(r"\documentclass{article}")
    assert len(nodes) == 1
    cmd = nodes[0]
    assert isinstance(cmd, LatexCommand)
    assert cmd.start_line == 1
    assert cmd.end_line == 1


def test_command_on_third_line_has_correct_start_line(parser: LatexParser) -> None:
    """A command preceded by two newlines starts on line 3."""
    src = "\n\n\\documentclass{article}"
    nodes = parser.parse(src)
    cmds = [n for n in all_nodes(nodes) if isinstance(n, LatexCommand) and n.name == "documentclass"]
    assert len(cmds) == 1
    assert cmds[0].start_line == 3


def test_multiline_command_end_line_is_last_line(parser: LatexParser) -> None:
    """A command whose args span multiple lines has end_line > start_line."""
    src = "\\author{\nAlice\nBob\n}"
    nodes = parser.parse(src)
    assert len(nodes) == 1
    cmd = nodes[0]
    assert isinstance(cmd, LatexCommand)
    assert cmd.start_line == 1
    assert cmd.end_line == 4


def test_environment_start_and_end_lines(parser: LatexParser) -> None:
    """\\begin{document} on line 2, \\end{document} on line 4."""
    src = "\n\\begin{document}\ntext\n\\end{document}"
    nodes = parser.parse(src)
    envs = [n for n in all_nodes(nodes) if isinstance(n, LatexEnvironment) and n.name == "document"]
    assert len(envs) == 1
    assert envs[0].start_line == 2
    assert envs[0].end_line == 4


def test_text_node_line_numbers(parser: LatexParser) -> None:
    """Text node that spans lines 1-2 (leading newline captured) gets start_line=1, end_line=2."""
    src = "\nhello world"
    nodes = parser.parse(src)
    texts = [n for n in all_nodes(nodes) if isinstance(n, LatexText) and "hello" in n.content]
    assert len(texts) == 1
    assert texts[0].start_line == 1
    assert texts[0].end_line == 2


def test_sequential_commands_have_increasing_line_numbers(parser: LatexParser) -> None:
    """Each command on its own line has a strictly increasing start_line."""
    src = "\\documentclass{article}\n\\usepackage{amsmath}\n\\begin{document}\n\\end{document}"
    nodes = parser.parse(src)
    cmds = [n for n in all_nodes(nodes) if isinstance(n, LatexCommand)]
    lines = [c.start_line for c in cmds]
    assert lines == sorted(lines)
    assert lines[0] == 1
    assert lines[1] == 2
