from dataclasses import dataclass
from typing import Optional

from .enums import CommandType


@dataclass(slots=True)
class LatexLine:
    line_number: int
    raw_text: str
    is_comment: bool = False
    command_name: Optional[str] = None       # e.g. "section", "cite", "begin"
    command_type: Optional[CommandType] = None
    command_argument: Optional[str] = None   # e.g. "Introduction" from \section{Introduction}
