from dataclasses import dataclass, field

from .enums import SectionType
from .parsed_field import ParsedField


@dataclass(slots=True)
class Section:
    title: ParsedField[str]
    type: SectionType = SectionType.UNKNOWN
    content: ParsedField[str] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    lines: ParsedField[list[str]] = field(
        default_factory=lambda: ParsedField(value=[], confidence=0.0)
    )
    order: int = 0