import os
import pytest

from backend.app.paper_analysis.models.enums import ProjectFileType
from backend.app.paper_analysis.parser.project_loader import OverleafProjectLoader

FIXTURES_DIR = os.path.join(os.path.dirname(__file__), "..", "fixtures")

loader = OverleafProjectLoader()


# --- happy path ---

def test_minimal_paper_loads_successfully() -> None:
    result = loader.load(os.path.join(FIXTURES_DIR, "minimal_paper"))
    assert result.success is True
    assert result.project is not None
    assert result.project.main_tex_file.name == "main.tex"
    assert result.project.main_tex_file.type == ProjectFileType.MAIN_TEX


def test_minimal_paper_bib_file_in_project_files() -> None:
    result = loader.load(os.path.join(FIXTURES_DIR, "minimal_paper"))
    bib_files = [f for f in result.project.project_files if f.type == ProjectFileType.BIB]
    assert len(bib_files) == 1
    assert bib_files[0].name == "references.bib"


def test_multi_file_paper_loads_successfully() -> None:
    result = loader.load(os.path.join(FIXTURES_DIR, "multi_file_paper"))
    assert result.success is True
    assert result.project.main_tex_file.name == "main.tex"


def test_multi_file_paper_sub_tex_files_included() -> None:
    result = loader.load(os.path.join(FIXTURES_DIR, "multi_file_paper"))
    tex_files = [f for f in result.project.project_files if f.type == ProjectFileType.TEX]
    names = [f.name for f in tex_files]
    assert "introduction.tex" in names
    assert "related_work.tex" in names


# --- explicit main_file ---

def test_explicit_main_file_is_used() -> None:
    result = loader.load(
        os.path.join(FIXTURES_DIR, "multiple_main_tex"),
        main_file="main.tex"
    )
    assert result.success is True
    assert result.project.main_tex_file.name == "main.tex"
    assert result.project.main_tex_file.type == ProjectFileType.MAIN_TEX


def test_explicit_main_file_not_found_returns_failure() -> None:
    result = loader.load(
        os.path.join(FIXTURES_DIR, "minimal_paper"),
        main_file="nonexistent.tex"
    )
    assert result.success is False
    assert len(result.issues) > 0


# --- auto detection ---

def test_multiple_main_tex_returns_candidates() -> None:
    result = loader.load(os.path.join(FIXTURES_DIR, "multiple_main_tex"))
    assert result.success is False
    assert len(result.candidates) > 1


def test_no_main_tex_single_file_succeeds_with_warning() -> None:
    result = loader.load(os.path.join(FIXTURES_DIR, "no_main_tex"))
    assert result.success is True
    assert result.project is not None
    assert len(result.issues) == 1
    assert result.issues[0].severity.value == "WARNING"


# --- edge cases ---

def test_empty_paper_loads_successfully() -> None:
    result = loader.load(os.path.join(FIXTURES_DIR, "empty_paper"))
    assert result.success is True
    assert result.project.main_tex_file.name == "main.tex"


def test_non_utf8_file_loads_successfully() -> None:
    result = loader.load(os.path.join(FIXTURES_DIR, "non_utf8"))
    assert result.success is True
    assert result.project is not None
    assert len(result.project.main_tex_file.content) > 0


def test_deeply_nested_collects_all_tex_files() -> None:
    result = loader.load(os.path.join(FIXTURES_DIR, "deeply_nested"))
    assert result.success is True
    all_files = [result.project.main_tex_file] + result.project.project_files
    tex_names = [f.name for f in all_files]
    assert "body.tex" in tex_names
    assert "details.tex" in tex_names


def test_missing_bibliography_loads_without_bib() -> None:
    result = loader.load(os.path.join(FIXTURES_DIR, "missing_bibliography"))
    assert result.success is True
    bib_files = [f for f in result.project.project_files if f.type == ProjectFileType.BIB]
    assert len(bib_files) == 0
