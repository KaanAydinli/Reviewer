from ..models.latex_object import LatexObject
from ..models.metadata import PaperMetadata
from ..models.paper import Paper
from ..models.parsing import ParseResult, ParsingIssue
from ..models.profiles import VenueProfile
from ..models.project import OverleafProject
from ..models.reference import Reference
from ..models.section import Section


class PaperParser:

    def parse(self, project: OverleafProject, venue_profile: VenueProfile) -> ParseResult:
        ...

    # ------------------------------------------------------------------
    # Step 1 — build the full document tree
    # ------------------------------------------------------------------

    def _extract_full_lines(self, project: OverleafProject) -> list[LatexObject]:
        """
        Parses main_tex_file into a nested LatexObject tree.
        When it encounters \\input{foo} or \\include{foo}, resolves the
        target in project.project_files and inlines its tree at that position.
        Returns a flat-rooted list of LatexObject nodes (commands, texts, environments).
        """
        ...

    def _resolve_input(self, command_argument: str, project: OverleafProject) -> str:
        """
        Given the argument of \\input or \\include (e.g. 'sections/intro' or 'intro.tex'),
        finds the matching ProjectFile and returns its raw content.
        Returns empty string if no match is found.
        """
        ...

    # ------------------------------------------------------------------
    # Step 2 — sub-parsers (each receives the full document tree)
    # ------------------------------------------------------------------

    def _parse_metadata(
        self, nodes: list[LatexObject]
    ) -> tuple[PaperMetadata, list[ParsingIssue]]:
        ...

    def _parse_sections(
        self, nodes: list[LatexObject], venue_profile: VenueProfile
    ) -> tuple[list[Section], list[ParsingIssue]]:
        ...

    def _parse_references(
        self, nodes: list[LatexObject], project: OverleafProject
    ) -> tuple[list[Reference], list[ParsingIssue]]:
        """
        Handles three input formats:
        1. .bib files  — located via project.project_files (type == BIB)
        2. \\bibitem   — found inside thebibliography environment in nodes
        3. raw inline  — unstructured text inside thebibliography (no \\bibitem)
        """
        ...
