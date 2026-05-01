"""
Manual smoke test for the CrossRef API call.
Run with: python -m backend.tests.paper_analysis.manual.test_crossref_api
"""
from __future__ import annotations

from backend.app.paper_analysis.reference_checker.rules.crossref_validation_rule import (
    CrossRefValidationRule,
    _CrossRefError,
    _CrossRefNotFound,
)

# A well-known DOI that should always resolve
TEST_DOI = "10.1145/3292500.3330919"  # KDD 2019 paper
EXPECTED_YEAR = 2019

rule = CrossRefValidationRule()

print(f"Fetching CrossRef record for DOI: {TEST_DOI}")
print("-" * 60)

try:
    record = rule._fetch_crossref(TEST_DOI)
    title = record.get("title", ["<no title>"])[0]
    date_parts = (
        record.get("published", {}).get("date-parts")
        or record.get("issued", {}).get("date-parts")
        or [[None]]
    )
    year = date_parts[0][0] if date_parts[0] else "<no year>"

    print(f"  Title : {title}")
    print(f"  Year  : {year}")
    print(f"  Type  : {record.get('type', '<no type>')}")
    print()

    assert year == EXPECTED_YEAR, f"Expected year {EXPECTED_YEAR}, got {year}"
    print("OK — API call succeeded and year matches.")

except _CrossRefNotFound:
    print("FAIL — DOI not found in CrossRef.")
except _CrossRefError as exc:
    print(f"FAIL — CrossRef request error: {exc}")
