from dataclasses import dataclass, field

from .enums import SectionType
from .latex_object import LatexObject
from .parsed_field import ParsedField


@dataclass(slots=True)
class Section:
    title: ParsedField[str]
    id: str = ""
    type: SectionType = SectionType.OTHER
    content: ParsedField[str] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    # "body" — the parsed content nodes that make up this section's text,
    # as opposed to its heading (title) or structural metadata (type, order).
    body: ParsedField[list[LatexObject]] = field(
        default_factory=lambda: ParsedField(value=[], confidence=0.0)
    )
    word_count: ParsedField[int] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    footnote_word_count: ParsedField[int] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    is_appendix: bool = False
    order: int = 0
    level: int = 1              # 1=\section, 2=\subsection, 3=\subsubsection
    start_line: int = 0
    end_line: int = 0
