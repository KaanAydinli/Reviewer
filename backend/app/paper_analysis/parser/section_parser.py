from __future__ import annotations

import uuid

from ..models.enums import SectionType
from ..models.latex_object import LatexCommand, LatexEnvironment, LatexObject
from ..models.parsed_field import ParsedField
from ..models.parsing import ParsingIssue
from ..models.profiles import VenueProfile
from ..models.section import Section
from .latex_commands import SECTION_COMMAND_LEVELS, SECTION_TYPE_KEYWORDS
from .utils import all_nodes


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
        # Walk only direct children of \begin{document} so that section
        # commands inside figures/tables are ignored, and the abstract
        # environment can be detected without double-counting its children.
        doc_nodes = self._document_body(nodes)
        sections: list[Section] = []
        order = 0
        current_cmd: LatexCommand | None = None
        current_body: list[LatexObject] = []

        for node in doc_nodes:
            if isinstance(node, LatexEnvironment) and node.name == "abstract":
                if current_cmd is not None:
                    sections.append(self._make_section(current_cmd, current_body, order))
                    order += 1
                    current_cmd = None
                    current_body = []
                sections.append(self._make_abstract_section(node, order))
                order += 1

            elif self._is_section_command(node):
                if current_cmd is not None:
                    sections.append(self._make_section(current_cmd, current_body, order))
                    order += 1
                current_cmd = node  # type: ignore[assignment]
                current_body = []

            elif current_cmd is not None:
                current_body.append(node)

        if current_cmd is not None:
            sections.append(self._make_section(current_cmd, current_body, order))

        return sections

    def _make_section(
        self,
        command: LatexCommand,
        body: list[LatexObject],
        order: int,
    ) -> Section:
        title = command.args[0].strip()
        end_line = body[-1].end_line if body else command.end_line
        return Section(
            id=str(uuid.uuid4()),
            title=ParsedField(value=title, confidence=1.0),
            type=self._infer_type(title),
            level=SECTION_COMMAND_LEVELS[command.name],
            body=ParsedField(value=body, confidence=1.0),
            order=order,
            start_line=command.start_line,
            end_line=end_line,
        )

    def _make_abstract_section(self, env: LatexEnvironment, order: int) -> Section:
        return Section(
            id=str(uuid.uuid4()),
            title=ParsedField(value="Abstract", confidence=1.0),
            type=SectionType.ABSTRACT,
            level=1,
            body=ParsedField(value=env.children, confidence=1.0),
            order=order,
            start_line=env.start_line,
            end_line=env.end_line,
        )

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    def _document_body(self, nodes: list[LatexObject]) -> list[LatexObject]:
        """Return direct children of \\begin{document}, or top-level nodes as fallback."""
        for node in nodes:
            if isinstance(node, LatexEnvironment) and node.name == "document":
                return node.children
        return nodes

    def _infer_type(self, title: str) -> SectionType:
        key = title.strip().lower()
        for keyword, section_type in SECTION_TYPE_KEYWORDS.items():
            if keyword in key:
                return section_type
        return SectionType.OTHER

    def _is_section_command(self, node: LatexObject) -> bool:
        return (
            isinstance(node, LatexCommand)
            and node.name in SECTION_COMMAND_LEVELS
            and bool(node.args)
        )
