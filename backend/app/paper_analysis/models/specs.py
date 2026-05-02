from dataclasses import dataclass, field

from .enums import CitationOrdering, WordCountTarget


@dataclass(slots=True)
class FormatSpec:
    id: str
    style_id: str
    description: str = ""
    required_elements: list[str] = field(default_factory=list)
    required_sections: list[str] = field(default_factory=list)
    section_order: list[str] = field(default_factory=list)
    min_pages: int | None = 0
    max_pages: int | None = None
    min_words: int | None = 0
    max_words: int | None = None
    min_abstract_words: int | None = None
    max_abstract_words: int | None = None
    word_count_target: WordCountTarget = WordCountTarget.BODY
    include_references_in_word_count: bool = False
    include_appendices_in_word_count: bool = False
    include_footnotes_in_word_count: bool = True
    title_required: bool = True
    min_authors: int = 1
    style_constraints: list[str] = field(default_factory=list)

    # ------------------------------------------------------------------ document class
    # None = venue does not enforce a specific class.
    # All populated by the connector from the DB — never hardcoded in Python.
    required_document_class: str | None = None
    required_class_options: list[str] = field(default_factory=list)
    forbidden_class_options: list[str] = field(default_factory=list)
    # Venue admins should explicitly whitelist safe extra options.
    # If this is empty, options not listed in required_class_options still warn.
    # If populated, only required + allowed options are treated as known.
    allowed_class_options: list[str] = field(default_factory=list)

    # ------------------------------------------------------------------ packages
    required_packages: list[str] = field(default_factory=list)
    forbidden_packages: list[str] = field(default_factory=list)

    # ------------------------------------------------------------------ layout constraints
    # None = venue does not enforce this dimension.
    required_font_size_pt: int | None = None
    required_column_count: int | None = None
    required_paper_size: str | None = None

    # ------------------------------------------------------------------ override permissions
    # True = the venue allows authors to use this kind of override command.
    # False = using the override is a violation (e.g. margin hacks are forbidden).
    allow_geometry_override: bool = True
    allow_margin_setlength: bool = True
    allow_line_spacing_override: bool = True
    allow_negative_vspace: bool = True
    allow_fontsize_override: bool = True


@dataclass(slots=True)
class CitationStyle:
    """
    A recognised citation style (e.g. IEEE, APA, ACM).
    bibliography_names holds every \bibliographystyle{} value that maps to
    this style (e.g. ["ieee", "IEEEtran", "IEEEtranS"]).
    Resolved by the connector from the citation_style + bibliography_name DB tables.
    """
    id: str
    name: str
    bibliography_names: list[str] = field(default_factory=list)


@dataclass(slots=True)
class ReferenceSpec:
    """
    Venue-specific reference requirements.
    accepted_styles is resolved by the connector — rules never touch the DB directly.

    citation_ordering controls CitationOrderRule behaviour:
      "numbered"    — citations must appear in order of first use (IEEE, Vancouver)
      "author_year" — order is not checked (APA, ACM)
      ""            — ordering check skipped entirely
    String (not enum) so new ordering types can be added from the DB without code changes.
    """
    id: str
    accepted_styles: list[CitationStyle] = field(default_factory=list)
    citation_ordering: CitationOrdering = CitationOrdering.NONE
    verify_via_crossref: bool = False
    description: str = ""
