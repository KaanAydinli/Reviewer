from dataclasses import dataclass, field
from typing import Optional

from .authors import PaperAuthor
from .latex_line import LatexLine
from .parsed_field import ParsedField
from .reference import Reference
from .section import Section
from .citation import Citation
from .enums import SectionType


@dataclass(slots=True)
class Paper:
    title: ParsedField[str] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    authors: ParsedField[list[PaperAuthor]] = field(
        default_factory=lambda: ParsedField(value=[], confidence=0.0)
    )
    sections: ParsedField[list[Section]] = field(
        default_factory=lambda: ParsedField(value=[], confidence=0.0)
    )
    references: ParsedField[list[Reference]] = field(
        default_factory=lambda: ParsedField(value=[], confidence=0.0)
    )
    ##TODO Discusss Whether to add in text citations as well --> later 
    citations: ParsedField[list["Citation"]] = field(
        default_factory=lambda: ParsedField(value=[], confidence=0.0)
    )
    page_count: ParsedField[int] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    full_lines: ParsedField[list[LatexLine]] = field(
        default_factory=lambda: ParsedField(value=[], confidence=0.0)
    )


    def get_section_by_type(self, section_type: SectionType) -> Optional[Section]:
        for section in self.sections.value or []:
            if section.type == section_type:
                return section
        return None

    def has_section(self, section_type: SectionType) -> bool:
        return self.get_section_by_type(section_type) is not None