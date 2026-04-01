from dataclasses import dataclass, field

from .authors import PaperAuthor
from .enums import Severity
from .paper import Paper
from .parsed_field import ParsedField


@dataclass(slots=True)
class ParsingIssue:
    message: str
    severity: Severity
    id: str = ""
    location: str = ""
    source: str = ""


@dataclass(slots=True)
class PaperMetadata:
    title: ParsedField[str]
    authors: ParsedField[list[PaperAuthor]]
    page_count: ParsedField[int]
    full_lines: ParsedField[list[str]]


@dataclass(slots=True)
class ParseResult:
    paper: Paper
    issues: list[ParsingIssue] = field(default_factory=list)
    success: bool = True