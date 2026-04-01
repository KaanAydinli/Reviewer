from dataclasses import dataclass, field
from typing import Optional

from .authors import PaperAuthor
from .citation import Citation
from .enums import SectionType
from .latex_line import LatexLine
from .metadata import PaperMetadata
from .parsed_field import ParsedField
from .reference import Reference
from .section import Section


@dataclass(slots=True)
class Paper:
    id: str = ""
    source_project_name: str = ""
    metadata: PaperMetadata = field(default_factory=PaperMetadata)
    sections: ParsedField[list[Section]] = field(
        default_factory=lambda: ParsedField(value=[], confidence=0.0)
    )
    references: ParsedField[list[Reference]] = field(
        default_factory=lambda: ParsedField(value=[], confidence=0.0)
    )
    citations: ParsedField[list[Citation]] = field(
        default_factory=lambda: ParsedField(value=[], confidence=0.0)
    )
    full_lines: ParsedField[list[LatexLine]] = field(
        default_factory=lambda: ParsedField(value=[], confidence=0.0)
    )

    @property
    def title(self) -> ParsedField[str]:
        return self.metadata.title

    @property
    def authors(self) -> ParsedField[list[PaperAuthor]]:
        return self.metadata.authors

    @property
    def page_count(self) -> ParsedField[int]:
        return self.metadata.page_count

    def get_section_by_type(self, section_type: SectionType) -> Optional[Section]:
        for section in self.sections.value or []:
            if section.type == section_type:
                return section
        return None

    def has_section(self, section_type: SectionType) -> bool:
        return self.get_section_by_type(section_type) is not None
