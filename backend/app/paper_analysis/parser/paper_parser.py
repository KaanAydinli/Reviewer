from ..models.latex_line import LatexLine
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
    # Step 1 — flatten all tex files into a single ordered line list
    # ------------------------------------------------------------------

    def _extract_full_lines(self, project: OverleafProject) -> list[LatexLine]:
        """
        Walks main_tex_file line by line.
        When it encounters \\input{foo} or \\include{foo}, resolves the
        target in project.project_files and inlines its lines at that position.
        Returns a flat, globally-numbered list of LatexLine objects.
        """
        ...

    def _resolve_input(self, command_argument: str, project: OverleafProject) -> list[str]:
        """
        Given the argument of \\input or \\include (e.g. 'sections/intro' or 'intro.tex'),
        finds the matching ProjectFile and returns its raw lines.
        Returns [] if no match is found.
        """
        ...

    # ------------------------------------------------------------------
    # Step 2 — sub-parsers (each receives the full flat line list)
    # ------------------------------------------------------------------

    def _parse_metadata(
        self, lines: list[LatexLine]
    ) -> tuple[PaperMetadata, list[ParsingIssue]]:
        ...

    def _parse_sections(
        self, lines: list[LatexLine], venue_profile: VenueProfile
    ) -> tuple[list[Section], list[ParsingIssue]]:
        ...

    def _parse_references(
        self, lines: list[LatexLine], project: OverleafProject
    ) -> tuple[list[Reference], list[ParsingIssue]]:
        """
        Handles three input formats:
        1. .bib files  — located via project.project_files (type == BIB)
        2. \\bibitem   — found inside thebibliography environment in lines
        3. raw inline  — unstructured text inside thebibliography (no \\bibitem)
        """
        ...
