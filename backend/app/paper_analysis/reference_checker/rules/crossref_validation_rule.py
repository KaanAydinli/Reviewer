from __future__ import annotations

import urllib.error
import urllib.parse
import urllib.request
import json

from ...models.enums import ReferenceSource, Severity
from ...models.reference import Reference
from ...models.reports import RuleResult, Violation
from ...models.rules import CheckContext, ReferenceRule
from ..constants import CROSSREF_API_URL, CROSSREF_TIMEOUT_SECONDS


class CrossRefValidationRule(ReferenceRule):

    def __init__(self) -> None:
        super().__init__(
            rule_id=self.__class__.__name__,
            description=(
                "Validates each reference's DOI against CrossRef, "
                "checking that the DOI resolves and that title/year match."
            ),
        )

    def check(self, context: CheckContext) -> RuleResult:
        if not context.venue_profile.reference_spec.verify_via_crossref:
            return RuleResult(rule_id=self.rule_id, passed=True, violations=[])

        references = context.paper.references.value or []
        violations: list[Violation] = []

        for ref in references:
            violations.extend(self._check_reference(ref))

        passed = not any(
            v.severity in (Severity.ERROR, Severity.WARNING) for v in violations
        )

        return RuleResult(
            rule_id=self.rule_id,
            passed=passed,
            violations=violations,
        )

    # ------------------------------------------------------------------ per-reference

    def _check_reference(self, ref: Reference) -> list[Violation]:
        doi = ref.doi.value if ref.doi else None

        # \bibitem with no DOI — skip silently (no structured data to validate)
        if ref.source == ReferenceSource.BIBITEM and not doi:
            return []

        if not doi:
            return [Violation(
                rule_id=self.rule_id,
                severity=Severity.INFO,
                message=f"Reference '{ref.citation_key}' has no DOI and could not be verified.",
                suggestion=(
                    "Add a DOI field to the bibliography entry so CrossRef "
                    "can confirm the reference is correct."
                ),
            )]

        try:
            record = self._fetch_crossref(doi)
        except _CrossRefNotFound:
            return [Violation(
                rule_id=self.rule_id,
                severity=Severity.ERROR,
                message=f"DOI '{doi}' for reference '{ref.citation_key}' was not found in CrossRef.",
                suggestion="Verify the DOI is correct — it may be mistyped or not yet indexed.",
            )]
        except _CrossRefError as exc:
            return [Violation(
                rule_id=self.rule_id,
                severity=Severity.WARNING,
                message=(
                    f"CrossRef lookup failed for reference '{ref.citation_key}' "
                    f"(DOI: {doi}): {exc}."
                ),
                suggestion="Check your internet connection or try again later.",
            )]

        violations: list[Violation] = []

        title_violation = self._check_title(ref, record)
        if title_violation:
            violations.append(title_violation)

        year_violation = self._check_year(ref, record)
        if year_violation:
            violations.append(year_violation)

        return violations

    # ------------------------------------------------------------------ field checks

    def _check_title(self, ref: Reference, record: dict) -> Violation | None:
        if not ref.title.value:
            return None
        crossref_titles: list[str] = record.get("title", [])
        if not crossref_titles:
            return None
        crossref_title = crossref_titles[0].strip().lower()
        local_title = ref.title.value.strip().lower()
        if local_title != crossref_title:
            return Violation(
                rule_id=self.rule_id,
                severity=Severity.WARNING,
                message=(
                    f"Title mismatch for '{ref.citation_key}': "
                    f"local='{ref.title.value}', CrossRef='{crossref_titles[0]}'."
                ),
                suggestion="Check for typos or use the exact title from the published record.",
            )
        return None

    def _check_year(self, ref: Reference, record: dict) -> Violation | None:
        if not ref.year.value:
            return None
        date_parts = (
            record.get("published", {}).get("date-parts")
            or record.get("issued", {}).get("date-parts")
        )
        if not date_parts or not date_parts[0]:
            return None
        crossref_year = date_parts[0][0]
        if ref.year.value != crossref_year:
            return Violation(
                rule_id=self.rule_id,
                severity=Severity.WARNING,
                message=(
                    f"Year mismatch for '{ref.citation_key}': "
                    f"local={ref.year.value}, CrossRef={crossref_year}."
                ),
                suggestion=(
                    "Confirm you are citing the correct edition or version of the work."
                ),
            )
        return None

    # ------------------------------------------------------------------ HTTP

    def _fetch_crossref(self, doi: str) -> dict:
        url = CROSSREF_API_URL.format(doi=urllib.parse.quote(doi, safe=""))
        req = urllib.request.Request(url, headers={"User-Agent": "paper-validator/1.0"})
        try:
            with urllib.request.urlopen(req, timeout=CROSSREF_TIMEOUT_SECONDS) as response:
                if response.status == 200:
                    return json.loads(response.read().decode())["message"]
                raise _CrossRefError(f"HTTP {response.status}")
        except urllib.error.HTTPError as exc:
            if exc.code == 404:
                raise _CrossRefNotFound() from exc
            raise _CrossRefError(f"HTTP {exc.code}") from exc
        except urllib.error.URLError as exc:
            raise _CrossRefError(str(exc.reason)) from exc


# ------------------------------------------------------------------ internal exceptions

class _CrossRefNotFound(Exception):
    pass


class _CrossRefError(Exception):
    pass
