"""
Manual test script for GitProjectLoader.

Usage:
    python -m backend.app.paper_analysis.scripts.test_git_loader <project_id>

Prerequisites:
    - OVERLEAF_BOT_EMAIL and OVERLEAF_BOT_GIT_TOKEN set in your .env or environment
    - The bot account has been invited to the Overleaf project

Example:
    python -m backend.app.paper_analysis.scripts.test_git_loader 000000000000000000000001
"""

# git clone https://git@git.overleaf.com/000000000000000000000001
from __future__ import annotations

import sys
from pathlib import Path

# Load .env from backend/
from dotenv import load_dotenv
load_dotenv(Path(__file__).parents[3] / ".env")

from backend.app.paper_analysis.git_loader.git_project_loader import GitProjectLoader  # noqa: E402


def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: python -m backend.app.paper_analysis.scripts.test_git_loader <project_id>")
        sys.exit(1)

    project_id = sys.argv[1]
    print(f"\nCloning Overleaf project: {project_id}")
    print("-" * 50)

    result = GitProjectLoader().load(project_id)

    if not result.success:
        print("FAILED")
        for issue in result.issues:
            print(f"  [{issue.severity.name}] {issue.message}")
        sys.exit(1)

    project = result.project
    print("SUCCESS")
    print(f"  Project name : {project.name}")
    print(f"  Main file    : {project.main_tex_file.path}")
    print(f"  Other files  : {len(project.project_files)}")
    for f in project.project_files:
        print(f"    - {f.path} ({f.type.name})")

    if result.issues:
        print("\nWarnings:")
        for issue in result.issues:
            print(f"  [{issue.severity.name}] {issue.message}")


if __name__ == "__main__":
    main()
