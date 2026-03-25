from dataclasses import dataclass, field

from .enums import ProjectFileType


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