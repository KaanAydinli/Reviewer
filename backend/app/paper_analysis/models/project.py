from dataclasses import dataclass, field
from typing import Optional

from .enums import ProjectFileType
from .parsing import ParsingIssue


@dataclass(slots=True)
class ProjectFile:
    name: str
    path: str
    content: str
    type: ProjectFileType


@dataclass(slots=True)
class OverleafProject:
    main_tex_file: ProjectFile
    project_files: list[ProjectFile] = field(default_factory=list)
    name: str = ""


@dataclass(slots=True)
class ProjectLoadResult:
    success: bool
    project: Optional[OverleafProject] = None
    issues: list[ParsingIssue] = field(default_factory=list)
    candidates: list[str] = field(default_factory=list)