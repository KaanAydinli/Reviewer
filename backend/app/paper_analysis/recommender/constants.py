from __future__ import annotations

from ..models.enums import PaperType

# LLM call settings shared across all recommenders
RECOMMENDER_MAX_ATTEMPTS = 2
RECOMMENDER_MAX_OUTPUT_TOKENS = 128

# Human-readable descriptions for each PaperType, used in the type recommendation prompt
PAPER_TYPE_DESCRIPTIONS: dict[PaperType, str] = {
    PaperType.ACADEMIC_RESEARCH: "Original research contribution with novel findings, methodology, or theory.",
    PaperType.SURVEY:            "Systematic review or survey of existing literature in a field.",
    PaperType.CONFERENCE:        "Short paper submitted to a conference, typically 4–8 pages.",
    PaperType.WORKSHOP:          "Position paper or early-stage work for a workshop.",
    PaperType.THESIS:            "Full academic thesis (Bachelor, Master, or PhD).",
}

VALID_PAPER_TYPES: list[str] = [t.value for t in PaperType]

# Venue recommender settings
VENUE_RECOMMENDER_MAX_OUTPUT_TOKENS = 512
VENUE_RECOMMENDATION_COUNT = 3

# Template URL recommender settings
TEMPLATE_URL_MAX_OUTPUT_TOKENS = 128
TEMPLATE_URL_VERIFY_TIMEOUT = 5.0  # seconds for HTTP reachability check
