from __future__ import annotations

from ..models.enums import SectionType
from ..models.latex_object import LatexCommand, LatexEnvironment, LatexObject
from ..models.parsed_field import ParsedField
from ..models.parsing import ParsingIssue
from ..models.profiles import VenueProfile
from ..models.section import Section
from .latex_commands import SECTION_COMMAND_LEVELS, SECTION_TYPE_KEYWORDS


class SectionParser:

    def parse(
        self,
        nodes: list[LatexObject],
        venue_profile: VenueProfile,
    ) -> tuple[list[Section], list[ParsingIssue]]:
        issues: list[ParsingIssue] = []
        sections = self._build_sections(nodes, issues)
        return sections, issues

    # ------------------------------------------------------------------
    # Section building
    # ------------------------------------------------------------------

    def _build_sections(
        self, nodes: list[LatexObject], issues: list[ParsingIssue]
    ) -> list[Section]:
        ...

    def _make_section(
        self,
        command: LatexCommand,
        body: list[LatexObject],
        order: int,
    ) -> Section:
        ...

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    def _infer_type(self, title: str) -> SectionType:
        ...

    def _is_section_command(self, node: LatexObject) -> bool:
        return (
            isinstance(node, LatexCommand)
            and node.name in SECTION_COMMAND_LEVELS
            and bool(node.args)
        )
