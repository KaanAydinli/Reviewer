from __future__ import annotations

import subprocess
import types
from pathlib import Path

import pytest

from backend.app.paper_analysis.models.enums import ProjectFileType, Severity
from backend.app.paper_analysis.models.project import OverleafProject, ProjectFile
from backend.app.paper_analysis.parser.latex_compiler import LatexCompiler


def make_project() -> OverleafProject:
    return OverleafProject(
        main_tex_file=ProjectFile(
            name="main.tex",
            path="main.tex",
            content="\\documentclass{article}\\begin{document}Hello\\end{document}",
            type=ProjectFileType.MAIN_TEX,
        ),
        project_files=[
            ProjectFile(
                name="sections/intro.tex",
                path="sections/intro.tex",
                content="\\section{Introduction}",
                type=ProjectFileType.TEX,
            )
        ],
        name="Test Project",
    )


def test_get_page_count_returns_missing_when_tectonic_unavailable(monkeypatch: pytest.MonkeyPatch) -> None:
    compiler = LatexCompiler()
    monkeypatch.setattr("backend.app.paper_analysis.parser.latex_compiler.shutil.which", lambda _: None)

    page_count, issues = compiler.get_page_count(make_project())

    assert page_count.value is None
    assert page_count.confidence == 0.0
    assert len(issues) == 1
    assert issues[0].severity == Severity.WARNING
    assert "tectonic" in issues[0].message


def test_get_page_count_returns_missing_when_pypdf_unavailable(monkeypatch: pytest.MonkeyPatch) -> None:
    compiler = LatexCompiler()
    monkeypatch.setattr("backend.app.paper_analysis.parser.latex_compiler.shutil.which", lambda _: "/usr/bin/tectonic")

    def raise_import_error(name: str) -> object:
        raise ImportError(name)

    monkeypatch.setattr("backend.app.paper_analysis.parser.latex_compiler.importlib.import_module", raise_import_error)

    page_count, issues = compiler.get_page_count(make_project())

    assert page_count.value is None
    assert page_count.confidence == 0.0
    assert len(issues) == 1
    assert issues[0].severity == Severity.WARNING
    assert "pypdf" in issues[0].message


def test_get_page_count_returns_exact_pdf_count(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    compiler = LatexCompiler()
    project = make_project()

    monkeypatch.setattr("backend.app.paper_analysis.parser.latex_compiler.shutil.which", lambda _: "/usr/bin/tectonic")
    monkeypatch.setattr(
        "backend.app.paper_analysis.parser.latex_compiler.importlib.import_module",
        lambda _: types.SimpleNamespace(PdfReader=lambda _: types.SimpleNamespace(pages=[1, 2, 3])),
    )

    temp_root = tmp_path / "tmp"

    class FakeTemporaryDirectory:
        def __init__(self, prefix: str) -> None:
            self.name = temp_root

        def __enter__(self) -> str:
            self.name.mkdir(parents=True, exist_ok=True)
            return str(self.name)

        def __exit__(self, exc_type, exc, tb) -> None:
            return None

    monkeypatch.setattr(
        "backend.app.paper_analysis.parser.latex_compiler.tempfile.TemporaryDirectory",
        FakeTemporaryDirectory,
    )

    def fake_run(cmd: list[str], cwd: Path, check: bool, capture_output: bool, text: bool) -> subprocess.CompletedProcess[str]:
        assert cmd[:3] == ["tectonic", "--outdir", str(temp_root)]
        assert cwd == temp_root
        (temp_root / "main.pdf").write_bytes(b"%PDF-1.4")
        return subprocess.CompletedProcess(cmd, 0, "", "")

    monkeypatch.setattr("backend.app.paper_analysis.parser.latex_compiler.subprocess.run", fake_run)

    page_count, issues = compiler.get_page_count(project)

    assert issues == []
    assert page_count.value == 3
    assert page_count.confidence == 1.0
    assert page_count.raw_segment == str(temp_root / "main.pdf")
    assert (temp_root / "main.tex").read_text(encoding="utf-8") == project.main_tex_file.content
    assert (temp_root / "sections/intro.tex").read_text(encoding="utf-8") == "\\section{Introduction}"


def test_get_page_count_returns_warning_when_compilation_fails(monkeypatch: pytest.MonkeyPatch) -> None:
    compiler = LatexCompiler()
    monkeypatch.setattr("backend.app.paper_analysis.parser.latex_compiler.shutil.which", lambda _: "/usr/bin/tectonic")
    monkeypatch.setattr(
        "backend.app.paper_analysis.parser.latex_compiler.importlib.import_module",
        lambda _: types.SimpleNamespace(PdfReader=lambda _: types.SimpleNamespace(pages=[1])),
    )

    def fake_run(*args, **kwargs):
        raise subprocess.CalledProcessError(
            returncode=1,
            cmd=["tectonic"],
            stderr="Undefined control sequence.",
        )

    monkeypatch.setattr("backend.app.paper_analysis.parser.latex_compiler.subprocess.run", fake_run)

    page_count, issues = compiler.get_page_count(make_project())

    assert page_count.value is None
    assert page_count.confidence == 0.0
    assert len(issues) == 1
    assert issues[0].severity == Severity.WARNING
    assert "Failed to compile" in issues[0].message
    assert "Undefined control sequence." in issues[0].message
