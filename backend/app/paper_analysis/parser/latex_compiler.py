from __future__ import annotations

import importlib
import shutil
import subprocess
import tempfile
from pathlib import Path

from ..models.enums import Severity
from ..models.parsed_field import ParsedField
from ..models.parsing import ParsingIssue
from ..models.project import OverleafProject, ProjectFile


class LatexCompiler:
    def get_page_count(
        self,
        project: OverleafProject,
    ) -> tuple[ParsedField[int], list[ParsingIssue]]:
        if shutil.which("tectonic") is None:
            return self._missing_page_count(
                "Skipping page count: 'tectonic' is not installed."
            )

        try:
            pypdf = importlib.import_module("pypdf")
        except ImportError:
            return self._missing_page_count(
                "Skipping page count: 'pypdf' is not installed."
            )

        try:
            with tempfile.TemporaryDirectory(prefix="paper-analysis-") as tmp_dir:
                workspace = Path(tmp_dir)
                self._write_project(project, workspace)
                pdf_path = self._compile_project(project, workspace)
                page_count = len(pypdf.PdfReader(str(pdf_path)).pages)
        except subprocess.CalledProcessError as exc:
            stderr = (exc.stderr or "").strip()
            suffix = f" {stderr}" if stderr else ""
            return self._missing_page_count(
                f"Failed to compile LaTeX project for page count.{suffix}"
            )
        except Exception as exc:
            return self._missing_page_count(
                f"Failed to extract page count: {exc}"
            )

        return (
            ParsedField(
                value=page_count,
                confidence=1.0,
                raw_segment=str(pdf_path),
            ),
            [],
        )

    def _write_project(self, project: OverleafProject, workspace: Path) -> None:
        self._write_project_file(workspace, project.main_tex_file)
        for project_file in project.project_files:
            if project_file.path == project.main_tex_file.path:
                continue
            self._write_project_file(workspace, project_file)

    def _write_project_file(self, workspace: Path, project_file: ProjectFile) -> None:
        relative_path = Path(project_file.path)
        if relative_path.is_absolute() or ".." in relative_path.parts:
            raise ValueError(f"Unsafe project file path: {project_file.path}")

        target_path = workspace / relative_path
        target_path.parent.mkdir(parents=True, exist_ok=True)
        target_path.write_text(project_file.content, encoding="utf-8")

    def _compile_project(self, project: OverleafProject, workspace: Path) -> Path:
        main_path = workspace / project.main_tex_file.path
        subprocess.run(
            [
                "tectonic",
                "--outdir",
                str(workspace),
                str(main_path.relative_to(workspace)),
            ],
            cwd=workspace,
            check=True,
            capture_output=True,
            text=True,
        )

        pdf_path = workspace / f"{Path(project.main_tex_file.path).stem}.pdf"
        if not pdf_path.exists():
            raise FileNotFoundError(f"Compiled PDF not found at {pdf_path}")
        return pdf_path

    def _missing_page_count(
        self,
        message: str,
    ) -> tuple[ParsedField[int], list[ParsingIssue]]:
        return (
            ParsedField(value=None, confidence=0.0),
            [
                ParsingIssue(
                    message=message,
                    severity=Severity.WARNING,
                    source="LatexCompiler",
                )
            ],
        )
