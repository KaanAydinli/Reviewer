from dataclasses import dataclass, field

from .enums import WordCountTarget


@dataclass(slots=True)
class FormatSpec:
    id: str
    style_id: str
    description: str = ""
    required_elements: list[str] = field(default_factory=list)
    required_sections: list[str] = field(default_factory=list)
    section_order: list[str] = field(default_factory=list)
    max_pages: int | None = None
    max_words: int | None = None
    word_count_target: WordCountTarget = WordCountTarget.BODY
    include_references_in_word_count: bool = False
    include_appendices_in_word_count: bool = False
    include_footnotes_in_word_count: bool = True
    title_required: bool = True
    min_authors: int = 1
    style_constraints: list[str] = field(default_factory=list)


@dataclass(slots=True)
class ReferenceSpec:
    id: str
    style_id: str
    description: str = ""
    name_order: str = ""
    punctuation_style: str = ""
    required_fields_by_type: list[str] = field(default_factory=list)
    capitalization_rules: list[str] = field(default_factory=list)
    punctuation_rules: list[str] = field(default_factory=list)
    field_order: list[str] = field(default_factory=list)
    doi_pattern: str = ""
    url_pattern: str = ""
