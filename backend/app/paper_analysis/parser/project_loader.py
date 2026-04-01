from ..models.enums import ProjectFileType, Severity
from ..models.parsing import ParsingIssue
from ..models.project import OverleafProject, ProjectFile, ProjectLoadResult


class OverleafProjectLoader:

    def load(self, project_path: str) -> ProjectLoadResult:
        raise NotImplementedError

    def _scan_files(self, project_path: str) -> list[ProjectFile]:
        raise NotImplementedError

    def _classify_file(self, file_path: str, content: str) -> ProjectFileType:
        raise NotImplementedError

    def _find_main_tex(self, files: list[ProjectFile]) -> ProjectFile | None:
        raise NotImplementedError

    def _read_file(self, file_path: str) -> str:
        raise NotImplementedError
