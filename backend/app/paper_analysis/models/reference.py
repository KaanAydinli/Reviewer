from dataclasses import dataclass, field

from .authors import ReferenceAuthor
from .enums import ReferenceSource, ReferenceType
from .parsed_field import ParsedField


@dataclass(slots=True)
class Reference:
    raw_text: str | None = None
    authors: ParsedField[list[ReferenceAuthor]] = field(
        default_factory=lambda: ParsedField(value=[], confidence=0.0)
    )
    title: ParsedField[str] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    year: ParsedField[int] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    venue: ParsedField[str] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    pages: ParsedField[str] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    doi: ParsedField[str] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    citation_key: str = ""
    type: ReferenceType = ReferenceType.UNKNOWN
    source: ReferenceSource = ReferenceSource.BIB_FILE