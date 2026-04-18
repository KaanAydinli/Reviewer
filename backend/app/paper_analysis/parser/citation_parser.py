from __future__ import annotations

from ..models.citation import Citation
from ..models.enums import CommandType
from ..models.latex_object import LatexCommand, LatexObject
from ..models.parsing import ParsingIssue
from .latex_commands import NON_CITE_CITATION_COMMANDS
from .utils import all_nodes


class CitationParser:

    def parse(
        self,
        nodes: list[LatexObject],
    ) -> tuple[list[Citation], list[ParsingIssue]]:
        issues: list[ParsingIssue] = []
        citations = self._extract_citations(nodes)
        return citations, issues

    # ------------------------------------------------------------------
    # Extraction
    # ------------------------------------------------------------------

    def _extract_citations(self, nodes: list[LatexObject]) -> list[Citation]:
        from ..models.latex_object import LatexText
        flat = all_nodes(nodes)
        citations: list[Citation] = []

        for i, node in enumerate(flat):
            if not self._is_citation_command(node):
                continue

            prev_node = flat[i - 1] if i > 0 else None
            next_node = flat[i + 1] if i < len(flat) - 1 else None

            pre_text = prev_node.content.strip() if isinstance(prev_node, LatexText) else None
            post_text = next_node.content.strip() if isinstance(next_node, LatexText) else None

            citations.extend(self._citations_from_command(node, pre_text, post_text))  # type: ignore[arg-type]

        return citations

    def _citations_from_command(
        self,
        command: LatexCommand,
        pre_text: str | None,
        post_text: str | None,
    ) -> list[Citation]:
        """
        Given a citation command, produce one Citation per key.
        Handles multi-key cites: \\cite{key1, key2} → two Citation objects.
        All share the same pre_text, post_text, location, and raw_text.
        """
        raw = command.args[0]
        keys = [k.strip() for k in raw.split(",") if k.strip()]
        return [
            Citation(
                key=key,
                raw_text=command.raw_text,
                location=command.start_line,
                pre_text=pre_text,
                post_text=post_text,
            )
            for key in keys
        ]

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    def _is_citation_command(self, node: LatexObject) -> bool:
        return (
            isinstance(node, LatexCommand)
            and node.type == CommandType.CITATION
            and bool(node.args)
            and node.name not in NON_CITE_CITATION_COMMANDS
        )
