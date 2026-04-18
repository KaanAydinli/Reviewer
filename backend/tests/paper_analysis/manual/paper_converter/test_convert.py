"""
Manual end-to-end conversion tests.

HOW TO ADD A PAPER
------------------
1. Create a folder under inputs/ containing your Overleaf project files
   (main.tex, any input files, .bib files, etc.)
2. Add a config.json to that folder:
   {
     "source_venue": "acm_sigconf",
     "target_venue":  "ieee_conference",
     "template":      "ieee_conference"
   }
   - source_venue / target_venue : keys from venues.py
   - template                    : filename (without .tex) from templates/
   - anonymize (optional)        : set to true + add "venue" key to also run
                                   test_anonymize.py on the same paper

3. Run:
   pytest backend/tests/paper_analysis/manual/ --manual -s -v

HOW TO ADD A TEMPLATE
---------------------
Drop a raw .tex venue template file into templates/ with a descriptive name,
e.g. templates/ieee_conference.tex, templates/acm_sigconf.tex.
Reference it by filename (without extension) in config.json.

OUTPUTS
-------
For each paper, two files are written to outputs/<paper_folder_name>/:
  - converted.tex   : clean converted paper, ready for Overleaf
  - review.tex      : same paper with % CHANGED and \\replaced{}{} markers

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
TEMPLATES_DIR = MANUAL_DIR / "templates"


def _discover_papers() -> list[tuple[str, Path, dict]]:
    """
    Scans inputs/ for paper folders containing a config.json.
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
        papers.append((folder.name, folder, config))
    return papers


def _load_template(template_name: str) -> str:
    path = TEMPLATES_DIR / f"{template_name}.tex"
    if not path.exists():
        raise FileNotFoundError(
            f"Template '{template_name}.tex' not found in {TEMPLATES_DIR}. "
            f"Available: {[f.stem for f in TEMPLATES_DIR.glob('*.tex')]}"
        )
    return path.read_text()


def _write_outputs(paper_name: str, converted_tex: str, review_tex: str) -> Path:
    out_dir = OUTPUTS_DIR / paper_name
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "converted.tex").write_text(converted_tex)
    (out_dir / "review.tex").write_text(review_tex)
    return out_dir


# ------------------------------------------------------------------
# Test

_papers = _discover_papers()
_paper_ids = [name for name, _, _ in _papers] if _papers else ["<no papers in inputs/>"]


@pytest.mark.parametrize("paper_name,paper_path,config", _papers or [
    pytest.param("<no papers>", None, None, marks=pytest.mark.skip(reason="No papers in inputs/"))
])
def test_convert_paper(paper_name, paper_path, config) -> None:
    """
    End-to-end conversion for a single paper folder.

    Loads the paper, converts it to the target venue, writes outputs.
    Asserts the conversion succeeded and similarity is above threshold.
    """
    source_venue = get_venue(config["source_venue"])
    target_venue = get_venue(config["target_venue"])
    target_template = _load_template(config["template"])

    load_result = OverleafProjectLoader().load(paper_path)
    assert load_result.success, f"Failed to load project: {load_result.issues}"

    parse_result = PaperParser().parse(paper_name, load_result.project, source_venue)

    result = PaperConverter().convert(
        parse_result,
        source_venue=source_venue,
        target_venue=target_venue,
        target_template=target_template,
    )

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
        f"Conversion failed after {result.attempts} attempts.\n"
        + "\n".join(result.errors)
    )
    assert result.similarity_score >= 0.5, (
        f"Similarity score {result.similarity_score:.3f} is suspiciously low — "
        "check review.tex for content loss."
    )
