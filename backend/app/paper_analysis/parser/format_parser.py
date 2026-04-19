from __future__ import annotations

from ..models.latex_object import LatexCommand, LatexObject
from ..models.paper_format import PaperFormat
from ..models.parsed_field import ParsedField

_DETECTED: ParsedField[bool] = ParsedField(value=True, confidence=1.0)


def _override(node: LatexCommand) -> ParsedField[bool]:
    return ParsedField(value=True, confidence=1.0, start_line=node.start_line, end_line=node.end_line)
from ..models.issues import Issue
from .constants import (
    COLUMN_OPTIONS,
    FONT_SIZE_OPTIONS,
    LINE_SPACING_COMMANDS,
    MARGIN_LENGTHS,
    PAPER_SIZE_OPTIONS,
)
from .utils import all_nodes


class FormatParser:
    r"""
    Extracts formatting properties from a LatexObject tree into a PaperFormat.

    Reads:
      - \documentclass / \documentstyle -> document_class, class_options
      - \usepackage                     -> packages (supports comma-separated multi-import)
      - class_options                   -> font_size_pt, column_count, paper_size (derived)
      - override commands               -> has_* detection flags

    Class-implied defaults (e.g. IEEEtran -> 10pt when no size option is given) are NOT
    inferred here. FormatParser reports only what is literally present in the document.
    The format checker rule resolves implied defaults from the document_class name.

    Font variations that are class-defined behaviour (title larger, abstract smaller,
    footnotes in 8pt) are intentionally NOT flagged -- only globally-scoped override
    commands set has_fontsize_override.
    """

    def parse(self, nodes: list[LatexObject]) -> tuple[PaperFormat, list[Issue]]:
        fmt = PaperFormat()

        document_class, class_options = self._extract_document_class(nodes)
        fmt.document_class = document_class
        fmt.class_options = class_options

        fmt.packages = self._extract_packages(nodes)
        fmt.font_size_pt = self._derive_font_size(class_options.value)
        fmt.column_count = self._derive_column_count(class_options.value)
        fmt.paper_size = self._derive_paper_size(class_options.value)

        for node in all_nodes(nodes):
            if isinstance(node, LatexCommand):
                self._detect_overrides(node, fmt)

        return fmt, []

    # ------------------------------------------------------------------ document class

    def _extract_document_class(
        self, nodes: list[LatexObject]
    ) -> tuple[ParsedField[str | None], ParsedField[list[str]]]:
        for node in all_nodes(nodes):
            if isinstance(node, LatexCommand) and node.name in ("documentclass", "documentstyle"):
                cls_name = node.args[0].strip() if node.args else None
                raw_options = node.optional_args[0] if node.optional_args else ""
                options = self._split_csv(raw_options)
                return (
                    ParsedField(
                        value=cls_name,
                        confidence=1.0,
                        raw_segment=node.args[0] if node.args else "",
                        start_line=node.start_line,
                        end_line=node.end_line,
                    ),
                    ParsedField(
                        value=options,
                        confidence=1.0,
                        start_line=node.start_line,
                        end_line=node.end_line,
                    ),
                )
        return (
            ParsedField(value=None, confidence=0.0),
            ParsedField(value=[], confidence=0.0),
        )

    # ------------------------------------------------------------------ packages

    def _extract_packages(self, nodes: list[LatexObject]) -> ParsedField[list[str]]:
        packages: list[str] = []
        first_line: int | None = None
        last_line: int | None = None
        for node in all_nodes(nodes):
            if isinstance(node, LatexCommand) and node.name == "usepackage" and node.args:
                if first_line is None:
                    first_line = node.start_line
                last_line = node.end_line
                for pkg in node.args[0].split(","):
                    name = pkg.strip()
                    if name:
                        packages.append(name)
        if not packages:
            return ParsedField(value=[], confidence=0.0)
        return ParsedField(value=packages, confidence=1.0, start_line=first_line, end_line=last_line)

    # ------------------------------------------------------------------ derived layout properties

    @staticmethod
    def _split_csv(raw: str) -> list[str]:
        return [part.strip() for part in raw.split(",") if part.strip()]

    @staticmethod
    def _derive_font_size(options: list[str]) -> ParsedField[int | None]:
        for opt in options:
            if opt in FONT_SIZE_OPTIONS:
                return ParsedField(value=FONT_SIZE_OPTIONS[opt], confidence=1.0, raw_segment=opt)
        return ParsedField(value=None, confidence=0.0)

    @staticmethod
    def _derive_column_count(options: list[str]) -> ParsedField[int | None]:
        for opt in options:
            if opt in COLUMN_OPTIONS:
                return ParsedField(value=COLUMN_OPTIONS[opt], confidence=1.0, raw_segment=opt)
        return ParsedField(value=None, confidence=0.0)

    @staticmethod
    def _derive_paper_size(options: list[str]) -> ParsedField[str | None]:
        for opt in options:
            if opt in PAPER_SIZE_OPTIONS:
                return ParsedField(value=opt, confidence=1.0, raw_segment=opt)
        return ParsedField(value=None, confidence=0.0)

    # ------------------------------------------------------------------ override detection

    @staticmethod
    def _detect_overrides(node: LatexCommand, fmt: PaperFormat) -> None:
        name = node.name

        if name == "geometry" and not fmt.has_geometry_override.value:
            fmt.has_geometry_override = _override(node)

        elif name == "setlength" and node.args and not fmt.has_margin_setlength.value:
            # \setlength{\textwidth}{14cm} — first arg is the length register
            length = node.args[0].lstrip("\\").strip()
            if length in MARGIN_LENGTHS:
                fmt.has_margin_setlength = _override(node)

        elif name in LINE_SPACING_COMMANDS and not fmt.has_line_spacing_override.value:
            fmt.has_line_spacing_override = _override(node)

        elif name == "vspace" and node.args and not fmt.has_negative_vspace.value:
            # \vspace{-2mm} — negative value squeezes whitespace
            if node.args[0].strip().startswith("-"):
                fmt.has_negative_vspace = _override(node)

        elif name == "fontsize" and not fmt.has_fontsize_override.value:
            # \fontsize{12}{14}\selectfont directly in body text
            fmt.has_fontsize_override = _override(node)

        elif name == "renewcommand" and node.args and not fmt.has_fontsize_override.value:
            # \renewcommand{\normalsize}{...} changes the global body font
            if node.args[0].strip().lstrip("\\") == "normalsize":
                fmt.has_fontsize_override = _override(node)
