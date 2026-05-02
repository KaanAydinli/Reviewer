from __future__ import annotations

# Maximum characters to feed from a single .sty / .cls file to the LLM
# (style files can be enormous — cap to avoid context overflow)
STYLE_FILE_CHAR_LIMIT = 8_000

# Maximum tokens for the LLM enhancement response
ENHANCEMENT_MAX_OUTPUT_TOKENS = 2048

# Number of LLM call attempts before giving up on JSON parsing
ENHANCEMENT_MAX_ATTEMPTS = 3

# Multi-candidate thresholds: if ≤ MAX candidates, run all; if > MAX, pick top SELECT by file size
MULTI_CANDIDATE_MAX = 7
MULTI_CANDIDATE_SELECT = 3

# Fields the deterministic extractor fills — LLM answers are cross-checked against these
STRUCTURAL_FIELDS: frozenset[str] = frozenset({
    "required_document_class",
    "required_class_options",
    "required_packages",
    "required_font_size_pt",
    "required_column_count",
    "required_paper_size",
})

# Fields only the LLM can fill from prose/comments — go straight to llm_inferred
PROSE_ONLY_FIELDS: frozenset[str] = frozenset({
    "max_pages",
    "max_words",
    "required_sections",
    "section_order",
    "forbidden_packages",
    "forbidden_class_options",
})

# Venue description generator settings
DESCRIPTION_MAX_OUTPUT_TOKENS = 300
DESCRIPTION_MAX_ATTEMPTS = 2

# All keys the LLM response JSON must contain
ENHANCEMENT_REQUIRED_KEYS: frozenset[str] = frozenset({
    "required_document_class",
    "required_class_options",
    "required_packages",
    "required_font_size_pt",
    "required_column_count",
    "required_paper_size",
    "max_pages",
    "max_words",
    "required_sections",
    "section_order",
    "forbidden_packages",
    "forbidden_class_options",
    "notes",
})
