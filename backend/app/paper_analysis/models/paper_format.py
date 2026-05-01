from __future__ import annotations

from dataclasses import dataclass, field

from .parsed_field import ParsedField


@dataclass(slots=True)
class PaperFormat:
    """
    Extracted formatting properties of a LaTeX document.

    Populated by FormatParser from the LatexObject tree.
    All ParsedField values reflect what is literally written in the document —
    class-implied defaults are never inferred here; that is the checker's job.

    Override detection flags (has_*) are True when the author has used a command
    that tampers with the document's base layout. These are paired with
    FormatSpec.allow_* fields: if has_X is True and allow_X is False → violation.

    Font variation inside specific environments (title, abstract, footnotes) is
    class-defined behaviour and does NOT set any has_* flag.
    """

    # ------------------------------------------------------------------ class
    document_class: ParsedField[str | None] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    class_options: ParsedField[list[str]] = field(
        default_factory=lambda: ParsedField(value=[], confidence=0.0)
    )

    # ------------------------------------------------------------------ packages
    packages: ParsedField[list[str]] = field(
        default_factory=lambda: ParsedField(value=[], confidence=0.0)
    )

    # ------------------------------------------------------------------ derived layout properties
    # Derived from class_options by FormatParser (None when not explicit in options).
    # Class-implied defaults (e.g. IEEEtran → 10pt) are NOT filled here.
    font_size_pt: ParsedField[int | None] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    column_count: ParsedField[int | None] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    paper_size: ParsedField[str | None] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )

    # ------------------------------------------------------------------ override detection
    # Non-zero confidence when the author has used a globally-scoped override command.
    # Commands inside \begin{abstract}, \begin{figure}, \maketitle, etc. are ignored.
    # start_line/end_line point to the first detected offending command.
    has_geometry_override: ParsedField[bool] = field(
        default_factory=lambda: ParsedField(value=False, confidence=0.0)
    )
    has_margin_setlength: ParsedField[bool] = field(
        default_factory=lambda: ParsedField(value=False, confidence=0.0)
    )
    has_line_spacing_override: ParsedField[bool] = field(
        default_factory=lambda: ParsedField(value=False, confidence=0.0)
    )
    has_negative_vspace: ParsedField[bool] = field(
        default_factory=lambda: ParsedField(value=False, confidence=0.0)
    )
    has_fontsize_override: ParsedField[bool] = field(
        default_factory=lambda: ParsedField(value=False, confidence=0.0)
    )
