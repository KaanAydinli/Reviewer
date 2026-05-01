from __future__ import annotations

import re

from ..models.latex_object import LatexCommand, LatexEnvironment, LatexObject, LatexText
from ..models.parsed_field import ParsedField


_WORD_RE = re.compile(r"[A-Za-z0-9]+(?:['-][A-Za-z0-9]+)*")
_VISIBLE_COMMAND_ARG_INDEXES: dict[str, tuple[int, ...]] = {
    "textbf": (0,),
    "textit": (0,),
    "emph": (0,),
    "underline": (0,),
    "textrm": (0,),
    "textsf": (0,),
    "texttt": (0,),
    "mbox": (0,),
    "caption": (0,),
    "title": (0,),
    "section": (0,),
    "section*": (0,),
    "subsection": (0,),
    "subsection*": (0,),
    "subsubsection": (0,),
    "subsubsection*": (0,),
    "paragraph": (0,),
    "paragraph*": (0,),
    "subparagraph": (0,),
    "subparagraph*": (0,),
    "href": (1,),
    "nameref": (0,),
}
_SKIPPED_COMMANDS = {
    "cite",
    "citet",
    "citep",
    "citealt",
    "citealp",
    "citeauthor",
    "Citeauthor",
    "parencite",
    "textcite",
    "autocite",
    "footcite",
    "nocite",
    "ref",
    "pageref",
    "eqref",
    "label",
    "bibliography",
    "bibliographystyle",
    "printbibliography",
    "includegraphics",
    "input",
    "include",
    "url",
    "doi",
    "email",
    "orcid",
    "acmDOI",
    "acmISBN",
    "acmPrice",
}
_SKIPPED_ENVIRONMENTS = {
    "thebibliography",
    "equation",
    "equation*",
    "align",
    "align*",
    "eqnarray",
    "eqnarray*",
    "math",
    "displaymath",
    "verbatim",
    "lstlisting",
    "tabular",
    "tabular*",
    "tabularx",
    "tabulary",
    "longtable",
    "array",
}


def all_nodes(nodes: list[LatexObject]) -> list[LatexObject]:
    """Flatten a LatexObject tree into a single depth-first list."""
    result = []
    for node in nodes:
        result.append(node)
        if isinstance(node, LatexEnvironment):
            result.extend(all_nodes(node.children))
    return result


def count_words_in_text(text: str | None) -> int:
    if not text:
        return 0
    return len(_WORD_RE.findall(text))


def count_visible_words(
    nodes: list[LatexObject],
    *,
    include_footnotes: bool = True,
) -> ParsedField[int]:
    return ParsedField(
        value=_count_visible_words(nodes, include_footnotes=include_footnotes),
        confidence=1.0,
    )


def count_footnote_words(nodes: list[LatexObject]) -> ParsedField[int]:
    return ParsedField(
        value=_count_footnote_words(nodes),
        confidence=1.0,
    )


def count_visible_words_in_fragment(
    fragment: str | None,
    *,
    include_footnotes: bool = True,
) -> int:
    if not fragment:
        return 0

    if "\\" not in fragment and "{" not in fragment and "}" not in fragment:
        return count_words_in_text(fragment)

    from .latex_parser import LatexParser

    return _count_visible_words(
        LatexParser().parse(fragment),
        include_footnotes=include_footnotes,
    )


def count_footnote_words_in_fragment(fragment: str | None) -> int:
    if not fragment:
        return 0

    if "\\" not in fragment and "{" not in fragment and "}" not in fragment:
        return 0

    from .latex_parser import LatexParser

    return _count_footnote_words(LatexParser().parse(fragment))


def _count_visible_words(
    nodes: list[LatexObject],
    *,
    include_footnotes: bool,
) -> int:
    total = 0

    for node in nodes:
        if isinstance(node, LatexText):
            total += count_words_in_text(node.content)
            continue

        if isinstance(node, LatexEnvironment):
            if node.name in _SKIPPED_ENVIRONMENTS:
                continue
            total += _count_visible_words(
                node.children,
                include_footnotes=include_footnotes,
            )
            continue

        if isinstance(node, LatexCommand):
            if node.name == "footnote":
                if include_footnotes and node.args:
                    total += sum(
                        count_visible_words_in_fragment(
                            arg,
                            include_footnotes=include_footnotes,
                        )
                        for arg in node.args
                    )
                continue

            if node.name in _SKIPPED_COMMANDS:
                continue

            visible_indexes = _VISIBLE_COMMAND_ARG_INDEXES.get(node.name, ())
            for index in visible_indexes:
                if index < len(node.args):
                    total += count_visible_words_in_fragment(
                        node.args[index],
                        include_footnotes=include_footnotes,
                    )

    return total


def _count_footnote_words(nodes: list[LatexObject]) -> int:
    total = 0

    for node in nodes:
        if isinstance(node, LatexEnvironment):
            if node.name in _SKIPPED_ENVIRONMENTS:
                continue
            total += _count_footnote_words(node.children)
            continue

        if isinstance(node, LatexCommand):
            if node.name == "footnote":
                total += sum(
                    count_visible_words_in_fragment(arg, include_footnotes=True)
                    for arg in node.args
                )
                continue

            visible_indexes = _VISIBLE_COMMAND_ARG_INDEXES.get(node.name, ())
            for index in visible_indexes:
                if index < len(node.args):
                    total += count_footnote_words_in_fragment(node.args[index])

    return total
