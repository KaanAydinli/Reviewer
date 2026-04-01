from dataclasses import dataclass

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
    def citation_style(self) -> str:
        return self.reference_spec.style_id
