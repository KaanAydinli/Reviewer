from __future__ import annotations

import json
import urllib.error
import urllib.parse
import urllib.request

from ..models.authors import ReferenceAuthor
from ..models.enums import ReferenceSource, Severity
from ..models.parsed_field import ParsedField
from ..models.parsing import ParsingIssue
from ..models.reference import Reference
from .constants import (
    CROSSREF_API,
    ENRICHED_CONFIDENCE,
    ENRICHED_SOURCE_TAG,
    ENRICHER_TIMEOUT_SECONDS,
    SEMANTIC_SCHOLAR_API,
    SEMANTIC_SCHOLAR_FIELDS,
)


class CrossRefEnricher:
    """
    Fills in missing fields on ReferenceSource.BIBITEM references that have a DOI.

    Tries Semantic Scholar first (faster, better CS coverage), falls back to CrossRef.
    Only fields that are currently None are populated — existing parsed values are
    never overwritten regardless of confidence.

    Enriched fields carry:
      - confidence = 0.85
      - raw_segment = "enriched:<source>" (e.g. "enriched:semantic_scholar")

    A ParsingIssue (INFO) is emitted per enriched reference listing which fields
    were filled in, prompting the author to update their \\bibitem explicitly.
    A ParsingIssue (WARNING) is emitted when a DOI lookup fails.
    """

    def enrich(self, references: list[Reference]) -> list[ParsingIssue]:
        issues: list[ParsingIssue] = []

        for ref in references:
            if ref.source != ReferenceSource.BIBITEM:
                continue

            doi = ref.doi.value if ref.doi else None
            if not doi:
                continue

            # Only enrich when DOI is the only thing the regex parser found.
            # If title, year, or authors were already extracted from the bibitem
            # text, trust that and leave it alone.
            if not self._doi_only(ref):
                continue

            issues.extend(self._enrich_reference(ref, doi))

        return issues

    @staticmethod
    def _doi_only(ref: Reference) -> bool:
        """Returns True when the reference has a DOI but no title, year, or authors."""
        return (
            ref.title.value is None
            and ref.year.value is None
            and not ref.authors.value
        )

    # ------------------------------------------------------------------ per-reference

    def _enrich_reference(self, ref: Reference, doi: str) -> list[ParsingIssue]:
        record, source = self._fetch(doi)

        if record is None:
            return [ParsingIssue(
                message=(
                    f"Could not enrich reference '{ref.citation_key}' "
                    f"(DOI: {doi}): lookup failed on Semantic Scholar and CrossRef."
                ),
                severity=Severity.WARNING,
                id=ref.citation_key,
                source="CrossRefEnricher",
            )]

        filled: list[str] = []
        tag = ENRICHED_SOURCE_TAG.format(source=source)

        if ref.title.value is None:
            title = self._extract_title(record, source)
            if title:
                ref.title = ParsedField(value=title, confidence=ENRICHED_CONFIDENCE, raw_segment=tag)
                filled.append("title")

        if ref.year.value is None:
            year = self._extract_year(record, source)
            if year:
                ref.year = ParsedField(value=year, confidence=ENRICHED_CONFIDENCE, raw_segment=tag)
                filled.append("year")

        if not ref.authors.value:
            authors = self._extract_authors(record, source)
            if authors:
                ref.authors = ParsedField(value=authors, confidence=ENRICHED_CONFIDENCE, raw_segment=tag)
                filled.append("authors")

        if ref.venue.value is None:
            venue = self._extract_venue(record, source)
            if venue:
                ref.venue = ParsedField(value=venue, confidence=ENRICHED_CONFIDENCE, raw_segment=tag)
                filled.append("venue")

        if not filled:
            return []

        return [ParsingIssue(
            message=(
                f"Reference '{ref.citation_key}': {', '.join(filled)} "
                f"filled from {source.replace('_', ' ').title()}. "
                r"Update your \bibitem to include these fields explicitly "
                "for cleaner reproducibility."
            ),
            severity=Severity.INFO,
            id=ref.citation_key,
            source="CrossRefEnricher",
        )]

    # ------------------------------------------------------------------ field extraction

    def _extract_title(self, record: dict, source: str) -> str | None:
        if source == "semantic_scholar":
            return record.get("title") or None
        titles = record.get("title", [])
        return titles[0] if titles else None

    def _extract_year(self, record: dict, source: str) -> int | None:
        if source == "semantic_scholar":
            year = record.get("year")
            return int(year) if year else None
        date_parts = (
            record.get("published", {}).get("date-parts")
            or record.get("issued", {}).get("date-parts")
        )
        if date_parts and date_parts[0]:
            return date_parts[0][0]
        return None

    def _extract_authors(self, record: dict, source: str) -> list[ReferenceAuthor]:
        authors: list[ReferenceAuthor] = []
        if source == "semantic_scholar":
            for a in record.get("authors", []):
                name: str = a.get("name", "")
                surname, names = self._split_name(name)
                authors.append(ReferenceAuthor(surname=surname, names=names))
        else:
            for a in record.get("author", []):
                surname = a.get("family", "")
                given = a.get("given", "")
                names = [n.strip() for n in given.split()] if given else []
                authors.append(ReferenceAuthor(surname=surname, names=names))
        return authors

    def _extract_venue(self, record: dict, source: str) -> str | None:
        if source == "semantic_scholar":
            return record.get("venue") or None
        container = record.get("container-title", [])
        return container[0] if container else None

    @staticmethod
    def _split_name(full_name: str) -> tuple[str, list[str]]:
        """
        Splits 'Firstname Lastname' → (surname='Lastname', names=['Firstname']).
        Handles single-word names gracefully.
        """
        parts = full_name.strip().split()
        if not parts:
            return "", []
        if len(parts) == 1:
            return parts[0], []
        return parts[-1], parts[:-1]

    # ------------------------------------------------------------------ HTTP

    def _fetch(self, doi: str) -> tuple[dict | None, str]:
        """Returns (record, source_name) or (None, '') on total failure."""
        record = self._fetch_semantic_scholar(doi)
        if record is not None:
            return record, "semantic_scholar"

        record = self._fetch_crossref(doi)
        if record is not None:
            return record, "crossref"

        return None, ""

    def _fetch_semantic_scholar(self, doi: str) -> dict | None:
        url = (
            SEMANTIC_SCHOLAR_API.format(doi=urllib.parse.quote(doi, safe=""))
            + f"?fields={SEMANTIC_SCHOLAR_FIELDS}"
        )
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "paper-validator/1.0"})
            with urllib.request.urlopen(req, timeout=ENRICHER_TIMEOUT_SECONDS) as resp:
                if resp.status == 200:
                    return json.loads(resp.read().decode())
        except (urllib.error.URLError, urllib.error.HTTPError):
            pass
        return None

    def _fetch_crossref(self, doi: str) -> dict | None:
        url = CROSSREF_API.format(doi=urllib.parse.quote(doi, safe=""))
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "paper-validator/1.0"})
            with urllib.request.urlopen(req, timeout=ENRICHER_TIMEOUT_SECONDS) as resp:
                if resp.status == 200:
                    return json.loads(resp.read().decode())["message"]
        except (urllib.error.URLError, urllib.error.HTTPError):
            pass
        return None
