from dataclasses import dataclass, field
from typing import Optional

from .authors import PaperAuthor
from .citation import Citation
from .enums import SectionType
from .latex_object import LatexObject
from .metadata import PaperMetadata
from .paper_format import PaperFormat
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
    # "tree" — the full nested LatexObject parse tree of the entire document,
    # built by inlining all \input/\include files into one rooted structure.
    # Sub-parsers read from this; raw text is never re-read after this point.
    tree: ParsedField[list[LatexObject]] = field(
        default_factory=lambda: ParsedField(value=[], confidence=0.0)
    )
    paper_format: PaperFormat = field(default_factory=PaperFormat)

    @property
    def title(self) -> ParsedField[str]:
        return self.metadata.title

    @property
    def authors(self) -> ParsedField[list[PaperAuthor]]:
        return self.metadata.authors

    @property
    def page_count(self) -> ParsedField[int]:
        return self.metadata.page_count

    @property
    def front_matter_word_count(self) -> ParsedField[int]:
        return self.metadata.front_matter_word_count

    @property
    def footnote_word_count(self) -> ParsedField[int]:
        return self.metadata.footnote_word_count

    @property
    def body_word_count(self) -> ParsedField[int]:
        return self.metadata.body_word_count

    @property
    def word_count(self) -> ParsedField[int]:
        return self.metadata.word_count

    @property
    def abstract_word_count(self) -> ParsedField[int]:
        return self.metadata.abstract_word_count

    @property
    def references_word_count(self) -> ParsedField[int]:
        return self.metadata.references_word_count

    @property
    def appendix_word_count(self) -> ParsedField[int]:
        return self.metadata.appendix_word_count

    @property
    def citation_style(self) -> ParsedField[str]:
        return self.metadata.citation_style

    def get_section_by_type(self, section_type: SectionType) -> Optional[Section]:
        for section in self.sections.value or []:
            if section.type == section_type:
                return section
        return None

    def has_section(self, section_type: SectionType) -> bool:
        return self.get_section_by_type(section_type) is not None

    @property
    def has_references(self) -> bool:
        return bool(self.references.value)
