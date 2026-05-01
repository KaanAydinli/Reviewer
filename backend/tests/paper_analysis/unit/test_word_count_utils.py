from backend.app.paper_analysis.models.enums import CommandType
from backend.app.paper_analysis.models.latex_object import LatexCommand, LatexEnvironment, LatexText
from backend.app.paper_analysis.parser.utils import (
    count_footnote_words,
    count_footnote_words_in_fragment,
    count_visible_words,
    count_visible_words_in_fragment,
    count_words_in_text,
)


def test_count_words_in_text_handles_basic_tokens() -> None:
    assert count_words_in_text("Alpha beta gamma.") == 3
    assert count_words_in_text("state-of-the-art author's 2024") == 3


def test_count_visible_words_counts_visible_text_and_formatting_args() -> None:
    nodes = [
        LatexText(start_line=1, end_line=1, raw_text="Hello world", content="Hello world"),
        LatexCommand(
            start_line=1,
            end_line=1,
            raw_text=r"\textbf{Bold words}",
            name="textbf",
            type=CommandType.OTHER,
            args=["Bold words"],
        ),
    ]

    assert count_visible_words(nodes).value == 4


def test_count_visible_words_skips_citations_and_references_environment() -> None:
    nodes = [
        LatexText(start_line=1, end_line=1, raw_text="Visible text", content="Visible text"),
        LatexCommand(
            start_line=1,
            end_line=1,
            raw_text=r"\cite{smith2020}",
            name="cite",
            type=CommandType.CITATION,
            args=["smith2020"],
        ),
        LatexEnvironment(
            start_line=2,
            end_line=4,
            raw_text=r"\begin{thebibliography}...\end{thebibliography}",
            name="thebibliography",
            children=[
                LatexText(start_line=3, end_line=3, raw_text="Ref entry words", content="Ref entry words")
            ],
        ),
    ]

    assert count_visible_words(nodes).value == 2


def test_count_visible_words_in_fragment_handles_nested_visible_commands() -> None:
    fragment = r"bold {\large large bold} text"

    assert count_visible_words_in_fragment(fragment) == 4


def test_count_visible_words_counts_only_visible_href_text() -> None:
    nodes = [
        LatexCommand(
            start_line=1,
            end_line=1,
            raw_text=r"\href{https://example.com}{Visible link text}",
            name="href",
            type=CommandType.OTHER,
            args=["https://example.com", "Visible link text"],
        ),
        LatexCommand(
            start_line=1,
            end_line=1,
            raw_text=r"\url{https://example.com/path}",
            name="url",
            type=CommandType.OTHER,
            args=["https://example.com/path"],
        ),
    ]

    assert count_visible_words(nodes).value == 3


def test_count_visible_words_can_exclude_footnotes() -> None:
    nodes = [
        LatexText(start_line=1, end_line=1, raw_text="Body text", content="Body text"),
        LatexCommand(
            start_line=1,
            end_line=1,
            raw_text=r"\footnote{Footnote words}",
            name="footnote",
            type=CommandType.OTHER,
            args=["Footnote words"],
        ),
    ]

    assert count_visible_words(nodes, include_footnotes=True).value == 4
    assert count_visible_words(nodes, include_footnotes=False).value == 2


def test_count_footnote_words_counts_only_footnote_content() -> None:
    nodes = [
        LatexText(start_line=1, end_line=1, raw_text="Body text", content="Body text"),
        LatexCommand(
            start_line=1,
            end_line=1,
            raw_text=r"\footnote{Footnote words}",
            name="footnote",
            type=CommandType.OTHER,
            args=["Footnote words"],
        ),
    ]

    assert count_footnote_words(nodes).value == 2


def test_count_footnote_words_in_fragment_handles_nested_commands() -> None:
    fragment = r"text \footnote{Footnote \textbf{visible} words}"
    assert count_footnote_words_in_fragment(fragment) == 3


def test_count_visible_words_counts_caption_but_skips_tabular_text() -> None:
    nodes = [
        LatexEnvironment(
            start_line=1,
            end_line=5,
            raw_text="figure",
            name="figure",
            children=[
                LatexCommand(
                    start_line=2,
                    end_line=2,
                    raw_text=r"\caption{Visible figure caption}",
                    name="caption",
                    type=CommandType.OTHER,
                    args=["Visible figure caption"],
                ),
                LatexEnvironment(
                    start_line=3,
                    end_line=4,
                    raw_text="tabular",
                    name="tabular",
                    children=[
                        LatexText(
                            start_line=3,
                            end_line=3,
                            raw_text="Cell text should not count",
                            content="Cell text should not count",
                        )
                    ],
                ),
            ],
        )
    ]

    assert count_visible_words(nodes).value == 3
