from dataclasses import dataclass, field


@dataclass(slots=True)
class FormatProfile:
    max_pages: int | None = None
    required_sections: list[str] = field(default_factory=list)


@dataclass(slots=True)
class ReferenceProfile:
    citation_style: str = ""


@dataclass(slots=True)
class VenueProfile:
    format_profile: FormatProfile
    reference_profile: ReferenceProfile