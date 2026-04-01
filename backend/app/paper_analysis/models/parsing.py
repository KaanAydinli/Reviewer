from dataclasses import dataclass, field

from .enums import Severity
from .paper import Paper


@dataclass(slots=True)
class ParsingIssue:
    message: str
    severity: Severity
    id: str = ""
    location: str = ""
    source: str = ""


@dataclass(slots=True)
class ParseResult:
    paper: Paper
    issues: list[ParsingIssue] = field(default_factory=list)
    success: bool = True
