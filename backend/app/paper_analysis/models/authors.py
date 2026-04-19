from dataclasses import dataclass, field


@dataclass(slots=True)
class PaperAuthor:
    names: list[str] = field(default_factory=list)
    family_name: str = ""


@dataclass(slots=True)
class ReferenceAuthor:
    names: list[str] = field(default_factory=list)
    family_name: str = ""