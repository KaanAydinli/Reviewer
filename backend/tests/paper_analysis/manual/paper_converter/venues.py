"""
Pre-built VenueProfiles for manual conversion tests.

Usage in config.json:
  "source_venue": "acm_sigconf"
  "target_venue": "ieee_conference"

Add new venues here as needed. These are intentionally permissive —
they won't fail on minor formatting details so the LLM conversion
output is the thing under test, not the checkers.
"""
from __future__ import annotations

from backend.app.paper_analysis.models.enums import CitationOrdering
from backend.app.paper_analysis.models.profiles import VenueProfile
from backend.app.paper_analysis.models.specs import CitationStyle, FormatSpec, ReferenceSpec

# ------------------------------------------------------------------
# Citation styles
# ------------------------------------------------------------------

_IEEE_STYLE = CitationStyle(
    id="IEEEtran",
    name="IEEE",
    bibliography_names=["IEEEtran", "IEEEtranS", "ieee"],
)

_ACM_STYLE = CitationStyle(
    id="ACM-Reference-Format",
    name="ACM",
    bibliography_names=["ACM-Reference-Format", "acm"],
)

_PLAIN_STYLE = CitationStyle(
    id="plain",
    name="Plain",
    bibliography_names=["plain", "unsrt", "alpha"],
)

# ------------------------------------------------------------------
# Venue profiles
# ------------------------------------------------------------------

VENUES: dict[str, VenueProfile] = {
    "ieee_conference": VenueProfile(
        id="ieee_conference",
        format_spec=FormatSpec(
            id="ieee_conference_format",
            style_id="IEEEtran",
            description="IEEE two-column conference paper",
            required_document_class="IEEEtran",
            required_class_options=["conference"],
            required_column_count=2,
            max_pages=8,
        ),
        reference_spec=ReferenceSpec(
            id="ieee_conference_ref",
            accepted_styles=[_IEEE_STYLE],
            citation_ordering=CitationOrdering.NUMBERED,
        ),
    ),

    "acm_sigconf": VenueProfile(
        id="acm_sigconf",
        format_spec=FormatSpec(
            id="acm_sigconf_format",
            style_id="acmart",
            description="ACM SIGCONF two-column paper",
            required_document_class="acmart",
            required_class_options=["sigconf"],
            allowed_class_options=["authordraft", "review", "anonymous"],
            required_column_count=2,
            max_pages=10,
            # acmart loads these internally — explicitly including them causes
            # conflicts (e.g. \Bbbk already defined from amssymb)
            forbidden_packages=[
                "amssymb",
                "hyperref",
                "geometry",
                "booktabs",
                "caption",
                "subcaption",
            ],
        ),
        reference_spec=ReferenceSpec(
            id="acm_sigconf_ref",
            accepted_styles=[_ACM_STYLE],
            citation_ordering=CitationOrdering.NONE,
        ),
    ),

    "acm_sigplan": VenueProfile(
        id="acm_sigplan",
        format_spec=FormatSpec(
            id="acm_sigplan_format",
            style_id="acmart",
            description="ACM SIGPLAN conference paper",
            required_document_class="acmart",
            required_class_options=["sigplan"],
            required_column_count=2,
            max_pages=12,
        ),
        reference_spec=ReferenceSpec(
            id="acm_sigplan_ref",
            accepted_styles=[_ACM_STYLE],
            citation_ordering=CitationOrdering.AUTHOR_YEAR,
        ),
    ),

    "neurips": VenueProfile(
        id="neurips",
        format_spec=FormatSpec(
            id="neurips_format",
            style_id="neurips",
            description="NeurIPS single-column paper",
            required_document_class="article",
            required_column_count=1,
            max_pages=9,
        ),
        reference_spec=ReferenceSpec(
            id="neurips_ref",
            accepted_styles=[_PLAIN_STYLE],
            citation_ordering=CitationOrdering.NUMBERED,
        ),
    ),

    "generic": VenueProfile(
        id="generic",
        format_spec=FormatSpec(
            id="generic_format",
            style_id="generic",
            description="No venue-specific constraints — used as a permissive fallback",
        ),
        reference_spec=ReferenceSpec(
            id="generic_ref",
        ),
    ),
}


def get_venue(name: str) -> VenueProfile:
    """Returns the VenueProfile for the given name. Raises KeyError if unknown."""
    if name not in VENUES:
        raise KeyError(
            f"Unknown venue '{name}'. Available: {', '.join(sorted(VENUES))}"
        )
    return VENUES[name]
