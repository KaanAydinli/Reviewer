"""
Manual smoke test for CrossRefEnricher with real API calls.
Run with: python -m backend.tests.paper_analysis.manual.test_crossref_enricher_api

Case 1: Semantic Scholar succeeds — DOI from a well-known CS paper.
Case 2: Semantic Scholar returns nothing for the DOI, CrossRef fills the gap.
"""
from __future__ import annotations

from unittest.mock import patch

from backend.app.paper_analysis.models.enums import ReferenceSource, Severity
from backend.app.paper_analysis.models.parsed_field import ParsedField
from backend.app.paper_analysis.models.reference import Reference
from backend.app.paper_analysis.parser.crossref_enricher import CrossRefEnricher


def doi_only_bibitem(key: str, doi: str) -> Reference:
    ref = Reference(citation_key=key, source=ReferenceSource.BIBITEM)
    ref.doi = ParsedField(value=doi, confidence=0.95)
    return ref


def print_ref(ref: Reference) -> None:
    print(f"  title   : {ref.title.value!r}  (confidence={ref.title.confidence}, source={ref.title.raw_segment!r})")
    print(f"  year    : {ref.year.value!r}")
    print(f"  authors : {[(a.surname, a.names) for a in (ref.authors.value or [])]}")
    print(f"  venue   : {ref.venue.value!r}")


enricher = CrossRefEnricher()

# ================================================================== Case 1: Semantic Scholar

print("=" * 60)
print("Case 1 — Live enrichment (Semantic Scholar → CrossRef fallback chain)")
print("=" * 60)

# arXiv papers are reliably indexed in Semantic Scholar
ref1 = doi_only_bibitem("bert2019", "10.18653/v1/N19-1423")  # BERT (NAACL 2019)
issues1 = enricher.enrich([ref1])

print_ref(ref1)
print()
for issue in issues1:
    tag = "[INFO]" if issue.severity == Severity.INFO else "[WARNING]"
    print(f"  {tag} {issue.message}")

print()

# ================================================================== Case 2: CrossRef fallback

print("=" * 60)
print("Case 2 — CrossRef fallback (Semantic Scholar forced to skip)")
print("=" * 60)

# A DOI that's in CrossRef but we force SS to return None to demonstrate fallback
ref2 = doi_only_bibitem("kdd2019", "10.1145/3292500.3330919")

with patch.object(enricher, "_fetch_semantic_scholar", return_value=None):
    issues2 = enricher.enrich([ref2])

print_ref(ref2)
print()
for issue in issues2:
    tag = "[INFO]" if issue.severity == Severity.INFO else "[WARNING]"
    print(f"  {tag} {issue.message}")
