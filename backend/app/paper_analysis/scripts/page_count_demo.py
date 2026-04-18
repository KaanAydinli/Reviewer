from __future__ import annotations

import argparse
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[4]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))


def _load_project_from_fixture(fixture_name: str):
    from backend.app.paper_analysis.models.enums import ProjectFileType
    from backend.app.paper_analysis.models.project import OverleafProject, ProjectFile

    fixture_dir = (
        REPO_ROOT
        / "backend"
        / "tests"
        / "paper_analysis"
        / "fixtures"
        / fixture_name
    )

    main_tex = (fixture_dir / "main.tex").read_text(encoding="utf-8")
    main_file = ProjectFile(
        name="main.tex",
        path="main.tex",
        content=main_tex,
        type=ProjectFileType.MAIN_TEX,
    )

    project_files: list[ProjectFile] = []
    bib_path = fixture_dir / "references.bib"
    if bib_path.exists():
        project_files.append(
            ProjectFile(
                name="references.bib",
                path="references.bib",
                content=bib_path.read_text(encoding="utf-8"),
                type=ProjectFileType.BIB,
            )
        )

    return OverleafProject(
        main_tex_file=main_file,
        project_files=project_files,
        name=fixture_name,
    )


def main() -> None:
    from backend.app.paper_analysis.models.profiles import VenueProfile
    from backend.app.paper_analysis.models.specs import FormatSpec, ReferenceSpec
    from backend.app.paper_analysis.parser.paper_parser import PaperParser

    parser = argparse.ArgumentParser(description="Run PaperParser and print page-count output.")
    parser.add_argument(
        "--fixture",
        default="minimal_paper",
        help="Fixture directory under backend/tests/paper_analysis/fixtures",
    )
    args = parser.parse_args()

    project = _load_project_from_fixture(args.fixture)
    venue = VenueProfile(
        id="demo",
        format_spec=FormatSpec(id="format-demo", style_id="generic"),
        reference_spec=ReferenceSpec(id="reference-demo", style_id="generic"),
    )

    result = PaperParser().parse("demo-paper", project, venue)

    print(
        {
            "fixture": args.fixture,
            "page_count": result.paper.page_count.value,
            "confidence": result.paper.page_count.confidence,
            "raw_segment": result.paper.page_count.raw_segment,
        }
    )
    for issue in result.issues:
        if issue.source == "LatexCompiler":
            print(
                {
                    "compiler_issue": issue.message,
                    "severity": issue.severity.value,
                }
            )


if __name__ == "__main__":
    main()
