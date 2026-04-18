"""
Manual end-to-end anonymization tests.

HOW TO ADD A PAPER
------------------
1. Create a folder under inputs/ containing your Overleaf project files
   (main.tex, any input files, .bib files, etc.)
2. Add (or update) config.json with:
   {
     "anonymize": true,
     "venue": "ieee_conference"
   }
   - anonymize : must be true for this test to pick up the paper
   - venue     : key from venues.py — used for format/reference checks
                 (the venue does not change during anonymization)

   A paper can have both conversion and anonymization config keys —
   this test only looks at "anonymize" and "venue".

3. Run:
   pytest backend/tests/paper_analysis/manual/ --manual -s -v

OUTPUTS
-------
For each paper, two files are written to outputs/<paper_folder_name>/:
  - anonymized.tex         : clean anonymized paper, ready for Overleaf
  - anonymized_review.tex  : same paper with % WAS: markers showing removed author info

Run with --manual to enable. Tests are skipped in CI.
"""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from backend.app.paper_analysis.paper_converter.paper_converter import PaperConverter
from backend.app.paper_analysis.parser.paper_parser import PaperParser
from backend.app.paper_analysis.parser.project_loader import OverleafProjectLoader
from .venues import get_venue

MANUAL_DIR = Path(__file__).parent
INPUTS_DIR = MANUAL_DIR / "inputs"
OUTPUTS_DIR = MANUAL_DIR / "outputs"


def _discover_papers() -> list[tuple[str, Path, dict]]:
    """
    Scans inputs/ for paper folders whose config.json has "anonymize": true.
    Returns a list of (paper_name, paper_path, config) tuples.
    """
    papers = []
    for folder in sorted(INPUTS_DIR.iterdir()):
        if not folder.is_dir():
            continue
        config_file = folder / "config.json"
        if not config_file.exists():
            continue
        config = json.loads(config_file.read_text())
        if not config.get("anonymize"):
            continue
        papers.append((folder.name, folder, config))
    return papers


def _write_outputs(paper_name: str, anonymized_tex: str, review_tex: str) -> Path:
    out_dir = OUTPUTS_DIR / paper_name
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "anonymized.tex").write_text(anonymized_tex)
    (out_dir / "anonymized_review.tex").write_text(review_tex)
    return out_dir


# ------------------------------------------------------------------
# Test

_papers = _discover_papers()


@pytest.mark.parametrize("paper_name,paper_path,config", _papers or [
    pytest.param("<no papers>", None, None, marks=pytest.mark.skip(reason="No papers with 'anonymize': true in inputs/"))
])
def test_anonymize_paper(paper_name, paper_path, config) -> None:
    """
    End-to-end anonymization for a single paper folder.

    Loads the paper, anonymizes it, writes outputs.
    Asserts the anonymization succeeded and similarity is above threshold
    (prose content must be preserved — only author info should be removed).
    """
    venue = get_venue(config["venue"])

    load_result = OverleafProjectLoader().load(paper_path)
    assert load_result.success, f"Failed to load project: {load_result.issues}"

    parse_result = PaperParser().parse(paper_name, load_result.project, venue)

    result = PaperConverter().anonymize(parse_result, venue=venue)

    out_dir = _write_outputs(paper_name, result.converted_tex, result.review_tex)

    print(f"\n--- {paper_name} ---")
    print(f"  success          : {result.success}")
    print(f"  attempts         : {result.attempts}")
    print(f"  similarity_score : {result.similarity_score:.3f}")
    print(f"  outputs written  : {out_dir}")

    if not result.success:
        for i, err in enumerate(result.errors, 1):
            print(f"\n  [Attempt {i} errors]\n{err}")

    assert result.success, (
        f"Anonymization failed after {result.attempts} attempts.\n"
        + "\n".join(result.errors)
    )
    assert result.similarity_score >= 0.5, (
        f"Similarity score {result.similarity_score:.3f} is suspiciously low — "
        "check anonymized_review.tex for content loss beyond author info."
    )
