from __future__ import annotations

import uuid

from ..models.enums import SectionType
from ..models.latex_object import LatexCommand, LatexEnvironment, LatexObject
from ..models.parsed_field import ParsedField
from ..models.parsing import ParsingIssue
from ..models.profiles import VenueProfile
from ..models.section import Section
from .latex_commands import SECTION_COMMAND_LEVELS, SECTION_TYPE_KEYWORDS
from .utils import (
    count_footnote_words,
    count_footnote_words_in_fragment,
    count_visible_words,
    count_visible_words_in_fragment,
)


class SectionParser:

    def parse(
        self,
        nodes: list[LatexObject],
        venue_profile: VenueProfile,
    ) -> tuple[list[Section], list[ParsingIssue]]:
        issues: list[ParsingIssue] = []
        sections = self._build_sections(nodes, issues, venue_profile)
        return sections, issues

    # ------------------------------------------------------------------
    # Section building
    # ------------------------------------------------------------------

    def _build_sections(
        self,
        nodes: list[LatexObject],
        issues: list[ParsingIssue],
        venue_profile: VenueProfile,
    ) -> list[Section]:
        # Walk only direct children of \begin{document} so that section
        # commands inside figures/tables are ignored, and the abstract
        # environment can be detected without double-counting its children.
        doc_nodes = self._document_body(nodes)
        sections: list[Section] = []
        order = 0
        current_cmd: LatexCommand | None = None
        current_body: list[LatexObject] = []
        leading_body: list[LatexObject] = []
        in_appendix = False

        for node in doc_nodes:
            if isinstance(node, LatexCommand) and node.name == "appendix":
                if current_cmd is None and leading_body:
                    sections.append(
                        self._make_unsectioned_section(
                            leading_body,
                            order,
                            venue_profile,
                            in_appendix=in_appendix,
                        )
                    )
                    order += 1
                    leading_body = []
                elif current_cmd is not None:
                    sections.append(
                        self._make_section(
                            current_cmd,
                            current_body,
                            order,
                            venue_profile,
                            in_appendix=in_appendix,
                        )
                    )
                    order += 1
                    current_cmd = None
                    current_body = []
                in_appendix = True
                continue

            if isinstance(node, LatexEnvironment) and node.name == "abstract":
                if current_cmd is None and leading_body:
                    sections.append(
                        self._make_unsectioned_section(
                            leading_body,
                            order,
                            venue_profile,
                            in_appendix=in_appendix,
                        )
                    )
                    order += 1
                    leading_body = []
                if current_cmd is not None:
                    sections.append(
                        self._make_section(
                            current_cmd,
                            current_body,
                            order,
                            venue_profile,
                            in_appendix=in_appendix,
                        )
                    )
                    order += 1
                    current_cmd = None
                    current_body = []
                sections.append(
                    self._make_abstract_section(node, order, venue_profile)
                )
                order += 1

            elif self._is_section_command(node):
                if current_cmd is None and leading_body:
                    sections.append(
                        self._make_unsectioned_section(
                            leading_body,
                            order,
                            venue_profile,
                            in_appendix=in_appendix,
                        )
                    )
                    order += 1
                    leading_body = []
                if current_cmd is not None:
                    sections.append(
                        self._make_section(
                            current_cmd,
                            current_body,
                            order,
                            venue_profile,
                            in_appendix=in_appendix,
                        )
                    )
                    order += 1
                current_cmd = node  # type: ignore[assignment]
                current_body = []

            elif current_cmd is not None:
                current_body.append(node)

            elif not self._is_non_body_preamble_node(node):
                leading_body.append(node)

        if current_cmd is not None:
            sections.append(
                self._make_section(
                    current_cmd,
                    current_body,
                    order,
                    venue_profile,
                    in_appendix=in_appendix,
                )
            )
        elif leading_body:
            sections.append(
                self._make_unsectioned_section(
                    leading_body,
                    order,
                    venue_profile,
                    in_appendix=in_appendix,
                )
            )

        return sections

    def _make_section(
        self,
        command: LatexCommand,
        body: list[LatexObject],
        order: int,
        venue_profile: VenueProfile,
        in_appendix: bool,
    ) -> Section:
        title = command.args[0].strip()
        end_line = body[-1].end_line if body else command.end_line
        body_word_count = count_visible_words(
            body,
            include_footnotes=False,
        ).value or 0
        body_footnote_word_count = count_footnote_words(body).value or 0
        total_word_count = body_word_count + count_visible_words_in_fragment(
            title,
            include_footnotes=False,
        )
        total_footnote_word_count = body_footnote_word_count + count_footnote_words_in_fragment(
            title,
        )
        return Section(
            id=str(uuid.uuid4()),
            title=ParsedField(value=title, confidence=1.0),
            type=self._infer_type(title),
            level=SECTION_COMMAND_LEVELS[command.name],
            body=ParsedField(value=body, confidence=1.0),
            word_count=ParsedField(value=total_word_count, confidence=1.0),
            footnote_word_count=ParsedField(value=total_footnote_word_count, confidence=1.0),
            is_appendix=in_appendix,
            order=order,
            start_line=command.start_line,
            end_line=end_line,
        )

    def _make_abstract_section(
        self,
        env: LatexEnvironment,
        order: int,
        venue_profile: VenueProfile,
    ) -> Section:
        body_word_count = count_visible_words(
            env.children,
            include_footnotes=False,
        ).value or 0
        body_footnote_word_count = count_footnote_words(env.children).value or 0
        return Section(
            id=str(uuid.uuid4()),
            title=ParsedField(value="Abstract", confidence=1.0),
            type=SectionType.ABSTRACT,
            level=1,
            body=ParsedField(value=env.children, confidence=1.0),
            word_count=ParsedField(
                value=body_word_count + count_visible_words_in_fragment("Abstract", include_footnotes=False),
                confidence=1.0,
            ),
            footnote_word_count=ParsedField(value=body_footnote_word_count, confidence=1.0),
            order=order,
            start_line=env.start_line,
            end_line=env.end_line,
        )

    def _make_unsectioned_section(
        self,
        body: list[LatexObject],
        order: int,
        venue_profile: VenueProfile,
        in_appendix: bool,
    ) -> Section:
        start_line = body[0].start_line if body else 0
        end_line = body[-1].end_line if body else start_line
        word_count = count_visible_words(
            body,
            include_footnotes=False,
        ).value or 0
        footnote_word_count = count_footnote_words(body).value or 0

        return Section(
            id=str(uuid.uuid4()),
            title=ParsedField(value="Unsectioned Content", confidence=1.0),
            type=SectionType.OTHER,
            level=0,
            body=ParsedField(value=body, confidence=1.0),
            word_count=ParsedField(value=word_count, confidence=1.0),
            footnote_word_count=ParsedField(value=footnote_word_count, confidence=1.0),
            is_appendix=in_appendix,
            order=order,
            start_line=start_line,
            end_line=end_line,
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

    def _is_non_body_preamble_node(self, node: LatexObject) -> bool:
        return isinstance(node, LatexCommand) and node.name in {"maketitle"}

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
