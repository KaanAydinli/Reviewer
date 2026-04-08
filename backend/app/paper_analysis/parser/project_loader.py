import os

from ..models.enums import ProjectFileType, Severity
from ..models.parsing import ParsingIssue
from ..models.project import OverleafProject, ProjectFile, ProjectLoadResult
from .constants import RELEVANT_EXTENSIONS, SKIP_DIRS


class OverleafProjectLoader:

    def load(
        self,
        project_path: str,
        main_file: str | None = None,
        project_name: str = "",
    ) -> ProjectLoadResult:
        files = self._scan_files(project_path, main_file)

        if main_file:
            main = next((f for f in files if f.type == ProjectFileType.MAIN_TEX), None)
            if main is None:
                return ProjectLoadResult(
                    success=False,
                    issues=[ParsingIssue(
                        message=f"Specified main file '{main_file}' not found in project.",
                        severity=Severity.ERROR,
                    )]
                )
        else:
            candidates = self._find_main_tex(files)
            if len(candidates) == 0:
                tex_files = [f for f in files if f.type == ProjectFileType.TEX]
                if len(tex_files) == 1:
                    main = tex_files[0]
                    files = [
                        ProjectFile(f.name, f.path, f.content, ProjectFileType.MAIN_TEX)
                        if f.path == main.path else f
                        for f in files
                    ]
                    main = next(f for f in files if f.path == main.path)
                    return ProjectLoadResult(
                        success=True,
                        project=OverleafProject(
                            main_tex_file=main,
                            project_files=[f for f in files if f.path != main.path],
                            name=project_name,
                        ),
                        issues=[ParsingIssue(
                            message=f"'{main.name}' has no \\documentclass — used as main tex by default.",
                            severity=Severity.WARNING,
                        )]
                    )
                return ProjectLoadResult(
                    success=False,
                    issues=[ParsingIssue(
                        message="No main tex file found. No file contains \\documentclass.",
                        severity=Severity.ERROR,
                    )]
                )
            if len(candidates) > 1:
                return ProjectLoadResult(
                    success=False,
                    candidates=[f.path for f in candidates],
                    issues=[ParsingIssue(
                        message="Multiple main tex candidates found. Please specify main_file.",
                        severity=Severity.ERROR,
                    )]
                )
            main = candidates[0]
            files = [
                ProjectFile(f.name, f.path, f.content, ProjectFileType.MAIN_TEX)
                if f.path == main.path else f
                for f in files
            ]
            main = next(f for f in files if f.path == main.path)

        return ProjectLoadResult(
            success=True,
            project=OverleafProject(
                main_tex_file=main,
                project_files=[f for f in files if f.path != main.path],
                name=project_name,
            )
        )

    def _scan_files(self, project_path: str, main_file: str | None = None) -> list[ProjectFile]:
        project_files = []

        for dirpath, dirnames, filenames in os.walk(project_path):
            dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]

            for filename in filenames:
                _, ext = os.path.splitext(filename)
                if ext.lower() not in RELEVANT_EXTENSIONS:
                    continue

                full_path = os.path.join(dirpath, filename)
                relative_path = os.path.relpath(full_path, project_path)
                content = self._read_file(full_path)
                file_type = self._classify_file(relative_path, main_file)

                project_files.append(ProjectFile(
                    name=filename,
                    path=relative_path,
                    content=content,
                    type=file_type,
                ))

        return project_files

    def _classify_file(self, file_path: str, main_file: str | None) -> ProjectFileType:
        _, ext = os.path.splitext(file_path)
        ext = ext.lower()
        if ext == ".bib":
            return ProjectFileType.BIB
        if ext in {".sty", ".cls"}:
            return ProjectFileType.STYLE
        if ext == ".tex":
            if main_file and os.path.normpath(file_path) == os.path.normpath(main_file):
                return ProjectFileType.MAIN_TEX
            return ProjectFileType.TEX
        return ProjectFileType.OTHER

    def _find_main_tex(self, files: list[ProjectFile]) -> list[ProjectFile]:
        candidates = []
        for f in files:
            if f.type != ProjectFileType.TEX:
                continue
            for line in f.content.splitlines():
                stripped = line.strip()
                if stripped.startswith("%"):
                    continue
                if "\\documentclass" in stripped:
                    candidates.append(f)
                    break
        return candidates

    def _read_file(self, file_path: str) -> str:
        try:
            with open(file_path, encoding="utf-8") as f:
                return f.read()
        except UnicodeDecodeError:
            with open(file_path, encoding="latin-1") as f:
                return f.read()
