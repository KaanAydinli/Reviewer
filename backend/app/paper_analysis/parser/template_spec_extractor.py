from __future__ import annotations

from dataclasses import dataclass, field

from ..models.parsed_field import ParsedField
from ..models.specs import FormatSpec
from .format_parser import FormatParser
from .latex_parser import LatexParser
from .metadata_parser import MetadataParser


@dataclass(slots=True)
class SpecDraft:
    r"""
    A partially populated FormatSpec produced from a venue's official LaTeX template.

    Fields that require human judgment (forbidden_packages, forbidden_class_options,
    max_pages, max_words, required_sections, section_order) are left at their
    FormatSpec defaults and listed in ``unresolvable`` so a reviewer knows what
    still needs manual input.

    Usage::

        draft = TemplateSpecExtractor().extract(template_tex, style_id="ieee")
        spec  = draft.spec                 # pre-filled FormatSpec
        style = draft.detected_bib_style   # ParsedField[str] — suggested citation style
        notes = draft.unresolvable         # list of fields that need a human
    """

    spec: FormatSpec
    detected_bib_style: ParsedField[str] = field(
        default_factory=lambda: ParsedField(value=None, confidence=0.0)
    )
    unresolvable: list[str] = field(default_factory=list)


class TemplateSpecExtractor:
    r"""
    Derives a partial :class:`~backend.app.paper_analysis.models.specs.FormatSpec`
    draft from a venue's official LaTeX template file.

    This is semantically different from running FormatParser on a *user* paper:
    - A ``\geometry`` call in an official template means the venue *requires* that
      geometry — it is NOT flagged as a suspicious override.
    - All ``\usepackage`` calls are assumed to be packages the venue template uses;
      a human reviewer should decide which are "required" vs "optional" before
      persisting the spec to the database.

    Fields the extractor populates automatically:
    - ``required_document_class``
    - ``required_class_options``  (all options from the template)
    - ``required_packages``       (all packages — trim manually)
    - ``required_font_size_pt``   (from explicit class option, e.g. ``11pt``)
    - ``required_column_count``   (from explicit class option, e.g. ``twocolumn``)
    - ``required_paper_size``     (from explicit class option, e.g. ``a4paper``)
    - ``detected_bib_style``      (from \bibliographystyle, biblatex style=, or document class)

    Fields that cannot be extracted automatically (listed in ``SpecDraft.unresolvable``):
    - ``forbidden_class_options`` — template doesn't say what is forbidden
    - ``forbidden_packages``      — template doesn't say what is forbidden
    - ``max_pages`` / ``max_words`` — not present in a .tex template
    - ``required_sections``       — structural intent is not machine-readable
    - ``section_order``           — structural intent is not machine-readable
    """

    _UNRESOLVABLE = [
        "forbidden_class_options",
        "forbidden_packages",
        "max_pages",
        "max_words",
        "required_sections",
        "section_order",
    ]

    def extract(self, template_tex: str, *, style_id: str = "extracted") -> SpecDraft:
        """
        Parse *template_tex* and return a :class:`SpecDraft`.

        Parameters
        ----------
        template_tex:
            Full content of the venue's ``.tex`` template file.
        style_id:
            Short identifier written into ``FormatSpec.style_id``
            (e.g. ``"ieee"``, ``"acm"``).  Defaults to ``"extracted"``.
        """
        nodes = LatexParser().parse(template_tex)
        fmt, _ = FormatParser().parse(nodes)
        meta, _ = MetadataParser().parse(nodes)

        spec = FormatSpec(
            id="draft",
            style_id=style_id,
            required_document_class=fmt.document_class.value,
            required_class_options=list(fmt.class_options.value),
            required_packages=list(fmt.packages.value),
            required_font_size_pt=fmt.font_size_pt.value,
            required_column_count=fmt.column_count.value,
            required_paper_size=fmt.paper_size.value,
        )

        return SpecDraft(
            spec=spec,
            detected_bib_style=meta.citation_style,
            unresolvable=list(self._UNRESOLVABLE),
        )
