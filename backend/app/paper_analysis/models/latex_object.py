from abc import ABC
from dataclasses import dataclass, field
from typing import TYPE_CHECKING

from .enums import CommandType

if TYPE_CHECKING:
    pass


@dataclass(slots=True)
class LatexObject(ABC):
    start_line: int
    end_line: int
    raw_text: str


@dataclass(slots=True)
class LatexText(LatexObject):
    content: str = ""


@dataclass(slots=True)
class LatexCommand(LatexObject):
    name: str = ""
    type: CommandType = CommandType.OTHER
    optional_args: list[str] = field(default_factory=list)
    args: list[str] = field(default_factory=list)


@dataclass(slots=True)
class LatexEnvironment(LatexObject):
    name: str = ""
    children: list[LatexObject] = field(default_factory=list)
