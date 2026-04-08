from __future__ import annotations

import re
from typing import TYPE_CHECKING

from ..models.authors import PaperAuthor
from ..models.lab import LabProfile
from ..models.latex_object import LatexCommand, LatexEnvironment, LatexObject, LatexText
from ..models.metadata import PaperMetadata
from ..models.parsed_field import ParsedField
from ..models.parsing import ParsingIssue


class MetadataParser:

    def parse(
        self,
        nodes: list[LatexObject],
        project_name: str = "",
        lab_profile: LabProfile | None = None,
    ) -> tuple[PaperMetadata, list[ParsingIssue]]:
        issues: list[ParsingIssue] = []

        title = self._extract_title(nodes, project_name)
        authors = self._extract_authors(nodes, lab_profile)
        citation_style = self._extract_citation_style(nodes)

        return (
            PaperMetadata(
                title=title,
                authors=authors,
                page_count=ParsedField(value=None, confidence=0.0),
                citation_style=citation_style,
            ),
            issues,
        )

    # ------------------------------------------------------------------
    # Title
    # ------------------------------------------------------------------

    def _extract_title(
        self, nodes: list[LatexObject], project_name: str = ""
    ) -> ParsedField[str]:
        for node in self._all_nodes(nodes):
            if isinstance(node, LatexCommand) and node.name == "title" and node.args:
                return ParsedField(
                    value=node.args[0].strip(),
                    confidence=1.0,
                    raw_segment=node.args[0],
                )

        if project_name:
            return ParsedField(
                value=project_name.strip(),
                confidence=0.6,
                raw_segment=project_name,
            )

        return ParsedField(value=None, confidence=0.0)

    def _all_nodes(self, nodes: list[LatexObject]) -> list[LatexObject]:
        """Flatten the tree into a single iterable (depth-first)."""
        result = []
        for node in nodes:
            result.append(node)
            if isinstance(node, LatexEnvironment):
                result.extend(self._all_nodes(node.children))
        return result

    # ------------------------------------------------------------------
    # Citation style
    # ------------------------------------------------------------------

    def _extract_citation_style(self, nodes: list[LatexObject]) -> ParsedField[str]:
        flat = self._all_nodes(nodes)
        best: ParsedField[str] | None = None

        for node in flat:
            if not isinstance(node, LatexCommand):
                continue

            candidate: ParsedField[str] | None = None

            if node.name == "bibliographystyle" and node.args:
                candidate = ParsedField(value=node.args[0].strip(), confidence=1.0)

            elif node.name == "usepackage" and node.args:
                if "biblatex" in node.args[0]:
                    for opt in node.optional_args:
                        m = re.search(r"\bstyle\s*=\s*([\w-]+)", opt)
                        if m:
                            candidate = ParsedField(value=m.group(1), confidence=0.9)
                            break
                    if candidate is None:
                        candidate = ParsedField(value="biblatex", confidence=0.7)
                elif "natbib" in node.args[0]:
                    candidate = ParsedField(value="natbib", confidence=0.7)

            elif node.name == "documentclass" and node.args:
                cls = node.args[0].strip().lower()
                if "ieeetran" in cls:
                    candidate = ParsedField(value="ieee", confidence=0.6)
                elif "acmart" in cls:
                    candidate = ParsedField(value="acm", confidence=0.6)

            if candidate and (best is None or candidate.confidence > best.confidence):
                best = candidate
                if best.confidence == 1.0:
                    break  # can't do better

        return best or ParsedField(value=None, confidence=0.0)

    # ------------------------------------------------------------------
    # Authors
    # ------------------------------------------------------------------

    def _extract_authors(
        self,
        nodes: list[LatexObject],
        lab_profile: LabProfile | None,
    ) -> ParsedField[list[PaperAuthor]]:
        flat = self._all_nodes(nodes)
        command_names = {n.name for n in flat if isinstance(n, LatexCommand)}

        if "IEEEauthorblockN" in command_names:
            authors = self._parse_ieee_authors(flat)
            confidence = 0.9
            raw_segment = " ".join(
                node.args[0]
                for node in flat
                if isinstance(node, LatexCommand)
                and node.name in {"IEEEauthorblockN", "IEEEauthorblockA"}
                and node.args
            )
        elif "affiliation" in command_names:
            authors = self._parse_acm_authors(flat)
            confidence = 0.9
            raw_segment = " ".join(
                node.args[0]
                for node in flat
                if isinstance(node, LatexCommand)
                and node.name in {"author", "affiliation", "email"}
                and node.args
            )
        else:
            author_cmd = next(
                (n for n in flat if isinstance(n, LatexCommand) and n.name == "author" and n.args),
                None,
            )
            if author_cmd:
                raw_segment = author_cmd.args[0]
                if r"\IEEEauthorblockN" in raw_segment:
                    authors = self._parse_ieee_author_block(raw_segment)
                    confidence = 0.9
                else:
                    authors = self._parse_standard_author_block(raw_segment)
                    confidence = 1.0
            else:
                authors = []
                confidence = 0.0
                raw_segment = None

        if lab_profile and not authors:
            authors = self._detect_lab_authors(flat, lab_profile)
            confidence = 0.4
            raw_segment = " ".join(
                node.content for node in flat
                if isinstance(node, LatexText) and node.content
            )

        return ParsedField(
            value=authors,
            confidence=confidence,
            raw_segment=raw_segment,
        )

    def _parse_standard_author_block(self, raw: str) -> list[PaperAuthor]:
        """Parse a plain \\author{...} block — names separated by \\and or \\\\."""
        chunks = [c.strip() for c in re.split(r"\\and|\\\\", raw) if c.strip()]

        authors: list[PaperAuthor] = []
        for chunk in chunks:
            # Apply comma heuristic: if every comma-separated part has 2+ words
            # treat the comma as an author separator (forgot \and), not surname-first.
            comma_parts = [p.strip() for p in chunk.split(",") if p.strip()]
            if len(comma_parts) > 1 and all(len(p.split()) >= 2 for p in comma_parts):
                authors.extend(self._parse_single_name(p) for p in comma_parts)
            else:
                authors.append(self._parse_single_name(chunk))

        return authors

    def _parse_single_name(self, raw: str) -> PaperAuthor:
        """
        Parse one author name string into a PaperAuthor.

        Handles two conventions:
        - 'Firstname ... Lastname'  → last token is surname
        - 'Lastname, Firstname ...' → token before comma is surname
        """
        raw = raw.strip()
        if "," in raw:
            surname, _, rest = raw.partition(",")
            names = rest.split()
            return PaperAuthor(surname=surname.strip(), names=names)
        tokens = raw.split()
        if not tokens:
            return PaperAuthor()
        return PaperAuthor(surname=tokens[-1], names=tokens[:-1])

    def _parse_acm_authors(self, flat: list[LatexObject]) -> list[PaperAuthor]:
        """Parse ACM-style authors: \\author + \\affiliation + \\email commands."""
        authors: list[PaperAuthor] = []
        current: PaperAuthor | None = None

        for node in flat:
            if not isinstance(node, LatexCommand):
                continue

            if node.name == "author" and node.args:
                if current is not None:
                    authors.append(current)
                current = self._parse_single_name(node.args[0])

            elif node.name == "affiliation" and node.args and current is not None:
                raw = node.args[0]
                m = re.search(r"\\institution\{([^}]*)\}", raw)
                current.affiliation = m.group(1).strip() if m else raw.strip()

            elif node.name == "email" and node.args and current is not None:
                current.email = node.args[0].strip()

        if current is not None:
            authors.append(current)

        return authors

    def _parse_ieee_authors(self, flat: list[LatexObject]) -> list[PaperAuthor]:
        """Parse IEEE-style authors inside \\IEEEauthorblockN / \\IEEEauthorblockA."""
        authors: list[PaperAuthor] = []
        current_names_raw: str | None = None
        current_affil: str = ""

        for node in flat:
            if not isinstance(node, LatexCommand):
                continue

            if node.name == "IEEEauthorblockN" and node.args:
                if current_names_raw is not None:
                    authors.extend(self._flush_ieee_block(current_names_raw, current_affil))
                current_names_raw = node.args[0]
                current_affil = ""

            elif node.name == "IEEEauthorblockA" and node.args and current_names_raw is not None:
                current_affil = node.args[0].strip()

        if current_names_raw is not None:
            authors.extend(self._flush_ieee_block(current_names_raw, current_affil))

        return authors

    def _flush_ieee_block(self, raw_names: str, affiliation: str) -> list[PaperAuthor]:
        """Split one IEEEauthorblockN value into individual PaperAuthors."""
        parts = re.split(r"\\\\|\\and", raw_names)
        authors = []
        for part in parts:
            part = part.strip()
            if part:
                author = self._parse_single_name(part)
                author.affiliation = affiliation
                authors.append(author)
        return authors

    def _parse_ieee_author_block(self, raw: str) -> list[PaperAuthor]:
        """Parse IEEEauthorblockN/A pairs embedded inside a raw \\author{...} block."""
        authors: list[PaperAuthor] = []
        for raw_names, affiliation in re.findall(
            r"\\IEEEauthorblockN\{(.*?)\}\s*\\IEEEauthorblockA\{(.*?)\}",
            raw,
            flags=re.DOTALL,
        ):
            authors.extend(self._flush_ieee_block(raw_names, affiliation.strip()))
        return authors

    def _detect_lab_authors(
        self,
        flat: list[LatexObject],
        lab_profile: LabProfile,
    ) -> list[PaperAuthor]:
        """
        Last-resort fallback: called only when standard author extraction found nothing.
        Scans LatexText nodes for known LabMember surnames and builds minimal PaperAuthors.
        No enrichment, no flagging — pure extraction from raw text.
        """
        found: list[PaperAuthor] = []
        seen_full_names: set[tuple[tuple[str, ...], str]] = set()
        seen_surnames: set[str] = set()

        raw_text = " ".join(
            node.content for node in flat
            if isinstance(node, LatexText) and node.content
        )
        raw_text_lower = raw_text.lower()

        for member in lab_profile.members:
            surname_lower = member.surname.lower()
            names_lower = [name.lower() for name in member.names if name.strip()]
            has_surname_match = self._contains_token(raw_text_lower, surname_lower)
            has_full_name_match = bool(names_lower) and all(
                self._contains_token(raw_text_lower, name) for name in names_lower
            ) and has_surname_match

            if has_full_name_match:
                identity = (tuple(member.names), member.surname)
                if identity not in seen_full_names:
                    found.append(PaperAuthor(names=member.names.copy(), surname=member.surname))
                    seen_full_names.add(identity)
                    seen_surnames.add(surname_lower)
            elif surname_lower not in seen_surnames and has_surname_match:
                found.append(PaperAuthor(surname=member.surname))
                seen_surnames.add(surname_lower)

        return found

    def _contains_token(self, text: str, token: str) -> bool:
        return re.search(rf"\b{re.escape(token)}\b", text) is not None
