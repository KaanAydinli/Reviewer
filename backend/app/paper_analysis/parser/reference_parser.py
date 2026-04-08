from __future__ import annotations

from ..models.enums import ReferenceSource, ReferenceType, Severity
from ..models.latex_object import LatexCommand, LatexEnvironment, LatexObject
from ..models.parsed_field import ParsedField
from ..models.parsing import ParsingIssue
from ..models.project import OverleafProject, ProjectFile
from ..models.reference import Reference


class ReferenceParser:

    def parse(
        self,
        nodes: list[LatexObject],
        project: OverleafProject,
    ) -> tuple[list[Reference], list[ParsingIssue]]:
        issues: list[ParsingIssue] = []

        bib_files = self._find_bib_files(project)
        if bib_files:
            references = self._parse_bib_files(bib_files)
            return references, issues

        references = self._parse_bibitems(nodes, issues)
        if references:
            return references, issues

        issues.append(ParsingIssue(
            message="No references found: no .bib files and no \\bibitem entries detected.",
            severity=Severity.WARNING,
        ))
        return [], issues

    # ------------------------------------------------------------------
    # Format 1 — .bib files
    # ------------------------------------------------------------------

    def _find_bib_files(self, project: OverleafProject) -> list[ProjectFile]:
        """Return all .bib ProjectFiles from the project."""
        ...

    def _parse_bib_files(self, bib_files: list[ProjectFile]) -> list[Reference]:
        """Parse all .bib files and return a flat list of References."""
        ...

    def _parse_bib_entry(self, raw_entry: str) -> Reference | None:
        """
        Parse one BibTeX entry block, e.g.:
          @article{key, author={...}, title={...}, year={2020}}
        Returns None if the block cannot be parsed.
        """
        ...

    # ------------------------------------------------------------------
    # Format 2 — \\bibitem inside thebibliography environment
    # ------------------------------------------------------------------

    def _parse_bibitems(
        self, nodes: list[LatexObject], issues: list[ParsingIssue]
    ) -> list[Reference]:
        """Find thebibliography environment and parse each \\bibitem entry."""
        ...

    def _parse_bibitem_entry(
        self, key: str, body_nodes: list[LatexObject]
    ) -> Reference:
        """
        Build a Reference from a \\bibitem{key} and the nodes that follow it
        until the next \\bibitem or end of thebibliography.
        Confidence is lower than .bib since structure is inferred from raw text.
        """
        ...
