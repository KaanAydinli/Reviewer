from __future__ import annotations

from ..models.enums import ReferenceSource, ReferenceType, Severity
from ..models.latex_object import LatexCommand, LatexEnvironment, LatexObject
from ..models.parsed_field import ParsedField
from ..models.parsing import ParsingIssue
from ..models.project import OverleafProject, ProjectFile
from ..models.authors import ReferenceAuthor
from ..models.reference import Reference
from ..models.enums import ProjectFileType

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

        return [f for f in project.project_files if f.type == ProjectFileType.BIB]

    def _parse_bib_files(self, bib_files: list[ProjectFile]) -> list[Reference]:
        """Parse all .bib files and return a flat list of References."""
        references: list[Reference] = []
        for bib_file in bib_files:
            for entry_block in self._split_bib_entries(bib_file.content):
                ref = self._parse_bib_entry(entry_block)
                if ref is not None:
                    references.append(ref)
        return references

    def _split_bib_entries(self, content: str) -> list[str]:
        """Split raw .bib content into individual entry blocks using @ as delimiter."""
        import re
        return [e.strip() for e in re.split(r"(?=@\w)", content) if e.strip().startswith("@")]

    def _parse_bib_entry(self, raw_entry: str) -> Reference | None:
        """
        Parse one BibTeX entry block, e.g.:
          @article{key, author={...}, title={...}, year={2020}}
        Returns None for @comment, @string, @preamble, or unparseable blocks.
        """
        import re
        from ..models.reference import BibItem

        m = re.match(r"@(\w+)\s*\{(.+)", raw_entry, re.DOTALL)
        if not m:
            return None

        entry_type = m.group(1).lower()
        if entry_type in ("comment", "string", "preamble"):
            return None

        body = m.group(2)

        # first token before the first comma is the citation key
        key_end = body.find(",")
        if key_end == -1:
            return None
        citation_key = body[:key_end].strip()
        fields = self._extract_bib_fields(body[key_end + 1:])

        bib_item = BibItem(
            entry_type=entry_type,
            citation_key=citation_key,
            fields=fields,
        )

        return Reference(
            raw_text=raw_entry,
            citation_key=citation_key,
            type=self._infer_reference_type(entry_type),
            source=ReferenceSource.BIB_FILE,
            bib_item=bib_item,
            title=self._field_to_parsed(fields.get("title", ""), 1.0),
            year=self._year_to_parsed(fields.get("year", "")),
            doi=self._field_to_parsed(fields.get("doi", ""), 1.0),
            venue=self._field_to_parsed(
                fields.get("journal") or fields.get("booktitle") or fields.get("publisher", ""), 1.0
            ),
            pages=self._field_to_parsed(fields.get("pages", ""), 1.0),
            authors=self._parse_bib_authors(fields.get("author", "")),
        )

    def _extract_bib_fields(self, body: str) -> dict[str, str]:
        """
        Extract key=value pairs from the body of a BibTeX entry.
        Values may be wrapped in {...} or "..." and can span multiple lines.
        """
        fields: dict[str, str] = {}
        pos = 0
        body = body.strip().rstrip("}")

        while pos < len(body):
            # skip whitespace and commas
            while pos < len(body) and body[pos] in " \t\n\r,":
                pos += 1
            if pos >= len(body):
                break

            # read field name
            name_start = pos
            while pos < len(body) and body[pos] not in "=, \t\n\r":
                pos += 1
            field_name = body[name_start:pos].strip().lower()
            if not field_name:
                break

            # skip to '='
            while pos < len(body) and body[pos] != "=":
                pos += 1
            pos += 1  # skip '='

            # skip whitespace
            while pos < len(body) and body[pos] in " \t\n\r":
                pos += 1

            if pos >= len(body):
                break

            # read value — braces or quotes
            value, pos = self._read_bib_value(body, pos)
            if field_name:
                fields[field_name] = value

        return fields

    def _read_bib_value(self, body: str, pos: int) -> tuple[str, int]:
        """Read one BibTeX field value starting at pos. Returns (value, new_pos)."""
        if pos >= len(body):
            return "", pos

        if body[pos] == "{":
            depth = 0
            chars: list[str] = []
            while pos < len(body):
                ch = body[pos]
                if ch == "{":
                    depth += 1
                    if depth > 1:
                        chars.append(ch)
                elif ch == "}":
                    depth -= 1
                    if depth == 0:
                        pos += 1
                        break
                    chars.append(ch)
                else:
                    chars.append(ch)
                pos += 1
            return "".join(chars).strip(), pos

        if body[pos] == '"':
            pos += 1  # skip opening quote
            chars = []
            while pos < len(body) and body[pos] != '"':
                chars.append(body[pos])
                pos += 1
            pos += 1  # skip closing quote
            return "".join(chars).strip(), pos

        # bare value (number) — read until comma or closing brace
        start = pos
        while pos < len(body) and body[pos] not in ",}":
            pos += 1
        return body[start:pos].strip(), pos

    # ------------------------------------------------------------------
    # Bib entry helpers
    # ------------------------------------------------------------------

    def _infer_reference_type(self, entry_type: str) -> ReferenceType:
        return {
            "article":       ReferenceType.JOURNAL,
            "inproceedings": ReferenceType.CONFERENCE,
            "proceedings":   ReferenceType.CONFERENCE,
            "book":          ReferenceType.BOOK,
            "inbook":        ReferenceType.BOOK,
            "misc":          ReferenceType.OTHER,
            "phdthesis":     ReferenceType.THESIS,
            "mastersthesis": ReferenceType.THESIS,
            "online":        ReferenceType.WEBSITE,
            "electronic":    ReferenceType.WEBSITE,
        }.get(entry_type, ReferenceType.UNKNOWN)

    def _strip_latex_braces(self, value: str) -> str:
        """Iteratively remove protective brace groups {text} → text from field values."""
        import re
        prev = None
        while prev != value:
            prev = value
            value = re.sub(r"\{([^{}]*)\}", r"\1", value)
        return value

    def _field_to_parsed(self, value: str, confidence: float) -> ParsedField[str]:
        value = self._strip_latex_braces(value)
        if value:
            return ParsedField(value=value, confidence=confidence)
        return ParsedField(value=None, confidence=0.0)

    def _year_to_parsed(self, value: str) -> ParsedField[int]:
        try:
            return ParsedField(value=int(value.strip()), confidence=1.0)
        except (ValueError, AttributeError):
            return ParsedField(value=None, confidence=0.0)

    def _parse_bib_authors(self, raw: str) -> ParsedField[list[ReferenceAuthor]]:
        if not raw.strip():
            return ParsedField(value=[], confidence=0.0)
        authors = []
        for part in raw.split(" and "):
            part = part.strip()
            if not part:
                continue
            if "," in part:
                surname, _, rest = part.partition(",")
                authors.append(ReferenceAuthor(surname=surname.strip(), names=rest.split()))
            else:
                tokens = part.split()
                authors.append(ReferenceAuthor(surname=tokens[-1], names=tokens[:-1]))
        return ParsedField(value=authors, confidence=1.0)

    # ------------------------------------------------------------------
    # Format 2 — \\bibitem inside thebibliography environment
    # ------------------------------------------------------------------

    def _parse_bibitems(
        self, nodes: list[LatexObject], issues: list[ParsingIssue]
    ) -> list[Reference]:
        """Find thebibliography environment and parse each \\bibitem entry."""
        bib_env = self._find_thebibliography(nodes)
        if bib_env is None:
            return []

        references: list[Reference] = []
        current_key: str | None = None
        current_body: list[LatexObject] = []

        for node in bib_env.children:
            if isinstance(node, LatexCommand) and node.name == "bibitem" and node.args:
                if current_key is not None:
                    references.append(self._parse_bibitem_entry(current_key, current_body))
                current_key = node.args[0].strip()
                current_body = []
            elif current_key is not None:
                current_body.append(node)

        if current_key is not None:
            references.append(self._parse_bibitem_entry(current_key, current_body))

        return references

    def _find_thebibliography(self, nodes: list[LatexObject]) -> LatexEnvironment | None:
        """Walk the tree and return the thebibliography environment if present."""
        for node in nodes:
            if isinstance(node, LatexEnvironment):
                if node.name == "thebibliography":
                    return node
                found = self._find_thebibliography(node.children)
                if found:
                    return found
        return None

    def _parse_bibitem_entry(
        self, key: str, body_nodes: list[LatexObject]
    ) -> Reference:
        """
        Build a Reference from a \\bibitem{key} and the nodes that follow it.
        No structured fields — raw_text only, bib_item=None, confidence low.
        """
        from ..models.latex_object import LatexText
        raw = " ".join(
            node.content for node in body_nodes
            if isinstance(node, LatexText) and node.content
        ).strip()

        return Reference(
            raw_text=raw,
            citation_key=key,
            source=ReferenceSource.BIBITEM,
            bib_item=None,
        )
