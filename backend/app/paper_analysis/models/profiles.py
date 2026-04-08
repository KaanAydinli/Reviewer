from dataclasses import dataclass

from .enums import WordCountTarget
from .specs import FormatSpec, ReferenceSpec


@dataclass(slots=True)
class VenueProfile:
    id: str
    format_spec: FormatSpec
    reference_spec: ReferenceSpec

    @property
    def max_pages(self) -> int | None:
        return self.format_spec.max_pages

    @property
    def required_sections(self) -> list[str]:
        return self.format_spec.required_sections

    @property
    def max_words(self) -> int | None:
        return self.format_spec.max_words

    @property
    def word_count_target(self) -> WordCountTarget:
        return self.format_spec.word_count_target

    @property
    def include_references_in_word_count(self) -> bool:
        return self.format_spec.include_references_in_word_count

    @property
    def include_appendices_in_word_count(self) -> bool:
        return self.format_spec.include_appendices_in_word_count

    @property
    def include_footnotes_in_word_count(self) -> bool:
        return self.format_spec.include_footnotes_in_word_count

    @property
    def citation_style(self) -> str:
        return self.reference_spec.style_id
