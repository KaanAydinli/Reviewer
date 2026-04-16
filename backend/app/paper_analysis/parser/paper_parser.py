from __future__ import annotations

from ..models.citation import Citation
from ..models.lab import LabProfile
from ..models.latex_object import LatexCommand, LatexEnvironment, LatexObject
from ..models.metadata import PaperMetadata
from ..models.paper import Paper
from ..models.parsed_field import ParsedField
from ..models.issues import ParseResult, Issue
from ..models.profiles import VenueProfile
from ..models.project import OverleafProject
from ..models.reference import Reference
from ..models.enums import SectionType, WordCountTarget
from ..models.section import Section
from .citation_parser import CitationParser
from .crossref_enricher import CrossRefEnricher
from .format_parser import FormatParser
from .latex_compiler import LatexCompiler
from .latex_parser import LatexParser
from .metadata_parser import MetadataParser
from .reference_parser import ReferenceParser
from .section_parser import SectionParser
from .utils import count_footnote_words_in_fragment, count_visible_words_in_fragment

class PaperParser:

    def parse(
        self,
        paper_id: str,
        project: OverleafProject,
        venue_profile: VenueProfile,
        lab_profile: LabProfile | None = None,
    ) -> ParseResult:
        issues: list[Issue] = []

        tree = self._build_tree(project)

        metadata, metadata_issues = self._parse_metadata(tree, project.name, lab_profile)
        issues.extend(metadata_issues)

        page_count, page_count_issues = self._parse_page_count(project)
        metadata.page_count = page_count
        issues.extend(page_count_issues)

        sections, section_issues = self._parse_sections(tree, venue_profile)
        issues.extend(section_issues)
        metadata.front_matter_word_count = self._calculate_front_matter_word_count(metadata)
        metadata.front_matter_footnote_word_count = self._calculate_front_matter_footnote_word_count(metadata)
        metadata.body_word_count = self._calculate_body_word_count(sections)
        metadata.body_footnote_word_count = self._calculate_body_footnote_word_count(sections)
        metadata.abstract_word_count = self._calculate_abstract_word_count(sections)
        metadata.abstract_footnote_word_count = self._calculate_abstract_footnote_word_count(sections)
        metadata.references_word_count = self._calculate_references_word_count(sections)
        metadata.references_footnote_word_count = self._calculate_references_footnote_word_count(sections)
        metadata.appendix_word_count = self._calculate_appendix_word_count(sections)
        metadata.appendix_footnote_word_count = self._calculate_appendix_footnote_word_count(sections)
        metadata.footnote_word_count = self._calculate_footnote_word_count(metadata)
        metadata.word_count = self._calculate_total_word_count(metadata)

        references, reference_issues = self._parse_references(tree, project)
        issues.extend(reference_issues)

        if venue_profile.reference_spec.verify_via_crossref:
            enrich_issues = self._enrich_references(references)
            issues.extend(enrich_issues)

        citations, citation_issues = self._parse_citations(tree)
        issues.extend(citation_issues)

        paper_format, format_issues = self._parse_format(tree)
        issues.extend(format_issues)

        paper = Paper(
            id=paper_id,
            source_project_name=project.main_tex_file.name,
            metadata=metadata,
            sections=ParsedField(value=sections, confidence=1.0),
            references=ParsedField(value=references, confidence=1.0),
            citations=ParsedField(value=citations, confidence=1.0),
            tree=ParsedField(value=tree, confidence=1.0),
            paper_format=paper_format,
        )

        return ParseResult(
            paper=paper,
            issues=issues,
            success=True,
            combined_tex=self._build_combined_tex(project),
        )

    # ------------------------------------------------------------------
    # Step 1 — build the full document tree
    # ------------------------------------------------------------------

    def _build_tree(self, project: OverleafProject) -> list[LatexObject]:
        """
        Parses main_tex_file into a nested LatexObject tree.
        When it encounters \\input{foo} or \\include{foo}, resolves the
        target in project.project_files and inlines its tree at that position.
        Returns a flat-rooted list of LatexObject nodes (commands, texts, environments).
        """
        parser = LatexParser()
        return self._inline_inputs(
            parser.parse(project.main_tex_file.content),
            project,
            parser,
        )

    def _inline_inputs(
        self,
        nodes: list[LatexObject],
        project: OverleafProject,
        parser: LatexParser,
    ) -> list[LatexObject]:
        """
        Walks a node list and replaces every \\input / \\include command with
        the parsed tree of the referenced file. Recurses so nested \\input
        chains are fully resolved.
        """
        result: list[LatexObject] = []
        for node in nodes:
            if (
                isinstance(node, LatexCommand)
                and node.name in ("input", "include")
                and node.args
            ):
                content = self._resolve_input(node.args[0], project)
                if content:
                    sub_nodes = parser.parse(content)
                    result.extend(self._inline_inputs(sub_nodes, project, parser))
                # if content is empty (file not found) — silently skip the node
            elif isinstance(node, LatexEnvironment):
                # recurse into environment children so \input inside
                # \begin{document} ... \end{document} is also resolved
                result.append(LatexEnvironment(
                    start_line=node.start_line,
                    end_line=node.end_line,
                    raw_text=node.raw_text,
                    name=node.name,
                    children=self._inline_inputs(node.children, project, parser),
                ))
            else:
                result.append(node)
        return result

    def _resolve_input(self, command_argument: str, project: OverleafProject) -> str:
        """
        Given the argument of \\input or \\include (e.g. 'sections/intro' or 'intro.tex'),
        finds the matching ProjectFile and returns its raw content.
        Returns empty string if no match is found.

        Matching strategy (in order):
        1. Exact path match against ProjectFile.path
        2. Path match after appending '.tex' (\\input{sections/intro} → sections/intro.tex)
        3. Filename-only match as a fallback for flat projects
        """
        candidate = command_argument.strip()

        for project_file in project.project_files:
            if project_file.path == candidate:
                return project_file.content

        # try appending .tex if not already present
        if not candidate.endswith(".tex"):
            candidate_tex = candidate + ".tex"
            for project_file in project.project_files:
                if project_file.path == candidate_tex:
                    return project_file.content

        # fallback — match by filename only (handles flat project structures)
        filename = candidate.split("/")[-1]
        if not filename.endswith(".tex"):
            filename += ".tex"
        for project_file in project.project_files:
            if project_file.name == filename:
                return project_file.content

        return ""

    def _build_combined_tex(self, project: OverleafProject) -> str:
        """
        Produces a single combined .tex string with all \\input / \\include
        references replaced by the content of the referenced files (recursively).
        Used by the paper converter to send the full source to the LLM in one shot.
        """
        return self._inline_tex(project.main_tex_file.content, project)

    def _inline_tex(self, content: str, project: OverleafProject) -> str:
        """
        Walks the raw text line by line. When a line contains \\input{...} or
        \\include{...} as the only meaningful content, replaces it with the
        inlined content of the referenced file (recursively). All other lines
        are copied verbatim — comments, whitespace, and formatting are preserved.
        """
        import re
        lines: list[str] = []
        pattern = re.compile(r"^\s*\\(?:input|include)\{([^}]+)\}\s*$")
        for line in content.splitlines(keepends=True):
            match = pattern.match(line)
            if match:
                file_content = self._resolve_input(match.group(1), project)
                if file_content:
                    lines.append(self._inline_tex(file_content, project))
                # if file not found — skip the \input line silently
            else:
                lines.append(line)
        return "".join(lines)

    # ------------------------------------------------------------------
    # Step 2 — sub-parsers (each receives the full document tree)
    # ------------------------------------------------------------------

    def _parse_metadata(
        self,
        nodes: list[LatexObject],
        project_name: str = "",
        lab_profile: LabProfile | None = None,
    ) -> tuple[PaperMetadata, list[Issue]]:
 
        return MetadataParser().parse(nodes, project_name, lab_profile)

    def _parse_sections(
        self, nodes: list[LatexObject], venue_profile: VenueProfile
    ) -> tuple[list[Section], list[Issue]]:
        return SectionParser().parse(nodes, venue_profile)

    def _parse_page_count(
        self, project: OverleafProject
    ) -> tuple[ParsedField[int], list[Issue]]:
        return LatexCompiler().get_page_count(project)

    def _parse_references(
        self, nodes: list[LatexObject], project: OverleafProject
    ) -> tuple[list[Reference], list[Issue]]:
        """
        Handles two input formats (all papers are assumed to be LaTeX/Overleaf):
        1. .bib files  — located via project.project_files (type == BIB); preferred
        2. \\bibitem   — found inside thebibliography environment in nodes; fallback
        """
        return ReferenceParser().parse(nodes, project)

    def _enrich_references(
        self, references: list[Reference]
    ) -> list[Issue]:
        return CrossRefEnricher().enrich(references)

    def _parse_citations(
        self, nodes: list[LatexObject]
    ) -> tuple[list[Citation], list[Issue]]:
        return CitationParser().parse(nodes)

    def _parse_format(
        self, nodes: list[LatexObject]
    ) -> tuple[object, list[Issue]]:
        return FormatParser().parse(nodes)

    def _calculate_front_matter_word_count(
        self,
        metadata: PaperMetadata,
    ) -> ParsedField[int]:
        total = self._count_front_matter_words(metadata)
        return ParsedField(value=total, confidence=1.0, raw_segment=str(total))

    def _calculate_front_matter_footnote_word_count(
        self,
        metadata: PaperMetadata,
    ) -> ParsedField[int]:
        total = self._count_front_matter_footnote_words(metadata)
        return ParsedField(value=total, confidence=1.0, raw_segment=str(total))

    def _is_appendix_section(self, section: Section) -> bool:
        return section.is_appendix

    def _calculate_body_word_count(
        self,
        sections: list[Section],
    ) -> ParsedField[int]:
        total = sum(
            section.word_count.value or 0
            for section in sections
            if (
                section.type != SectionType.ABSTRACT
                and section.type != SectionType.REFERENCES
                and not section.is_appendix
            )
        )
        return ParsedField(value=total, confidence=1.0, raw_segment=str(total))

    def _calculate_body_footnote_word_count(
        self,
        sections: list[Section],
    ) -> ParsedField[int]:
        total = sum(
            section.footnote_word_count.value or 0
            for section in sections
            if (
                section.type != SectionType.ABSTRACT
                and section.type != SectionType.REFERENCES
                and not section.is_appendix
            )
        )
        return ParsedField(value=total, confidence=1.0, raw_segment=str(total))

    def _calculate_abstract_word_count(
        self,
        sections: list[Section],
    ) -> ParsedField[int]:
        total = sum(
            section.word_count.value or 0
            for section in sections
            if section.type == SectionType.ABSTRACT
        )
        return ParsedField(value=total, confidence=1.0, raw_segment=str(total))

    def _calculate_abstract_footnote_word_count(
        self,
        sections: list[Section],
    ) -> ParsedField[int]:
        total = sum(
            section.footnote_word_count.value or 0
            for section in sections
            if section.type == SectionType.ABSTRACT
        )
        return ParsedField(value=total, confidence=1.0, raw_segment=str(total))

    def _calculate_references_word_count(
        self,
        sections: list[Section],
    ) -> ParsedField[int]:
        total = sum(
            section.word_count.value or 0
            for section in sections
            if section.type == SectionType.REFERENCES
        )
        return ParsedField(value=total, confidence=1.0, raw_segment=str(total))

    def _calculate_references_footnote_word_count(
        self,
        sections: list[Section],
    ) -> ParsedField[int]:
        total = sum(
            section.footnote_word_count.value or 0
            for section in sections
            if section.type == SectionType.REFERENCES
        )
        return ParsedField(value=total, confidence=1.0, raw_segment=str(total))

    def _calculate_appendix_word_count(
        self,
        sections: list[Section],
    ) -> ParsedField[int]:
        total = sum(
            section.word_count.value or 0
            for section in sections
            if section.is_appendix
        )
        return ParsedField(value=total, confidence=1.0, raw_segment=str(total))

    def _calculate_appendix_footnote_word_count(
        self,
        sections: list[Section],
    ) -> ParsedField[int]:
        total = sum(
            section.footnote_word_count.value or 0
            for section in sections
            if section.is_appendix
        )
        return ParsedField(value=total, confidence=1.0, raw_segment=str(total))

    def _calculate_footnote_word_count(
        self,
        metadata: PaperMetadata,
    ) -> ParsedField[int]:
        total = (
            (metadata.front_matter_footnote_word_count.value or 0)
            + (metadata.body_footnote_word_count.value or 0)
            + (metadata.abstract_footnote_word_count.value or 0)
            + (metadata.references_footnote_word_count.value or 0)
            + (metadata.appendix_footnote_word_count.value or 0)
        )
        return ParsedField(value=total, confidence=1.0, raw_segment=str(total))

    def _calculate_total_word_count(
        self,
        metadata: PaperMetadata,
    ) -> ParsedField[int]:
        total = (
            (metadata.front_matter_word_count.value or 0)
            + (metadata.body_word_count.value or 0)
            + (metadata.abstract_word_count.value or 0)
            + (metadata.references_word_count.value or 0)
            + (metadata.appendix_word_count.value or 0)
            + (metadata.footnote_word_count.value or 0)
        )
        return ParsedField(value=total, confidence=1.0, raw_segment=str(total))

    def _count_front_matter_words(self, metadata: PaperMetadata) -> int:
        title_source = metadata.title.raw_segment or metadata.title.value
        authors_source = metadata.authors.raw_segment

        total = count_visible_words_in_fragment(title_source, include_footnotes=False)
        total += count_visible_words_in_fragment(authors_source, include_footnotes=False)
        return total

    def _count_front_matter_footnote_words(self, metadata: PaperMetadata) -> int:
        title_source = metadata.title.raw_segment or metadata.title.value
        authors_source = metadata.authors.raw_segment

        total = count_footnote_words_in_fragment(title_source)
        total += count_footnote_words_in_fragment(authors_source)
        return total
